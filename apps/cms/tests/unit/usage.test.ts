import type { FlattenedField } from 'payload'
import { describe, expect, it } from 'vitest'
import { inUseMessage } from '../../src/media/hooks'
import { fieldsUsing } from '../../src/media/usage'

const upload = (name: string, label: string, more: object = {}) => ({ name, label, type: 'upload', relationTo: 'media', ...more })
const fields = [
	upload('thumbnail', 'Thumbnail'),
	upload('thumbnailLocal', 'Thumbnail Local', { localized: true }),
	upload('gallery', 'Gallery', { hasMany: true, admin: { hidden: true } }),
	upload('files', 'Files', { hasMany: true }),
	{ name: 'project', label: 'Project', type: 'relationship', relationTo: 'projects' },
	{ name: 'screens', label: 'Screens', type: 'array', flattenedFields: [upload('image', 'Image'), upload('imageLocal', 'Image Local', { localized: true })] },
	{ name: 'meta', label: 'SEO', type: 'group', flattenedFields: [upload('image', 'Image', { localized: true })] },
	{ name: 'content', label: 'The challenge', type: 'richText', localized: true },
	{ name: 'href', label: 'Link', type: 'text' }
] as unknown as FlattenedField[]

const used = (data: Record<string, unknown>) => fieldsUsing({ id: 5, filename: 'my photo.jpg' }, fields, data)
const text = (...children: object[]) => ({ root: { type: 'root', children: [{ type: 'paragraph', children }] } })

describe('where a file is used', () => {
	it('finds it in fields, rows, groups and either language', () => {
		expect(used({ thumbnail: 5 })).toEqual(['Thumbnail'])
		expect(used({ thumbnailLocal: { en: null, cs: 5 } })).toEqual(['Thumbnail Local'])
		expect(used({ files: [1, 5] })).toEqual(['Files'])
		expect(used({ screens: [{ image: 5 }, { image: 5, imageLocal: { cs: 5 } }] })).toEqual(['Screens > Image', 'Screens > Image Local'])
		expect(used({ meta: { image: { en: 1, cs: 5 } } })).toEqual(['SEO > Image'])
	})

	it('finds it in the text of one language and in links to its address', () => {
		expect(used({ content: { en: text(), cs: text({ type: 'upload', relationTo: 'media', value: 5 }) } })).toEqual(['The challenge'])
		expect(used({ content: { en: text({ type: 'link', fields: { url: '/media/my%20photo.jpg' } }) } })).toEqual(['The challenge'])
		expect(used({ href: 'https://site.test/media/my%20photo.jpg' })).toEqual(['Link'])
	})

	it.each(['/media/žába 1.pdf', '/media/%C5%BE%C3%A1ba%201.pdf', '/media/%c5%be%c3%a1ba%201.pdf', '/media/žába%201.pdf'])(
		'finds a link however it is written: %s',
		href => {
			expect(fieldsUsing({ id: 5, filename: 'žába 1.pdf' }, fields, { href })).toEqual(['Link'])
			expect(fieldsUsing({ id: 5, filename: '100%.pdf' }, fields, { href: '/media/100%25.pdf' })).toEqual(['Link'])
		}
	)

	it('does not mistake another document or number for it', () => {
		const content = { en: text({ type: 'upload', relationTo: 'media', value: 6 }) }
		expect(used({ project: 5, thumbnail: 6, thumbnailLocal: { en: 55 }, content })).toEqual([])
	})

	it('leaves out a field nobody can empty', () => expect(used({ gallery: [5] })).toEqual([]))

	it('names at most five places', () => {
		expect(inUseMessage('a.png', ['Post "A", Thumbnail'])).toBe(
			'a.png was not deleted, because it is still used in Post "A", Thumbnail. Take it out there first.'
		)
		expect(inUseMessage('a.png', ['1', '2', '3', '4', '5', '6', '7'])).toMatch(/1; 2; 3; 4; 5; and 2 more\. Take it out there first\.$/)
	})
})

import { describe, expect, it } from 'vitest'
import { renderRichText } from '../../src/rich-text/render'
import { showsMedia } from '../../src/rich-text/stored-html'

const upload = (value: unknown, relationTo = 'media') => ({
	root: { type: 'root', children: [{ type: 'upload', relationTo, value, version: 3, fields: null }] }
})
const render = (media: object | null, relationTo?: string, value: unknown = 1) =>
	renderRichText(upload(value, relationTo) as never, { payload: { findByID: async () => media }, locale: 'en' } as never)

const photo = { id: 1, filename: 'my photo.jpg', mimeType: 'image/jpeg', width: 2400, height: 1200, alt: 'A "b"' }

describe('a picture in an article', () => {
	it('offers its copies, loads when it is near and keeps its look', async () => {
		expect(await render({ ...photo, formats: { webp800: 'p-800.webp', webp1600: 'p-1600.webp' } })).toBe(
			'<div class="flex justify-center items-center mb-16"><img src="/media/my%20photo.jpg"' +
				' srcset="/media/p-800.webp 800w, /media/p-1600.webp 1600w, /media/my%20photo.jpg 2400w" sizes="(min-width: 848px) 600px, 75vw"' +
				' width="2400" height="1200" loading="lazy" decoding="async" alt="A &quot;b&quot;" class="w-3/4 object-cover" /></div>'
		)
	})

	it('has no srcset without copies', async () => {
		const html = await render({ ...photo, formats: null })
		expect(html).toContain('loading="lazy"')
		expect(html).not.toContain('srcset')
	})

	it('prints sizes only as numbers', async () => {
		const html = await render({ ...photo, width: '1"><script>', height: 5 })
		expect(html).not.toContain('script')
		expect(html).not.toContain('width=')
	})

	it('is dropped when it is not a file of the library', async () => {
		expect(await render(photo, 'zzz', { filename: 'x.png', mimeType: 'image/png', width: '1"><script>' })).toBe('')
		expect(await render(null)).toBe('')
	})
})

it.each([
	['~/a "b" $&/.env', '~/a &quot;b&quot; $&amp;/.env'],
	['', 'yaml']
])('names a block of code with the file name %j, else with its language', async (filename, name) => {
	const block = { type: 'block', version: 2, fields: { id: '1', blockType: 'Code', language: 'yaml', code: 'a: 1', filename } }
	const html = await renderRichText({ root: { type: 'root', children: [block] } } as never, { payload: {}, locale: 'en' } as never)
	expect(html).toContain(`<pre role="region" aria-label="${name}" class="shiki`)
	expect(html).toContain('tabindex="0"')
})

describe('text that shows a file', () => {
	it('is found at any depth and by nothing but the file', () => {
		const nested = { type: 'root', children: [{ type: 'quote', children: [{ type: 'upload', relationTo: 'media', value: { id: 3 } }] }] }
		expect(showsMedia(nested, 3)).toBe(true)
		expect(showsMedia(nested, 4)).toBe(false)
		expect(showsMedia(upload(3, 'zzz').root, 3)).toBe(false)
		expect(showsMedia(null, 3)).toBe(false)
	})
})

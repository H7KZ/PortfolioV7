import { describe, expect, it } from 'vitest'
import { isPending } from '../../src/hooks/content/pending'

const online = {
	id: 1,
	_status: 'published',
	updatedAt: '2026-12-01',
	title: { en: 'Title', cs: 'Název' },
	chips: ['Vue', 'Node'],
	impact: [{ id: 'a', label: { en: 'Users' } }],
	contentHtml: { en: '<p>Text</p>' }
}
/** The version Payload leaves on top after "Publish in English". */
const snapshot = { ...online, _status: 'draft', updatedAt: '2026-12-02' }

describe('changes that visitors do not see', () => {
	it('are not there after one language was published and nothing else changed', () => {
		expect(isPending(snapshot, online)).toBe(false)
		expect(isPending(online, online)).toBe(false)
	})

	it('are there while the other language is only a draft', () => {
		expect(isPending({ ...snapshot, title: { en: 'Title', cs: 'Jiný název' } }, online)).toBe(true)
	})

	it('are there after a change in a list, also of its order', () => {
		expect(isPending({ ...snapshot, impact: [{ id: 'a', label: { en: 'Visitors' } }] }, online)).toBe(true)
		expect(isPending({ ...snapshot, chips: ['Node', 'Vue'] }, online)).toBe(true)
	})

	it('are there when a text or a whole list was emptied', () => {
		expect(isPending({ ...snapshot, title: { en: 'Title', cs: '' } }, online)).toBe(true)
		expect(isPending({ ...snapshot, impact: [] }, online)).toBe(true)
	})

	it('are there while the entry was never published or is unpublished', () => {
		expect(isPending(snapshot, { ...online, _status: 'draft' })).toBe(true)
		expect(isPending(snapshot, undefined)).toBe(true)
	})

	it('are not the ids of rows, stored HTML, the order of keys or another way to say empty', () => {
		const { title, ...rest } = snapshot
		const same = {
			...rest,
			impact: [{ id: 'b', label: { en: 'Users' } }],
			contentHtml: { en: '<p>Older</p>' },
			lede: null,
			faq: [],
			meta: { title: '' },
			title
		}
		expect(isPending(same, online)).toBe(false)
	})
})

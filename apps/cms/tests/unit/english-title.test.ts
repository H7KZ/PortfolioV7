import { describe, expect, it } from 'vitest'
import { requireEnglishTitle } from '../../src/hooks/english-title'

interface Case {
	locale: string
	data: Record<string, unknown>
	/** The English title in the newest version and in the published document. */
	newest?: string | null
	visible?: string | null
	specific?: boolean
	isNew?: boolean
	restore?: 'draft' | 'visible'
}

async function save({ locale, data, newest = null, visible = null, specific = false, isNew = false, restore }: Case): Promise<string> {
	const req = {
		locale,
		query: { ...(specific ? { publishSpecificLocale: locale } : {}), ...(restore === 'draft' ? { draft: true } : {}) },
		context: restore ? { isRestoringVersion: true } : {},
		payload: { findByID: async ({ draft }: { draft: boolean }) => ({ title: draft ? newest : visible }) }
	}
	const args = { collection: { slug: 'posts' }, data, originalDoc: isNew ? undefined : { id: 1 }, req }
	return Promise.resolve(requireEnglishTitle(args as never)).then(
		() => 'saved',
		(error: Error) => {
			// The admin shows what follows a colon as a list of fields, cut at every comma.
			expect(error.message).not.toContain(':')
			return error.message
		}
	)
}

describe('publishing needs an English title', () => {
	it('never stops a draft or an autosave', async () => {
		expect(await save({ locale: 'cs', data: { _status: 'draft', title: 'Ahoj' }, isNew: true })).toBe('saved')
		expect(await save({ locale: 'cs', data: { _status: 'draft', title: 'Ahoj' } })).toBe('saved')
		expect(await save({ locale: 'en', data: { _status: 'draft', title: '' } })).toBe('saved')
	})

	it('never stops an old version that is restored as a draft, only one that visitors will see', async () => {
		const old = { _status: 'published', title: '' }
		expect(await save({ locale: 'en', data: old, restore: 'draft' })).toBe('saved')
		expect(await save({ locale: 'en', data: old, restore: 'visible' })).toMatch(/English title/)
	})

	it('never stops a move to the bin', async () => {
		expect(await save({ locale: 'cs', data: { _status: 'published', deletedAt: '2026-12-27' } })).toBe('saved')
	})

	it('says what is missing and where to switch the language', async () => {
		for (const isNew of [true, false]) {
			const message = await save({ locale: 'cs', data: { _status: 'published', title: 'Ahoj' }, isNew })
			expect(message).toMatch(/English title is missing/)
			expect(message).toMatch(/Switch the language to English at the top of the page/)
		}
		expect(await save({ locale: 'en', data: { _status: 'published', title: '  ' } })).toMatch(/English title/)
	})

	it('lets Czech go out when the English title is there', async () => {
		expect(await save({ locale: 'cs', data: { _status: 'published' }, newest: 'Hello', visible: 'Hello', specific: true })).toBe('saved')
		expect(await save({ locale: 'cs', data: { _status: 'published' }, newest: 'Hello' })).toBe('saved')
		expect(await save({ locale: 'en', data: { _status: 'published', title: 'Hello' } })).toBe('saved')
		expect(await save({ locale: 'all', data: { _status: 'published', title: { en: 'Hello', cs: 'Ahoj' } } })).toBe('saved')
	})

	it('asks a page that is only in Czech for its Czech title alone', async () => {
		const onlyCzech = { _status: 'published', language: 'cs' }
		expect(await save({ locale: 'cs', data: { ...onlyCzech, title: 'Ahoj' }, isNew: true })).toBe('saved')
		expect(await save({ locale: 'cs', data: { ...onlyCzech, title: 'Ahoj' }, specific: true })).toBe('saved')
		expect(await save({ locale: 'all', data: { ...onlyCzech, title: { cs: 'Ahoj' } } })).toBe('saved')
		expect(await save({ locale: 'all', data: { ...onlyCzech, title: { en: 'Hello' } } })).toMatch(/only in Czech/)
		expect(await save({ locale: 'en', data: { ...onlyCzech, title: '' } })).toMatch(
			/only in Czech\. Switch the language to Čeština.*choose Restore as draft/
		)
	})

	it('asks for the English title again once the page is in both languages', async () => {
		for (const language of ['both', 'en']) {
			expect(await save({ locale: 'cs', data: { _status: 'published', language, title: 'Ahoj' } })).toMatch(/English title is missing/)
		}
	})

	it('explains an English title that is only in a draft', async () => {
		expect(await save({ locale: 'cs', data: { _status: 'published' }, newest: 'Hello', specific: true })).toMatch(/still a draft.*Publish all locales/)
	})
})

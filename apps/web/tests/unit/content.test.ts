import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resolve } from '../../server/utils/cms'
import { loaders } from '../../server/utils/content'

type Query = Record<string, unknown>
type Doc = Record<string, unknown>

const english = { title: 'Hello', contentHtml: '<p>Text</p>', _status: 'published' }
/** What each post holds in Czech itself. The CMS fills the gaps from English unless it is told not to. */
const czech: Record<number, Doc> = {
	1: { title: 'Ahoj', contentHtml: '<p>Text česky</p>' },
	2: { title: null, contentHtml: null },
	3: { title: 'Jen nadpis', contentHtml: null }
}

const docs: Record<string, (query: Query) => Doc[]> = {
	'/posts': query =>
		[1, 2, 3].map(id => {
			const own = query.locale === 'cs' ? czech[id]! : {}
			const filled = query['fallback-locale'] === 'none' ? own : Object.fromEntries(Object.entries(own).filter(([, value]) => value !== null))
			return { id, slug: `post-${id}`, date: '2026-01-01T00:00:00.000Z', updatedOn: null, ...english, ...filled }
		}),
	// A page only in Czech may have no title in English.
	'/pages': query => [
		{
			id: 1,
			slug: 'jen-cesky',
			language: 'cs',
			title: query.locale === 'cs' ? 'Jen česky' : null,
			updatedAt: '2026-01-01T00:00:00.000Z',
			_status: 'published'
		}
	]
}

const globals: Record<string, Doc> = {
	'/globals/errors': { offlineTitle: 'Offline.', offlineMessage: 'No connection.', retryLabel: 'Again', fallbackMessage: 'Broken.' }
}

beforeEach(() => {
	vi.stubGlobal('resolve', resolve)
	vi.stubGlobal('cmsFetch', async (path: string, query: Query) => {
		if (path.startsWith('/globals/')) return globals[path] ?? {}
		const rows = docs[path]?.(query) ?? []
		return { docs: rows, totalDocs: rows.length }
	})
	vi.stubGlobal('withLiveValues', async (rows: unknown) => rows)
})

describe('posts without a Czech text', () => {
	it('marks the ones that show the English title or text on the Czech blog', async () => {
		const { posts } = await loaders.blog('cs', false)
		expect(posts.map(post => post.untranslated)).toEqual([false, true, true])
		expect(posts[1]!.title).toBe('Hello')
	})

	it('marks nothing on the English blog', async () => {
		const { posts } = await loaders.blog('en', false)
		expect(posts.map(post => post.untranslated)).toEqual([false, false, false])
	})

	it('marks the open post itself, not the first one of the list', async () => {
		const own = docs['/posts']!
		docs['/posts'] = query => ('where' in query && JSON.stringify(query.where).includes('post-2') ? own(query).slice(1, 2) : own(query))
		expect((await loaders.post('post-2', 'cs', false))?.post.untranslated).toBe(true)
		docs['/posts'] = own
	})
})

describe('a page only in Czech without an English title', () => {
	it('is found and shown in Czech, and is empty in English', async () => {
		expect((await loaders.slugs()).pages).toEqual(['jen-cesky'])
		expect((await loaders.page('jen-cesky', 'cs', false))?.page?.title).toBe('Jen česky')
		expect((await loaders.page('jen-cesky', 'en', false))?.page).toBeNull()
	})

	it('reaches the sitemap with its language', async () => {
		expect((await loaders.sitemap()).pages).toEqual([{ slug: 'jen-cesky', updatedAt: '2026-01-01T00:00:00.000Z', language: 'cs' }])
	})
})

it.each([
	[true, 'work'],
	[false, 'more']
])('a project with card.show %j leads back to %s', async (show, backTo) => {
	docs['/projects'] = () => [{ id: 1, slug: 'one', title: 'One.', kicker: 'x', card: { show } }]
	expect((await loaders.project('one', 'en', false))?.backTo).toBe(backTo)
})

it('the layout carries the offline texts and leaves the other error texts out', async () => {
	expect((await loaders.layout('en', false)).errors).toEqual({ offlineTitle: 'Offline.', offlineMessage: 'No connection.', retryLabel: 'Again' })
})

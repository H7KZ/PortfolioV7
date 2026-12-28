import { expect, it } from 'vitest'
import { readWaiting } from '../../src/hooks/content/waiting'

const NOW = Date.parse('2026-12-27T12:00:00Z')
const WEEK_AGO = '2026-12-20T12:00:00.000Z'
const title = { name: 'title', type: 'text', label: 'Title', localized: true }
const drafts = { drafts: { autosave: true } }

interface Query {
	collection: string
	draft?: boolean
	where?: { and: [{ createdAt: { greater_than: string } }, { possibleSpam: { equals?: true; not_equals?: true } }] }
}

/** What visitors see and, when it differs, the newest version. */
interface Entry {
	online: object
	newest?: object
}

interface Entries {
	entries?: Record<string, Entry[]>
	home?: Entry
	messages?: number
	spam?: number
}

const published = (title: object) => ({ _status: 'published', title })
const written = { en: 'Title', cs: 'Název' }

function cms({ entries = {}, home = { online: published(written) }, messages = 0, spam = 0 }: Entries = {}) {
	const pick = ({ online, newest = online }: Entry, draft?: boolean) => (draft ? newest : online)
	const collections = ['projects', 'posts', 'pages', 'services'].map(slug => ({ slug, versions: drafts, labels: { plural: `The ${slug}` } }))
	const queries: Query[] = []
	const payload = {
		config: {
			collections: [...collections, { slug: 'contact-submissions', labels: { plural: 'Messages' } }],
			globals: [
				{ slug: 'home', label: 'Home page', versions: drafts },
				{ slug: 'site', label: 'Site settings', versions: { max: 25 } }
			]
		},
		collections: Object.fromEntries(collections.map(({ slug }) => [slug, { config: { fields: [title] } }])),
		count: async (query: Query) => (queries.push(query), { totalDocs: query.where?.and[1].possibleSpam.equals ? spam : messages }),
		find: async ({ collection, draft }: Query) => ({ docs: (entries[collection] ?? []).map((entry, index) => ({ id: index + 1, ...pick(entry, draft) })) }),
		findGlobal: async ({ draft }: { draft: boolean }) => pick(home, draft)
	}
	return { read: () => readWaiting(payload as never, { id: 1 } as never, NOW), queries }
}

const query = (path: string) => Object.fromEntries(new URL(path, 'http://admin').searchParams)

it('counts the messages of the last seven days and links to exactly those', async () => {
	const { read, queries } = cms({ messages: 3 })
	const { messages } = await read()
	expect(messages.map(({ count }) => count)).toEqual([3])
	const inbox = { collection: 'contact-submissions', overrideAccess: false }
	expect(queries).toMatchObject([
		{ ...inbox, where: { and: [{ createdAt: { greater_than: WEEK_AGO } }, { possibleSpam: { not_equals: true } }] } },
		{ ...inbox, where: { and: [{ createdAt: { greater_than: WEEK_AGO } }, { possibleSpam: { equals: true } }] } }
	])
	expect(messages[0]!.path).toMatch(/^\/collections\/contact-submissions\?/)
	expect(query(messages[0]!.path)).toEqual({
		'where[or][0][and][0][createdAt][greater_than]': WEEK_AGO,
		'where[or][0][and][1][possibleSpam][not_equals]': 'true'
	})
})

it('counts possible spam apart and only when there is some', async () => {
	const { messages } = await cms({ messages: 3, spam: 40 }).read()
	expect(messages.map(({ label, count }) => [label, count])).toEqual([
		['New messages in the last 7 days', 3],
		['Possible spam in the last 7 days', 40]
	])
	expect(query(messages[1]!.path)).toMatchObject({ 'where[or][0][and][1][possibleSpam][equals]': 'true' })
})

it('lists where drafts wait, also a page of its own, and nothing else', async () => {
	const changed = { online: published(written), newest: { _status: 'draft', title: { ...written, cs: 'Jiný' } } }
	const { drafts: waiting } = await cms({ entries: { posts: [{ online: { _status: 'draft', title: written } }, changed] }, home: changed }).read()
	expect(waiting.map(({ label, count }) => [label, count])).toEqual([
		['The posts', 2],
		['Home page', 1]
	])
	expect(query(waiting[0]!.path)).toEqual({ 'where[or][0][and][0][id][in][0]': '1', 'where[or][0][and][0][id][in][1]': '2' })
	expect(waiting[1]!.path).toBe('/globals/home')
})

it('does not count an entry only because one language was published on its own', async () => {
	const entry = { online: published(written), newest: { _status: 'draft', title: written } }
	expect((await cms({ entries: { posts: [entry] }, home: entry }).read()).drafts).toEqual([])
})

it('links to the entries without Czech and opens them in Czech', async () => {
	const entries = { projects: [{ en: 'A' }, written, { en: 'C' }].map(title => ({ online: published(title) })) }
	const { czech } = await cms({ entries }).read()
	expect(czech.map(({ label, count }) => [label, count])).toEqual([['The projects', 2]])
	expect(query(czech[0]!.path)).toEqual({ 'where[or][0][and][0][id][in][0]': '1', 'where[or][0][and][0][id][in][1]': '3', locale: 'cs' })
})

it('says nothing waits when everything is done', async () => {
	expect(await cms().read()).toMatchObject({ messages: [{ count: 0 }], drafts: [], czech: [] })
})

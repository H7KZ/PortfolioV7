import { describe, expect, it } from 'vitest'
import { czechEndpoint, readCzech } from '../../src/hooks/content/translations'

const title = { name: 'title', type: 'text', label: 'Title', localized: true }

interface Query {
	draft: boolean
	trash: boolean
}

function cms(newest: object, online: object) {
	const queries: Query[] = []
	const payload = {
		collections: { posts: { config: { fields: [title] } } },
		find: async (query: Query) => (queries.push(query), { docs: [query.draft ? { id: 1, ...newest } : { id: 1, ...online }] })
	}
	return { payload: payload as never, queries }
}
const both = { en: 'Title', cs: 'Název' }
const read = async (newest: object, online: object) => (await readCzech(cms(newest, online).payload, 'posts')).get(1)

describe('the Czech of an entry', () => {
	it('is read from the newest version, not from what is published', async () => {
		expect(await read({ title: { en: 'Title' } }, { _status: 'published', title: both })).toEqual({ missing: ['Title'], isWaiting: false })
	})

	it('waits when it is written and only English was published', async () => {
		expect(await read({ title: both }, { _status: 'published', title: { en: 'Title' } })).toEqual({ missing: [], isWaiting: true })
		expect(await read({ title: both }, { _status: 'published', title: both })).toEqual({ missing: [], isWaiting: false })
	})

	it('does not wait on its own while the whole entry is a draft', async () => {
		expect(await read({ title: both }, { _status: 'draft', title: { en: 'Title' } })).toEqual({ missing: [], isWaiting: false })
	})

	it('is also told for an entry in the bin, but only when that one is asked for', async () => {
		const { payload, queries } = cms({ title: both }, { title: both })
		await readCzech(payload, 'posts')
		await readCzech(payload, 'posts', 1)
		expect(queries.map(({ trash }) => trash)).toEqual([false, false, true, true])
	})

	it.each(['reader', 'contact', undefined])('is not told to the role %s', async role => {
		const req = { user: role && { role }, routeParams: { collection: 'posts', id: '1' }, ...cms({}, {}) }
		expect((await czechEndpoint.handler(req as never)).status).toBe(403)
	})
})

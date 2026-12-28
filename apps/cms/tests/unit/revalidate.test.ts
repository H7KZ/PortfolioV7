import { beforeEach, expect, it, vi } from 'vitest'

vi.mock('../../src/config', () => ({
	config: { revalidateSecret: 'secret', revalidateUrls: ['http://127.0.0.1:1/_internal/revalidate', 'http://127.0.0.2:1/_internal/revalidate'] }
}))

const { config } = await import('../../src/config')
const { revalidateCollectionAfterChange, revalidateCollectionAfterDelete, revalidateGlobalAfterChange } = await import('../../src/hooks/revalidate')

const calls = vi.fn()

/** Runs a hook the way Payload does. */
async function save(hook: unknown, doc: object, query: object = {}): Promise<unknown> {
	return (hook as (args: object) => unknown)({ doc, collection: { slug: 'posts' }, global: { slug: 'home' }, req: { query } })
}

beforeEach(() => {
	calls.mockClear()
	vi.stubGlobal('fetch', (url: string) => {
		calls(url)
		return new Promise(() => {})
	})
	return () => vi.unstubAllGlobals()
})

it.each([
	['change of a document', revalidateCollectionAfterChange],
	['deletion', revalidateCollectionAfterDelete],
	['change of a global', revalidateGlobalAfterChange]
])('a %s tells every web and waits for none of them', async (_name, hook) => {
	const doc = { id: 1, _status: 'published' }
	const answer = await Promise.race([save(hook, doc), new Promise(resolve => setTimeout(resolve, 1000, 'waited'))])
	expect(answer).toBe(doc)
	await vi.waitFor(() => expect(calls).toHaveBeenCalledTimes(2))
})

it.each([
	['a draft that is saved by hand', { _status: 'draft' }, { draft: 'true' }],
	['unpublishing', { _status: 'draft' }, {}],
	['moving to the bin', { _status: 'published', deletedAt: '2026-01-01T00:00:00.000Z' }, {}],
	['restoring from the bin', { _status: 'published', deletedAt: null }, {}],
	['a redirect, which has no status', {}, {}],
	['publishing under the autosave flag', { _status: 'published' }, { autosave: 'true' }]
])('%s tells the web', async (_name, doc, query) => {
	await save(revalidateCollectionAfterChange, doc, query)
	await vi.waitFor(() => expect(calls).toHaveBeenCalledTimes(2))
})

it('a draft that saves itself tells nobody', async () => {
	await save(revalidateCollectionAfterChange, { _status: 'draft' }, { autosave: 'true', draft: 'true' })
	await save(revalidateGlobalAfterChange, { _status: 'draft' }, { autosave: 'true', draft: 'true' })
	// What the hooks really get: Payload turns the text of the address into a boolean first.
	await save(revalidateCollectionAfterChange, { _status: 'draft' }, { autosave: true, draft: true })
	await new Promise(resolve => setTimeout(resolve, 50))
	expect(calls).not.toHaveBeenCalled()
})

it('an address that is no address fails neither the save nor the process', async () => {
	vi.spyOn(console, 'warn').mockImplementation(() => {})
	const unhandled = vi.fn()
	process.on('unhandledRejection', unhandled)
	const urls = config.revalidateUrls
	config.revalidateUrls = ['portfolio-web/_internal/revalidate']
	vi.stubGlobal('fetch', async (url: string) => new URL(url))
	expect(await save(revalidateGlobalAfterChange, { id: 1 })).toEqual({ id: 1 })
	await new Promise(resolve => setTimeout(resolve, 50))
	expect(unhandled).not.toHaveBeenCalled()
	config.revalidateUrls = urls
	process.off('unhandledRejection', unhandled)
})

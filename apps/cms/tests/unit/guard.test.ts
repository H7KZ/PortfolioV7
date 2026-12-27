import { describe, expect, it } from 'vitest'
import { importProblem, LOCAL_MARK, ownerKeeps, seedWrites } from '../../scripts/guard'

const local = { name: 'portfolio', mark: LOCAL_MARK }
const other = { name: 'cms', mark: null }

describe('the seed', () => {
	it('writes only when the environment says so', () => {
		expect(seedWrites({}, local)).toBe(false)
		expect(seedWrites({ SEED_V7_WRITE: 'true' }, local)).toBe(false)
		expect(seedWrites({ SEED_V7_WRITE: '1' }, local)).toBe(true)
		expect(seedWrites({ SEED_V7_ALLOW_REMOTE: '1' }, other)).toBe(false)
		expect(seedWrites({ SEED_V7_ALLOW_REMOTE: '1', SEED_V7_WRITE: '1' }, other)).toBe(true)
	})

	it('refuses a database setup:local did not make, whatever its address', () => {
		for (const env of [{}, { SEED_V7_WRITE: '1' }]) expect(() => seedWrites(env, other)).toThrow(/cms was not made by setup:local/)
	})

	it('leaves alone what the owner unpublished, deleted or is still writing', () => {
		expect(ownerKeeps({ _status: 'draft' }, { _status: 'draft' })).toBe('is not published')
		expect(ownerKeeps({ _status: 'published', title: { en: 'A' } }, { _status: 'draft', title: { en: 'B' } })).toMatch(/has a draft/)
		expect(ownerKeeps({ _status: 'published', deletedAt: '2026-12-27' }, {})).toBe('is in the bin')
		expect(ownerKeeps({ _status: 'published' }, { _status: 'published' })).toBeNull()
		expect(ownerKeeps({}, {})).toBeNull()
	})
})

describe('a document of which one language was published', () => {
	const live = { _status: 'published', updatedAt: '1', title: { en: 'A' }, rows: [{ id: 'x', text: { en: 'One', cs: 'Jedna' } }] }
	// Payload keeps a copy marked as a draft each time, also when nothing in it waits.
	const copy = { ...live, _status: 'draft', updatedAt: '2', title: { en: 'A', cs: null } }

	it('has no draft when the copy says the same', () => expect(ownerKeeps(live, copy)).toBeNull())
	it('has one when the other language waits in it', () => {
		expect(ownerKeeps(live, { ...copy, title: { en: 'A', cs: 'Rozepsané' } })).toMatch(/has a draft/)
		expect(ownerKeeps(live, { ...copy, rows: [{ id: 'x', text: { en: 'One', cs: 'Dvě' } }] })).toMatch(/has a draft/)
		expect(ownerKeeps(live, { ...copy, rows: [] })).toMatch(/has a draft/)
	})
})

describe('the V6 import', () => {
	it('runs only on a database without content', () => {
		expect(importProblem({ posts: 0, media: 0 })).toBeNull()
		expect(importProblem({ posts: 2, media: 0, services: 1 })).toMatch(/already has content \(posts: 2, services: 1\)/)
	})
})

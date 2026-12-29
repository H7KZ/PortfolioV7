import fs from 'node:fs/promises'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { importProblem, LOCAL_MARK, ownerKeeps, seedCreates, seedWrites } from '../../scripts/guard'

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

	it('has no draft when the copy says the same', () => {
		expect(ownerKeeps(live, copy)).toBeNull()
		expect(ownerKeeps(live, { ...copy, title: { en: 'A', cs: '' }, rows: [{ id: 'new', text: { en: 'One', cs: 'Jedna' } }] })).toBeNull()
	})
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

describe('a document that is missing', () => {
	it('is created on a local database, and elsewhere only when somebody asks for it', () => {
		expect(seedCreates({}, { mark: LOCAL_MARK })).toBe(true)
		expect(seedCreates({}, { mark: null })).toBe(false)
		expect(seedCreates({ SEED_V7_ALLOW_REMOTE: '1', SEED_V7_WRITE: '1' }, { mark: null })).toBe(false)
		expect(seedCreates({ SEED_V7_CREATE: 'true' }, { mark: null })).toBe(false)
		expect(seedCreates({ SEED_V7_CREATE: '1' }, { mark: null })).toBe(true)
	})
})

it('no script starts the jobs or the writes of a start next to the running CMS', async () => {
	const directory = path.resolve(import.meta.dirname, '../../scripts')
	const scripts = await Promise.all(
		(await fs.readdir(directory))
			.filter(name => name.endsWith('.ts'))
			.map(async name => [name, await fs.readFile(path.join(directory, name), 'utf8')] as const)
	)
	const starting = scripts.filter(([, code]) => code.includes('await getPayload('))
	expect(starting.map(([name]) => name).sort()).toEqual(['migrate-v6.ts', 'seed-v7.ts', 'set-password.ts', 'setup-local.ts'])
	for (const [name, code] of starting) expect(code.split('await getPayload(')[0], name).toContain("process.env.PAYLOAD_DISABLE_JOBS = '1'")
})

import { isDeepStrictEqual } from 'node:util'
import type { Payload } from 'payload'

/** Comment that `setup-local` leaves on a database it created. Production is reached through a tunnel on 127.0.0.1 too, so an address or a port proves nothing. */
export const LOCAL_MARK = 'portfolio local setup'

/**
 * Who a script is when it writes a global. Payload does not tell the check of a file field that a script may do everything, and without a
 * user that check finds no file.
 */
export const SCRIPT_USER = { collection: 'users', role: 'admin' } as never

interface Database {
	name: string
	mark: string | null
	tables: number
}

export type Pool = { query(sql: string, values?: unknown[]): Promise<{ rows: Record<string, unknown>[] }> }

export function poolOf(payload: Payload): Pool {
	return (payload.db as unknown as { pool: Pool }).pool
}

export async function readDatabase(payload: Payload): Promise<Database> {
	const { rows } = await poolOf(payload).query(
		`select shobj_description(oid, 'pg_database') as mark, current_database() as name,
		 (select count(*)::int from information_schema.tables where table_schema = 'public') as tables
		 from pg_database where datname = current_database()`
	)
	return rows[0] as unknown as Database
}

/** Whether the seed writes. Writing has to be asked for in the environment, because `payload run` drops flags it does not know. */
export function seedWrites(env: Record<string, string | undefined>, { name, mark }: Pick<Database, 'name' | 'mark'>): boolean {
	if (mark !== LOCAL_MARK && env.SEED_V7_ALLOW_REMOTE !== '1') {
		throw new Error(`${name} was not made by setup:local. Set SEED_V7_ALLOW_REMOTE=1 to use it on purpose.`)
	}
	return env.SEED_V7_WRITE === '1'
}

/**
 * Whether the seed creates a document that is missing. Outside a local database it may be missing because the owner deleted it for good, so
 * somebody has to ask for it, as for the first run.
 */
export function seedCreates(env: Record<string, string | undefined>, { mark }: Pick<Database, 'mark'>): boolean {
	return mark === LOCAL_MARK || env.SEED_V7_CREATE === '1'
}

type Json = Record<string, unknown>

/** The content without its state, and without the empty values that only one of two equal documents may spell out. */
function contentOf(value: unknown): unknown {
	if (Array.isArray(value)) return value.map(contentOf)
	if (typeof value !== 'object' || value === null) return value
	const filled = Object.entries(value)
		.filter(([key]) => !['_status', 'createdAt', 'updatedAt'].includes(key))
		.map(([key, nested]) => [key, contentOf(nested)] as const)
		.filter(([, nested]) => nested !== null && nested !== undefined)
	return Object.fromEntries(filled)
}

/**
 * Why the owner's version of a document has to stay as it is, or null when the seed may write it. Both need every language: when one language is
 * published, Payload keeps a copy marked as a draft, and only a difference shows that the other language waits in it.
 */
export function ownerKeeps(visible: Json, newest: Json): string | null {
	if (visible.deletedAt) return 'is in the bin'
	if (visible._status && visible._status !== 'published') return 'is not published'
	if (newest._status && newest._status !== 'published' && !isDeepStrictEqual(contentOf(visible), contentOf(newest)))
		return 'has a draft that is not published'
	return null
}

/** The collections a V6 import would mix with or replace. */
export function importProblem(counts: Record<string, number>): string | null {
	const found = Object.entries(counts).filter(([, count]) => count > 0)
	if (found.length === 0) return null
	return `The database already has content (${found.map(([name, count]) => `${name}: ${count}`).join(', ')}). The V6 import only fills an empty one.`
}

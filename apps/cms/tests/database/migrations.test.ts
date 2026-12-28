import { sql } from '@payloadcms/db-postgres'
import { drizzle } from '@payloadcms/db-postgres/drizzle/node-postgres'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { migrations } from '../../src/migrations'

/** Migrations on a database that already holds rows. Uses only the database `portfolio_migration_test` of TEST_DATABASE_SERVER. */
const NAME = 'portfolio_migration_test'
const connect = (database: string) => drizzle(new URL(`/${database}`, process.env.TEST_DATABASE_SERVER).href)

let server: ReturnType<typeof connect>
let db: ReturnType<typeof connect>

beforeAll(async () => {
	server = connect('postgres')
	await server.execute(sql.raw(`DROP DATABASE IF EXISTS ${NAME}`))
	await server.execute(sql.raw(`CREATE DATABASE ${NAME}`))
	db = connect(NAME)
})
afterAll(async () => {
	await db?.$client.end()
	await server.execute(sql.raw(`DROP DATABASE IF EXISTS ${NAME}`))
	await server.$client.end()
})

const rows = async (query: string) => (await db.execute(sql.raw(query))).rows

it('contact_delivery keeps old messages and jobs in both directions, and announces no old message', async () => {
	const index = migrations.findIndex(({ name }) => name.endsWith('_contact_delivery'))
	const step = migrations[index]!
	const run = (migrate: typeof step.up | typeof step.down) => db.transaction(tx => migrate({ db: tx } as never))
	for (const { up } of migrations.slice(0, index)) await run(up)

	await db.execute(sql`
		INSERT INTO contact_submissions (full_name, email, message, budget_range, locale, created_at, updated_at) VALUES
			('Jana', 'jana@example.com', 'The first message.', 'small', 'cs', '2026-01-02T03:04:05Z', '2026-01-02T03:04:05Z'),
			('Petr', 'petr@example.com', 'The second message.', NULL, 'en', '2026-05-06T07:08:09Z', '2026-06-01T00:00:00Z');
		INSERT INTO payload_jobs (task_slug, queue) VALUES ('purgeContactSubmissions', 'nightly');
	`)
	const messages = () => rows('SELECT id, full_name, email, message, budget_range, locale, created_at, updated_at FROM contact_submissions ORDER BY id')
	const jobs = () => rows('SELECT task_slug, queue FROM payload_jobs ORDER BY id')
	const [oldMessages, oldJobs] = [await messages(), await jobs()]
	expect(oldMessages).toHaveLength(2)

	await run(step.up)
	expect(await messages()).toEqual(oldMessages)
	expect(await rows('SELECT possible_spam, submission_id, notified_at = created_at AS announced FROM contact_submissions')).toEqual(
		oldMessages.map(() => ({ possible_spam: false, submission_id: null, announced: true }))
	)

	await db.execute(sql`
		INSERT INTO payload_jobs (task_slug, queue) VALUES ('notifyContact', 'contact');
		INSERT INTO payload_jobs_log (_order, _parent_id, id, executed_at, completed_at, task_slug, task_i_d, state)
			SELECT 1, id, 'log', now(), now(), 'notifyContact', '1', 'succeeded' FROM payload_jobs WHERE task_slug = 'notifyContact';
	`)
	await run(step.down)
	expect(await messages()).toEqual(oldMessages)
	expect(await jobs()).toEqual(oldJobs)
	expect(await rows('SELECT id FROM payload_jobs_log')).toEqual([])

	await run(step.up)
	expect(await messages()).toEqual(oldMessages)
	// Every migration runs for real, which takes longer than the usual five seconds on a busy machine.
}, 60_000)

import { handleEndpoints, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { logLine } from '../unit/log-line'

/**
 * The real collection, migrations and job runner on a real Postgres:
 *
 *   TEST_DATABASE_SERVER=postgres://user:password@127.0.0.1:5432 pnpm test:unit
 *
 * This file uses only the database `portfolio_unit_test` there and empties it first.
 */
const WEBHOOK = 'https://discord.test/hook'
const PING = 'https://ping.test/check'
const HEALTH = 'http://127.0.0.1:1/_internal/health'
const KEYS = { reader: 'reader-key-of-the-test', contact: 'contact-key-of-the-test' }

let payload: Payload
let modules: { config: typeof import('../../src/config').config; setApiKeys: typeof import('../../src/startup').setApiKeys }
let discordStatus = 204
let calls: string[] = []

beforeAll(async () => {
	process.env.DATABASE_URI = new URL('/portfolio_unit_test', process.env.TEST_DATABASE_SERVER).href
	process.env.PAYLOAD_DISABLE_JOBS = '1'
	process.env.PAYLOAD_DROP_DATABASE = 'true'
	const [{ getPayload }, { default: payloadConfig }, { config }, { setApiKeys }, { migrations }] = await Promise.all([
		import('payload'),
		import('../../src/payload.config'),
		import('../../src/config'),
		import('../../src/startup'),
		import('../../src/migrations')
	])
	modules = { config, setApiKeys }
	payload = await getPayload({ config: payloadConfig })
	await payload.db.migrate({ migrations: migrations as never })
	for (const role of ['reader', 'contact'] as const)
		await payload.create({ collection: 'users', data: { email: `${role}@test.internal`, password: crypto.randomUUID(), role } })
	Object.assign(config, {
		readApiKey: KEYS.reader,
		contactApiKey: KEYS.contact,
		discordWebhookUrl: WEBHOOK,
		contactPingUrl: PING,
		revalidateUrls: ['http://127.0.0.1:1/_internal/revalidate']
	})
	await setApiKeys(payload)
}, 120_000)
afterAll(() => payload?.destroy())

beforeEach(async () => {
	await payload.delete({ collection: 'contact-submissions', where: {} })
	calls = []
	discordStatus = 204
	vi.stubGlobal('fetch', async (url: string) => {
		calls.push(url)
		if (url === HEALTH) return Response.json({ ok: true, media: true, missing: [], ageSeconds: 60 })
		return url === WEBHOOK ? new Response(null, { status: discordStatus }) : new Response('OK')
	})
})

const message = { fullName: 'Jana', email: 'jana@example.com', message: 'I need a website for my shop.' }
async function request(path: string, body?: object, key = KEYS.contact) {
	const response = await handleEndpoints({
		config: payload.config,
		request: new Request(`http://localhost:43000/api${path}`, {
			method: body ? 'POST' : 'GET',
			headers: { 'content-type': 'application/json', authorization: `users API-Key ${key}` },
			body: body && JSON.stringify(body)
		})
	})
	return { status: response.status, body: await response.json() }
}
const rows = async () => (await payload.find({ collection: 'contact-submissions', sort: 'createdAt', pagination: false })).docs
async function minute() {
	await payload.jobs.handleSchedules({ queue: 'contact' })
	await payload.jobs.run({ queue: 'contact', limit: 1, silent: true })
}

async function storeAged(fullName: string, age: { months: number; days: number }) {
	const createdAt = new Date()
	createdAt.setMonth(createdAt.getMonth() - age.months)
	createdAt.setDate(createdAt.getDate() - age.days)
	const { id } = await payload.create({ collection: 'contact-submissions', data: { ...message, fullName } })
	const data = { createdAt: createdAt.toISOString(), notifiedAt: createdAt.toISOString() }
	await payload.db.updateOne({ collection: 'contact-submissions', id, data, returning: false })
}

it('stores one of two equal messages sent at once and names submissionId for the other', async () => {
	const answers = await Promise.all([1, 2].map(() => request('/contact-submissions', { ...message, submissionId: 'one' })))
	expect(answers.map(answer => answer.status).sort()).toEqual([201, 400])
	expect(answers.find(answer => answer.status === 400)!.body.errors[0].data.errors).toMatchObject([{ path: 'submissionId' }])
	expect(await rows()).toHaveLength(1)

	expect((await request('/contact-submissions', { ...message, submissionId: 'two' })).status).toBe(201)
	expect((await request('/contact-submissions', message)).status).toBe(201)
	expect((await request('/contact-submissions', message)).status).toBe(201)
	expect(await rows()).toHaveLength(4)
})

it('announces a message in the minute it is due, and again and again until Discord takes it', async () => {
	await request('/contact-submissions', { ...message, submissionId: 'one', notifiedAt: new Date().toISOString() })
	expect((await rows())[0]!.notifiedAt).toBeNull()
	discordStatus = 500
	await minute()
	await minute()
	expect(calls).toEqual([WEBHOOK, HEALTH, PING, WEBHOOK, HEALTH, PING])
	expect((await rows())[0]!.notifiedAt).toBeNull()

	discordStatus = 204
	await minute()
	const [row] = await rows()
	expect(row).toMatchObject({ ...message, submissionId: 'one', notifiedAt: expect.any(String) })
	calls = []
	await minute()
	expect(calls).toEqual([HEALTH, PING])
})

it('goes on after a job that was cut off', async () => {
	await payload.jobs.queue({ task: 'notifyContact', queue: 'contact', input: {}, meta: { scheduled: true } })
	await payload.db.updateMany({ collection: 'payload-jobs', where: { queue: { equals: 'contact' } }, data: { processing: true }, returning: false })
	await request('/contact-submissions', message)
	await minute()
	expect((await rows())[0]!.notifiedAt).toEqual(expect.any(String))
	expect((await payload.count({ collection: 'payload-jobs' })).totalDocs).toBe(0)
})

it('after a start with a new key takes only that one, from whichever account the old one was', async () => {
	const second = await payload.create({
		collection: 'users',
		data: { email: 'second@test.internal', password: crypto.randomUUID(), role: 'contact', enableAPIKey: true, apiKey: 'key-of-a-second-account' }
	})
	const statuses = async () => {
		const keys = [KEYS.contact, 'key-of-a-second-account', 'the-next-contact-key', KEYS.reader]
		return Promise.all(keys.map(async key => (await request('/contact-submissions', message, key)).status))
	}
	expect(await statuses()).toEqual([201, 201, 403, 403])

	modules.config.contactApiKey = 'the-next-contact-key'
	await modules.setApiKeys(payload)
	expect(await statuses()).toEqual([403, 403, 201, 403])
	const update = vi.spyOn(payload, 'update')
	await modules.setApiKeys(payload)
	expect(update).not.toHaveBeenCalled()

	modules.config.contactApiKey = KEYS.contact
	await modules.setApiKeys(payload)
	await payload.delete({ collection: 'users', id: second.id })
	expect((await request('/contact-submissions', message)).status).toBe(201)
})

it('deletes messages after twelve months, also when the run before was cut off', async () => {
	const nightly = { queue: { equals: 'nightly' } }
	const jobs = async () => (await payload.db.find<{ waitUntil: string }>({ collection: 'payload-jobs', where: nightly })).docs
	await storeAged('Old', { months: 12, days: 1 })
	await storeAged('New', { months: 11, days: 25 })

	await payload.jobs.handleSchedules({ queue: 'nightly' })
	const [job] = await jobs()
	expect(new Date(job!.waitUntil).getHours()).toBe(3)
	expect(new Date(job!.waitUntil).getTime()).toBeGreaterThan(Date.now())

	await payload.db.updateMany({
		collection: 'payload-jobs',
		where: nightly,
		data: { processing: true, waitUntil: new Date(Date.now() - 60_000).toISOString() },
		returning: false
	})
	await payload.jobs.handleSchedules({ queue: 'nightly' })
	expect(await jobs()).toHaveLength(1)
	await payload.jobs.run({ queue: 'nightly', silent: true })
	expect((await rows()).map(row => row.fullName)).toEqual(['New'])
	expect(await jobs()).toEqual([])
})

it('stops reporting that all is well when a message is still there three days after it had to go', async () => {
	await storeAged('Two days', { months: 12, days: 2 })
	await minute()
	expect(calls).toEqual([HEALTH, PING])
	calls = []
	await storeAged('Four days', { months: 12, days: 4 })
	await minute()
	expect(calls).toEqual([])
})

it('logs a failed insert without what the visitor wrote', async () => {
	const data = { ...message, message: 'My phone number is 123.\0', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }
	const error = await payload.db.create({ collection: 'contact-submissions', data }).catch((reason: unknown) => reason)
	const lines = [error, { err: error }, { error }].map(logged => logLine(logger => logger.error(logged)))
	for (const line of lines) {
		expect(line).toContain('contact_submissions')
		expect(line).toContain('22021')
		expect(line).not.toMatch(/jana|website|phone|123\./i)
	}
})

it('lets only an admin start the job runner', async () => {
	expect((await request('/payload-jobs/run?queue=contact')).status).toBe(401)
	expect((await request('/payload-jobs/run?queue=contact', undefined, KEYS.reader)).status).toBe(401)
})

it('is healthy while the database answers', async () => expect(await request('/health')).toEqual({ status: 200, body: { ok: true } }))

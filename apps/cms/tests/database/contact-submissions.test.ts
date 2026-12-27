import { handleEndpoints, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'

/**
 * The real collection, migrations and job runner on a real Postgres:
 *
 *   TEST_DATABASE_SERVER=postgres://user:password@127.0.0.1:5432 pnpm test:unit
 *
 * Uses only the database `portfolio_unit_test` there and empties it first.
 */
const WEBHOOK = 'https://discord.test/hook'
const PING = 'https://ping.test/check'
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
	await payload.db.migrate({ migrations })
	for (const role of ['reader', 'contact'] as const)
		await payload.create({ collection: 'users', data: { email: `${role}@test.internal`, password: crypto.randomUUID(), role } })
	Object.assign(config, { readApiKey: KEYS.reader, contactApiKey: KEYS.contact, discordWebhookUrl: WEBHOOK, contactPingUrl: PING })
	await setApiKeys(payload)
}, 120_000)
afterAll(() => payload?.destroy())

beforeEach(async () => {
	await payload.delete({ collection: 'contact-submissions', where: {} })
	calls = []
	discordStatus = 204
	vi.stubGlobal('fetch', async (url: string) => {
		calls.push(url)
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

it('stores one of two equal messages sent at once and names submissionId for the other', async () => {
	const answers = await Promise.all([1, 2].map(() => request('/contact-submissions', { ...message, submissionId: 'one' })))
	expect(answers.map(answer => answer.status).toSorted()).toEqual([201, 400])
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
	expect(calls).toEqual([WEBHOOK, PING, WEBHOOK, PING])
	expect((await rows())[0]!.notifiedAt).toBeNull()

	discordStatus = 204
	await minute()
	const [row] = await rows()
	expect(row).toMatchObject({ ...message, submissionId: 'one', notifiedAt: expect.any(String) })
	calls = []
	await minute()
	expect(calls).toEqual([PING])
})

it('goes on after a job that was cut off', async () => {
	await payload.jobs.queue({ task: 'notifyContact', queue: 'contact', input: {}, meta: { scheduled: true } })
	await payload.db.updateMany({ collection: 'payload-jobs', where: { queue: { equals: 'contact' } }, data: { processing: true }, returning: false })
	await request('/contact-submissions', message)
	await minute()
	expect((await rows())[0]!.notifiedAt).toEqual(expect.any(String))
	expect((await payload.count({ collection: 'payload-jobs' })).totalDocs).toBe(0)
})

it('takes only the key of the environment after the next start', async () => {
	modules.config.contactApiKey = 'the-next-contact-key'
	await modules.setApiKeys(payload)
	expect((await request('/contact-submissions', message)).status).toBe(403)
	expect((await request('/contact-submissions', message, 'the-next-contact-key')).status).toBe(201)
	modules.config.contactApiKey = KEYS.contact
	await modules.setApiKeys(payload)
})

it('lets only an admin start the job runner', async () => {
	expect((await request('/payload-jobs/run?queue=contact')).status).toBe(401)
	expect((await request('/payload-jobs/run?queue=contact', undefined, KEYS.reader)).status).toBe(401)
})

it('is healthy while the database answers', async () => expect(await request('/health')).toEqual({ status: 200, body: { ok: true } }))

import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { config } from '../../src/config'
import { notifyContact } from '../../src/jobs/notify-contact'

interface Row {
	id: number
	createdAt: string
	possibleSpam?: boolean
	notifiedAt?: string
}

const WEBHOOK = 'https://discord.test/hook'
const PING = 'https://ping.test/check'
const NOW = new Date('2027-01-10T12:00:00Z')
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString()

let rows: Row[] = []
let discord: () => Promise<Response>
const calls: { url: string; body?: string }[] = []
const logger = { error: vi.fn(), warn: vi.fn(), info: vi.fn() }
const waiting = () => rows.filter(row => !row.notifiedAt)
/** Answers the three questions the job asks, with the filters it is expected to send. */
const payload = {
	logger,
	find: vi.fn(async ({ where, sort, limit }) => {
		expect(where).toEqual({ notifiedAt: { exists: false } })
		expect(sort).toBe('createdAt')
		return {
			docs: waiting()
				.toSorted((a, b) => a.createdAt.localeCompare(b.createdAt))
				.slice(0, limit)
		}
	}),
	count: vi.fn(async ({ where }) => ({ totalDocs: waiting().filter(row => row.createdAt < where.and[1].createdAt.less_than).length })),
	db: {
		updateOne: vi.fn(async ({ id, data }) => {
			Object.assign(
				rows.find(row => row.id === id)!,
				data
			)
		})
	}
}
const run = () => (notifyContact.handler as (args: object) => Promise<{ output: object }>)({ req: { payload } })
const posts = () => calls.filter(call => call.url === WEBHOOK)
const pings = () => calls.filter(call => call.url === PING)

beforeEach(() => {
	vi.useFakeTimers({ now: NOW })
	calls.length = 0
	Object.assign(config, { discordWebhookUrl: WEBHOOK, contactPingUrl: PING, cmsUrl: 'https://cms.test' })
	discord = async () => new Response(null, { status: 204 })
	vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
		calls.push({ url, body: init?.body as string | undefined })
		return url === WEBHOOK ? discord() : new Response('OK')
	})
	for (const mock of Object.values(logger)) mock.mockClear()
})
afterEach(() => {
	vi.useRealTimers()
	vi.unstubAllGlobals()
})

it('sends one notice per message, oldest first and ten at a time, and then reports that all is well', async () => {
	rows = Array.from({ length: 12 }, (_, index) => ({ id: index + 1, createdAt: ago(index) }))
	expect((await run()).output).toEqual({ sent: 10, late: 0 })
	expect(posts().map(call => JSON.parse(call.body!).content.split('/').at(-1))).toEqual(['12', '11', '10', '9', '8', '7', '6', '5', '4', '3'])
	expect((await run()).output).toEqual({ sent: 2, late: 0 })
	expect((await run()).output).toEqual({ sent: 0, late: 0 })
	expect(posts()).toHaveLength(12)
	expect(pings()).toHaveLength(3)
})

it('puts only the link and the mark for spam into the notice', async () => {
	rows = [
		{ id: 7, createdAt: ago(2) },
		{ id: 8, createdAt: ago(1), possibleSpam: true }
	]
	await run()
	const [plain, spam] = posts().map(call => JSON.parse(call.body!))
	expect(plain).toEqual({
		content: 'New message from the contact form: https://cms.test/admin/collections/contact-submissions/7',
		allowed_mentions: { parse: [] }
	})
	expect(spam.content).toContain('(possible spam)')
	expect(payload.find.mock.lastCall![0].select).toEqual({ possibleSpam: true })
})

it.each([
	['answers 500', async () => new Response('no', { status: 500 }), 'status_500'],
	['answers 429', async () => new Response('{}', { status: 429 }), 'status_429'],
	['cannot be reached', async () => Promise.reject(new Error('down')), 'unreachable']
])('keeps a message for the next minute when Discord %s', async (_name, answer, reason) => {
	rows = [
		{ id: 1, createdAt: ago(1) },
		{ id: 2, createdAt: ago(0) }
	]
	discord = answer
	expect((await run()).output).toEqual({ sent: 0, late: 0 })
	expect(posts()).toHaveLength(1)
	expect(logger.error).toHaveBeenCalledWith(`contact.notice_failed id=1 reason=${reason}`)
	expect(pings()).toHaveLength(1)

	discord = async () => new Response(null, { status: 204 })
	expect((await run()).output).toEqual({ sent: 2, late: 0 })
	expect(waiting()).toEqual([])
})

it('stops reporting that all is well once a message waits for more than fifteen minutes', async () => {
	rows = [{ id: 1, createdAt: ago(16) }]
	discord = async () => new Response('no', { status: 500 })
	expect((await run()).output).toEqual({ sent: 0, late: 1 })
	expect(pings()).toHaveLength(0)
})

it('without a webhook leaves every message waiting, says so and does not report that all is well', async () => {
	rows = [{ id: 1, createdAt: ago(1) }]
	config.discordWebhookUrl = ''
	expect((await run()).output).toEqual({ sent: 0, late: 0 })
	expect(logger.error).toHaveBeenCalledWith('contact.notice_failed id=1 reason=no_webhook')
	expect(calls).toEqual([])
	rows = []
	await run()
	expect(calls).toEqual([])
})

it('sends notices without a ping address, too', async () => {
	rows = [{ id: 1, createdAt: ago(1) }]
	config.contactPingUrl = ''
	expect((await run()).output).toEqual({ sent: 1, late: 0 })
})

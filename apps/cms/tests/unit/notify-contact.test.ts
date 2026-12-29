import http from 'node:http'
import type { AddressInfo } from 'node:net'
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
const HEALTH = 'http://127.0.0.1:1/_internal/health'
const NOW = new Date('2027-01-10T12:00:00Z')
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString()

let rows: Row[] = []
/** Messages that the purge should have deleted. */
let overdue = 0
let discord: () => Promise<Response>
let web: () => Promise<Response>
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
				.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
				.slice(0, limit)
		}
	}),
	count: vi.fn(async ({ where }) => ({
		totalDocs: where.and ? waiting().filter(row => row.createdAt < where.and[1].createdAt.less_than).length : overdue
	})),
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

/** Taken before a test stops the clock. */
const realTime = performance.now.bind(performance)

beforeEach(() => {
	vi.useFakeTimers({ now: NOW })
	calls.length = 0
	overdue = 0
	Object.assign(config, {
		discordWebhookUrl: WEBHOOK,
		contactPingUrl: PING,
		cmsUrl: 'https://cms.test',
		revalidateUrls: ['http://127.0.0.1:1/_internal/revalidate']
	})
	discord = async () => new Response(null, { status: 204 })
	web = async () => Response.json({ ok: true, media: true, missing: [], ageSeconds: 60 })
	vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
		calls.push({ url, body: init?.body as string | undefined })
		if (url === HEALTH) return web()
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

it('does not report that all is well when it cannot note that a notice was sent', async () => {
	rows = [{ id: 1, createdAt: ago(1) }]
	payload.db.updateOne.mockRejectedValueOnce(new Error('database lost'))
	await expect(run()).rejects.toThrow('database lost')
	expect(posts()).toHaveLength(1)
	expect(pings()).toEqual([])
	expect(waiting()).toHaveLength(1)
})

it('does not take a redirect of Discord for a delivery', async () => {
	vi.useRealTimers()
	vi.unstubAllGlobals()
	const asked: string[] = []
	const server = http.createServer((req, res) => {
		asked.push(req.url!)
		res.writeHead(req.url === '/hook' ? 302 : 200, req.url === '/hook' ? { location: '/elsewhere' } : {}).end()
	})
	await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
	config.discordWebhookUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/hook`
	config.contactPingUrl = ''
	rows = [{ id: 1, createdAt: new Date().toISOString() }]
	try {
		expect((await run()).output).toEqual({ sent: 0, late: 0 })
	} finally {
		server.close()
	}
	expect(asked).toEqual(['/hook'])
	expect(waiting()).toHaveLength(1)
})

it('stops reporting that all is well while messages stay past their time', async () => {
	rows = []
	overdue = 2
	expect((await run()).output).toEqual({ sent: 0, late: 0 })
	expect(payload.count.mock.lastCall![0].where).toEqual({ createdAt: { less_than: '2026-01-07T12:00:00.000Z' } })
	expect(logger.error.mock.calls).toEqual([['contact.retention_late waiting=2']])
	expect(calls).toEqual([])
})

it('sends every notice before it looks at the site, and reports that all is well only when the site is complete and fresh', async () => {
	rows = [
		{ id: 1, createdAt: ago(2) },
		{ id: 2, createdAt: ago(1) }
	]
	web = async () => Response.json({ ok: false, media: true, missing: ['/globals/home?locale=en'], ageSeconds: 60 }, { status: 503 })
	expect((await run()).output).toEqual({ sent: 2, late: 0 })
	expect(calls.map(call => call.url)).toEqual([WEBHOOK, WEBHOOK, HEALTH])
	expect(waiting()).toEqual([])
	expect(logger.error.mock.calls).toEqual([['site.not_well web=127.0.0.1:1 missing=1']])

	web = async () => Response.json({ ok: true, media: true, missing: [], ageSeconds: 60 })
	await run()
	expect(pings()).toHaveLength(1)
})

it('is done within seconds while a web hangs', async () => {
	rows = [{ id: 1, createdAt: ago(1) }]
	web = () => new Promise(() => {})
	const start = realTime()
	expect((await run()).output).toEqual({ sent: 1, late: 0 })
	expect(realTime() - start).toBeLessThan(4500)
	expect(pings()).toEqual([])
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

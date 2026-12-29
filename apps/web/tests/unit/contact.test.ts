import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { createApp, toNodeListener } from 'h3'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import * as store from '../../server/utils/contact-store'
import { runtimeConfig } from './setup'

vi.mock('../../server/utils/contact-store', { spy: true })

type Row = Record<string, unknown>

const select = { label: 'Choice', options: [{ key: 'web', label: 'Website' }] }
const form = {
	...Object.fromEntries(['budget', 'hosting', 'support', 'priority', 'technologies', 'assets', 'audiences', 'legals'].map(name => [name, select])),
	projectType: { ...select, label: 'Type' },
	features: { ...select, label: 'Features' },
	validation: { required: 'required', invalidEmail: 'email', invalidDate: 'date', invalidOption: 'option', tooLong: 'max {max}', tooShort: 'short' }
}
const values = { fullName: 'Jana Nová', email: 'jana@example.com', message: 'I need a website for my shop.' }
const ORIGIN = runtimeConfig.public.siteUrl

/** A CMS that stores rows, refuses a known submissionId like the unique column does, and first fails as often as `failures` says. */
let rows: Row[] = []
let failures: (number | 'drop' | 'store-and-drop')[] = []
const cms = http.createServer(async (req, res) => {
	let text = ''
	for await (const chunk of req) text += chunk
	const row = JSON.parse(text) as Row
	const failure = failures.shift()
	const known = rows.some(stored => stored.submissionId === row.submissionId)
	if (failure === 'store-and-drop' && !known) rows.push(row)
	if (typeof failure === 'string') return req.socket.destroy()
	const answer = (status: number, body: object) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body))
	if (failure === 400) return answer(400, { errors: [{ name: 'ValidationError', data: { errors: [{ path: 'email', message: values.email }] } }] })
	if (failure) return answer(failure, { errors: [{ message: 'Something went wrong.' }] })
	if (known) return answer(400, { errors: [{ name: 'ValidationError', data: { errors: [{ path: 'submissionId', message: 'Value must be unique' }] } }] })
	rows.push(row)
	answer(201, {})
})
let web: http.Server
let url = ''
let visitor = 0
let warn: ReturnType<typeof vi.spyOn>
const contact = vi.fn(async (_locale: string) => ({ form }))

const listen = (server: http.Server) =>
	new Promise<string>(resolve => server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}`)))

beforeAll(async () => {
	runtimeConfig.cmsInternalUrl = await listen(cms)
	const { default: handler } = await import('../../server/api/contact.post')
	web = http.createServer(toNodeListener(createApp().use(handler)))
	url = await listen(web)
})
afterAll(() => {
	web.close()
	cms.close()
})
beforeEach(() => {
	rows = []
	failures = []
	visitor++
	contact.mockReset()
	contact.mockImplementation(async () => ({ form }))
	vi.stubGlobal('content', () => ({ contact }))
	warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
})

async function send(body: BodyInit, headers: Record<string, string>) {
	const response = await fetch(url, { method: 'POST', redirect: 'manual', headers: { 'cf-connecting-ip': `203.0.113.${visitor}`, ...headers }, body })
	const text = await response.text()
	const json = response.headers.get('content-type')?.includes('json') ? (JSON.parse(text) as unknown) : undefined
	return { status: response.status, json, location: response.headers.get('location') }
}
const sendJson = (body: unknown, headers: Record<string, string> = {}) =>
	send(typeof body === 'string' ? body : JSON.stringify(body), { 'content-type': 'application/json', origin: ORIGIN, ...headers })
const sendForm = (fields: Record<string, string> | [string, string][], headers: Record<string, string> = { origin: ORIGIN }) =>
	send(new URLSearchParams(fields).toString(), { 'content-type': 'application/x-www-form-urlencoded', ...headers })
const logged = () => warn.mock.calls.map(call => String(call[0]))

it('stores a message once and says so', async () => {
	expect(await sendJson({ locale: 'cs', values })).toMatchObject({ status: 200, json: { ok: true } })
	expect(rows).toHaveLength(1)
	expect(rows[0]).toMatchObject({ ...values, locale: 'cs', possibleSpam: false })
	expect(rows[0]!.submissionId).toMatch(/^[0-9a-f]{64}$/)
	expect(logged()).toEqual([])
})

it('takes a form sent without JavaScript and sends the browser back to the page', async () => {
	const fields: [string, string][] = [
		...Object.entries(values),
		['locale', 'cs'],
		['features', 'web'],
		['features', 'gone'],
		['projectType', ''],
		['deadline', '2027-05-01']
	]
	expect(await sendForm(fields)).toMatchObject({ status: 303, location: '/cs/contact?sent=1' })
	expect(rows[0]).toMatchObject({ ...values, details: { Features: ['Website', 'gone'] }, deadline: '2027-05-01T00:00:00.000Z' })
	expect(await sendForm({ ...values, locale: 'en' }, { referer: `${ORIGIN}/contact` })).toMatchObject({ status: 303, location: '/contact?sent=1' })
	expect(rows).toHaveLength(2)
})

it('tells a form sent without JavaScript why it was refused', async () => {
	expect(await sendForm({ ...values, email: 'jana@' })).toMatchObject({ status: 303, location: '/contact?error=invalid&field=email#brief' })
	expect(await sendForm({ ...values, message: 'x'.repeat(5001), locale: 'cs' })).toMatchObject({
		status: 303,
		location: '/cs/contact?error=too_long&field=message#brief'
	})
	const huge = { ...values, message: 'x'.repeat(100_000) }
	expect(await sendForm(huge, { origin: ORIGIN, referer: `${ORIGIN}/cs/contact` })).toMatchObject({ status: 303, location: '/cs/contact?error=too_large' })
	expect(rows).toHaveLength(0)
})

it('takes a form only from the site itself', async () => {
	for (const headers of [
		{},
		{ origin: 'null' },
		{ origin: 'https://other.test' },
		{ referer: 'https://other.test/contact' },
		{ origin: 'https://other.test', referer: `${ORIGIN}/contact` }
	])
		expect(await sendForm(values, headers as Record<string, string>)).toMatchObject({ status: 303, location: '/contact?error=forbidden' })
	expect(await sendJson({ values }, { origin: 'https://other.test' })).toMatchObject({ status: 403, json: { ok: false, code: 'forbidden' } })
	expect(rows).toHaveLength(0)
})

it('answers every refusal with a code or the fields, and logs one line without personal data', async () => {
	expect(await sendJson({ values: { ...values, email: 'jana@', deadline: '20267-05-01' } })).toMatchObject({
		status: 400,
		json: { ok: false, errors: { email: 'email', deadline: 'date' } }
	})
	expect(await sendJson('{')).toMatchObject({ status: 400, json: { ok: false, errors: {} } })
	expect(await sendJson('null')).toMatchObject({ status: 400, json: { ok: false, errors: {} } })
	expect(await sendJson({ values: { ...values, message: 'x'.repeat(100_000) } })).toMatchObject({ status: 413, json: { ok: false, code: 'too_large' } })
	expect(await send('hello', { 'content-type': 'text/plain; a=application/json' })).toMatchObject({ status: 415, json: { ok: false, code: 'invalid' } })
	expect(logged()).toEqual([
		'contact.refused status=400 reason=invalid_fields fields=email,deadline',
		'contact.refused status=400 reason=unreadable_body',
		'contact.refused status=400 reason=unreadable_body',
		'contact.refused status=413 reason=body_too_large',
		'contact.refused status=415 reason=media_type'
	])
})

it('refuses a body that is too large, also one that does not say how large it is', async () => {
	const status = await new Promise<number | undefined>((resolve, reject) => {
		const headers = { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': `203.0.113.${visitor}` }
		const request = http.request(url, { method: 'POST', headers }, response => resolve(response.resume().statusCode))
		request.on('error', reject)
		// Two parts without a length in front go out in chunks.
		request.write(`{"values":{"fullName":"Jana","email":"jana@example.com","message":"${'x'.repeat(50_000)}`)
		request.end(`${'x'.repeat(50_000)}"}}`)
	})
	expect(status).toBe(413)
	expect(logged()).toEqual(['contact.refused status=413 reason=body_too_large'])
	expect(rows).toHaveLength(0)
})

it('serves the next request on the same connection after every kind of refusal', async () => {
	const agent = new http.Agent({ keepAlive: true, maxSockets: 1 })
	const json = { 'content-type': 'application/json', origin: ORIGIN }
	const ask = (headers: Record<string, string | number>, ...parts: string[]) =>
		new Promise<string>((resolve, reject) => {
			const request = http.request(url, { method: 'POST', agent, timeout: 1000, headers: { 'cf-connecting-ip': `203.0.113.${visitor}`, ...headers } })
			request.on('response', response => response.resume().on('end', () => resolve(`${response.statusCode} on port ${request.socket?.localPort}`)))
			request.on('timeout', () => request.destroy(new Error('no answer')))
			request.on('error', reject)
			for (const part of parts) request.write(part)
			request.end()
		})
	const large = Array<string>(16).fill('x'.repeat(65_536))
	const first = await ask(json, ...large)
	const port = first.split(' ').at(-1)
	expect(first).toBe(`413 on port ${port}`)
	expect(await ask({ ...json, 'content-length': 16 * 65_536 }, ...large)).toBe(`413 on port ${port}`)
	expect(await ask({ ...json, 'content-type': 'text/plain' }, ...large)).toBe(`415 on port ${port}`)
	expect(await ask({ ...json, origin: 'https://other.test' }, ...large)).toBe(`403 on port ${port}`)
	expect(await ask(json, JSON.stringify({ values }))).toBe(`200 on port ${port}`)
	expect(rows).toHaveLength(1)
	agent.destroy()
})

it('stores a message with a filled honeypot and marks it', async () => {
	expect(await sendJson({ values, website: 'https://spam.test' })).toMatchObject({ status: 200 })
	expect(await sendForm({ ...values, website: 'x' })).toMatchObject({ location: '/contact?sent=1' })
	expect(rows.map(row => row.possibleSpam)).toEqual([true, true])
})

it('answers success when the same message is already stored', async () => {
	const submissionId = crypto.randomUUID()
	for (let i = 0; i < 8; i++) expect(await sendJson({ values, submissionId })).toMatchObject({ status: 200, json: { ok: true } })
	expect(rows).toHaveLength(1)
	expect(await sendForm({ ...values, submissionId: submissionId.toUpperCase() })).toMatchObject({ location: '/contact?sent=1' })
	expect(rows).toHaveLength(1)
})

it('counts only the same id with the same content as a repeat', async () => {
	const submissionId = crypto.randomUUID()
	const twice = await Promise.all([sendJson({ values, submissionId }), sendJson({ values, submissionId })])
	expect(twice.map(answer => answer.status)).toEqual([200, 200])
	expect(rows).toHaveLength(1)
	const padded = { ...values, fullName: ` ${values.fullName} `, company: '', submissionId }
	expect(await sendForm(padded)).toMatchObject({ location: '/contact?sent=1' })
	expect(rows).toHaveLength(1)

	expect((await sendJson({ values: { ...values, message: 'Another message, sent after going back.' }, submissionId })).status).toBe(200)
	expect(rows).toHaveLength(2)
	expect((await sendJson({ values: { ...values, fullName: 'Petr', email: 'petr@example.com' }, submissionId })).status).toBe(200)
	expect(rows.map(row => row.email)).toEqual([values.email, values.email, 'petr@example.com'])
})

it.each([[['drop', 503]], [['store-and-drop', 500]], [[403]]] as (typeof failures)[][])(
	'tries again with the same id after %j and stores one row',
	async list => {
		failures = [...list]
		expect(await sendJson({ values })).toMatchObject({ status: 200, json: { ok: true } })
		expect(failures).toEqual([])
		expect(rows).toHaveLength(1)
	}
)

it('waits for the words of the form when the CMS is just coming back', async () => {
	contact.mockRejectedValueOnce(new Error('cms unreachable'))
	expect(await sendJson({ values })).toMatchObject({ status: 200 })
	expect(rows).toHaveLength(1)
})

it('leaves time for a second attempt when the words of the form came at the last moment', async () => {
	const now = Date.now
	contact.mockImplementationOnce(async () => {
		vi.spyOn(Date, 'now').mockImplementation(() => now() + 14_900)
		return { form }
	})
	failures = ['drop']
	expect(await sendJson({ values })).toMatchObject({ status: 200, json: { ok: true } })
	expect(rows).toHaveLength(1)
})

it('does not repeat a message the CMS refuses, and logs only the field', async () => {
	failures = [400, 400]
	expect(await sendJson({ values })).toMatchObject({ status: 503, json: { ok: false, code: 'unavailable' } })
	expect(failures).toHaveLength(1)
	expect(logged()).toEqual(['contact.refused status=503 reason=cms_refused fields=email'])
})

it('stores five messages of one visitor in ten minutes; mistakes and failures do not count', async () => {
	for (let i = 0; i < 6; i++) expect((await sendJson({ values: { ...values, email: '' } })).status).toBe(400)
	failures = [400]
	expect((await sendJson({ values })).status).toBe(503)
	for (let i = 0; i < 5; i++) expect((await sendJson({ values })).status).toBe(200)
	expect(await sendJson({ values })).toMatchObject({ status: 429, json: { ok: false, code: 'rate_limited' } })
	expect(await sendForm(values)).toMatchObject({ status: 303, location: '/contact?error=rate_limited' })
	expect(rows).toHaveLength(5)
	expect(logged().at(-1)).toBe('contact.refused status=429 reason=too_many_messages')
})

it('counts a message whose fate is unknown, because it may be stored', async () => {
	for (let i = 0; i < 5; i++) {
		vi.mocked(store.storeSubmission).mockResolvedValueOnce({ outcome: 'unknown', reason: 'timeout' })
		expect(await sendJson({ values })).toMatchObject({ status: 503, json: { ok: false, code: 'unavailable' } })
	}
	expect(await sendJson({ values })).toMatchObject({ status: 429, json: { ok: false, code: 'rate_limited' } })
})

it('stores no more than five when they all come at once', async () => {
	const answers = await Promise.all(Array.from({ length: 12 }, () => sendJson({ values })))
	expect(answers.filter(answer => answer.status === 200)).toHaveLength(5)
	expect(rows).toHaveLength(5)
})

it('stops reading after thirty tries of any kind', async () => {
	for (let i = 0; i < 30; i++) expect((await sendJson('{')).status).toBe(400)
	expect(await sendJson({ values })).toMatchObject({ status: 429, json: { ok: false, code: 'rate_limited' } })
	expect(logged().at(-1)).toBe('contact.refused status=429 reason=too_many_tries')
})

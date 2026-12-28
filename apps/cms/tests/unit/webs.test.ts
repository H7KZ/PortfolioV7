import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const lookup = vi.fn()
vi.mock('node:dns/promises', () => ({ lookup }))
vi.mock('../../src/config', () => ({ config: { revalidateUrls: ['http://web:3000/_internal/revalidate'] } }))
const { config } = await import('../../src/config')
const { webProblems } = await import('../../src/webs')

const good = { ok: true, media: true, missing: [], ageSeconds: 899 }
const answers: Record<string, () => Promise<Response>> = {}
const never = () => new Promise<never>(() => {})
const says =
	(body: object, status = 200) =>
	() =>
		Promise.resolve(Response.json(body, { status }))
const limit = AbortSignal.timeout

beforeEach(() => {
	config.revalidateUrls = ['http://web:3000/_internal/revalidate']
	lookup.mockResolvedValue([
		{ address: '10.0.0.1', family: 4 },
		{ address: '10.0.0.2', family: 4 }
	])
	Object.assign(answers, { '10.0.0.1:3000': says(good), '10.0.0.2:3000': says(good) })
	vi.stubGlobal('fetch', (url: string) => {
		expect(new URL(url).pathname).toBe('/_internal/health')
		return answers[new URL(url).host]!()
	})
	vi.spyOn(AbortSignal, 'timeout').mockImplementation(ms => {
		expect(ms).toBeLessThanOrEqual(5000)
		return limit(50)
	})
})
afterEach(() => void vi.unstubAllGlobals())

it('finds nothing wrong while every web has complete and fresh content', async () => expect(await webProblems()).toEqual([]))

it.each([
	['misses content', says({ ...good, ok: false, missing: ['/globals/home?locale=en', '/posts?locale=cs'] }, 503), 'missing=2'],
	['misses the uploads', says({ ...good, ok: false, media: false }, 503), 'no_uploads'],
	['has content that is fifteen minutes old', says({ ...good, ageSeconds: 900 }), 'age=900s'],
	['never read all of its content', says({ ...good, ageSeconds: null }), 'age=unknown'],
	['cannot keep its content over a restart', says({ ...good, written: false }), 'content_file_not_written'],
	['misses everything', says({ ok: false, media: false, missing: ['/a'], ageSeconds: null }, 503), 'missing=1,no_uploads,age=unknown'],
	['is unwell for a reason of its own', says({ ...good, ok: false }, 503), 'status=503'],
	['is something else', () => Promise.resolve(new Response('<html>', { status: 404 })), 'unreadable_status=404'],
	['is not there', () => Promise.reject(new TypeError('fetch failed')), 'no_answer'],
	['hangs', never, 'no_answer'],
	['hangs in the middle of its answer', () => Promise.resolve(new Response(new ReadableStream({}))), 'unreadable_status=200'],
	['answers with something else', () => Promise.resolve(Response.json({ ok: true })), 'unreadable_status=200']
])('names the one web that %s', async (_name, answer, problem) => {
	answers['10.0.0.2:3000'] = answer
	expect(await webProblems()).toEqual([`web=10.0.0.2:3000 ${problem}`])
})

it.each([true, null])('finds nothing wrong when the content was written: %j', async written => {
	answers['10.0.0.2:3000'] = says({ ...good, written })
	expect(await webProblems()).toEqual([])
})

it('names a web whose name has no address, and one whose name is never answered', async () => {
	answers['web:3000'] = () => Promise.reject(new TypeError('fetch failed'))
	lookup.mockRejectedValue(new Error('ENOTFOUND'))
	expect(await webProblems()).toEqual(['web=web:3000 no_answer'])
	lookup.mockImplementation(never)
	expect(await webProblems()).toEqual(['web=web:3000 no_answer'])
})

it('is not content without a web to ask', async () => {
	config.revalidateUrls = []
	expect(await webProblems()).toEqual(['no_web_configured'])
})

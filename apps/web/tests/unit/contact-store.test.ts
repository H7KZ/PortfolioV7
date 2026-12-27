import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { storeSubmission, untilDeadline } from '../../server/utils/contact-store'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

it('gives up on a silent CMS after about fifteen seconds and names the last problem', async () => {
	const started = Date.now()
	const fetching = vi.fn((_url: string, _init: RequestInit) => new Promise<Response>(() => {}))
	vi.stubGlobal('fetch', fetching)
	const result = storeSubmission({ submissionId: 'one' }, started + 15_000)
	await vi.advanceTimersByTimeAsync(16_000)
	expect(await result).toEqual({ outcome: 'unknown', reason: 'timeout' })
	expect(fetching.mock.calls.length).toBeGreaterThanOrEqual(3)
	expect(new Set(fetching.mock.calls.map(call => call[1].body))).toEqual(new Set(['{"submissionId":"one"}']))
})

it('does not wait longer than the deadline for one attempt', async () => {
	const result = untilDeadline(Date.now() + 2000, () => new Promise<string>(() => {}))
	await vi.advanceTimersByTimeAsync(2001)
	expect(await result).toBeUndefined()
})

const failing = (code: string) => async () => Promise.reject(Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error(code), { code }) }))

it.each([
	['the connection is refused', failing('ECONNREFUSED'), 'unavailable'],
	['the CMS has no address', failing('ENOTFOUND'), 'unavailable'],
	['the CMS answers 500', async () => new Response('no', { status: 500 }), 'unavailable'],
	['the connection breaks after sending', failing('ECONNRESET'), 'unknown']
])('says whether the message may be stored after all when %s', async (_name, answer, outcome) => {
	vi.stubGlobal('fetch', answer)
	const result = storeSubmission({ submissionId: 'one' }, Date.now() + 3000)
	await vi.advanceTimersByTimeAsync(4000)
	expect((await result).outcome).toBe(outcome)
})

it('stays unsure when one attempt timed out and the later ones were refused', async () => {
	const answers = [() => new Promise<Response>(() => {}), failing('ECONNREFUSED')]
	vi.stubGlobal('fetch', () => (answers.length > 1 ? answers.shift()! : answers[0]!)())
	const result = storeSubmission({ submissionId: 'one' }, Date.now() + 8000)
	await vi.advanceTimersByTimeAsync(9000)
	expect((await result).outcome).toBe('unknown')
})

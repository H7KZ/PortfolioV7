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
	expect(await result).toEqual({ outcome: 'unavailable', reason: 'timeout' })
	expect(fetching.mock.calls.length).toBeGreaterThanOrEqual(3)
	expect(new Set(fetching.mock.calls.map(call => call[1].body))).toEqual(new Set(['{"submissionId":"one"}']))
})

it('does not wait longer than the deadline for one attempt', async () => {
	const result = untilDeadline(Date.now() + 2000, () => new Promise<string>(() => {}))
	await vi.advanceTimersByTimeAsync(2001)
	expect(await result).toBeUndefined()
})

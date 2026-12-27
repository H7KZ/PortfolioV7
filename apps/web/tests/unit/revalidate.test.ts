import { createApp, toWebHandler } from 'h3'
import { beforeEach, expect, it, vi } from 'vitest'
import { runtimeConfig } from './setup'

const refreshSoon = vi.fn()

async function post(secret?: string): Promise<number> {
	vi.stubGlobal('refreshSoon', refreshSoon)
	const { default: handler } = await import('../../server/routes/_internal/revalidate.post')
	const app = createApp().use(handler)
	const headers: Record<string, string> = secret === undefined ? {} : { 'x-revalidate-secret': secret }
	return (await toWebHandler(app)(new Request('http://web.test/', { method: 'POST', headers }))).status
}

beforeEach(() => refreshSoon.mockClear())

it('refreshes the content for the shared secret', async () => {
	expect(await post(runtimeConfig.revalidateSecret)).toBe(200)
	expect(refreshSoon).toHaveBeenCalledOnce()
})

it.each([undefined, '', 'wrong', `${runtimeConfig.revalidateSecret}x`])('answers 401 and refreshes nothing for %j', async secret => {
	expect(await post(secret)).toBe(401)
	expect(refreshSoon).not.toHaveBeenCalled()
})

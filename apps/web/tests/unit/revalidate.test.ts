import { createApp, toWebHandler } from 'h3'
import { beforeEach, expect, it, vi } from 'vitest'
import { runtimeConfig } from './setup'

const clearContentCache = vi.fn(async () => {})

async function post(secret?: string): Promise<number> {
	vi.stubGlobal('clearContentCache', clearContentCache)
	const { default: handler } = await import('../../server/routes/_internal/revalidate.post')
	const app = createApp().use(handler)
	const headers: Record<string, string> = secret === undefined ? {} : { 'x-revalidate-secret': secret }
	return (await toWebHandler(app)(new Request('http://web.test/', { method: 'POST', headers }))).status
}

beforeEach(() => clearContentCache.mockClear())

it('clears the page cache for the shared secret', async () => {
	expect(await post(runtimeConfig.revalidateSecret)).toBe(200)
	expect(clearContentCache).toHaveBeenCalledOnce()
})

it.each([undefined, '', 'wrong', `${runtimeConfig.revalidateSecret}x`])('answers 401 and keeps the cache for %j', async secret => {
	expect(await post(secret)).toBe(401)
	expect(clearContentCache).not.toHaveBeenCalled()
})

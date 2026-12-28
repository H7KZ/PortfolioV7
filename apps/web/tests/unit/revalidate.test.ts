import { createApp, toWebHandler } from 'h3'
import { beforeEach, expect, it, vi } from 'vitest'
import { safeEqual } from '../../server/utils/safe-equal'
import { runtimeConfig } from './setup'

const refreshSoon = vi.fn()

async function post(secret?: string): Promise<number> {
	Object.assign(globalThis, { refreshSoon, safeEqual })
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

it('lets nobody in while the web has no secret', async () => {
	vi.stubGlobal('useRuntimeConfig', () => ({ ...runtimeConfig, revalidateSecret: '' }))
	for (const secret of [undefined, '', 'x']) expect(await post(secret)).toBe(401)
	vi.unstubAllGlobals()
	expect(refreshSoon).not.toHaveBeenCalled()
})

it.each([undefined, '', 'wrong', `${runtimeConfig.revalidateSecret}x`])('answers 401 and refreshes nothing for %j', async secret => {
	expect(await post(secret)).toBe(401)
	expect(refreshSoon).not.toHaveBeenCalled()
})

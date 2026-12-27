import { createHmac } from 'node:crypto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import open from '../../server/routes/_preview/index.get'
import { isPreview, PREVIEW_COOKIE, previewCookieValue, verifyPreviewLink } from '../../server/utils/preview'
import { ask } from './ask'
import { runtimeConfig } from './setup'

const HOUR = 60 * 60 * 1000
const inMs = (ms: number) => String(Date.now() + ms)
const sign = (value: string, secret = runtimeConfig.previewSecret) => createHmac('sha256', secret).update(value).digest('base64url')
const link = (path: string, expires: string, secret?: string) => `/?${new URLSearchParams({ path, expires, token: sign(`${path}|${expires}`, secret) })}`

async function seesDrafts(cookie: string): Promise<boolean> {
	const { defineEventHandler } = await import('h3')
	const response = await ask([defineEventHandler(event => String(isPreview(event)))], '/', { headers: { cookie: `${PREVIEW_COOKIE}=${cookie}` } })
	return (await response.text()) === 'true'
}

beforeEach(() => {
	Object.assign(globalThis, { PREVIEW_COOKIE, previewCookieValue, verifyPreviewLink })
})

afterEach(() => {
	vi.unstubAllGlobals()
})

it('accepts the hour the CMS signs and nothing further ahead', async () => {
	expect((await ask([open], link('/now', inMs(HOUR)))).status).toBe(302)
	expect((await ask([open], link('/now', inMs(2 * HOUR)))).status).toBe(403)
	expect(await seesDrafts(previewCookieValue(inMs(HOUR)))).toBe(true)
	expect(await seesDrafts(previewCookieValue(inMs(2 * HOUR)))).toBe(false)
})

it('never verifies anything with an empty secret', async () => {
	vi.stubGlobal('useRuntimeConfig', () => ({ ...runtimeConfig, previewSecret: '' }))
	const later = inMs(60_000)
	expect((await ask([open], link('/now', later, ''))).status).toBe(403)
	expect(await seesDrafts(`${later}.${sign(`cookie|${later}`, '')}`)).toBe(false)
})

it('opens the home page in the language that was asked for', async () => {
	const cookies = async (path: string) => (await ask([open], link(path, inMs(60_000)))).headers.getSetCookie().join('\n')
	expect(await cookies('/')).toMatch(/^locale=en;/m)
	expect(await cookies('/cs')).not.toContain('locale=')
	expect(await cookies('/blog')).not.toContain('locale=')
})

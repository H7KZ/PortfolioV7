import { createHmac } from 'node:crypto'
import { afterEach, expect, it, vi } from 'vitest'
import { config } from '../../src/config'
import { previewUrl } from '../../src/preview'

afterEach(() => void vi.useRealTimers())

it.each([
	['/', undefined, '/'],
	['/', 'cs', '/cs'],
	['/blog/post', 'en', '/blog/post'],
	['/blog/post', 'cs', '/cs/blog/post']
])('signs %s in the language %s as %s for one hour', (path, locale, target) => {
	vi.useFakeTimers({ now: 1_800_000_000_000 })
	const url = new URL(previewUrl(path, locale))
	const expires = '1800003600000'
	expect(url.origin + url.pathname).toBe(`${config.siteUrl}/_preview`)
	expect(Object.fromEntries(url.searchParams)).toEqual({
		path: target,
		expires,
		token: createHmac('sha256', config.previewSecret).update(`${target}|${expires}`).digest('base64url')
	})
})

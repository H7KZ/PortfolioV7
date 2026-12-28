import { createHmac } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { isLocalPath, verifyPreviewLink } from '../../server/utils/preview'
import { escapeXml } from '../../server/utils/text'
import { runtimeConfig } from './setup'

describe('isLocalPath', () => {
	it.each(['/', '/blog/post', '/cs?x=1'])('accepts %j', path => expect(isLocalPath(path)).toBe(true))
	it.each(['', 'blog', '//host', '/\\host', '/\thost', '/\nhost', 'https://host'])('refuses %j', path => expect(isLocalPath(path)).toBe(false))
})

describe('verifyPreviewLink', () => {
	const signed = (path: string, expires: string) => createHmac('sha256', runtimeConfig.previewSecret).update(`${path}|${expires}`).digest('base64url')
	const later = String(Date.now() + 60_000)

	it('accepts a link signed for this path and time', () => expect(verifyPreviewLink('/now', later, signed('/now', later))).toBe(true))
	it('refuses another path or another time under the same signature', () => {
		expect(verifyPreviewLink('/other', later, signed('/now', later))).toBe(false)
		expect(verifyPreviewLink('/now', String(Number(later) + 1), signed('/now', later))).toBe(false)
	})
	it('refuses a link after its time', () => {
		vi.useFakeTimers({ now: Number(later) + 1 })
		expect(verifyPreviewLink('/now', later, signed('/now', later))).toBe(false)
		vi.useRealTimers()
	})
})

it('escapeXml leaves no markup', () => expect(escapeXml(`<a href="x">'&`)).toBe('&lt;a href=&quot;x&quot;&gt;&apos;&amp;'))

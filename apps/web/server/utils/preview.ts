import { createHmac, timingSafeEqual } from 'node:crypto'
import type { H3Event } from 'h3'

export const PREVIEW_COOKIE = 'portfolio_preview'

/** The hour that apps/cms/src/preview.ts signs, plus a minute for clocks that differ. */
const MAX_AHEAD_MS = 61 * 60 * 1000

function sign(value: string): string {
	return createHmac('sha256', useRuntimeConfig().previewSecret).update(value).digest('base64url')
}

/** Anybody can sign with an empty secret, so nothing is genuine without one. */
function isSigned(value: string, signature: string): boolean {
	if (!useRuntimeConfig().previewSecret) return false
	const left = Buffer.from(sign(value))
	const right = Buffer.from(signature)
	return left.length === right.length && timingSafeEqual(left, right)
}

/** Browsers read a backslash as a slash and drop tabs and newlines, so `/\host` and `/<tab>/host` would leave the site. */
export function isLocalPath(path: string): boolean {
	return path.startsWith('/') && !path.startsWith('//') && !/[\s\\]/.test(path)
}

function isCurrent(expires: string): boolean {
	if (!/^\d+$/.test(expires)) return false
	const ahead = Number(expires) - Date.now()
	return ahead >= 0 && ahead <= MAX_AHEAD_MS
}

export function verifyPreviewLink(path: string, expires: string, token: string): boolean {
	if (!isLocalPath(path)) return false
	return isCurrent(expires) && isSigned(`${path}|${expires}`, token)
}

export function previewCookieValue(expires: string): string {
	return `${expires}.${sign(`cookie|${expires}`)}`
}

export function isPreview(event: H3Event): boolean {
	const value = getCookie(event, PREVIEW_COOKIE)
	if (!value) return false
	const [expires, signature] = value.split('.')
	if (!expires || !signature) return false
	return isCurrent(expires) && isSigned(`cookie|${expires}`, signature)
}

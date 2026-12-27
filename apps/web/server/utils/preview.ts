import type { H3Event } from 'h3'
import { PREVIEW_MS, signPreview } from '@portfolio/content/preview-link'
import { safeEqual } from './safe-equal'

export const PREVIEW_COOKIE = 'portfolio_preview'

/** A minute more than the CMS signs, for clocks that differ. */
const MAX_AHEAD_MS = PREVIEW_MS + 60 * 1000

/** Anybody can sign with an empty secret, so nothing is genuine without one. */
function isSigned(subject: string, expires: string, signature: string): boolean {
	const { previewSecret } = useRuntimeConfig()
	return Boolean(previewSecret) && safeEqual(signature, signPreview(previewSecret, subject, expires))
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
	return isCurrent(expires) && isSigned(path, expires, token)
}

export function previewCookieValue(expires: string): string {
	return `${expires}.${signPreview(useRuntimeConfig().previewSecret, 'cookie', expires)}`
}

export function isPreview(event: H3Event): boolean {
	const value = getCookie(event, PREVIEW_COOKIE)
	if (!value) return false
	const [expires, signature] = value.split('.')
	if (!expires || !signature) return false
	return isCurrent(expires) && isSigned('cookie', expires, signature)
}

/** First parts of an address that the site keeps for itself: no page and no redirect can be there, and none of them exists in two languages. */
export const RESERVED = ['api', 'media', 'fonts', 'favicon', 'logo', '_nuxt', '_internal', '_preview']

export function isReserved(path: string): boolean {
	return RESERVED.includes(path.split(/[/?#]/)[1] ?? '')
}

/** The one form in which addresses are stored and compared: small letters, single slashes, none at the end, no query. */
export function normalizePath(value: string): string {
	const path = value.trim().replace(/[?#].*$/, '')
	if (!path.startsWith('/')) return path
	// A browser reads a backslash as a slash and skips tabs, and two slashes in front would name another site.
	const encoded = new URL(path.replace(/[\t\r\n]/g, '').replace(/^[/\\]+/, '/'), 'http://site').pathname
	return (
		encoded
			.toLowerCase()
			.replace(/\/{2,}/g, '/')
			.replace(/\/$/, '') || '/'
	)
}

export function localizePath(path: string, locale: string | null | undefined): string {
	return locale === 'cs' ? `/cs${path.replace(/^\/(?=$|[?#])/, '')}` : path
}

/** Visitors never see the address of the CMS, so files have one of the site. */
export function mediaPath(filename: string): string {
	return `/media/${encodeURIComponent(filename)}`
}

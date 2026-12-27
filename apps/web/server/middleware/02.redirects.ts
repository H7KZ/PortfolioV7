// The container health check asks for /robots.txt, so that answer must not wait for the CMS.
const SKIP = /^\/((api|_nuxt|__nuxt\w*|_internal|_preview|media|fonts|favicon)(\/|$)|robots\.txt$)/

export default defineEventHandler(async event => {
	if (event.method !== 'GET') return
	const url = getRequestURL(event)
	if (SKIP.test(url.pathname)) return

	const locale = url.searchParams.get('locale')
	if (locale === 'cs' || locale === 'en') {
		url.searchParams.delete('locale')
		// `/cs//host` loses its prefix here, and a Location of `//host` would leave the site.
		const bare = url.pathname.replace(/^\/cs(?=\/|$)/, '').replace(/^\/+/, '/') || '/'
		const pathname = locale === 'cs' ? (bare === '/' ? '/cs' : `/cs${bare}`) : bare
		const search = url.searchParams.toString()
		return sendRedirect(event, `${pathname}${search ? `?${search}` : ''}${url.hash}`, 301)
	}

	// A draft may sit on an address that visitors are still sent away from.
	if (!isPreview(event)) {
		const rows = await content()
			.redirects()
			.catch(() => null)
		const match = rows && findRedirect(redirectTable(rows), url.pathname)
		if (match) return sendRedirect(event, match.to, match.permanent ? 301 : 302)
	}

	// The router also matches `/resume/` and `/RESUME`, and each would be its own canonical page.
	const normal = normalizePath(url.pathname)
	if (normal !== url.pathname) return sendRedirect(event, `${normal}${url.search}`, 301)
})

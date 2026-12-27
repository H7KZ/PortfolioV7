/** The headers that are the same for every answer are a route rule in nuxt.config.ts; these depend on the request. */
export default defineEventHandler(event => {
	// The root redirects to /cs by Accept-Language or the locale cookie, so a shared cache must not reuse one answer for both.
	if (getRequestURL(event).pathname === '/') appendResponseHeader(event, 'vary', 'accept-language, cookie')
	// Draft pages must not land in a shared cache next to the published ones.
	if (isPreview(event)) setResponseHeader(event, 'cache-control', 'private, no-store')
	if (useRuntimeConfig().public.noindex) setResponseHeader(event, 'x-robots-tag', 'noindex, nofollow')
})

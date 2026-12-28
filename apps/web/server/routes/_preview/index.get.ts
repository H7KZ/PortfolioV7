export default defineEventHandler(event => {
	const { path, expires, token } = getQuery(event)
	if (typeof path !== 'string' || typeof expires !== 'string' || typeof token !== 'string' || !verifyPreviewLink(path, expires, token)) {
		throw createError({ statusCode: 403, statusMessage: 'Forbidden' })
	}

	setCookie(event, PREVIEW_COOKIE, previewCookieValue(expires), {
		httpOnly: true,
		sameSite: 'lax',
		secure: !import.meta.dev,
		path: '/',
		expires: new Date(Number(expires))
	})
	// Without it the root sends a browser that prefers Czech on to /cs, and the English page could not be checked.
	if (path === '/') setCookie(event, 'locale', 'en', { sameSite: 'lax', secure: !import.meta.dev, path: '/' })
	return sendRedirect(event, path, 302)
})

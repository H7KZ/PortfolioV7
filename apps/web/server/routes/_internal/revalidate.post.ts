export default defineEventHandler(event => {
	if (!safeEqual(getHeader(event, 'x-revalidate-secret'), useRuntimeConfig().revalidateSecret)) {
		throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
	}

	refreshSoon()
	return { ok: true }
})

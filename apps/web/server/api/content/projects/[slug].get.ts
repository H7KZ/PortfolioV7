export default defineEventHandler(async event => {
	const data = await content().project(getRouterParam(event, 'slug') ?? '', readLocale(event), isPreview(event))
	if (!data) throw createError({ statusCode: 404, statusMessage: 'Not Found' })
	return data
})

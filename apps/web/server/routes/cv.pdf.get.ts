export default defineEventHandler(async event => {
	const filename = await content().cv('en')
	if (!filename) throw createError({ statusCode: 404, statusMessage: 'Not Found' })
	return proxyMedia(event, filename, 'inline; filename="Jan_Kominek_CV.pdf"')
})

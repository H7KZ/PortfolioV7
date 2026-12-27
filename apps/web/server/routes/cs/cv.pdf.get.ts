export default defineEventHandler(async event => {
	const filename = await content().cv('cs')
	if (!filename) throw createError({ statusCode: 404, statusMessage: 'Not Found' })
	return sendMedia(event, filename, { maxAge: 300, disposition: 'inline; filename="Jan_Kominek_CV_cs.pdf"' })
})

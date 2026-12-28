export default defineEventHandler(async event => {
	const filename = await content().cv('en')
	if (!filename) throw createError({ statusCode: 404, statusMessage: 'Not Found' })
	// The address stays when the file changes, so browsers ask again soon.
	return sendMedia(event, filename, { maxAge: 300, disposition: 'inline; filename="Jan_Kominek_CV.pdf"' })
})

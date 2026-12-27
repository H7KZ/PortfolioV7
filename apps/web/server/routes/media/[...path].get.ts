function decoded(value: string): string {
	try {
		return decodeURIComponent(value)
	} catch {
		return ''
	}
}

export default defineEventHandler(async event => {
	try {
		await sendMedia(event, decoded(getRouterParam(event, 'path') ?? ''))
	} catch (error) {
		// The error page has 100 kB, and nobody reads it in place of a picture.
		return sendNoContent(event, (error as { statusCode?: number }).statusCode ?? 500)
	}
})

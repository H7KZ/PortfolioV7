import type { H3Event } from 'h3'

export function sendText(event: H3Event, body: string | null | undefined, type = 'text/plain'): string {
	if (!body) throw createError({ statusCode: 404, statusMessage: 'Not Found' })
	setResponseHeader(event, 'content-type', `${type}; charset=utf-8`)
	setResponseHeader(event, 'cache-control', 'public, max-age=3600')
	return body
}

/** One control character in a title would make the whole file unreadable, because XML has no way to write it. */
const NOT_XML = /[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu

export function escapeXml(value: string): string {
	return value.replace(NOT_XML, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')
}

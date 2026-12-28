import { open } from 'node:fs/promises'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'
import type { H3Event } from 'h3'

/** The name decides the type, so a name that is not listed here is not a file of the site. */
const TYPES: Record<string, string> = {
	'.avif': 'image/avif',
	'.gif': 'image/gif',
	'.jpeg': 'image/jpeg',
	'.jpg': 'image/jpeg',
	'.mp4': 'video/mp4',
	'.pdf': 'application/pdf',
	'.png': 'image/png',
	'.svg': 'image/svg+xml',
	'.webp': 'image/webp'
}

/** What `open` answers for a name that no file has. Anything else is a fault of the disk or the volume. */
const NO_SUCH_FILE = ['ENOENT', 'ENOTDIR', 'EISDIR', 'ENAMETOOLONG', 'EINVAL']

function fail(event: H3Event, statusCode: 404 | 503): Error {
	setResponseHeader(event, 'cache-control', 'no-store')
	return createError({ statusCode, statusMessage: statusCode === 404 ? 'Not Found' : 'Service Unavailable' })
}

/** The bytes to send, `null` for a range outside the file, `undefined` for the whole file. A range this cannot read is ignored, as HTTP asks for. */
function readRange(header: string | undefined, size: number): { start: number; end: number } | null | undefined {
	const [, first, last] = /^bytes=(\d*)-(\d*)$/.exec(header?.trim() ?? '') ?? []
	if (first === undefined || last === undefined || (!first && !last)) return undefined
	const start = first ? Number(first) : Math.max(size - Number(last), 0)
	const end = first && last ? Math.min(Number(last), size - 1) : size - 1
	if (first && last && Number(last) < Number(first)) return undefined
	return start < size ? { start, end } : null
}

interface Options {
	maxAge?: number
	disposition?: string
}

/** A file of the uploads folder. A name keeps its content in the CMS, so browsers may keep the file for a month. */
export async function sendMedia(event: H3Event, filename: string, { maxAge = 2_592_000, disposition }: Options = {}): Promise<void> {
	const type = TYPES[path.extname(filename).toLowerCase()]
	if (!type || filename.startsWith('.') || /[/\\\0]/.test(filename)) throw fail(event, 404)

	const file = await open(path.join(useRuntimeConfig().mediaDir, filename)).catch((error: NodeJS.ErrnoException) => {
		if (NO_SUCH_FILE.includes(error.code ?? '')) throw fail(event, 404)
		console.error(`media.unreadable file=${JSON.stringify(filename)} error=${error.message}`)
		throw fail(event, 503)
	})
	try {
		const info = await file.stat()
		if (!info.isFile()) throw fail(event, 404)

		const etag = `"${info.size}-${Math.trunc(info.mtimeMs)}"`
		setResponseHeaders(event, {
			'accept-ranges': 'bytes',
			'cache-control': `public, max-age=${maxAge}`,
			'content-type': type,
			etag
		})
		if (disposition) setResponseHeader(event, 'content-disposition', disposition)
		// An SVG can carry scripts, and opened by its address it would run them as this site.
		if (type === TYPES['.svg']) setResponseHeader(event, 'content-security-policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox")

		const known = getHeader(event, 'if-none-match')?.split(',') ?? []
		if (known.some(tag => tag.trim() === '*' || tag.trim().replace(/^W\//, '') === etag)) return sendNoContent(event, 304)

		const isHead = event.node.req.method === 'HEAD'
		const ifRange = getHeader(event, 'if-range')
		const range = isHead || (ifRange && ifRange !== etag) ? undefined : readRange(getHeader(event, 'range'), info.size)
		if (range === null) {
			setResponseHeaders(event, { 'cache-control': 'no-store', 'content-range': `bytes */${info.size}` })
			return sendNoContent(event, 416)
		}

		const { start, end } = range ?? { start: 0, end: info.size - 1 }
		if (range) {
			setResponseStatus(event, 206)
			setResponseHeader(event, 'content-range', `bytes ${start}-${end}/${info.size}`)
		}
		setResponseHeader(event, 'content-length', end - start + 1)
		if (isHead || info.size === 0) return void event.node.res.end()

		await pipeline(file.createReadStream({ start, end, autoClose: false }), event.node.res).catch((error: NodeJS.ErrnoException) => {
			// The visitor left. Everything else is a disk that stopped in the middle of the file.
			if (error.code !== 'ERR_STREAM_PREMATURE_CLOSE') console.error(`media.interrupted file=${JSON.stringify(filename)} error=${error.message}`)
		})
	} finally {
		await file.close()
	}
}

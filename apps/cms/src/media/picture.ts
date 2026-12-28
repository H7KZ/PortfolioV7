import type { SharpDependency } from 'payload'
import sharp, { type Metadata } from 'sharp'

/** The widths the web asks for, see apps/web/app/utils/media.ts. */
export const VARIANT_WIDTHS = [800, 1600] as const

// The CMS has one processor: more threads make nothing faster there and only take memory, as does the cache.
sharp.concurrency(1)
sharp.cache(false)

/**
 * The most megapixels per format, all frames of an animation together. Measured with the 768 MB of the CMS: a picture of this size takes about
 * 520 MB as JPEG and 400 MB as WebP or GIF, which are written twice. AVIF takes 40 MB for each megapixel.
 */
const MAX_MEGAPIXELS: Record<string, number> = { jpeg: 50, png: 50, webp: 25, gif: 25, avif: 10 }

export type FileFormat = 'jpeg' | 'png' | 'webp' | 'avif' | 'gif' | 'pdf' | 'mp4'

export interface Variant {
	width: (typeof VARIANT_WIDTHS)[number]
	data: Buffer
}

/** A reason to refuse a file, written for the person who uploads it. */
export class FileProblem extends Error {}

const TYPES = 'Upload a JPEG, PNG, WebP, AVIF or GIF picture, a PDF or an MP4 video.'
const DAMAGED = 'This picture is damaged and cannot be read. Export or download it again and upload the new file.'

function pictureFormat({ format, compression }: Metadata): FileFormat | null {
	if (format === 'heif') return compression === 'av1' ? 'avif' : null
	return format === 'jpeg' || format === 'png' || format === 'webp' || format === 'gif' ? format : null
}

async function readMetadata(data: Buffer): Promise<Metadata> {
	return sharp(data).metadata()
}

/** What the file is by its content; its name and the type the browser sends can both be wrong. */
export async function fileFormat(data: Buffer): Promise<FileFormat> {
	const text = (from: number, to: number) => data.subarray(from, to).toString('latin1')
	if (text(0, 5) === '%PDF-') return 'pdf'
	if (text(4, 8) === 'ftyp' && !/^(hei|hev|mif|msf|avi)/.test(text(8, 12))) return 'mp4'

	const metadata = await readMetadata(data).catch(() => null)
	const format = metadata && pictureFormat(metadata)
	if (format) return format
	const looksLikePicture = /^(\xff\xd8\xff|\x89PNG|GIF8|RIFF....WEBP)/s.test(text(0, 12))
	throw new FileProblem(looksLikePicture ? DAMAGED : TYPES)
}

let last: Promise<unknown> = Promise.resolve()

/** One picture at a time: a large one takes most of the memory the CMS has, and several at once would end it. */
function inTurn<T>(work: () => Promise<T>): Promise<T> {
	const result = last.then(work)
	last = result.catch(() => {})
	return result
}

/** The sharp Payload gets. It writes WebP and GIF files anew by itself, and that has to wait for its turn too. */
export const sharpInTurn: SharpDependency = (input, options) => {
	const image = sharp(input, options)
	const write = image.toBuffer.bind(image) as unknown as (options?: object) => Promise<unknown>
	return Object.assign(image, { toBuffer: (options?: object) => inTurn(() => write(options)) })
}

/** The picture without location, camera and other notes, standing upright, plus smaller WebP copies of it. */
export function preparePicture(input: Buffer): Promise<{ data: Buffer; variants: Variant[] }> {
	return inTurn(() => prepare(input))
}

async function prepare(input: Buffer): Promise<{ data: Buffer; variants: Variant[] }> {
	const metadata = await readMetadata(input)
	const format = pictureFormat(metadata)
	const isAnimated = (metadata.pages ?? 1) > 1
	const megapixels = (metadata.width * metadata.height * (metadata.pages ?? 1)) / 1_000_000
	const most = MAX_MEGAPIXELS[format ?? ''] ?? 0
	if (megapixels > most) {
		throw new FileProblem(
			`This picture has ${Math.ceil(megapixels)} megapixels. The most for ${format?.toUpperCase()} is ${most}, so make it smaller and upload it again.`
		)
	}

	const open = () => sharp(input, { failOn: 'error', animated: isAnimated })
	const hasNotes = Boolean(metadata.exif || metadata.xmp || metadata.iptc || metadata.comments?.length)
	try {
		let data = input
		// Payload writes WebP and GIF files anew by itself, which leaves the notes out and turns the picture.
		if (format === 'jpeg') data = await open().autoOrient().jpeg({ quality: 90 }).toBuffer()
		else if (format === 'png' && hasNotes) data = await open().autoOrient().png({ palette: metadata.isPalette }).toBuffer()
		else if (format === 'avif' && hasNotes) data = await open().autoOrient().avif({ quality: 65, effort: 2 }).toBuffer()
		else await open().stats()

		const variants: Variant[] = []
		// A smaller copy of an animation would stand still.
		for (const width of isAnimated ? [] : VARIANT_WIDTHS) {
			if (metadata.autoOrient.width <= width) continue
			variants.push({ width, data: await open().autoOrient().resize({ width }).webp({ quality: 80 }).toBuffer() })
		}
		return { data, variants }
	} catch {
		throw new FileProblem(DAMAGED)
	}
}

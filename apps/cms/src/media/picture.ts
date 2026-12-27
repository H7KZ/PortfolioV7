import sharp, { type Metadata } from 'sharp'

/** The widths the web asks for, see apps/web/app/utils/media.ts. */
export const VARIANT_WIDTHS = [800, 1600] as const

/** A turned photo is held in memory at full size, and the CMS has 768 MB. */
const MAX_PIXELS = 100_000_000

export type FileKind = 'picture' | 'pdf' | 'video'

export interface Variant {
	width: (typeof VARIANT_WIDTHS)[number]
	data: Buffer
}

/** A reason to refuse a file, written for the person who uploads it. */
export class FileProblem extends Error {}

const TYPES = 'Upload a JPEG, PNG, WebP, AVIF or GIF picture, a PDF or an MP4 video.'
const DAMAGED = 'This picture is damaged and cannot be read. Export or download it again and upload the new file.'

function pictureFormat({ format, compression }: Metadata): string | null {
	if (format === 'heif') return compression === 'av1' ? 'avif' : null
	return ['jpeg', 'png', 'webp', 'gif'].includes(format) ? format : null
}

async function readMetadata(data: Buffer): Promise<Metadata> {
	return sharp(data).metadata()
}

/** What the file is by its content; its name and the type the browser sends can both be wrong. */
export async function fileKind(data: Buffer): Promise<FileKind> {
	const text = (from: number, to: number) => data.subarray(from, to).toString('latin1')
	if (text(0, 5) === '%PDF-') return 'pdf'
	if (text(4, 8) === 'ftyp' && !/^(hei|hev|mif|msf|avi)/.test(text(8, 12))) return 'video'

	const metadata = await readMetadata(data).catch(() => null)
	if (metadata && pictureFormat(metadata)) return 'picture'
	const looksLikePicture = /^(\xff\xd8\xff|\x89PNG|GIF8|RIFF....WEBP)/s.test(text(0, 12))
	throw new FileProblem(looksLikePicture ? DAMAGED : TYPES)
}

let last: Promise<unknown> = Promise.resolve()

/** The picture without location, camera and other notes, standing upright, plus smaller WebP copies of it. */
export function preparePicture(input: Buffer): Promise<{ data: Buffer; variants: Variant[] }> {
	// One at a time: a large photo takes half of the memory the CMS has, and three at once would end it.
	const result = last.then(() => prepare(input))
	last = result.catch(() => {})
	return result
}

async function prepare(input: Buffer): Promise<{ data: Buffer; variants: Variant[] }> {
	const metadata = await readMetadata(input)
	const format = pictureFormat(metadata)
	const isAnimated = (metadata.pages ?? 1) > 1
	if (metadata.width * metadata.height > MAX_PIXELS) {
		throw new FileProblem('This picture has more than 100 megapixels. Make it smaller and upload it again.')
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

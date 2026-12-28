import { FileProblem } from './picture'

const UNREADABLE = 'The structure of this video cannot be read. Export it again as MP4 and upload the new file.'
const HAS_LOCATION =
	'This video says where it was recorded, and every file here is public. Export it again without the location and upload the new file. With ffmpeg that is "ffmpeg -i in.mp4 -map_metadata -1 -c copy out.mp4".'

/** Boxes that hold other boxes on the way to the notes, with the bytes that come before the first one. */
const CONTAINERS: Record<string, number> = { moov: 0, trak: 0, mdia: 0, minf: 0, stbl: 0, stsd: 8, udta: 0, meta: 4, keys: 8, ilst: 0 }

/** The place as phones, cameras and iTunes store it. A `gpmd` track holds the whole way an action camera went. */
const LOCATIONS = ['\xa9xyz', 'loci', 'gpmd']

/** Real videos nest these boxes six deep and have a few thousand; a file made to keep the server busy has millions. */
const MAX_DEPTH = 8
const MAX_BOXES = 100_000

/**
 * Refuses an MP4 that says where it was recorded. It follows the sizes of the boxes and never reads the film itself, and it refuses a file
 * whose sizes make no sense, because nobody could say what such a file holds.
 */
export function refuseLocation(data: Buffer): void {
	const text = (from: number, to: number) => data.toString('latin1', from, to)
	let boxes = 0

	const walk = (from: number, end: number, depth: number): void => {
		if (depth > MAX_DEPTH) throw new FileProblem(UNREADABLE)
		// Fewer than 8 bytes hold no box; QuickTime closes a list with four zeros.
		for (let start = from; start + 8 <= end;) {
			if (++boxes > MAX_BOXES) throw new FileProblem(UNREADABLE)
			const type = text(start + 4, start + 8)
			let size = data.readUInt32BE(start)
			let header = 8
			if (size === 1 && start + 16 <= end) {
				size = Number(data.readBigUInt64BE(start + 8))
				header = 16
			} else if (size === 0 && depth === 0) size = end - start
			if (size < header || start + size > end) throw new FileProblem(UNREADABLE)

			const body = start + header
			const next = start + size
			if (LOCATIONS.includes(type)) throw new FileProblem(HAS_LOCATION)
			// Apple writes the names of its notes in one list, for example com.apple.quicktime.location.ISO6709.
			if (type === 'mdta' && text(body, Math.min(next, body + 200)).includes('location')) throw new FileProblem(HAS_LOCATION)
			const skip = CONTAINERS[type]
			// QuickTime leaves out the four bytes that MP4 puts at the start of `meta`.
			if (skip !== undefined) walk(body + (type === 'meta' && text(body + 4, body + 8) === 'hdlr' ? 0 : skip), next, depth + 1)
			start = next
		}
	}
	walk(0, data.length, 0)
}

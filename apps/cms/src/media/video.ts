import { FileProblem } from './picture'

const UNREADABLE = 'The structure of this video cannot be read. Export it again as MP4 and upload the new file.'
const HAS_LOCATION =
	'This video says where it was recorded, or holds data that can say it, and every file here is public. Export only its picture and sound and upload the new file. With ffmpeg that is "ffmpeg -i in.mp4 -dn -sn -map_metadata -1 -map_chapters -1 -c copy out.mp4".'

/** Boxes that hold other boxes, with the bytes that come before the first one. */
const CONTAINERS: Record<string, number> = {
	moov: 0,
	trak: 0,
	mdia: 0,
	minf: 0,
	stbl: 0,
	stsd: 8,
	moof: 0,
	traf: 0,
	udta: 0,
	meta: 4,
	keys: 8,
	ilst: 0,
	'----': 0
}

/**
 * The only tracks a page plays, by what they are and by the codecs browsers know. Every other one is refused, because cameras, phones and
 * drones write their way into data tracks and even into subtitles.
 */
const TRACKS: Record<string, string[]> = {
	vide: ['avc1', 'avc3', 'hvc1', 'hev1', 'dvh1', 'dvhe', 'av01', 'vp08', 'vp09', 'mp4v'],
	soun: ['mp4a', 'Opus', 'fLaC', 'alac', 'ac-3', 'ec-3', '.mp3']
}

/** Notes with a type of four letters, for example `©xyz` of Android, `loci` of 3GPP and `gps ` of dash cameras. */
const PLACE_BOX = /^(.xyz|loc.|gps.|gpm.)$/i
/** Notes with a name of any length, for example com.apple.quicktime.location.ISO6709. */
const PLACE_NAME = /location|gps|latitude|longitude|xyz/i

const XMP_ID = '\xbe\x7a\xcf\xcb\x97\xa9\x42\xe8\x9c\x71\x99\x94\x91\xe3\xaf\xac'
const MAX_XMP_BYTES = 1_000_000
const PLACE_PROPERTY = String.raw`[\w-]{1,40}:(?:GPS\w{0,40}|\w{0,40}Location\w{0,40}|\w{0,40}Latitude|\w{0,40}Longitude|City|State|Country\w{0,40})`
/**
 * A property of a place that has a value, as an attribute or as text. Video editors write normal exports with empty ones. Every repetition
 * has an end, so a text made for it cannot keep the server busy.
 */
const PLACE_IN_XMP = new RegExp(
	String.raw`\s${PLACE_PROPERTY}\s{0,9}=\s{0,9}["'][^"']|<${PLACE_PROPERTY}(?:\s[^>]{0,200})?(?<!/)>(?:\s{0,200}<(?!/)[^>]{0,200}(?<!/)>){0,5}\s{0,200}[^<\s]`
)

/** Real videos nest these boxes seven deep and have a few thousand; a file made to keep the server busy has millions. */
const MAX_DEPTH = 8
const MAX_BOXES = 100_000

/**
 * Refuses an MP4 that says where it was recorded. It follows the sizes of the boxes and never reads the film itself, and it refuses a file
 * whose sizes make no sense, because nobody could say what such a file holds.
 */
export function refuseLocation(data: Buffer): void {
	const text = (from: number, to: number) => data.toString('latin1', from, to)
	let boxes = 0
	let handler = ''
	let entries: string[] = []

	const walk = (from: number, end: number, depth: number, parent: string): void => {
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
			// `cmov` is a compressed list of tracks.
			if (size < header || start + size > end || type === 'cmov') throw new FileProblem(UNREADABLE)

			const body = start + header
			const next = start + size
			const isNamedNote = parent === 'keys' || (parent === '----' && type === 'name')
			if (PLACE_BOX.test(type) || (isNamedNote && PLACE_NAME.test(text(body, Math.min(next, body + 500))))) throw new FileProblem(HAS_LOCATION)

			const xmp = type === 'XMP_' ? body : type === 'uuid' && text(body, body + 16) === XMP_ID ? body + 16 : null
			if (xmp !== null && (next - xmp > MAX_XMP_BYTES || PLACE_IN_XMP.test(text(xmp, next).replaceAll('\0', '')))) throw new FileProblem(HAS_LOCATION)

			if (type === 'trak') [handler, entries] = ['', []]
			if (type === 'hdlr' && parent === 'mdia') handler = text(body + 8, body + 12)
			if (parent === 'stsd') entries.push(type)
			// QuickTime leaves out the four bytes that MP4 puts at the start of `meta`.
			const skip = type === 'meta' && text(body + 4, body + 8) === 'hdlr' ? 0 : CONTAINERS[type]
			if (skip !== undefined) walk(body + skip, next, depth + 1, type)
			const codecs = TRACKS[handler]
			if (type === 'trak' && !(codecs && entries.every(entry => codecs.includes(entry)))) throw new FileProblem(HAS_LOCATION)
			start = next
		}
	}
	walk(0, data.length, 0, '')
}

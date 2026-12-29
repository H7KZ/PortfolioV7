import { FileProblem } from './picture'

const UNREADABLE = 'The structure of this video cannot be read. Export it again as MP4 and upload the new file.'
const OTHER_TRACK =
	'This video has a track that is neither picture nor sound, and such a track can say where it was recorded. Every file here is public, so export only the picture and the sound and upload the new file. With ffmpeg that is "ffmpeg -i in.mp4 -dn -sn -map_metadata -1 -map_chapters -1 -c copy out.mp4".'

/** What a player needs, by the box it lies in (ISO/IEC 14496-12). These hold numbers; the size and the rotation of the picture are in `tkhd`. */
const NEEDED: Record<string, string[]> = {
	file: ['ftyp', 'styp', 'moov', 'moof', 'mdat', 'sidx', 'mfra'],
	moov: ['mvhd', 'trak', 'mvex'],
	trak: ['tkhd', 'edts', 'mdia'],
	mdia: ['mdhd', 'hdlr', 'minf'],
	minf: ['vmhd', 'smhd', 'dinf', 'stbl'],
	dinf: ['dref'],
	stbl: ['stsd', 'stts', 'ctts', 'cslg', 'stsc', 'stsz', 'stz2', 'stco', 'co64', 'stss', 'sdtp', 'sbgp', 'sgpd'],
	moof: ['mfhd', 'traf'],
	traf: ['tfhd', 'tfdt', 'trun', 'sdtp', 'sbgp', 'sgpd']
}

/**
 * The only tracks a page plays, by what they are and by the codecs browsers know. The data of a track lies in the film itself, where it
 * cannot be blanked, and drones write their position even into subtitles.
 */
const TRACKS: Record<string, string[]> = {
	vide: ['avc1', 'avc3', 'hvc1', 'hev1', 'dvh1', 'dvhe', 'av01', 'vp08', 'vp09', 'mp4v'],
	soun: ['mp4a', 'Opus', 'fLaC', 'alac', 'ac-3', 'ec-3', '.mp3']
}

/** Lists of data that lies in the film, where blanking the list would leave it: the places of a dash camera and a compressed list of tracks. */
const POINTS_INTO_FILM = ['gps ', 'cmov']

/** Real videos have a few thousand boxes; a file made to keep the server busy has millions. */
const MAX_BOXES = 100_000

/**
 * The video without its notes, such as the place, the camera and the author. Every box that no player needs becomes unused space of the same
 * size, so nothing moves and the film stays as it is. A file whose sizes make no sense is refused, because nobody could say what it holds.
 */
export function cleanVideo(input: Buffer): Buffer {
	const data = Buffer.from(input)
	const text = (from: number) => data.toString('latin1', from, from + 4)
	let boxes = 0
	let handler = ''
	let entries: string[] = []

	const walk = (from: number, end: number, parent: string): void => {
		let start = from
		while (start + 8 <= end) {
			if (++boxes > MAX_BOXES) throw new FileProblem(UNREADABLE)
			const type = text(start + 4)
			let size = data.readUInt32BE(start)
			let header = 8
			if (size === 1 && start + 16 <= end) {
				size = Number(data.readBigUInt64BE(start + 8))
				header = 16
			} else if (size === 0 && parent === 'file') size = end - start
			if (size < header || start + size > end) throw new FileProblem(UNREADABLE)
			const body = start + header
			const next = start + size

			if (POINTS_INTO_FILM.includes(type)) throw new FileProblem(OTHER_TRACK)
			if (parent === 'stsd') entries.push(type)
			// Where the film lay when it was made, up to the name of the user. Only the flags in front count: they say that it lies in this file.
			else if (parent === 'dref') data.fill(0, Math.min(body + 4, next), next)
			else if (!NEEDED[parent]!.includes(type)) {
				data.write('free', start + 4, 'latin1')
				data.fill(0, body, next)
			} else if (type === 'hdlr') {
				handler = text(body + 8)
				// The name of the track is free text.
				data.fill(0, Math.min(body + 24, next), next)
			} else if (type === 'stsd' || type === 'dref') walk(body + 8, next, type)
			else if (NEEDED[type]) {
				if (type === 'trak') [handler, entries] = ['', []]
				walk(body, next, type)
				const codecs = TRACKS[handler]
				if (type === 'trak' && !(codecs && entries.every(entry => codecs.includes(entry)))) throw new FileProblem(OTHER_TRACK)
			}
			start = next
		}
		// Too short for a box; QuickTime closes a list with four zeros.
		data.fill(0, start, end)
	}
	walk(0, data.length, 'file')
	return data
}

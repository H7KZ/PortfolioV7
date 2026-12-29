import fs from 'node:fs/promises'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { cleanVideo } from '../../src/media/video'

const box = (type: string, ...children: (Buffer | string)[]) => {
	const body = Buffer.concat(children.map(child => (typeof child === 'string' ? Buffer.from(child, 'latin1') : child)))
	const head = Buffer.alloc(8)
	head.writeUInt32BE(body.length + 8)
	head.write(type, 4, 'latin1')
	return Buffer.concat([head, body])
}
const sized = (size: number, type: string, rest = '') => {
	const head = Buffer.alloc(8)
	head.writeUInt32BE(size)
	head.write(type, 4, 'latin1')
	return Buffer.concat([head, Buffer.from(rest, 'latin1')])
}
const longBox = (type: string, child: Buffer) => Buffer.concat([sized(1, type), Buffer.from([0, 0, 0, 0, 0, 0, 0, child.length + 16]), child])
const zeros = (count: number) => '\0'.repeat(count)

const ftyp = box('ftyp', 'isom', zeros(4), 'isomavc1')
const PLACE = '\0\x12\x15\xc7+50.0755+014.4378/'
const xyz = box('\xa9xyz', PLACE)
const hdlr = box('hdlr', zeros(8), 'mdta', zeros(13))
const keys = (...names: string[]) => box('keys', zeros(4), `\0\0\0${String.fromCharCode(names.length)}`, ...names.map(name => box('mdta', name)))
const track = (handler: string, entry: string, ...inside: Buffer[]) =>
	box(
		'trak',
		box('mdia', box('hdlr', zeros(8), handler, zeros(13)), box('minf', box('stbl', box('stsd', zeros(4), '\0\0\0\x01', box(entry, zeros(8)))))),
		...inside
	)
const film = track('vide', 'avc1')
const mp4 = (...parts: Buffer[]) => Buffer.concat([ftyp, ...parts])

const REFUSED = /neither picture nor sound, and such a track can say where it was recorded/
const UNREADABLE = /structure of this video cannot be read/

/** Every box of these places by its type, to compare what a player finds before and after. */
function types(data: Buffer, from = 0, end = data.length): string[] {
	const found: string[] = []
	const sizeAt = (start: number) => (data.readUInt32BE(start) === 1 ? data.readUInt32BE(start + 12) : data.readUInt32BE(start) || end)
	for (let start = from; start + 8 <= end; start += sizeAt(start)) {
		const type = data.toString('latin1', start + 4, start + 8)
		found.push(type)
		if (['moov', 'trak', 'mdia', 'minf', 'stbl'].includes(type)) found.push(...types(data, start + 8, start + sizeAt(start)))
	}
	return found
}

describe('the notes of a video', () => {
	const NOTES: [string, Buffer][] = [
		['of Android', box('udta', xyz)],
		['of 3GPP', box('udta', box('loci', zeros(6), 'Prague 50.0755\0', zeros(13)))],
		['of an iPhone', box('meta', hdlr, keys('com.apple.quicktime.location.ISO6709'), box('ilst', '+50.0755+014.4378/'))],
		[
			'of iTunes with a free name',
			box('udta', box('meta', zeros(4), hdlr, box('ilst', box('----', box('name', zeros(4), 'PLACE'), box('data', '50.0755')))))
		],
		['in XMP', box('uuid', '\xbe\x7a\xcf\xcb\x97\xa9\x42\xe8\x9c\x71\x99\x94\x91\xe3\xaf\xac<exif:GPSLatitude>50.0755</exif:GPSLatitude>')],
		['in XMP of QuickTime', box('XMP_', '<photoshop:City>50.0755</photoshop:City>')],
		['in unused space', box('free', 'freeGPS 50.0755')],
		['in skipped space', box('skip', '50.0755')],
		['of a kind nobody knows yet', box('zzzz', '50.0755')],
		['with a long size', longBox('uuid', box('abcd', '50.0755'))]
	]

	it.each(NOTES)('%s are blank in every place, and nothing else moves', (_, note) => {
		const inTrack = box('trak', film.subarray(8), note)
		const dirty = mp4(note, box('moov', box('mvhd', zeros(100)), note, inTrack, note), box('mdat', 'the film'), note)
		const clean = cleanVideo(dirty)
		expect(clean).toHaveLength(dirty.length)
		expect(clean.includes('50.0755')).toBe(false)
		expect(clean.indexOf('the film')).toBe(dirty.indexOf('the film'))
		const known = (all: string[]) => all.filter(type => type !== 'free')
		expect(known(types(clean))).toEqual(['ftyp', 'moov', 'mvhd', 'trak', 'mdia', 'hdlr', 'minf', 'stbl', 'stsd', 'mdat'])
		expect(types(clean).filter(type => type === 'free')).toHaveLength(5)
		expect(cleanVideo(clean).equals(clean)).toBe(true)
	})

	it('are blank in the parts of a film that is sent in pieces, and in the names of its tracks', () => {
		const named = box(
			'trak',
			box(
				'mdia',
				box('hdlr', zeros(8), 'vide', zeros(12), 'Camera at 50.0755\0'),
				box('minf', box('stbl', box('stsd', zeros(4), '\0\0\0\x01', box('avc1'))))
			)
		)
		const clean = cleanVideo(
			mp4(box('moov', named), box('moof', box('mfhd', zeros(8)), box('traf', box('tfhd', zeros(8)), box('udta', '50.0755'))), box('mdat', 'x'))
		)
		expect(clean.includes('50.0755')).toBe(false)
		expect(clean.includes('tfhd')).toBe(true)
	})

	it('are blank where a track names the file it came from', () => {
		const source = box('dinf', box('dref', zeros(4), '\0\0\0\x01', box('alis', '\0\0\0\x01', 'Disk:Users:somebody:Client:film.mov')))
		const from = box(
			'trak',
			box('mdia', box('hdlr', zeros(8), 'vide', zeros(13)), box('minf', source, box('stbl', box('stsd', zeros(4), '\0\0\0\x01', box('avc1', zeros(8))))))
		)
		const dirty = mp4(box('moov', from), box('mdat', 'the film'))
		const clean = cleanVideo(dirty)
		expect(clean.includes('somebody')).toBe(false)
		expect(clean).toHaveLength(dirty.length)
		expect(clean.includes('\0\0\0\x01alis') || clean.includes('alis\0\0\0\x01')).toBe(true)
		expect(cleanVideo(clean).equals(clean)).toBe(true)
	})

	it('that are not there change no byte, also not in the films of the projects', async () => {
		const plain = mp4(box('moov', film, track('soun', 'mp4a')), sized(0, 'mdat', '\xa9xyz loci'))
		expect(cleanVideo(plain).equals(plain)).toBe(true)

		const assets = path.resolve(import.meta.dirname, '../../../../docs/redesign/assets')
		const films = (await fs.readdir(assets)).filter(name => name.endsWith('.mp4'))
		expect(films.length).toBeGreaterThan(0)
		for (const name of films) {
			const data = await fs.readFile(path.join(assets, name))
			const clean = cleanVideo(data)
			const kept = types(data).filter(type => !['udta', 'free', 'iods', 'tref'].includes(type))
			expect(
				types(clean).filter(type => type !== 'free'),
				name
			).toEqual(kept)
			expect(clean, name).toHaveLength(data.length)
		}
	})
})

describe('a track that is neither picture nor sound', () => {
	it.each([
		['an action camera', track('meta', 'gpmd')],
		['the motion of a camera', track('meta', 'camm')],
		['timed notes of an iPhone', track('meta', 'mebx')],
		['subtitles, where a drone writes its position', track('sbtl', 'tx3g')],
		['a time code', track('tmcd', 'tmcd')],
		['a picture track that holds something else', track('vide', 'camm')],
		['data that lists no format', box('trak', box('mdia', box('hdlr', zeros(8), 'meta', zeros(13))))],
		['a track that does not say what it is', box('trak', box('tkhd', zeros(80)))]
	])('is refused: %s', (_, extra) => expect(() => cleanVideo(mp4(box('moov', film, extra)))).toThrow(REFUSED))

	it.each(['gps ', 'cmov'])('is refused like a list "%s" of data that lies in the film', type => {
		expect(() => cleanVideo(mp4(box('moov', film, box(type, zeros(20))), box('mdat', 'freeGPS')))).toThrow(REFUSED)
	})

	it('is refused with a message that the admin does not cut up', () => {
		expect.assertions(1)
		try {
			cleanVideo(mp4(box('moov', track('meta', 'gpmd'))))
		} catch (error) {
			expect((error as Error).message).not.toContain(':')
		}
	})
})

describe('a video whose sizes make no sense is refused', () => {
	it.each([
		['larger than the file', mp4(sized(0xffffffff, 'moov', 'abc'))],
		['larger than the box around it', mp4(box('moov', sized(500, 'trak', 'abc')), box('mdat', zeros(1000)))],
		['smaller than its own header', mp4(sized(4, 'moov', zeros(50)))],
		['zero inside another box', mp4(box('moov', sized(0, 'udta', xyz.toString('latin1'))))],
		['a long size beyond every file', mp4(sized(1, 'moov', '\xff'.repeat(8)))]
	])('%s', (_, data) => expect(() => cleanVideo(data)).toThrow(UNREADABLE))

	it('without much work, also when many megabytes are made of the smallest boxes or of boxes in boxes', () => {
		const small = mp4(Buffer.concat(Array.from({ length: 200_000 }, () => box('free'))))
		const deep = Buffer.alloc(8 * 100_000)
		for (let start = 0; start < deep.length; start += 8) {
			deep.writeUInt32BE(deep.length - start, start)
			deep.write('trak', start + 4, 'latin1')
		}
		const began = performance.now()
		expect(() => cleanVideo(small)).toThrow(UNREADABLE)
		expect(types(cleanVideo(mp4(box('moov', box('udta', deep)))))).toEqual(['ftyp', 'moov', 'free'])
		expect(performance.now() - began).toBeLessThan(1000)
	})
})

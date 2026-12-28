import fs from 'node:fs/promises'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { refuseLocation } from '../../src/media/video'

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

const XMP_ID = '\xbe\x7a\xcf\xcb\x97\xa9\x42\xe8\x9c\x71\x99\x94\x91\xe3\xaf\xac'
const xmp = (inside: string) => `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF><rdf:Description rdf:about="" ${inside}</rdf:Description></rdf:RDF></x:xmpmeta>`
const EXPORT = xmp(
	'xmlns:exif="http://ns.adobe.com/exif/1.0/" xmp:CreatorTool="Adobe Premiere Pro" xmpDM:shotLocation="" creatorAtom:uncProjectPath="D:/location gps/City.prproj"><photoshop:City/><dc:title>GPS location</dc:title>'
)

const LOCATION = /says where it was recorded, or holds data that can say it/
const UNREADABLE = /structure of this video cannot be read/

describe('a video that says where it was recorded is refused', () => {
	it.each([
		['a phone with Android', mp4(box('mdat', 'film'), box('moov', film, box('udta', xyz)))],
		['a camera', mp4(box('moov', film, box('udta', box('loci', zeros(6), 'Prague\0', zeros(13)))))],
		['a dash camera', mp4(box('moov', film, box('gps ', zeros(8))))],
		['the notes of one track', mp4(box('moov', track('vide', 'avc1', box('udta', xyz))))],
		['an iPhone', mp4(box('moov', film, box('meta', hdlr, keys('com.apple.quicktime.make', 'com.apple.quicktime.location.ISO6709'))))],
		['an iPhone, after another program saved it as MP4', mp4(box('moov', film, box('meta', zeros(4), hdlr, keys('com.apple.quicktime.location.name'))))],
		['ffmpeg, which kept the key', mp4(box('moov', film, box('udta', box('meta', zeros(4), hdlr, keys('location-eng')))))],
		['iTunes', mp4(box('moov', film, box('udta', box('meta', zeros(4), hdlr, box('ilst', xyz)))))],
		[
			'iTunes, in a note with a free name',
			mp4(box('moov', film, box('udta', box('meta', zeros(4), hdlr, box('ilst', box('----', box('name', zeros(4), 'GPS_LATITUDE')))))))
		],
		['long box sizes', mp4(longBox('moov', box('udta', xyz)))],
		['XMP with coordinates', mp4(box('moov', film), box('uuid', XMP_ID, xmp('exif:GPSLatitude="50,4.5N">')))],
		['XMP with a town, inside the notes', mp4(box('moov', film, box('udta', box('XMP_', xmp('><photoshop:City>Praha</photoshop:City>')))))],
		['XMP with a named place', mp4(box('uuid', XMP_ID, xmp('><Iptc4xmpExt:LocationName>\n<rdf:Alt> <rdf:li xml:lang="x-default">Praha</rdf:li>')))],
		['XMP in two bytes per letter', mp4(box('uuid', XMP_ID, Buffer.from(xmp('xmpDM:shotLocation="Praha">'), 'utf16le')))],
		['XMP too long to read', mp4(box('moov', film), box('uuid', XMP_ID, EXPORT, ' '.repeat(1_100_000)))]
	])('from %s', (_, data) => expect(() => refuseLocation(data)).toThrow(LOCATION))

	it.each([
		['an action camera', track('meta', 'gpmd')],
		['the motion of a camera', track('meta', 'camm')],
		['timed notes of an iPhone', track('meta', 'mebx')],
		['subtitles, where a drone writes its position', track('sbtl', 'tx3g')],
		['a time code', track('tmcd', 'tmcd')],
		['a picture track that holds something else', track('vide', 'camm')],
		['data that lists no format', box('trak', box('mdia', box('hdlr', zeros(8), 'meta', zeros(13))))],
		['a track that does not say what it is', box('trak', box('tkhd', zeros(80)))]
	])('when it has a track with %s', (_, extra) => expect(() => refuseLocation(mp4(box('moov', film, extra)))).toThrow(LOCATION))

	it('with a message that the admin does not cut up', () => {
		expect.assertions(1)
		try {
			refuseLocation(mp4(box('moov', box('udta', xyz))))
		} catch (error) {
			expect((error as Error).message).not.toContain(':')
		}
	})
})

describe('a video without a place is taken', () => {
	it.each([
		['with picture and sound', mp4(box('moov', film, track('soun', 'mp4a')), box('mdat', 'x'))],
		[
			'with other notes',
			mp4(
				box(
					'moov',
					film,
					box('udta', box('\xa9too', 'Lavf'), box('name', 'My location'), zeros(4)),
					box('meta', hdlr, keys('com.apple.quicktime.make'))
				)
			)
		],
		['exported with XMP that names no place', mp4(box('moov', film, box('udta', box('XMP_', EXPORT))), box('uuid', XMP_ID, EXPORT))],
		['with these letters only in the film', mp4(box('moov', film), box('mdat', '\0\0\0\x20\xa9xyz', PLACE))],
		['whose film goes on to the end of the file', mp4(box('moov', film), sized(0, 'mdat', '\xa9xyz loci'))]
	])('%s', (_, data) => expect(() => refuseLocation(data)).not.toThrow())

	it('as every film of the projects', async () => {
		const assets = path.resolve(import.meta.dirname, '../../../../docs/redesign/assets')
		const films = (await fs.readdir(assets)).filter(name => name.endsWith('.mp4'))
		expect(films.length).toBeGreaterThan(0)
		for (const name of films) expect(refuseLocation(await fs.readFile(path.join(assets, name))), name).toBeUndefined()
	})
})

describe('a video whose sizes make no sense is refused', () => {
	it.each([
		['larger than the file', mp4(sized(0xffffffff, 'moov', 'abc'))],
		['larger than the box around it', mp4(box('moov', sized(500, 'udta', 'abc')), box('mdat', zeros(1000)))],
		['smaller than its own header', mp4(sized(4, 'moov', zeros(50)))],
		['compressed, so that nobody can look', mp4(box('moov', box('cmov', zeros(20))))],
		['zero inside another box', mp4(box('moov', sized(0, 'udta', xyz.toString('latin1'))))],
		['a long size beyond every file', mp4(sized(1, 'moov', '\xff'.repeat(8)))]
	])('%s', (_, data) => expect(() => refuseLocation(data)).toThrow(UNREADABLE))

	it('without much work, also when many megabytes are made of the smallest boxes or of boxes in boxes', () => {
		const small = mp4(Buffer.concat(Array.from({ length: 200_000 }, () => box('free'))))
		const deep = Buffer.alloc(8 * 100_000)
		for (let start = 0; start < deep.length; start += 8) {
			deep.writeUInt32BE(deep.length - start, start)
			deep.write('udta', start + 4, 'latin1')
		}
		const began = performance.now()
		expect(() => refuseLocation(small)).toThrow(UNREADABLE)
		expect(() => refuseLocation(mp4(deep))).toThrow(UNREADABLE)
		for (const part of ['Location', '<a:City ', ' a:City', '<a:City><b>', '<a:City>   '])
			expect(() => refuseLocation(mp4(box('uuid', XMP_ID, ' a:', part.repeat(900_000 / part.length))))).not.toThrow()
		expect(performance.now() - began).toBeLessThan(1000)
	})
})

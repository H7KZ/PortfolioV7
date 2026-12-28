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
const track = (...entries: Buffer[]) => box('trak', box('mdia', box('minf', box('stbl', box('stsd', zeros(4), '\0\0\0\x01', ...entries)))))
const mp4 = (...parts: Buffer[]) => Buffer.concat([ftyp, ...parts])

const LOCATION = /says where it was recorded, and every file here is public/
const UNREADABLE = /structure of this video cannot be read/

describe('a video that says where it was recorded is refused', () => {
	it.each([
		['a phone with Android', mp4(box('mdat', 'film'), box('moov', box('mvhd', zeros(100)), box('udta', xyz)))],
		['a camera', mp4(box('moov', box('udta', box('loci', zeros(6), 'Prague\0', zeros(13)))))],
		['one track of it', mp4(box('moov', box('trak', box('udta', xyz))))],
		['an iPhone', mp4(box('moov', box('meta', hdlr, keys('com.apple.quicktime.make', 'com.apple.quicktime.location.ISO6709'))))],
		['an iPhone, after another program saved it as MP4', mp4(box('moov', box('meta', zeros(4), hdlr, keys('com.apple.quicktime.location.name'))))],
		['iTunes', mp4(box('moov', box('udta', box('meta', zeros(4), hdlr, box('ilst', xyz)))))],
		['an action camera', mp4(box('moov', track(box('gpmd', zeros(8)))))],
		['a file with long box sizes', mp4(longBox('moov', box('udta', xyz)))]
	])('from %s', (_, data) => expect(() => refuseLocation(data)).toThrow(LOCATION))

	it('with a message that the admin does not cut up', () => {
		try {
			refuseLocation(mp4(box('moov', box('udta', xyz))))
		} catch (error) {
			expect((error as Error).message).not.toContain(':')
		}
	})
})

describe('a video without a place is taken', () => {
	it.each([
		[
			'with other notes',
			mp4(box('moov', box('udta', box('\xa9too', 'Lavf'), zeros(4)), box('meta', hdlr, keys('com.apple.quicktime.make'))), box('mdat', 'x'))
		],
		['with these letters only in the film', mp4(box('moov', track(box('avc1', '\xa9xyz loci location'))), box('mdat', '\0\0\0\x20\xa9xyz', PLACE))],
		['whose film goes on to the end of the file', mp4(box('moov'), sized(0, 'mdat', '\xa9xyz loci'))]
	])('%s', (_, data) => expect(() => refuseLocation(data)).not.toThrow())
})

describe('a video whose sizes make no sense is refused', () => {
	it.each([
		['larger than the file', mp4(sized(0xffffffff, 'moov', 'abc'))],
		['larger than the box around it', mp4(box('moov', sized(500, 'udta', 'abc')), box('mdat', zeros(1000)))],
		['smaller than its own header', mp4(sized(4, 'moov', zeros(50)))],
		['zero inside another box', mp4(box('moov', sized(0, 'udta', xyz.toString('latin1'))))],
		['a long size beyond every file', mp4(sized(1, 'moov', '\xff'.repeat(8)))]
	])('%s', (_, data) => expect(() => refuseLocation(data)).toThrow(UNREADABLE))

	it('without much work, also when 20 MB are made of the smallest boxes or of boxes in boxes', () => {
		const small = mp4(Buffer.concat(Array.from({ length: 200_000 }, () => box('free'))))
		const deep = Buffer.alloc(8 * 100_000)
		for (let start = 0; start < deep.length; start += 8) {
			deep.writeUInt32BE(deep.length - start, start)
			deep.write('udta', start + 4, 'latin1')
		}
		const began = performance.now()
		expect(() => refuseLocation(small)).toThrow(UNREADABLE)
		expect(() => refuseLocation(mp4(deep))).toThrow(UNREADABLE)
		expect(performance.now() - began).toBeLessThan(1000)
	})
})

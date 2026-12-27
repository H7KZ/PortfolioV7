import sharp, { type Sharp } from 'sharp'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fileKind, preparePicture, sharpInTurn } from '../../src/media/picture'
import config from '../../src/payload.config'

const plain = (width: number, height: number) => sharp({ create: { width, height, channels: 3, background: '#357' } })

/** A photo as a phone saves it: lying on its side, with the place and the camera in it. */
const phonePhoto = (width = 2000, height = 1500) =>
	plain(width, height)
		.jpeg()
		.withMetadata({
			orientation: 6,
			exif: {
				IFD0: { Make: 'PhoneMaker', Model: 'Phone 1', Artist: 'Somebody' },
				IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '50/1 5/1 0/1', GPSLongitudeRef: 'E', GPSLongitude: '14/1 25/1 0/1' }
			}
		})
		.toBuffer()

const animation = () =>
	sharp(
		// The types of sharp do not know that a frame may be described like this.
		[1, 2, 3].map(step => ({ create: { width: 900, height: 20, channels: 3 as const, background: { r: step * 80, g: 0, b: 0 } } })) as never,
		{ join: { animated: true } }
	)

describe('a picture on upload', () => {
	it('loses the place, the camera and the name, and stands upright', async () => {
		const photo = await phonePhoto()
		expect(photo.includes('PhoneMaker')).toBe(true)

		const { data } = await preparePicture(photo)
		const metadata = await sharp(data).metadata()
		expect([metadata.width, metadata.height]).toEqual([1500, 2000])
		expect(metadata.exif ?? metadata.xmp ?? metadata.iptc ?? metadata.orientation).toBeUndefined()
		for (const word of ['PhoneMaker', 'Phone 1', 'Somebody', 'Exif']) expect(data.includes(word), word).toBe(false)
	})

	it('gets upright WebP copies of 800 and 1600 px without notes', async () => {
		const { variants } = await preparePicture(await phonePhoto(3000, 2500))
		const copies = await Promise.all(variants.map(async ({ data }) => sharp(data).metadata()))
		expect(copies.map(({ format, width, height, exif }) => ({ format, width, height, exif }))).toEqual([
			{ format: 'webp', width: 800, height: 960, exif: undefined },
			{ format: 'webp', width: 1600, height: 1920, exif: undefined }
		])
		expect(variants.map(({ width }) => width)).toEqual([800, 1600])
	})

	it('gets no copy that is not smaller than itself', async () => {
		const widths = async (width: number) => (await preparePicture(await plain(width, 10).png().toBuffer())).variants.map(variant => variant.width)
		expect(await widths(800)).toEqual([])
		expect(await widths(801)).toEqual([800])
		expect(await widths(1601)).toEqual([800, 1600])
	})

	it('keeps the bytes of a PNG that carries no notes and cleans one that does', async () => {
		const clean = await plain(100, 100).png().toBuffer()
		expect((await preparePicture(clean)).data).toBe(clean)
		const noted = await plain(100, 100)
			.png()
			.withExif({ IFD0: { Artist: 'Somebody' } })
			.toBuffer()
		expect((await sharp((await preparePicture(noted)).data).metadata()).exif).toBeUndefined()
	})

	it('keeps an animation moving', async () => {
		for (const input of [await animation().gif().toBuffer(), await animation().webp().toBuffer()]) {
			const { data, variants } = await preparePicture(input)
			expect(variants).toEqual([])
			expect((await sharp(data).metadata()).pages).toBe(3)
		}
	})

	it.each([
		['png', 7100, 7100, /has 51 megapixels\. The most for PNG is 50/],
		['webp', 5100, 5000, /has 26 megapixels\. The most for WEBP is 25/],
		['avif', 3400, 3000, /has 11 megapixels\. The most for AVIF is 10/]
	] as const)('is refused when a %s is too large for the memory of the CMS', async (format, width, height, message) => {
		const large = await plain(width, height).toFormat(format, { effort: 1 }).toBuffer()
		await expect(preparePicture(large)).rejects.toThrow(message)
	})

	it('counts every frame of an animation', async () => {
		const frame = (step: number) => ({ create: { width: 1000, height: 1000, channels: 3 as const, background: { r: step * 9, g: 0, b: 0 } } })
		const long = await sharp(Array.from({ length: 26 }, (_, step) => frame(step)) as never, { join: { animated: true } })
			.gif({ effort: 1 })
			.toBuffer()
		await expect(preparePicture(long)).rejects.toThrow(/has 26 megapixels\. The most for GIF is 25/)
	})

	it.each(['jpeg', 'png', 'webp', 'avif', 'gif'] as const)('is refused when a %s breaks off in the middle', async format => {
		const noise = sharp({ create: { width: 300, height: 200, channels: 3, noise: { type: 'gaussian', mean: 128, sigma: 40 }, background: '#000' } })
		const whole = await noise.toFormat(format).toBuffer()
		const half = whole.subarray(0, Math.floor(whole.length / 2))
		await expect(fileKind(half).then(() => preparePicture(half))).rejects.toThrow(/damaged|Upload a JPEG/)
	})
})

describe('the kind of a file', () => {
	it('comes from its content', async () => {
		for (const format of ['jpeg', 'png', 'webp', 'avif', 'gif'] as const) {
			expect(await fileKind(await plain(10, 10).toFormat(format).toBuffer()), format).toBe('picture')
		}
		expect(await fileKind(Buffer.from('%PDF-1.7\n'))).toBe('pdf')
		expect(await fileKind(Buffer.from('\0\0\0\x20ftypisom\0\0\x02\0', 'latin1'))).toBe('video')
	})

	it('is refused for what browsers do not show', async () => {
		const refused = {
			tiff: await plain(10, 10).tiff().toBuffer(),
			svg: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>'),
			heic: Buffer.from('\0\0\0\x20ftypheic\0\0\0\0mif1heic', 'latin1'),
			text: Buffer.from('hello'),
			empty: Buffer.alloc(0)
		}
		for (const [name, data] of Object.entries(refused)) await expect(fileKind(data), name).rejects.toThrow(/Upload a JPEG, PNG/)
	})
})

/** The most pictures that were being read or written at the same moment. The counters of sharp are not exact while a job starts. */
function watchSharp() {
	let [now, most] = [0, 0]
	for (const method of ['toBuffer', 'stats'] as const) {
		const work = sharp.prototype[method] as (...args: unknown[]) => Promise<never>
		vi.spyOn(sharp.prototype, method as 'stats').mockImplementation(async function (this: Sharp, ...args: unknown[]) {
			most = Math.max(most, ++now)
			try {
				return await work.apply(this, args)
			} finally {
				now--
			}
		})
	}
	return () => most
}

describe('several pictures at once', () => {
	afterEach(() => vi.restoreAllMocks())

	it('are worked on one after another, also after a damaged one', async () => {
		const [photo, webp] = [await phonePhoto(), await plain(900, 600).webp().toBuffer()]
		const most = watchSharp()
		const results = await Promise.allSettled([photo, photo.subarray(0, photo.length / 2), webp, photo].map(preparePicture))
		expect(results.map(({ status }) => status)).toEqual(['fulfilled', 'rejected', 'fulfilled', 'fulfilled'])
		expect(most()).toBe(1)
	})

	it('also when Payload writes one of them anew', async () => {
		const [photo, webp] = [await phonePhoto(), await plain(2000, 1500).webp().toBuffer()]
		const most = watchSharp()
		const rewrite = async () => sharpInTurn(webp, { animated: true }).rotate().toBuffer({ resolveWithObject: true })
		const [, rewritten] = await Promise.all([preparePicture(photo), rewrite(), rewrite(), preparePicture(photo)])
		expect(rewritten.info.width).toBe(2000)
		expect(most()).toBe(1)
		expect((await config).sharp).toBe(sharpInTurn)
	})
})

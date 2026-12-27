import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { fileKind, preparePicture } from '../../src/media/picture'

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

describe('several pictures at once', () => {
	it('are worked on one after another, also after a damaged one', async () => {
		const photo = await phonePhoto()
		let most = 0
		const count = () => {
			const { queue, process } = sharp.counters()
			most = Math.max(most, queue + process)
		}
		sharp.queue.on('change', count)
		const results = await Promise.allSettled([photo, photo.subarray(0, photo.length / 2), photo, photo].map(preparePicture))
		sharp.queue.off('change', count)
		expect(results.map(({ status }) => status)).toEqual(['fulfilled', 'rejected', 'fulfilled', 'fulfilled'])
		expect(most).toBe(1)
	})
})

import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { deleteVariants, KEEP_NAME, prepareUpload, saveVariants } from '../../src/media/hooks'

let directory: string
beforeEach(async () => void (directory = await fs.mkdtemp(path.join(os.tmpdir(), 'media-'))))
afterEach(() => fs.rm(directory, { recursive: true, force: true }))

const picture = (width = 2000) =>
	sharp({ create: { width, height: 100, channels: 3, background: '#357' } })
		.png()
		.toBuffer()
const pdf = Buffer.from('%PDF-1.7\n')

interface Setup {
	role?: string
	old?: { id?: number; filename?: string; mimeType: string }
	pages?: object[]
	others?: object[]
}

function request({ role = 'admin', old, others = [], pages = [] }: Setup = {}, file?: { data: Buffer; name?: string }) {
	return {
		user: { role },
		context: {} as Record<string, unknown>,
		file: file && { name: 'photo.png', mimetype: 'image/png', size: file.data.length, ...file },
		payload: {
			collections: { media: { config: { upload: { staticDir: directory } } } },
			db: { findOne: async () => old },
			find: async ({ collection }: { collection: string }) => ({ docs: collection === 'pages' ? pages : others }),
			config: {
				globals: [],
				collections: [
					{
						slug: 'pages',
						labels: { singular: 'Page' },
						admin: { useAsTitle: 'title' },
						flattenedFields: [
							{ name: 'picture', label: 'Picture', type: 'upload', relationTo: 'media' },
							{ name: 'link', label: 'Link', type: 'text' }
						]
					}
				]
			}
		}
	}
}

const upload = (req: object) => Promise.resolve(prepareUpload({ args: {}, operation: 'create', req, overrideAccess: false } as never))
const replace = (mimeType: string, data: Buffer) =>
	Promise.resolve(prepareUpload({ args: { id: 1 }, operation: 'update', req: request({ old: { mimeType } }, { data }), overrideAccess: false } as never))

describe('an uploaded picture', () => {
	it('has its copies next to it and listed the way the web reads them', async () => {
		const req = request({}, { data: await picture() })
		await upload(req)
		const data = (await saveVariants({ data: { filename: 'photo-1.png' }, req } as never)) as { formats: Record<string, string> }
		expect(Object.keys(data.formats)).toEqual(['webp800', 'webp1600'])
		for (const name of Object.values(data.formats)) expect(name).toMatch(/^photo-1-(800|1600)-[0-9a-f]{8}\.webp$/)
		expect((await fs.readdir(directory)).sort()).toEqual(Object.values(data.formats).sort())
	})

	it('that replaces another one never keeps the old copies', async () => {
		const req = request({ old: { mimeType: 'image/avif' } }, { data: await picture(300) })
		await prepareUpload({ args: { id: 1 }, operation: 'update', req, overrideAccess: false } as never)
		expect(await saveVariants({ data: { filename: 'photo.png', formats: { avif: 'old.avif' } }, req } as never)).toMatchObject({ formats: null })
	})

	it('leaves the copies alone when only the description changes', async () => {
		const data = { formats: { avif: 'old.avif' } }
		expect(await saveVariants({ data, req: request() } as never)).toBe(data)
	})

	it('gets a name the site can serve', async () => {
		const req = request({}, { data: await picture(10), name: 'a..b...png' })
		await upload(req)
		expect(req.file!.name).toMatch(/^a\.b-[0-9a-f]{8}\.png$/)
		const hidden = request({}, { data: await picture(10), name: '.photo.png' })
		await upload(hidden)
		expect(hidden.file!.name).toMatch(/^photo-[0-9a-f]{8}\.png$/)
	})

	it('is not touched for somebody who may not upload', async () => {
		const data = Buffer.from('not a picture')
		const req = request({ role: 'reader' }, { data })
		await upload(req)
		expect(req.file!.data).toBe(data)
	})
})

describe('the name of an uploaded file', () => {
	const nameOf = async (name: string, data: Buffer) => {
		const req = request({}, { data, name })
		await upload(req)
		return req.file as { name: string; mimetype: string }
	}
	const jpeg = (background: string) =>
		sharp({ create: { width: 20, height: 20, channels: 3, background } })
			.jpeg()
			.toBuffer()

	it('ends with what the file is, because the site knows a file by its ending', async () => {
		const photo = await jpeg('#357')
		for (const name of ['photo.jfif', 'photo', 'photo.JPG', 'photo.png']) {
			expect(await nameOf(name, photo), name).toMatchObject({ name: expect.stringMatching(/^photo-[0-9a-f]{8}\.jpg$/), mimetype: 'image/jpeg' })
		}
		const film = Buffer.from('\0\0\0\x14ftypisom\0\0\x02\0isom', 'latin1')
		expect(await nameOf('film.png', film)).toMatchObject({ name: expect.stringMatching(/^film-[0-9a-f]{8}\.mp4$/), mimetype: 'video/mp4' })
		expect(await nameOf('cv', pdf)).toMatchObject({ name: expect.stringMatching(/^cv-[0-9a-f]{8}\.pdf$/), mimetype: 'application/pdf' })
	})

	it('of a video comes from what is left without its notes', async () => {
		const film = (place: string) => Buffer.from(`\0\0\0\x0cftypisom\0\0\0\x0cudta${place}`, 'latin1')
		const [here, there] = [await nameOf('a.mp4', film('+50.')), await nameOf('a.mp4', film('+49.'))]
		expect(here.name).toBe(there.name)
		expect((here as unknown as { data: Buffer }).data.toString('latin1')).toBe('\0\0\0\x0cftypisom\0\0\0\x0cfree\0\0\0\0')
	})

	it('is another one for another content and the same one for the same', async () => {
		const [first, second, again] = [
			await nameOf('photo.jpg', await jpeg('#357')),
			await nameOf('photo.jpg', await jpeg('#753')),
			await nameOf('photo.jpg', await jpeg('#357'))
		]
		expect(first.name).not.toBe(second.name)
		expect(first.name).toBe(again.name)
	})

	it('has room for the ending and the copies, however long it was', async () => {
		const { name } = await nameOf(`${'č'.repeat(300)}.jpg`, await jpeg('#357'))
		expect(name).toMatch(/^č+-[0-9a-f]{8}\.jpg$/)
		expect(Buffer.byteLength(name)).toBeLessThan(200)
	})

	it('stays as it is for the starting content, which its texts name, and still gets the copies', async () => {
		const req = request({}, { data: await picture(), name: 'post-traefik.png' })
		Object.assign(req.context, KEEP_NAME)
		await upload(req)
		expect(req.file!.name).toBe('post-traefik.png')
		expect(req.context.variants).toHaveLength(2)
	})
})

describe('a file is refused before the old one is deleted', () => {
	it('when it is of another kind', async () => {
		await expect(replace('application/pdf', await picture(10))).rejects.toThrow(/is a PDF, so only another PDF/)
		await expect(replace('image/png', pdf)).rejects.toThrow(/only another picture/)
		await expect(replace('application/pdf', pdf)).resolves.toBeUndefined()
	})

	it('when a text links to its address, which a new file changes', async () => {
		const old = { id: 1, filename: 'price list.pdf', mimeType: 'application/pdf' }
		const withPages = (...pages: object[]) =>
			prepareUpload({ args: { id: 1 }, operation: 'update', req: request({ old, pages }, { data: pdf }), overrideAccess: false } as never)
		const linked = { title: 'Services', link: 'https://site.test/media/price%20list.pdf' }
		await expect(Promise.resolve(withPages(linked))).rejects.toThrow(
			'price list.pdf is linked by its address, and a new file gets a new one. Upload the new file as another one, link to that instead, then delete this one. Linked in Page "Services", Link.'
		)
		// A field that shows the file follows it by itself.
		await expect(Promise.resolve(withPages({ title: 'Services', picture: 1 }))).resolves.toBeUndefined()
	})

	it('when it is a video with a track of camera data', async () => {
		await expect(replace('video/mp4', Buffer.from('\0\0\0\x0cftypisom\0\0\0\x10moov\0\0\0\x08trak', 'latin1'))).rejects.toThrow(/neither picture nor sound/)
	})

	it('when the disk is full', async () => {
		vi.spyOn(fs, 'statfs').mockResolvedValue({ bavail: 10, bsize: 4096 } as never)
		await expect(replace('application/pdf', pdf)).rejects.toThrow(/almost full/)
	})

	it('when it is sent for many documents at once', async () => {
		const args = { args: { where: {} }, operation: 'update', req: request({}, { data: pdf }), overrideAccess: false }
		await expect(Promise.resolve(prepareUpload(args as never))).rejects.toThrow(/one file at a time/)
	})
})

describe('the copies of a deleted picture', () => {
	it('go with it, except those another document uses', async () => {
		const names = ['own.webp', 'a-file-itself.webp', 'shared.webp']
		for (const name of names) await fs.writeFile(path.join(directory, name), 'x')
		const outside = path.join(directory, '..', `outside-${path.basename(directory)}.webp`)
		await fs.writeFile(outside, 'x')

		const req = request({ others: [{ filename: 'a-file-itself.webp' }, { filename: 'b.png', formats: { webp800: 'shared.webp' } }] })
		const formats = { avif: null, webp800: names[0], avif800: names[1], webp1600: names[2], avif1600: `../${path.basename(outside)}` }
		await deleteVariants({ doc: { id: 1, formats }, req } as never)
		expect((await fs.readdir(directory)).sort()).toEqual(['a-file-itself.webp', 'shared.webp'])
		await fs.rm(outside)
	})
})

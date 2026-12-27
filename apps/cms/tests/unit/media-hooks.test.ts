import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { deleteVariants, prepareUpload, saveVariants } from '../../src/media/hooks'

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
	old?: { mimeType: string }
	others?: object[]
}

function request({ role = 'admin', old, others = [] }: Setup = {}, file?: { data: Buffer; name?: string }) {
	return {
		user: { role },
		context: {} as Record<string, unknown>,
		file: file && { name: 'photo.png', mimetype: 'image/png', size: file.data.length, ...file },
		payload: {
			collections: { media: { config: { upload: { staticDir: directory } } } },
			db: { findOne: async () => old },
			find: async () => ({ docs: others })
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
		expect(req.file!.name).toBe('a.b.png')
	})

	it('is not touched for somebody who may not upload', async () => {
		const data = Buffer.from('not a picture')
		const req = request({ role: 'reader' }, { data })
		await upload(req)
		expect(req.file!.data).toBe(data)
	})
})

describe('a file is refused before the old one is deleted', () => {
	it('when it is of another kind', async () => {
		await expect(replace('application/pdf', await picture(10))).rejects.toThrow(/is a PDF, so only another PDF/)
		await expect(replace('image/png', pdf)).rejects.toThrow(/only another picture/)
		await expect(replace('application/pdf', pdf)).resolves.toBeUndefined()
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

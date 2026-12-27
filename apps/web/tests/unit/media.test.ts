import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import type { FileHandle } from 'node:fs/promises'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import { createApp, createRouter, setResponseHeader, toNodeListener } from 'h3'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import head from '../../server/middleware/00.head'
import cv from '../../server/routes/cv.pdf.get'
import media from '../../server/routes/media/[...path].get'
import { sendMedia } from '../../server/utils/media'
import { runtimeConfig } from './setup'
import { newFolder, until } from './web-process'

const { opened } = vi.hoisted(() => ({ opened: [] as FileHandle[] }))
vi.mock('node:fs/promises', async original => {
	const fs = await original<typeof import('node:fs/promises')>()
	const open: typeof fs.open = async (...args) => {
		const file = await fs.open(...args)
		vi.spyOn(file, 'createReadStream')
		opened.push(file)
		return file
	}
	return { ...fs, open }
})
/** A closed handle has no number any more. */
const areClosed = () => opened.every(file => file.fd === -1)

const BYTES = Buffer.from(Array.from({ length: 1000 }, (_, index) => index % 251))
const MONTH = 'public, max-age=2592000'

let origin: string
let server: http.Server
let folder: string

interface Answer {
	status: number
	headers: http.IncomingHttpHeaders
	body: Buffer
}

/** `fetch` hides what a server does with HEAD, ranges and odd addresses, so this sends them as they are. */
function ask(address: string, headers: http.OutgoingHttpHeaders = {}, method = 'GET'): Promise<Answer> {
	return new Promise((resolve, reject) => {
		const request = http.request({ host: '127.0.0.1', port: new URL(origin).port, path: address, method, headers, agent: false }, response => {
			const chunks: Buffer[] = []
			response.on('data', chunk => chunks.push(chunk))
			response.on('end', () => resolve({ status: response.statusCode!, headers: response.headers, body: Buffer.concat(chunks) }))
			response.on('error', reject)
		})
		request.on('error', reject).end()
	})
}

beforeAll(async () => {
	folder = path.join(newFolder(), 'media')
	mkdirSync(path.join(folder, 'folder.png'), { recursive: true })
	runtimeConfig.mediaDir = folder
	for (const name of ['clip.mp4', 'a..b.png', 'Čeština 1.PNG', 'cv.pdf', 'drawing.svg', '.hidden.png', 'page.html', 'gone.png'])
		writeFileSync(path.join(folder, name), BYTES)
	writeFileSync(path.join(folder, 'empty.png'), '')
	writeFileSync(path.join(folder, '..', 'outside.png'), 'secret')
	Object.assign(globalThis, { sendMedia, content: () => ({ cv: async () => 'cv.pdf' }) })

	const router = createRouter().get('/media/**:path', media).get('/cv.pdf', cv)
	const app = createApp()
		.use(head)
		.use('/', event => setResponseHeader(event, 'content-security-policy', 'the policy of the pages'))
		.use(router)
	server = http.createServer(toNodeListener(app)).listen(0, '127.0.0.1')
	await new Promise(resolve => server.once('listening', resolve))
	origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterAll(() => {
	server.close()
	vi.unstubAllGlobals()
})

it('sends a whole file with its type, length, tag and a month of caching', async () => {
	const { status, headers, body } = await ask('/media/clip.mp4')
	expect(status).toBe(200)
	expect(body.equals(BYTES)).toBe(true)
	expect(headers).toMatchObject({ 'content-type': 'video/mp4', 'content-length': '1000', 'accept-ranges': 'bytes', 'cache-control': MONTH })
	expect(headers.etag).toMatch(/^"1000-\d+"$/)
})

it.each([
	['bytes=0-1', 0, 1],
	['bytes=0-0', 0, 0],
	['bytes=500-599', 500, 599],
	['bytes=990-', 990, 999],
	['bytes=-10', 990, 999],
	['bytes=-5000', 0, 999],
	['bytes=0-99999999999999999999', 0, 999]
])('sends only %s', async (range, start, end) => {
	const { status, headers, body } = await ask('/media/clip.mp4', { range })
	expect(status).toBe(206)
	expect(headers).toMatchObject({ 'content-range': `bytes ${start}-${end}/1000`, 'content-length': String(end - start + 1) })
	expect(body.equals(BYTES.subarray(start, end + 1))).toBe(true)
})

it.each(['bytes=1000-', 'bytes=5000-6000', 'bytes=-0'])('answers 416 for %s', async range => {
	const { status, headers, body } = await ask('/media/clip.mp4', { range })
	expect(status).toBe(416)
	expect(headers).toMatchObject({ 'content-range': 'bytes */1000', 'cache-control': 'no-store' })
	expect(body).toHaveLength(0)
})

it.each(['bytes=9-1', 'bytes=0-1,5-6', 'bytes=-', 'items=0-1', 'abc'])('sends the whole file for %s', async range => {
	const { status, body } = await ask('/media/clip.mp4', { range })
	expect(status).toBe(200)
	expect(body).toHaveLength(1000)
})

it('continues a download only when the file is still the same', async () => {
	const { etag } = (await ask('/media/clip.mp4')).headers
	expect((await ask('/media/clip.mp4', { range: 'bytes=0-1', 'if-range': etag })).status).toBe(206)
	for (const other of ['"1000-1"', 'Wed, 21 Oct 2015 07:28:00 GMT']) {
		expect((await ask('/media/clip.mp4', { range: 'bytes=0-1', 'if-range': other })).status).toBe(200)
	}
})

it('answers 304 for a file the browser already has', async () => {
	const etag = (await ask('/media/clip.mp4')).headers.etag!
	for (const tag of [etag, `W/${etag}`, `"other", ${etag}`, '*']) {
		const { status, headers, body } = await ask('/media/clip.mp4', { 'if-none-match': tag })
		expect(status).toBe(304)
		expect(headers).toMatchObject({ etag, 'cache-control': MONTH })
		expect(body).toHaveLength(0)
	}
	expect((await ask('/media/clip.mp4', { 'if-none-match': '"other"' })).status).toBe(200)
})

it.each(['/media/clip.mp4', '/cv.pdf'])('answers HEAD for %s like GET, without reading the file', async address => {
	const { status, headers, body } = await ask(address, { range: 'bytes=0-1' }, 'HEAD')
	expect(status).toBe(200)
	expect(headers['content-length']).toBe('1000')
	expect(body).toHaveLength(0)
	expect(opened.at(-1)!.createReadStream).not.toHaveBeenCalled()
	await ask(address)
	expect(opened.at(-1)!.createReadStream).toHaveBeenCalledOnce()
})

it.each([
	['two dots inside', '/media/a..b.png', 200],
	['other letters and an upper case ending', `/media/${encodeURIComponent('Čeština 1.PNG')}`, 200],
	['an empty file', '/media/empty.png', 200],
	['a slash', '/media/..%2Foutside.png', 404],
	['a backslash', '/media/..%5Coutside.png', 404],
	['a slash encoded twice', '/media/..%252Foutside.png', 404],
	['a leading dot', '/media/.hidden.png', 404],
	['a NUL', '/media/clip.mp4%00.png', 404],
	['a broken escape', '/media/%zz.png', 404],
	['a folder', '/media/folder.png', 404],
	['a folder in the way', '/media/folder.png/clip.mp4', 404],
	['an ending that is not listed', '/media/page.html', 404],
	['no ending', '/media/clip', 404],
	['three hundred characters', `/media/${'x'.repeat(300)}.png`, 404]
])('a name with %s: %s gives %i', async (_name, address, expected) => {
	const { status, headers, body } = await ask(address)
	expect(status).toBe(expected)
	if (expected === 404) {
		expect(headers['cache-control']).toBe('no-store')
		expect(body).toHaveLength(0)
	}
})

it('answers 404 as soon as the file is deleted', async () => {
	expect((await ask('/media/gone.png')).status).toBe(200)
	rmSync(path.join(folder, 'gone.png'))
	expect((await ask('/media/gone.png')).status).toBe(404)
})

it('keeps scripts inside an SVG from running, and leaves the policy of other files alone', async () => {
	expect((await ask('/media/drawing.svg')).headers).toMatchObject({
		'content-type': 'image/svg+xml',
		'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox"
	})
	expect((await ask('/media/clip.mp4')).headers['content-security-policy']).toBe('the policy of the pages')
})

it('sends the CV under its public name and lets it be kept for five minutes', async () => {
	expect((await ask('/cv.pdf')).headers).toMatchObject({
		'content-type': 'application/pdf',
		'cache-control': 'public, max-age=300',
		'content-disposition': 'inline; filename="Jan_Kominek_CV.pdf"'
	})
})

it('leaves no file open, also when the visitor goes in the middle of one', async () => {
	await until(areClosed)
	writeFileSync(path.join(folder, 'large.mp4'), Buffer.alloc(30_000_000))
	const before = opened.length
	await new Promise<void>(resolve => {
		const request = http.get(`${origin}/media/large.mp4`, response => {
			response.once('data', () => {
				expect(areClosed()).toBe(false)
				request.destroy()
				resolve()
			})
		})
		request.on('error', () => {})
	})
	expect(opened).toHaveLength(before + 1)
	await until(areClosed)
})

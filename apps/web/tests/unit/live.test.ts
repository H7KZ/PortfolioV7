import { beforeEach, expect, it, vi } from 'vitest'
import { published, StubCms } from './stub-cms'
import { newFolder, startWeb, type Web } from './web-process'

const HOUR = 60 * 60 * 1000
const typed = { label: 'Downloads', value: '23,000+', sub: 'Dec 2026' }
const row = { ...typed, live: 'pluginDownloads', liveSource: 'modrinth:x, spigot:1', liveSub: 'read daily' }
const counted = { ...typed, value: '24,000+', sub: 'read daily' }

let cms: StubCms

const projectWith = (change: object) => published([{ id: 1, slug: 'one', title: 'One.', impact: [{ ...row, ...change }] }])
const impactOf = async (web: Web) => (await web.loaders.project('one', 'en', false))?.project.impact as unknown[]

function answers(modrinth: unknown, spiget: unknown): void {
	cms.outside = { 'api.modrinth.com': () => Response.json({ downloads: modrinth }), 'api.spiget.org': () => Response.json({ downloads: spiget }) }
}

async function start(contentDir?: string): Promise<Web> {
	const web = await startWeb(contentDir)
	await web.refresh()
	return web
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
	vi.spyOn(console, 'warn').mockImplementation(() => {})
	cms = new StubCms()
	cms.lists.projects = projectWith({})
	answers(7000, 17_500)
	return () => {
		vi.useRealTimers()
		vi.unstubAllGlobals()
	}
})

it('a live number is shown without its source, asked for once a day and never by a page', async () => {
	const web = await start()
	expect(await impactOf(web)).toEqual([counted])
	expect(cms.ofOutside()).toHaveLength(2)
	vi.setSystemTime(Date.now() + 23 * HOUR)
	await web.refresh()
	await impactOf(web)
	expect(cms.ofOutside()).toHaveLength(2)
	vi.setSystemTime(Date.now() + 2 * HOUR)
	await web.refresh()
	expect(cms.ofOutside()).toHaveLength(4)
})

it('the last good number stays while the source fails, over a restart too', async () => {
	const folder = newFolder()
	await start(folder)
	cms.outside = {}
	cms.requests = []
	vi.setSystemTime(Date.now() + 25 * HOUR)
	const web = await start(folder)
	await web.refresh()
	expect(await impactOf(web)).toEqual([counted])
	expect(cms.ofOutside()).toHaveLength(2)
})

it.each([
	['lower than the typed one', 1, 2],
	['with a negative part', -1, 90_000],
	['with half a download', 0.5, 90_000],
	['with a part that is too large to count', 1e300, 90_000],
	['with parts that are too large together', Number.MAX_SAFE_INTEGER, 90_000],
	['with a text', '90000', 90_000],
	['with a part missing', undefined, 90_000]
])('the typed number stays when the live one comes %s', async (_name, modrinth, spiget) => {
	answers(modrinth, spiget)
	expect(await impactOf(await start())).toEqual([typed])
})

it('an answer of more than a megabyte is not read to its end and not used', async () => {
	let sent = 0
	cms.outside['api.modrinth.com'] = () =>
		new Response(
			new ReadableStream({
				// It ends, or a web without the limit would read until the computer has no memory left.
				pull(controller) {
					sent += 100_000
					controller.enqueue(new Uint8Array(100_000).fill(32))
					if (sent < 3_000_000) return
					controller.enqueue(new TextEncoder().encode('{"downloads":90000}'))
					controller.close()
				}
			})
		)
	expect(await impactOf(await start())).toEqual([typed])
	expect(sent).toBeLessThan(1_500_000)
})

it.each([
	['umami', 'abc'],
	['umamiVisitors', 'abc'],
	['pluginDownloads', 'elsewhere:1']
])('the typed number stays for %s %s, and nobody is asked', async (live, liveSource) => {
	cms.lists.projects = projectWith({ live, liveSource })
	expect(await impactOf(await start())).toEqual([typed])
	expect(cms.ofOutside()).toEqual([])
})

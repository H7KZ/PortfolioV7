import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import health from '../../server/routes/_internal/health.get'
import { ask } from './ask'
import { runtimeConfig } from './setup'
import { published, StubCms, type Doc } from './stub-cms'
import { newFolder, startWeb, until, type Web } from './web-process'

/** The real ones, taken before a test replaces them. */
const realTimeout = setTimeout
const abortAfter = AbortSignal.timeout

const SECOND = 1000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE

const project = (id: number, change: Doc = {}): Doc => ({ id, slug: `project-${id}`, title: `Project ${id}.`, kicker: 'x', card: { show: true }, ...change })
const post = (id: number, change: Doc = {}): Doc => ({
	id,
	slug: `post-${id}`,
	title: `Post ${id}`,
	date: '2026-01-02T00:00:00.000Z',
	updatedAt: '2026-01-02T00:00:00.000Z',
	contentHtml: '<h2>One</h2><p>%%copy%%</p>',
	relatedProject: { ...project(1), _status: 'published' },
	...change
})

let cms: StubCms
let warn: MockInstance<typeof console.warn>
let timers: MockInstance<typeof setTimeout>

const contentFile = (folder = runtimeConfig.contentDir) => path.join(folder, 'content.json')

/** What every loader answers, so two states of the site can be compared as a whole. */
async function everything({ loaders }: Web): Promise<string> {
	const pages = (['en', 'cs'] as const).flatMap(locale => [
		loaders.layout(locale, false),
		loaders.home(locale, false),
		loaders.resume(locale, false),
		loaders.blog(locale, false),
		loaders.post('post-1', locale, false),
		loaders.project('project-1', locale, false),
		loaders.page('now', locale, false),
		loaders.contact(locale, false),
		loaders.legal('privacy', locale, false),
		loaders.legal('terms', locale, false),
		loaders.errors(locale, false),
		loaders.cv(locale)
	])
	return JSON.stringify(await Promise.all([...pages, loaders.redirects(), loaders.feed(), loaders.sitemap(), loaders.site()]))
}

const titleOf = async (web: Web) => (await web.loaders.home('en', false)).page as unknown as { title: string }

/** A finished run plans the next one. */
const finishedRuns = () => timers.mock.calls.filter(([, ms]) => [5, 10, 20, 40, 60, 300].includes(Number(ms) / SECOND)).length

/** Moves the clock and lets the run that a timer started come to its end. */
async function pass(ms: number): Promise<void> {
	const asked = cms.requests.length
	const finished = finishedRuns()
	await vi.advanceTimersByTimeAsync(ms)
	if (cms.requests.length > asked) await until(() => finishedRuns() > finished)
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
	timers = vi.spyOn(globalThis, 'setTimeout')
	warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
	runtimeConfig.mediaDir = newFolder()
	cms = new StubCms()
	cms.globals.home = { title: 'old', now: { label: 'Now' } }
	cms.globals.resume = { cv: { filename: 'cv.pdf', mimeType: 'application/pdf', filesize: 1 } }
	cms.globals.privacy = { title: 'Privacy', contentHtml: '<h2>Who</h2>' }
	cms.lists.projects = published([project(1), project(2)])
	cms.lists.posts = published([post(1), post(2)])
	cms.lists.pages = published([{ id: 1, slug: 'now', language: 'both', title: 'Now', showNow: true, projects: [{ ...project(1), _status: 'published' }] }])
	cms.lists.testimonials = published([{ id: 1, name: 'A', role: 'Boss', quote: 'Good.', project: 1 }])
	cms.lists.redirects = () => [{ id: 1, from: '/a', to: '/b' }]
	return () => {
		timers.mockRestore()
		vi.useRealTimers()
		vi.unstubAllGlobals()
	}
})

describe('a CMS that is gone', () => {
	it('changes no page for 30 days, and no page asks it', async () => {
		const web = await startWeb()
		await web.refresh()
		const good = await everything(web)
		cms.die()
		cms.requests = []
		vi.setSystemTime(Date.now() + 30 * 24 * HOUR)
		expect(await everything(web)).toBe(good)
		expect(cms.requests).toEqual([])
	})

	it('does not matter to a web that starts with the stored file', async () => {
		const first = await startWeb()
		await first.refresh()
		const good = await everything(first)
		cms.die()
		const second = await startWeb(runtimeConfig.contentDir)
		expect(await everything(second)).toBe(good)
		await second.refresh()
		expect(await everything(second)).toBe(good)
		vi.stubGlobal('storeState', second.storeState)
		expect((await ask([health], '/')).status).toBe(200)
	})

	it('gives 503 at once when nothing is stored, and is asked again after five seconds', async () => {
		cms.die()
		const web = await startWeb()
		await web.refresh()
		await expect(web.loaders.home('en', false)).rejects.toMatchObject({ statusCode: 503 })
		cms.requests = []
		await pass(5 * SECOND)
		expect(cms.requests).toHaveLength(1)
	})
})

type Broken = [string, () => Response | Promise<Response>]
/** Looks right for a global and for a list, so only the status tells. */
const looksRight = { updatedAt: '2026-01-01T00:00:00.000Z', docs: [] }
const BROKEN: Broken[] = [
	['500', () => Response.json(looksRight, { status: 500 })],
	['403', () => Response.json(looksRight, { status: 403 })],
	['404', () => Response.json(looksRight, { status: 404 })],
	['null', () => Response.json(null)],
	['a bare list', () => Response.json([])],
	['HTML', () => new Response('<!doctype html>')],
	['half a JSON', () => new Response('{"docs":[{"slug":')],
	['silence', () => Promise.reject(new DOMException('The operation was aborted due to timeout', 'TimeoutError'))]
]

describe('a wrong answer', () => {
	it.each<Broken>([...BROKEN, ['an empty database', () => Response.json({})]])(
		'%s for the site settings ends the run and changes nothing',
		async (_name, wrong) => {
			const web = await startWeb()
			await web.refresh()
			const good = await everything(web)
			const file = readFileSync(contentFile(), 'utf8')
			cms.globals.home!.title = 'new'
			cms.answer = url => (StubCms.nameOf(url) === 'site' ? wrong() : undefined)
			cms.requests = []
			await web.refresh()
			expect(cms.requests).toHaveLength(1)
			expect(await everything(web)).toBe(good)
			expect(readFileSync(contentFile(), 'utf8')).toBe(file)
		}
	)

	it.each<Broken>([...BROKEN, ['an object without documents', () => Response.json({})]])(
		'%s for one list keeps that list and takes the rest',
		async (_name, wrong) => {
			const web = await startWeb()
			await web.refresh()
			cms.globals.home!.title = 'new'
			cms.lists.posts = published([])
			cms.answer = url => (StubCms.nameOf(url) === 'posts' ? wrong() : undefined)
			warn.mockClear()
			await web.refresh()
			expect((await titleOf(web)).title).toBe('new')
			expect((await web.loaders.blog('cs', false)).posts).toHaveLength(2)
			expect(warn).toHaveBeenCalledOnce()
			expect(warn.mock.calls[0]![0]).toMatch(/^content\.refresh_failed kept=\S*\/posts\?locale=cs\S* error=/)
		}
	)

	it('is not what a global gives that was never saved', async () => {
		cms.answer = url => (StubCms.nameOf(url) === 'errors' ? Response.json({}) : undefined)
		const web = await startWeb()
		await web.refresh()
		expect(web.storeState().missing).toEqual([])
	})
})

it.each([
	['nothing', {}],
	['no time of a save', { updatedAt: undefined, title: 'empty' }]
])('a global with %s never replaces a saved one, and counts as a failed read', async (_name, answer) => {
	const web = await startWeb()
	await web.refresh()
	cms.answer = url => (StubCms.nameOf(url) === 'home' ? Response.json(answer) : undefined)
	cms.globals.privacy!.title = 'new'
	warn.mockClear()
	vi.setSystemTime(Date.now() + MINUTE)
	await web.refresh()
	expect((await titleOf(web)).title).toBe('old')
	expect((await web.loaders.legal('privacy', 'en', false)).title).toBe('new')
	expect(web.storeState().ageSeconds).toBe(60)
	expect(warn).toHaveBeenCalledOnce()
	expect(warn.mock.calls[0]![0]).toMatch(/^content\.refresh_failed kept=\/globals\/home\?locale=en,\/globals\/home\?locale=cs error=/)
})

it('keeps the published text of a global that was unpublished, over a restart too', async () => {
	const web = await startWeb()
	await web.refresh()
	cms.globals.home = { title: 'withdrawn', _status: 'draft' }
	warn.mockClear()
	await web.refresh()
	expect((await titleOf(web)).title).toBe('old')
	expect(web.storeState().ageSeconds).toBe(0)
	expect(warn.mock.calls).toEqual([['content.unpublished kept=/globals/home?locale=en,/globals/home?locale=cs']])
	expect((await titleOf(await startWeb(runtimeConfig.contentDir))).title).toBe('old')
})

it('names an unpublished global of which nothing is stored, and never shows its draft', async () => {
	cms.globals.privacy = { title: 'half done', _status: 'draft' }
	const web = await startWeb()
	await web.refresh()
	const missing = ['/globals/privacy?locale=en', '/globals/privacy?locale=cs']
	expect(warn.mock.calls).toEqual([[`content.unpublished_missing publish=${missing.join(',')}`]])
	expect(web.storeState().missing.map(name => name.split('&')[0])).toEqual(missing)
	await expect(web.loaders.legal('privacy', 'en', false)).rejects.toMatchObject({ statusCode: 503 })
	expect((await titleOf(web)).title).toBe('old')
})

it('takes a global that was never published as it is and says so, although the CMS calls it a draft', async () => {
	cms.answer = url => (StubCms.nameOf(url) === 'terms' ? Response.json({ _status: 'draft' }) : undefined)
	const web = await startWeb()
	await web.refresh()
	expect(web.storeState().missing).toEqual([])
	expect(warn.mock.calls).toEqual([['content.never_published empty=/globals/terms?locale=en,/globals/terms?locale=cs']])
})

it('drops a document that left its list from every place, also the last one', async () => {
	const web = await startWeb()
	await web.refresh()
	const slugs = async () => [
		(await web.loaders.blog('en', false)).posts.map(entry => entry.slug),
		(await web.loaders.sitemap()).posts.map(entry => entry.slug),
		(await web.loaders.feed()).posts.map(entry => entry.slug)
	]
	cms.lists.posts = published([post(2)])
	await web.refresh()
	expect(await web.loaders.post('post-1', 'en', false)).toBeNull()
	expect(await slugs()).toEqual([['post-2'], ['post-2'], ['post-2']])
	cms.lists.posts = published([])
	await web.refresh()
	expect(await slugs()).toEqual([[], [], []])
})

describe('after a save', () => {
	it.each<[string, () => void, (web: Web) => Promise<boolean>]>([
		['saved global', () => (cms.globals.home!.title = 'new'), async web => (await titleOf(web)).title === 'new'],
		[
			'published post',
			() => (cms.lists.posts = published([post(1), post(2), post(3)])),
			async web => (await web.loaders.post('post-3', 'en', false)) !== null
		],
		['deleted post', () => (cms.lists.posts = published([post(2)])), async web => (await web.loaders.post('post-1', 'en', false)) === null]
	])('a %s shows within two seconds', async (_name, change, isVisible) => {
		const web = await startWeb()
		await web.refresh()
		change()
		web.refreshSoon()
		await pass(2 * SECOND)
		expect(await isVisible(web)).toBe(true)
	})

	it('the second read finds what the first one was too early for', async () => {
		const web = await startWeb()
		await web.refresh()
		web.refreshSoon()
		await pass(SECOND)
		cms.globals.home!.title = 'new'
		expect((await titleOf(web)).title).toBe('old')
		await pass(5 * SECOND)
		expect((await titleOf(web)).title).toBe('new')
	})

	it('a run that is under way is followed by another one', async () => {
		const web = await startWeb()
		await web.refresh()
		let release = () => {}
		const held = new Promise<void>(resolve => (release = resolve))
		cms.requests = []
		cms.answer = async url => {
			const answer = Response.json(cms.read(url))
			if (StubCms.nameOf(url) === 'terms') await held
			return answer
		}
		const slow = web.refresh()
		await until(() => cms.requests.length === 39)
		cms.globals.home!.title = 'new'
		web.refreshSoon()
		await vi.advanceTimersByTimeAsync(SECOND)
		release()
		await slow
		expect((await titleOf(web)).title).toBe('new')
	})

	it('saves without a pause cannot hold it back for more than ten seconds', async () => {
		const web = await startWeb()
		await web.refresh()
		cms.globals.home!.title = 'new'
		for (let ms = 0; ms < 10 * SECOND; ms += 500) {
			web.refreshSoon()
			await pass(500)
		}
		expect((await titleOf(web)).title).toBe('new')
	})
})

it('reads the CMS every five minutes without any call, and believes an older database', async () => {
	cms.globals.site = { updatedAt: '2026-06-01T00:00:00.000Z', name: 'newer' }
	const web = await startWeb()
	await web.refresh()
	cms.globals.site = { updatedAt: '2025-01-01T00:00:00.000Z', name: 'restored' }
	await pass(5 * MINUTE)
	expect((await web.loaders.site()).name).toBe('restored')
})

it('a web that started with the stored file asks again soon until it has read everything once', async () => {
	await (await startWeb()).refresh()
	// The first web is gone, so its plans must not count as those of the second.
	vi.clearAllTimers()
	const web = await startWeb(runtimeConfig.contentDir)
	cms.globals.home!.title = 'new'
	cms.answer = url => (StubCms.nameOf(url) === 'terms' ? new Response('', { status: 500 }) : undefined)
	await web.refresh()
	cms.globals.home!.title = 'newer'
	await pass(5 * SECOND)
	expect((await titleOf(web)).title).toBe('newer')
	cms.answer = () => undefined
	await pass(10 * SECOND)
	cms.requests = []
	await pass(5 * MINUTE - SECOND)
	expect(cms.requests).toEqual([])
	await pass(SECOND)
	expect(cms.requests).toHaveLength(39)
})

it('asks more and more seldom while the CMS answers but something stays missing, and at once after a save', async () => {
	cms.globals.terms = { title: 'half done', _status: 'draft' }
	const web = await startWeb()
	await web.refresh()
	for (const seconds of [5, 10, 20, 40, 60, 60]) {
		cms.requests = []
		await pass((seconds - 1) * SECOND)
		expect(cms.requests).toEqual([])
		await pass(SECOND)
		expect(cms.requests).toHaveLength(39)
	}
	cms.globals.terms = { title: 'Terms' }
	web.refreshSoon()
	await pass(SECOND)
	expect(web.storeState().missing).toEqual([])
})

it('asks the CMS at most four things at once', async () => {
	let open = 0
	let most = 0
	cms.answer = async url => {
		most = Math.max(most, ++open)
		await new Promise(resolve => setImmediate(resolve))
		open--
		return Response.json(cms.read(url))
	}
	await (await startWeb()).refresh()
	expect(most).toBe(4)
})

it('an answer that does not come is given up after ten seconds', async () => {
	const web = await startWeb()
	await web.refresh()
	cms.globals.home!.title = 'too late'
	const timeout = vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => abortAfter(20))
	cms.answer = (url, signal) => {
		if (StubCms.nameOf(url) !== 'home') return undefined
		return new Promise((resolve, reject) => {
			signal?.addEventListener('abort', () => reject(signal.reason))
			// It answers in the end, so a web without the limit is found out and not waited for.
			realTimeout(() => resolve(Response.json(cms.read(url))), 300)
		})
	}
	await web.refresh()
	expect((await titleOf(web)).title).toBe('old')
	expect(timeout.mock.calls.every(([ms]) => ms === 10 * SECOND)).toBe(true)
})

it('a run that breaks is followed by the next one', async () => {
	const web = await startWeb()
	await web.refresh()
	const error = vi.spyOn(console, 'error').mockImplementation(() => {})
	cms.lists.projects = published([project(1, { impact: 'not a list' })])
	await web.refresh()
	expect(error.mock.calls.flat().join()).toContain('content.refresh_crashed')
	cms.lists.projects = published([project(1)])
	cms.globals.home!.title = 'new'
	await pass(5 * MINUTE)
	expect((await titleOf(web)).title).toBe('new')
})

describe('the stored file', () => {
	async function withFile(change: (text: string) => string): Promise<Web> {
		const web = await startWeb()
		await web.refresh()
		writeFileSync(contentFile(), change(readFileSync(contentFile(), 'utf8')))
		warn.mockClear()
		return startWeb(runtimeConfig.contentDir)
	}
	const edited = (change: (content: { format?: number; answers?: Doc }) => void) => (text: string) => {
		const content = JSON.parse(text)
		change(content)
		return JSON.stringify(content)
	}

	it.each<[string, (text: string) => string]>([
		['half written', text => text.slice(0, text.length / 2)],
		['empty', () => ''],
		['null', () => 'null'],
		['of another format', edited(content => (content.format = 999))],
		['without answers', edited(content => delete content.answers)]
	])('counts as absent when it is %s', async (_name, change) => {
		const web = await withFile(change)
		expect(web.storeState()).toEqual({ missing: [...web.WANTED], ageSeconds: null, written: null })
		expect(warn).toHaveBeenCalledOnce()
		await web.refresh()
		expect(web.storeState()).toEqual({ missing: [], ageSeconds: 0, written: true })
	})

	it('gives only the answers that are wanted and have the right shape', async () => {
		const web = await withFile(
			edited(content => {
				const [site, navigation] = Object.keys(content.answers!)
				content.answers = { ...content.answers, '/globals/other?locale=en': {}, [site!]: {}, [navigation!]: null }
			})
		)
		expect(web.storeState().missing).toHaveLength(2)
		expect(web.storeState().missing).toContain(web.WANTED[0])
		expect(() => web.stored('/globals/other?locale=en')).toThrow()
	})

	it('may be impossible to write, and the site still gets new content', async () => {
		const file = path.join(newFolder(), 'file')
		writeFileSync(file, '')
		const web = await startWeb(file)
		await web.refresh()
		expect(web.storeState().missing).toEqual([])
		expect(warn.mock.calls.flat().join()).toContain('content.file_not_written')
	})

	it('is whole at every moment while two webs write it', async () => {
		const folder = newFolder()
		// In production each web is a container with a name of its own, and the same process number.
		const webs: Web[] = []
		const copies = new Set<string>()
		for (const name of ['web-1', 'web-2']) {
			vi.doMock('node:os', async original => ({ ...(await original<typeof import('node:os')>()), hostname: () => name }))
			vi.doMock('node:fs/promises', async original => {
				const disk = await original<typeof import('node:fs/promises')>()
				const writeFile = (file: string, ...rest: [string]) => (copies.add(path.basename(file)), disk.writeFile(file, ...rest))
				return { ...disk, writeFile }
			})
			webs.push(await startWeb(folder))
		}
		vi.doUnmock('node:os')
		vi.doUnmock('node:fs/promises')
		const texts: string[] = []
		let writing = true
		const reader = (async () => {
			while (writing) {
				try {
					texts.push(readFileSync(contentFile(folder), 'utf8'))
				} catch {
					// Not there yet, or Windows is just replacing it.
				}
				await new Promise(resolve => setImmediate(resolve))
			}
		})()
		for (let round = 0; round < 10; round++) await Promise.all(webs.map(web => web.refresh()))
		writing = false
		await reader
		expect(texts.length).toBeGreaterThan(10)
		for (const text of texts) expect(Object.keys(JSON.parse(text).answers)).toHaveLength(39)
		expect(readdirSync(folder)).toEqual(['content.json'])
		expect([...copies].sort()).toEqual([`content.json.web-1-${process.pid}`, `content.json.web-2-${process.pid}`])
	})
})

describe('the health check', () => {
	async function check(web: Web) {
		vi.stubGlobal('storeState', web.storeState)
		const response = await ask([health], '/')
		return { status: response.status, body: await response.json() }
	}

	it('is red with one answer missing and names it', async () => {
		cms.answer = url => (StubCms.nameOf(url) === 'terms' && url.searchParams.get('locale') === 'cs' ? new Response('', { status: 500 }) : undefined)
		const web = await startWeb()
		await web.refresh()
		expect(await check(web)).toEqual({
			status: 503,
			body: { ok: false, media: true, missing: ['/globals/terms?locale=cs&depth=1'], ageSeconds: null, written: true }
		})
	})

	it('is green with old content and shows its age', async () => {
		const web = await startWeb()
		await web.refresh()
		vi.setSystemTime(Date.now() + 48 * HOUR)
		expect(await check(web)).toEqual({ status: 200, body: { ok: true, media: true, missing: [], ageSeconds: 48 * 3600, written: true } })
	})

	it('says that the content could not be written, without turning red, until it is written again', async () => {
		const folder = path.join(newFolder(), 'content')
		writeFileSync(folder, 'a file where the folder should be')
		const web = await startWeb(folder)
		await web.refresh()
		expect(await check(web)).toMatchObject({ status: 200, body: { ok: true, written: false } })
		rmSync(folder)
		await web.refresh()
		expect(await check(web)).toMatchObject({ status: 200, body: { ok: true, written: true } })
	})

	it('is red without the uploads', async () => {
		const web = await startWeb()
		await web.refresh()
		rmSync(runtimeConfig.mediaDir, { recursive: true })
		expect((await check(web)).status).toBe(503)
	})
})

it('a preview asks the CMS for drafts and changes nothing that visitors see', async () => {
	const web = await startWeb()
	await web.refresh()
	const good = await everything(web)
	const file = readFileSync(contentFile(), 'utf8')
	cms.globals.home = { title: 'draft', _status: 'draft' }
	cms.lists.projects = () => [project(3, { _status: 'draft' }), project(4, { _status: 'draft', deletedAt: '2026-01-01' })]
	cms.requests = []
	const home = await web.loaders.home('en', true)
	expect((home.page as unknown as { title: string }).title).toBe('draft')
	expect(home.projects.map(card => card.slug)).toEqual(['project-3'])
	expect(cms.requests).toHaveLength(4)
	expect(cms.requests.every(url => url.searchParams.get('draft') === 'true' && !url.searchParams.has('where[_status][equals]'))).toBe(true)
	expect(await everything(web)).toBe(good)
	expect(readFileSync(contentFile(), 'utf8')).toBe(file)
})

it('a thousand unknown addresses ask nothing and store nothing', async () => {
	const web = await startWeb()
	await web.refresh()
	cms.requests = []
	for (let n = 0; n < 1000; n++) {
		const slug = Math.random().toString(36)
		expect(await web.loaders.post(slug, 'en', false)).toBeNull()
		expect(await web.loaders.project(slug, 'cs', false)).toBeNull()
		expect(await web.loaders.page(slug, 'en', false)).toBeNull()
	}
	expect(cms.requests).toEqual([])
	await web.refresh()
	expect(cms.requests).toHaveLength(39)
	expect(Object.keys(JSON.parse(readFileSync(contentFile(), 'utf8')).answers).toSorted()).toEqual([...web.WANTED].toSorted())
})

it('no loader changes what is stored', async () => {
	const freeze = (value: unknown): void => {
		if (typeof value !== 'object' || value === null) return
		Object.values(value).forEach(freeze)
		Object.freeze(value)
	}
	const web = await startWeb()
	await web.refresh()
	const good = await everything(web)
	web.WANTED.forEach(wanted => freeze(web.stored(wanted)))
	expect(await everything(web)).toBe(good)
})

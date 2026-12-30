import { beforeEach, describe, expect, it, vi } from 'vitest'
import { published, StubCms, type Doc } from './stub-cms'
import { startWeb, type Web } from './web-process'

const english = { title: 'Hello', contentHtml: '<p>Text</p>', _status: 'published' }
/** What each post holds in Czech itself. The CMS fills the gaps from English unless it is told not to. */
const czech: Record<number, Doc> = {
	1: { title: 'Ahoj', contentHtml: '<p>Text česky</p>' },
	2: { title: null, contentHtml: null },
	3: { title: 'Jen nadpis', contentHtml: null }
}

function posts(query: URLSearchParams): Doc[] {
	return [1, 2, 3].map(id => {
		const own = query.get('locale') === 'cs' ? czech[id]! : {}
		const filled = query.get('fallback-locale') === 'none' ? own : Object.fromEntries(Object.entries(own).filter(([, value]) => value !== null))
		return { id, slug: `post-${id}`, date: '2026-01-01T00:00:00.000Z', updatedOn: null, ...english, ...filled }
	})
}

let cms: StubCms
let loaders: Web['loaders']

async function start(): Promise<Web> {
	const web = await startWeb()
	await web.refresh()
	loaders = web.loaders
	return web
}

beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
	cms = new StubCms()
	cms.lists.posts = posts
	cms.globals.errors = { offlineTitle: 'Offline.', offlineMessage: 'No connection.', retryLabel: 'Again', fallbackMessage: 'Broken.' }
	await start()
	return () => vi.useRealTimers()
})

describe('posts without a Czech text', () => {
	it('marks the ones that show the English title or text on the Czech blog', async () => {
		const { posts } = await loaders.blog('cs', false)
		expect(posts.map(post => post.untranslated)).toEqual([false, true, true])
		expect(posts[1]!.title).toBe('Hello')
	})

	it('marks nothing on the English blog', async () => {
		const { posts } = await loaders.blog('en', false)
		expect(posts.map(post => post.untranslated)).toEqual([false, false, false])
	})

	it('marks the open post itself, not the first one of the list', async () => {
		expect((await loaders.post('post-2', 'cs', false))?.post.untranslated).toBe(true)
	})

	it('are known to every page in both languages, so none of them names a Czech version', async () => {
		for (const locale of ['en', 'cs'] as const) expect((await loaders.layout(locale, false)).untranslatedPaths).toEqual(['/blog/post-2', '/blog/post-3'])
	})
})

it.each([
	[true, 'work'],
	[false, 'more']
])('a project with card.show %j leads back to %s', async (show, backTo) => {
	cms.lists.projects = published([{ id: 1, slug: 'one', title: 'One.', kicker: 'x', card: { show } }])
	await start()
	expect((await loaders.project('one', 'en', false))?.backTo).toBe(backTo)
})

it('a picture carries its important part, and none when the CMS has none', async () => {
	const thumbnail = { filename: 'a.png', mimeType: 'image/png', filesize: 1 }
	cms.lists.projects = published([
		{ id: 1, slug: 'one', title: 'One.', kicker: 'x', card: { show: true }, thumbnail: { ...thumbnail, focalX: 70, focalY: 20 } },
		{ id: 2, slug: 'two', title: 'Two.', kicker: 'x', card: { show: true }, thumbnail }
	])
	await start()
	const { projects } = await loaders.home('en', false)
	expect(projects.map(project => project.thumbnail)).toMatchObject([
		{ focalX: 70, focalY: 20 },
		{ focalX: null, focalY: null }
	])
})

it('the layout carries the offline texts of both languages and leaves the other error texts out', async () => {
	const en = { offlineTitle: 'Offline.', offlineMessage: 'No connection.', retryLabel: 'Again' }
	const cs = { offlineTitle: 'Bez spojení.', offlineMessage: 'Nejste připojeni.', retryLabel: 'Znovu' }
	cms.answer = url => {
		if (StubCms.nameOf(url) !== 'errors') return undefined
		return Response.json({ updatedAt: '2026-01-01T00:00:00.000Z', fallbackMessage: 'x', ...(url.searchParams.get('locale') === 'cs' ? cs : en) })
	}
	await start()
	for (const locale of ['en', 'cs'] as const) expect((await loaders.layout(locale, false)).offline).toEqual({ en, cs })
})

it('gives every page the address the site runs at, whatever is typed in the CMS', async () => {
	cms.globals.site = { name: 'Name', siteUrl: 'https://typo.test/' }
	await start()
	expect((await loaders.layout('en', false)).site).toMatchObject({ name: 'Name', siteUrl: 'https://site.test' })
})

describe('a document that must not be seen', () => {
	const project = { id: 1, slug: 'one', title: 'One.', kicker: 'x', card: { show: true } }
	const related = (change: object) => [
		{ id: 9, slug: 'post', title: 'Post', date: '2026-01-01', relatedProject: { ...project, _status: 'published', ...change } }
	]

	it.each([
		['is a draft', { _status: 'draft' }],
		['is in the bin', { deletedAt: '2026-01-01T00:00:00.000Z' }],
		['has no title in this language', { title: null }],
		['has a blank title', { title: ' ' }]
	])('is in no list, on no page and in no relation when it %s', async (_name, change) => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
		cms.lists.projects = published([
			{ ...project, ...change },
			{ ...project, id: 2, slug: 'two' }
		])
		cms.lists.pages = published([{ id: 1, slug: 'page', language: 'both', title: 'Page', projects: [{ ...project, _status: 'published', ...change }] }])
		cms.lists.posts = published(related(change))
		const web = await start()

		const home = await loaders.home('en', false)
		expect(home.projects.map(card => card.slug)).toEqual(['two'])
		expect(home.projects).toHaveLength(1)
		expect(await loaders.project('one', 'en', false)).toBeNull()
		expect((await loaders.sitemap()).projects.map(entry => entry.slug)).toEqual(['two'])
		expect((await loaders.page('page', 'en', false))?.projects).toEqual([])
		expect((await loaders.post('post', 'en', false))?.project).toBeNull()

		const lines = () => warn.mock.calls.filter(([line]) => String(line).startsWith('content.untitled path=/projects?locale=en '))
		const expected = 'title' in change ? 1 : 0
		expect(lines()).toHaveLength(expected)
		await web.refresh()
		expect(lines()).toHaveLength(expected)
	})
})

describe('a project whose address is redirected', () => {
	const project = (id: number, slug: string) => ({ id, slug, title: slug, kicker: 'x' })
	const reachable = async () => {
		const sitemap = await loaders.sitemap()
		const next = (await loaders.project('one', 'en', false))?.next?.slug
		return { sitemap: sitemap.projects.map(entry => entry.slug), next }
	}
	beforeEach(() => {
		vi.spyOn(console, 'warn').mockImplementation(() => {})
		cms.lists.projects = published([project(1, 'one'), project(2, 'two'), project(3, 'three')])
	})

	it.each(['/projects/two', '/Projects/Two', '/projects/two/', ' /projects/two'])('is in no list, however the row %j is written', async from => {
		cms.lists.redirects = () => [{ id: 1, from, to: '/resume' }]
		await start()
		expect(await reachable()).toEqual({ sitemap: ['one', 'three'], next: 'three' })
	})

	it('stays in the lists when the row is one that no visitor is sent by', async () => {
		cms.lists.redirects = () => [{ id: 1, from: '/projects/two', to: '/projects/two' }]
		await start()
		expect(await reachable()).toEqual({ sitemap: ['one', 'two', 'three'], next: 'two' })
	})
})

describe('a page only in Czech without an English title', () => {
	const updatedAt = '2026-01-01T00:00:00.000Z'
	let warn: ReturnType<typeof vi.spyOn>

	beforeEach(async () => {
		warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
		cms.globals.footer = { links: ['/jen-cesky', '/obe', '/other'].map(href => ({ href, label: href })) }
		cms.lists.pages = query => {
			const english = query.get('locale') === 'en'
			return published([
				{ id: 1, slug: 'jen-cesky', language: 'cs', title: english ? null : 'Jen česky', updatedAt },
				{ id: 2, slug: 'obe', language: 'both', title: english ? ' ' : 'Obě', updatedAt },
				{ id: 3, slug: 'bez-nazvu', language: 'cs', title: null, updatedAt }
			])()
		}
		await start()
	})

	it('opens in Czech, and is known but empty in English', async () => {
		expect((await loaders.page('jen-cesky', 'cs', false))?.page?.title).toBe('Jen česky')
		expect(await loaders.page('jen-cesky', 'en', false)).toEqual({ page: null, now: null, servicesHeader: null, services: [], projects: [] })
	})

	it('is in the sitemap and among the pages of one language', async () => {
		expect((await loaders.sitemap()).pages).toContainEqual({ slug: 'jen-cesky', updatedAt, language: 'cs' })
		for (const locale of ['en', 'cs'] as const) expect((await loaders.layout(locale, false)).singleLanguagePaths).toContain('/jen-cesky')
	})

	it('is linked in the Czech footer only', async () => {
		const links = async (locale: 'cs' | 'en') => (await loaders.layout(locale, false)).footer.links?.map(link => link.href)
		expect(await links('cs')).toContain('/jen-cesky')
		expect(await links('en')).toEqual(['/obe', '/other'])
	})

	it('changes nothing for a page of both languages, or without a title in its own', async () => {
		expect(await loaders.page('obe', 'en', false)).toBeNull()
		expect((await loaders.page('obe', 'cs', false))?.page?.title).toBe('Obě')
		expect(await loaders.page('bez-nazvu', 'cs', false)).toBeNull()
		expect(warn).toHaveBeenCalledWith('content.untitled path=/pages?locale=en left_out=obe')
		expect(warn).toHaveBeenCalledWith('content.untitled path=/pages?locale=cs left_out=bez-nazvu')
	})
})

describe('what is only written in Czech', () => {
	let warn: ReturnType<typeof vi.spyOn>
	const lines = () => warn.mock.calls.map(([line]) => String(line)).filter(line => line.startsWith('content.untitled'))
	/** A text that English does not have. */
	const czechOnly = (query: URLSearchParams, text: string) => (query.get('locale') === 'cs' ? text : null)

	beforeEach(() => {
		warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
		cms.lists.projects = published([{ id: 1, slug: 'one', title: 'One.', kicker: 'x' }])
		cms.lists.pages = published([{ id: 1, slug: 'page', language: 'both', title: 'Page', showServices: true }])
	})

	it.each([
		['services', { title: 'Web', description: 'Popis' }],
		['testimonials', { name: 'A', initials: 'A', role: 'Šéf', quote: 'Dobré.', project: 1 }],
		['experience', { kind: 'work', role: 'Vývojář', organization: 'Firma', dates: '2025' }]
	])('an entry of %s is on every Czech page and on no English one', async (name, texts) => {
		cms.lists[name] = query =>
			published([
				{ id: 7, ...Object.fromEntries(Object.entries(texts).map(([key, text]) => [key, typeof text === 'string' ? czechOnly(query, text) : text])) }
			])()
		await start()
		const shown = async (locale: 'cs' | 'en') => {
			const home = await loaders.home(locale, false)
			const quote = (await loaders.project('one', locale, false))?.quote
			return [
				home.services.length + home.testimonials.length + home.testimonialCount + (await loaders.resume(locale, false)).experience.length,
				((await loaders.page('page', locale, false))?.services.length ?? 0) + (quote ? 1 : 0)
			]
		}
		expect((await shown('cs'))[0]).toBeGreaterThan(0)
		expect((await shown('cs'))[1]).toBe(name === 'experience' ? 0 : 1)
		expect(await shown('en')).toEqual([0, 0])
		expect(lines()).toEqual([`content.untitled path=/${name}?locale=en left_out=7`])
	})

	it('an entry needs each of its required texts', async () => {
		cms.lists.services = published([
			{ id: 1, title: 'Web', description: ' ' },
			{ id: 2, title: 'Web', description: 'Text' }
		])
		await start()
		expect((await loaders.home('en', false)).services.map(({ id }) => id)).toEqual([2])
	})

	it('a row of a global is left out in English and named once', async () => {
		const read = cms.read.bind(cms)
		cms.answer = url => {
			const own = (text: string) => czechOnly(url.searchParams, text)
			const both = { label: 'Both', href: '/both', key: 'k', value: 'v' }
			const change: Doc | undefined = {
				navigation: { items: [both, { label: own('Nové'), href: '/new' }], mobileMenu: { extraItems: [{ label: own('Nové'), href: '/new' }] } },
				footer: { links: [{ label: own('Nové'), href: '/new' }, both], cta: { terminalRows: [both, { key: 'k', value: own('Nové') }] } },
				home: { now: { items: [both, { key: own('Nové'), value: 'v' }] } }
			}[StubCms.nameOf(url)]
			return change && Response.json({ ...read(url), ...change })
		}
		const web = await start()
		const counts = async (locale: 'cs' | 'en') => {
			const { navigation, footer } = await loaders.layout(locale, false)
			return [
				navigation.items,
				navigation.mobileMenu?.extraItems,
				footer.links,
				footer.cta?.terminalRows,
				(await loaders.home(locale, false)).page.now.items
			].map(rows => rows?.length)
		}
		expect(await counts('cs')).toEqual([2, 1, 2, 2, 2])
		expect(await counts('en')).toEqual([1, 0, 1, 1, 1])
		await web.refresh()
		expect(lines()).toEqual([
			'content.untitled path=/globals/navigation?locale=en left_out=items,mobileMenu.extraItems',
			'content.untitled path=/globals/footer?locale=en left_out=links,cta.terminalRows',
			'content.untitled path=/globals/home?locale=en left_out=now.items'
		])
	})

	it('a row of a document is left out in English, and the case study opens', async () => {
		cms.lists.projects = query => {
			const live = { live: 'pluginDownloads', liveSource: 'modrinth:x' }
			return published([
				{
					id: 1,
					slug: 'one',
					title: 'One.',
					impact: [
						{ label: 'Both', value: '1' },
						{ label: czechOnly(query, 'Stažení'), value: czechOnly(query, '1'), ...live }
					],
					architecture: { nodes: [{ key: 'a', name: czechOnly(query, 'Uzel') }] }
				}
			])()
		}
		cms.outside['api.modrinth.com'] = () => Response.json({ downloads: 5000 })
		await start()
		expect((await loaders.project('one', 'cs', false))?.project.impact).toHaveLength(2)
		const { project } = (await loaders.project('one', 'en', false))!
		expect(project.impact).toEqual([{ label: 'Both', value: '1' }])
		expect(project.architecture?.nodes).toEqual([])
		expect(lines()).toEqual(['content.untitled path=/projects?locale=en left_out=one.impact,one.architecture.nodes'])
	})
})

it('asks the CMS for every document, and only for published ones', () => {
	for (const url of cms.ofCms().filter(url => !url.pathname.startsWith('/api/globals/'))) {
		expect(url.searchParams.get('limit')).toBe('0')
		if (StubCms.nameOf(url) !== 'redirects') expect(url.searchParams.get('where[_status][equals]')).toBe('published')
		expect(url.searchParams.has('draft')).toBe(false)
	}
})

it('a post brings the label that opens its pictures, which it shares with the case studies', async () => {
	expect((await loaders.post('post-1', 'en', false))?.zoomLabel).toBeNull()
	cms.globals['project-page'] = { zoomLabel: 'Open full size' }
	await start()
	expect((await loaders.post('post-1', 'en', false))?.zoomLabel).toBe('Open full size')
})

describe('links in a text', () => {
	const LINKS = '/contact /#work / /cs/blog /media/a.png /cv.pdf /projects/ohlidame?x=1#top //example.com/a https://example.com/b mailto:a@b.cz #here'.split(
		' '
	)
	const textWith = (links: string[]) => links.map(link => `<a class="link" href="${link}">x</a>`).join('')

	it('lead to the page in the language of the text', async () => {
		cms.lists.pages = () => [{ id: 1, slug: 'now', title: 'Now', language: 'both', contentHtml: textWith(LINKS), _status: 'published' }]
		await start()
		expect((await loaders.page('now', 'en', false))?.page?.contentHtml).toBe(textWith(LINKS))
		expect((await loaders.page('now', 'cs', false))?.page?.contentHtml).toBe(
			textWith([
				'/cs/contact',
				'/cs#work',
				'/cs',
				'/cs/blog',
				'/media/a.png',
				'/cv.pdf',
				'/cs/projects/ohlidame?x=1#top',
				'//example.com/a',
				'https://example.com/b',
				'mailto:a@b.cz',
				'#here'
			])
		)
	})

	it('do so in a post, a case study and the legal pages, too', async () => {
		const contentHtml = textWith(['/contact'])
		cms.lists.posts = published([{ id: 1, slug: 'a', title: 'A', date: '2026-01-01', contentHtml }])
		cms.lists.projects = published([{ id: 1, slug: 'a', title: 'A.', kicker: 'x', card: { show: true }, contentHtml }])
		cms.globals.privacy = { title: 'Privacy', contentHtml }
		cms.globals.terms = { title: 'Terms', contentHtml }
		await start()
		for (const [locale, link] of [
			['en', '/contact'],
			['cs', '/cs/contact']
		] as const) {
			const texts = [
				(await loaders.post('a', locale, false))?.post.contentHtml,
				(await loaders.project('a', locale, false))?.project.contentHtml,
				(await loaders.legal('privacy', locale, false)).contentHtml,
				(await loaders.legal('terms', locale, false)).contentHtml
			]
			expect(texts).toEqual(Array.from({ length: 4 }, () => textWith([link])))
		}
	})
})

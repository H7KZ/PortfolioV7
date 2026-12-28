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
	const texts = { offlineTitle: 'Offline.', offlineMessage: 'No connection.', retryLabel: 'Again' }
	expect((await loaders.layout('en', false)).offline).toEqual({ en: texts, cs: texts })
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
})

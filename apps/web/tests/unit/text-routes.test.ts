import { createRouter, defineEventHandler, setResponseHeader } from 'h3'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import head from '../../server/middleware/00.head'
import feed from '../../server/routes/feed.xml.get'
import sitemap from '../../server/routes/sitemap.xml.get'
import { securityTxt } from '../../server/utils/security-txt'
import { escapeXml, sendText } from '../../server/utils/text'
import { ask } from './ask'
import { runtimeConfig } from './setup'
import { parseXml } from './xml'

/** Characters that XML has no way to write, and a lone half of a surrogate pair. */
const FORBIDDEN = ['', '\u0000', '\u0008', '\u000B', '\u000C', '\uFFFE', '\uD800']

const site = { name: 'Name', email: 'me@site.test', siteUrl: 'https://typo.test/' }
const blog = { feedTitle: 'Feed', feedDescription: 'About' }
const post = (change: object) => ({ slug: 'a', title: 'A', date: '2026-01-02T00:00:00.000Z', description: 'd', tags: [], ...change })

beforeEach(() => {
	Object.assign(globalThis, { escapeXml, sendText })
})

afterEach(() => {
	vi.unstubAllGlobals()
})

describe('feed', () => {
	async function read(posts: object[]): Promise<string> {
		vi.stubGlobal('content', () => ({ feed: async () => ({ blog, site, posts }) }))
		const response = await ask([feed], '/')
		expect(response.status).toBe(200)
		return response.text()
	}

	it('was last built when its newest post came out', async () => {
		const xml = await read([post({}), post({ slug: 'b', date: '2026-03-04T00:00:00.000Z' })])
		expect(xml).toContain('<lastBuildDate>Wed, 04 Mar 2026 00:00:00 GMT</lastBuildDate>')
	})
	it('has no build date without a post', async () => expect(await read([])).not.toContain('lastBuildDate'))
	it.each([{ title: null }, { title: ' ' }, { date: 'soon' }, { date: null }])('leaves out a post with %j and keeps the others', async change => {
		const xml = await read([post({ slug: 'bad', ...change }), post({ slug: 'good', tags: null, description: null })])
		expect(xml).not.toContain('/blog/bad')
		expect(xml).toContain('/blog/good')
	})
	it('is readable while the blog has no English name', async () => {
		vi.stubGlobal('content', () => ({ feed: async () => ({ blog: { feedTitle: null }, site, posts: [post({})] }) }))
		const response = await ask([feed], '/')
		expect(response.status).toBe(200)
		expect(parseXml(await response.text()).title).toContain('A')
	})
	it('takes the address of the site from the environment', async () => {
		const xml = await read([post({})])
		expect(xml).toContain('<link>https://site.test/blog/a</link>')
		expect(xml).not.toContain('typo.test')
	})
	it.each(FORBIDDEN)('stays readable with %j in every text', async bad => {
		const { title, link, description, category } = parseXml(
			await read([post({ slug: `a${bad}&b`, title: `A${bad} & <B>`, description: `${bad}"&'`, tags: [`R&D${bad}`] })])
		)
		expect(title).toContain('A & <B>')
		expect(link).toContain('https://site.test/blog/a&b')
		expect(description).toContain('"&\'')
		expect(category).toEqual(['R&D'])
	})
})

describe('sitemap', () => {
	async function read(posts: { slug: string; untranslated?: boolean }[], other: object = {}): Promise<string> {
		const listed = posts.map(({ slug }) => ({ slug, updatedAt: '2026-01-01T00:00:00.000Z' }))
		vi.stubGlobal('content', () => ({
			sitemap: async () => ({ projects: [], pages: [], posts: listed, ...other }),
			blog: async (locale: string) => ({
				posts: posts.map(({ slug, untranslated = false }) => ({ slug, untranslated: locale === 'cs' && untranslated }))
			})
		}))
		return (await ask([sitemap], '/')).text()
	}

	it('lists a post in Czech only when it has a translation', async () => {
		const xml = await read([{ slug: 'both' }, { slug: 'english', untranslated: true }])
		const { loc } = parseXml(xml)
		expect(loc).toContain('https://site.test/blog/both')
		expect(loc).toContain('https://site.test/cs/blog/both')
		expect(loc).toContain('https://site.test/blog/english')
		expect(xml).not.toContain('/cs/blog/english')
	})

	it('lists a page only in Czech at its Czech address alone', async () => {
		const xml = await read([], { pages: [{ slug: 'jen-cesky', updatedAt: '2026-01-01T00:00:00.000Z', language: 'cs' }] })
		expect(parseXml(xml).loc).toContain('https://site.test/cs/jen-cesky')
		expect(xml).not.toContain('https://site.test/jen-cesky')
	})

	it.each(FORBIDDEN)('stays readable with %j and & in every slug', async bad => {
		const slug = `a${bad}&b`
		const updatedAt = '2026-01-01T00:00:00.000Z'
		const { loc } = parseXml(await read([{ slug }], { projects: [{ slug, updatedAt }], pages: [{ slug, updatedAt, language: 'both' }] }))
		for (const path of ['/a&b', '/cs/a&b', '/blog/a&b', '/cs/blog/a&b', '/projects/a&b', '/cs/projects/a&b'])
			expect(loc).toContain(`https://site.test${path}`)
	})
})

describe('security.txt', () => {
	async function read(): Promise<string> {
		vi.stubGlobal('content', () => ({ site: async () => site }))
		vi.stubGlobal('useRuntimeConfig', () => ({ ...runtimeConfig, builtAt: '2026-05-06T07:08:09.000Z' }))
		return (await ask([defineEventHandler(event => securityTxt(event))], '/')).text()
	}

	it('expires a year after the release, whenever it is read', async () => expect(await read()).toContain('Expires: 2027-05-06T07:08:09.000Z\n'))
	it('takes the address of the site from the environment', async () =>
		expect(await read()).toContain('Canonical: https://site.test/.well-known/security.txt\n'))
})

it('answers HEAD like GET, without the body', async () => {
	const router = createRouter()
		.get(
			'/a.txt',
			defineEventHandler(event => {
				setResponseHeader(event, 'x-kind', 'text')
				return 'text'
			})
		)
		.post(
			'/send',
			defineEventHandler(() => 'sent')
		)
	const response = await ask([head, router.handler], '/a.txt', { method: 'HEAD' })
	expect(response.status).toBe(200)
	expect(response.headers.get('x-kind')).toBe('text')
	expect(await response.text()).toBe('')
	expect((await ask([head, router.handler], '/a.txt', { method: 'POST' })).status).toBe(404)
	expect((await ask([head, router.handler], '/send', { method: 'HEAD' })).status).toBe(404)
})

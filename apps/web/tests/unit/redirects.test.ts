import { beforeEach, expect, it, vi } from 'vitest'
import redirects from '../../server/middleware/02.redirects'
import { isPreview, previewCookieValue } from '../../server/utils/preview'
import { findRedirect, redirectTable } from '../../server/utils/redirects'
import { ask } from './ask'

type Rows = Record<string, { to: string; permanent: boolean }>

async function visit(path: string, rows: Record<string, string>, headers: Record<string, string> = {}): Promise<string> {
	const table: Rows = Object.fromEntries(Object.entries(rows).map(([from, to]) => [from, { to, permanent: true }]))
	vi.stubGlobal('content', () => ({ redirects: async () => table }))
	const response = await ask([redirects], path, { headers })
	return response.headers.get('location') ?? 'no redirect'
}

beforeEach(() => {
	Object.assign(globalThis, { isPreview, redirectTable, findRedirect })
	vi.spyOn(console, 'warn').mockImplementation(() => {})
})

it.each([
	['/files/Jan_Kominek_CV_08_2026.pdf', { '/files/Jan_Kominek_CV_08_2026.pdf': '/cv.pdf' }, '/cv.pdf'],
	['/files/jan_kominek_cv_08_2026.PDF', { '/files/Jan_Kominek_CV_08_2026.pdf': '/cv.pdf' }, '/cv.pdf'],
	['/old/', { '/old': '/new' }, '/new'],
	['/old', { '/Old/': '/new' }, '/new'],
	['/old', { '/old': 'https://example.com/x' }, 'https://example.com/x'],
	['/old', { '/old': 'https://site.test/new?a=1#b' }, '/new?a=1#b'],
	['/old', { '/old': '/blog/můj' }, '/blog/m%C5%AFj']
])('%s with %j goes straight to %s', async (path, rows, target) => expect(await visit(path, rows)).toBe(target))

it.each([
	['/cs/old', { '/old': '/new' }, '/cs/new'],
	['/cs/old', { '/old': '/' }, '/cs'],
	['/cs/old', { '/old': '/#work' }, '/cs#work'],
	['/cs/old', { '/old': '/cs/new' }, '/cs/new'],
	['/cs/old', { '/old': '/new', '/cs/old': '/cs/other' }, '/cs/other'],
	['/cs/old', { '/old': 'https://example.com/x' }, 'https://example.com/x'],
	['/cs/old', { '/old': '/media/a.webp' }, '/media/a.webp'],
	['/cs/old', { '/old': '/feed.xml' }, '/feed.xml'],
	['/cs/old', { '/old': '/cv.pdf' }, '/cs/cv.pdf'],
	['/cs/blog', { '/blog': '/cs/blog' }, 'no redirect'],
	['/csx', { '/x': '/new' }, 'no redirect']
])('Czech path %s with %j goes to %s', async (path, rows, target) => expect(await visit(path, rows)).toBe(target))

it.each([
	['/privacy', { '/privacy': '/privacy' }],
	['/privacy', { '/privacy': '/Privacy/#cookies' }],
	['/privacy', { '/privacy': 'https://site.test/privacy' }],
	['/terms', { '/terms': '/resume', '/resume': '/terms' }],
	['/old', { '/old': '' }],
	['/old', { '/old': '  ' }],
	['/old', { '/old': '//host' }],
	['/old', { '/old': '/..//host' }],
	['/old', { '/old': '/\\host' }],
	['/old', { '/old': 'javascript:alert(1)' }],
	['/old', { '/old': 'new' }],
	['/robots.txt', { '/robots.txt': '/new' }],
	['/robots.txt', { '/Robots.txt': '/new' }]
])('%s stays with the row %j', async (path, rows) => {
	expect(await visit(path, rows)).toBe('no redirect')
	expect(await visit('/other', rows)).toBe('no redirect')
	expect(console.warn).toHaveBeenCalledTimes(Object.keys(rows).length)
	await visit('/other', rows)
	expect(console.warn).toHaveBeenCalledTimes(Object.keys(rows).length)
})

/** Every address a visitor passes, up to the page that answers. Stops after ten, which no real chain has. */
async function journey(from: string, rows: Record<string, string>): Promise<string[]> {
	const passed = [from]
	for (let next = await visit(from, rows); next !== 'no redirect' && passed.length < 10; next = await visit(next, rows)) passed.push(next)
	return passed
}

it.each([
	[
		{ '/a': '/cs/b', '/b': '/a' },
		{ '/a': ['/a'], '/b': ['/b'], '/cs/a': ['/cs/a'], '/cs/b': ['/cs/b'] }
	],
	[
		{ '/a': '/b', '/cs/b': '/cs/a' },
		{ '/a': ['/a', '/b'], '/cs/a': ['/cs/a', '/cs/b'] }
	],
	[
		{ '/a': '/cs/b', '/cs/b': '/c', '/c': '/cs/a' },
		{ '/a': ['/a'], '/cs/b': ['/cs/b'], '/c': ['/c'], '/cs/a': ['/cs/a'] }
	],
	[
		{ '/old': '/a', '/a': '/cs/b', '/b': '/a' },
		{ '/old': ['/old', '/a'], '/cs/old': ['/cs/old', '/cs/a'] }
	],
	// Without the two Czech rows, which lead to each other, the English ones close a circle of their own.
	[
		{ '/cs/b': '/cs/c', '/cs/c': '/cs/b', '/b': '/cs/c', '/c': '/b' },
		{ '/b': ['/b'], '/c': ['/c'], '/cs/b': ['/cs/b'], '/cs/c': ['/cs/c'] }
	]
])('with %j every address comes to an end, the Czech ones too', async (rows, journeys) => {
	for (const [from, passed] of Object.entries(journeys)) expect(await journey(from, rows as unknown as Record<string, string>)).toEqual(passed)
})

it('answers the health path without asking the CMS', async () => {
	const load = vi.fn(async () => ({}))
	vi.stubGlobal('content', () => ({ redirects: load }))
	await ask([redirects], '/robots.txt')
	expect(load).not.toHaveBeenCalled()
})

it('shows a previewed draft instead of the redirect on its path', async () => {
	const cookie = (value: string) => ({ cookie: `portfolio_preview=${value}` })
	expect(await visit('/old', { '/old': '/new' }, cookie(previewCookieValue(String(Date.now() + 60_000))))).toBe('no redirect')
	expect(await visit('/old', { '/old': '/new' }, cookie('1.x'))).toBe('/new')
})

it.each([
	['/RESUME/', '/resume'],
	['/resume?locale=cs', '/cs/resume'],
	['/cs//host?locale=en', '/host'],
	['/resume', 'no redirect']
])('still brings %s to its one address %s', async (path, target) => expect(await visit(path, {})).toBe(target))

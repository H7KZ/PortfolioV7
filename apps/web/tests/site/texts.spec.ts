import type { Page } from '@playwright/test'
import { localized, NOT_FOUND, type Locale } from './_routes'
import { expect, fetchContent, open, test } from './_test'

type NuxtWindow = { useNuxtApp: () => { $router: { push: (to: string) => unknown }; payload: { error?: unknown } } }

/** One page of every kind with the content it asks for. The frame around the pages is fetched only when the language changes. */
const KINDS: { endpoint: string; path: string; from?: string }[] = [
	{ endpoint: 'home', path: '/' },
	{ endpoint: 'resume', path: '/resume' },
	{ endpoint: 'contact', path: '/contact' },
	{ endpoint: 'blog', path: '/blog' },
	{ endpoint: 'posts/traefik_with_cloudflare_inside_docker_simplified', path: '/blog/traefik_with_cloudflare_inside_docker_simplified' },
	{ endpoint: 'projects/ohlidame', path: '/projects/ohlidame' },
	{ endpoint: 'projects/kreditozrouti', path: '/projects/kreditozrouti' },
	{ endpoint: 'pages/now', path: '/now' },
	{ endpoint: 'pages/vyvoj-aplikaci', path: '/cs/vyvoj-aplikaci' },
	{ endpoint: 'legal/privacy', path: '/privacy', from: '/terms' },
	{ endpoint: 'legal/terms', path: '/terms' },
	{ endpoint: 'errors', path: NOT_FOUND },
	{ endpoint: 'layout', path: '/', from: localized('/privacy', 'cs') },
	{ endpoint: 'layout', path: '/cs', from: '/privacy' }
]

/** Names, numbers and choices that are the same in both languages, so publishing one language cannot take them away. */
const SHARED = new Set(
	'id slug key filename mimeType accent icon topic status _status kind layout live crop column size cta language quoteLanguage style variant match backTo'.split(
		' '
	)
)
const ADDRESS_OR_DATE = /^(https?:|mailto:|[/#]|\S+@\S+$|\d{4}-\d{2}-\d{2})/

function withoutTexts(value: unknown, key = ''): unknown {
	if (typeof value === 'string') return SHARED.has(key) || ADDRESS_OR_DATE.test(value) ? value : null
	if (Array.isArray(value)) return value.map(item => withoutTexts(item, key))
	if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, withoutTexts(item, name)]))
	return value
}

function withoutRows(value: unknown): unknown {
	if (Array.isArray(value)) return []
	if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, withoutRows(item)]))
	return value
}

/** Goes to the page the way a link does. The helper for this waits for a new heading, and here the page may have none. */
async function visit(page: Page, endpoint: string, path: string, from: string, content: unknown, locale: Locale): Promise<void> {
	await page.route(
		url => url.pathname === `/api/content/${endpoint}` && url.searchParams.get('locale') === locale,
		route => route.fulfill({ json: content })
	)
	await open(page, from)
	const before = await page.locator('main h1').innerText()
	await page.evaluate(to => (window as unknown as NuxtWindow).useNuxtApp().$router.push(to), path)
	await expect(page.locator('main h1', { hasText: before })).toHaveCount(0)
}

/** Everything a visitor, a screen reader or a search engine is told, and the controls and headings that say nothing. */
function readPage() {
	const attributes = ['aria-label', 'alt', 'title', 'placeholder', 'content']
	const told = [...document.querySelectorAll('*')].flatMap(element => attributes.map(name => element.getAttribute(name) ?? ''))
	const nameless = [...document.querySelectorAll('h1, h2, h3, h4, a, button, summary')].filter(element => {
		const copy = element.cloneNode(true) as Element
		copy.querySelectorAll('[aria-hidden="true"]').forEach(part => part.remove())
		return !copy.textContent?.trim() && !element.getAttribute('aria-label') && !copy.querySelector('img[alt]:not([alt=""])')
	})
	const structured = [...document.querySelectorAll('script[type="application/ld+json"]')].map(script => script.textContent)
	return {
		text: [document.title, document.body.innerText, ...told, ...structured].join('\n'),
		nameless: nameless.map(element => element.outerHTML.slice(0, 160))
	}
}

for (const [name, change] of [
	['without any text', withoutTexts],
	['without any list', withoutRows]
] as const) {
	test.describe(name, () => {
		for (const { endpoint, path, from } of KINDS) {
			test(`${path} holds with its ${endpoint}`, async ({ page }) => {
				const problems: string[] = []
				page.on('console', message => {
					// Browsers log the missing page itself as an error.
					if (message.type() === 'error' && !message.location().url.includes(NOT_FOUND)) problems.push(message.text())
				})
				page.on('pageerror', error => problems.push(error.message))

				const locale = path.startsWith('/cs') ? 'cs' : 'en'
				const content = change(await fetchContent(page, endpoint, locale))
				await visit(page, endpoint, path, from ?? localized('/privacy', locale), content, locale)

				const failed = await page.evaluate(() => Boolean((window as unknown as NuxtWindow).useNuxtApp().payload.error))
				expect.soft(failed, 'error page').toBe(path === NOT_FOUND)
				const { text, nameless } = await page.evaluate(readPage)
				expect.soft(text).not.toMatch(/\b(null|undefined)\b/)
				expect.soft(nameless).toEqual([])
				expect.soft(problems, 'console').toEqual([])
			})
		}
	})
}

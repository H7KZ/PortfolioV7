import { randomInt } from 'node:crypto'
import AxeBuilder from '@axe-core/playwright'
import { test as base, expect, type Page, type Response } from '@playwright/test'
import { BASE_URL, localized, type Locale } from './_routes'

export type Theme = 'dark' | 'light'

export { expect }

export const test = base.extend<{ theme: Theme }>({
	theme: ['dark', { option: true }],

	/** The site stores only the light theme; dark is the default and leaves nothing behind. */
	storageState: async ({ theme }, use) => {
		const localStorage = theme === 'light' ? [{ name: 'theme', value: 'light' }] : []
		await use({ cookies: [], origins: [{ origin: new URL(BASE_URL).origin, localStorage }] })
	},

	/** The contact form takes five messages per address in ten minutes, so every test is a visitor of its own. */
	extraHTTPHeaders: async ({ extraHTTPHeaders }, use) => {
		await use({ ...extraHTTPHeaders, 'cf-connecting-ip': `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}` })
	}
})

/** Opens a page and waits until Vue has taken it over and the fonts are in, so clicks work and sizes are final. */
export async function open(page: Page, path: string): Promise<Response | null> {
	const response = await page.goto(path, { waitUntil: 'load' })
	await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating?: boolean } }).useNuxtApp?.().isHydrating === false)
	await page.evaluate(() => document.fonts.ready.then(() => undefined))
	return response
}

/** What the web hands the browser for a page. */
export async function fetchContent<T>(page: Page, endpoint: string, locale: Locale = 'en'): Promise<T> {
	const response = await page.request.get(`/api/content/${endpoint}?locale=${locale}`)
	expect(response.ok(), `${endpoint} (${locale}) answers`).toBe(true)
	return response.json()
}

/**
 * Opens a page the way a link does, with content the CMS could hold but does not. It starts at the privacy page, so that is the entry
 * before it in the history, and it fails when the page never asked for the changed content.
 */
export async function openWith<T extends object>(page: Page, endpoint: string, path: string, change: (data: T) => void): Promise<T> {
	const locale = path.startsWith('/cs') ? 'cs' : 'en'
	const data = await fetchContent<T>(page, endpoint, locale)
	change(data)
	let used = 0
	await page.route(
		url => url.pathname === `/api/content/${endpoint}` && url.searchParams.get('locale') === locale,
		route => {
			used++
			return route.fulfill({ json: data })
		}
	)
	// The layout is only fetched again when the language changes.
	await open(page, localized('/privacy', endpoint === 'layout' ? (locale === 'cs' ? 'en' : 'cs') : locale))
	const before = await page.locator('main h1').innerText()
	await page.evaluate(to => (window as unknown as { useNuxtApp: () => { $router: { push: (to: string) => unknown } } }).useNuxtApp().$router.push(to), path)
	// The new page may have no heading at all, when its title is what was taken away.
	await expect(page.locator('main h1', { hasText: before })).toHaveCount(0)
	await expect.poll(() => used, `${path} asks for the changed ${endpoint}`).toBeGreaterThan(0)
	return data
}

/** Serious and critical accessibility faults, one line per rule with the elements it points at. */
export async function axe(page: Page): Promise<string[]> {
	const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
	return violations
		.filter(({ impact }) => impact === 'serious' || impact === 'critical')
		.map(({ id, nodes }) => `${id}: ${nodes.map(node => node.target.join(' ')).join(', ')}`)
}

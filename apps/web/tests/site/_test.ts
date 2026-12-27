import { randomInt } from 'node:crypto'
import AxeBuilder from '@axe-core/playwright'
import { test as base, type Page, type Response } from '@playwright/test'
import { BASE_URL } from './_routes'

export type Theme = 'dark' | 'light'

export { expect } from '@playwright/test'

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
	},

	page: async ({ page, browserName }, use) => {
		// The site asks browsers to load everything over https. WebKit obeys that on http://localhost too, where nothing answers https, so
		// the page would come without its scripts. Chromium and Firefox leave localhost alone. Production is https and keeps the header.
		if (browserName === 'webkit' && BASE_URL.startsWith('http://')) {
			await page.route('**/*', async route => {
				if (route.request().resourceType() !== 'document') return route.fallback()
				const response = await route.fetch({ maxRedirects: 0 })
				const headers = response.headers()
				const policy = headers['content-security-policy']
				if (!policy || (response.status() >= 300 && response.status() < 400)) return route.fallback()
				await route.fulfill({ response, headers: { ...headers, 'content-security-policy': policy.replace(/;?\s*upgrade-insecure-requests/, '') } })
			})
		}
		await use(page)
	}
})

/** Opens a page and waits until Vue has taken it over and the fonts are in, so clicks work and sizes are final. */
export async function open(page: Page, path: string): Promise<Response | null> {
	const response = await page.goto(path, { waitUntil: 'load' })
	await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating?: boolean } }).useNuxtApp?.().isHydrating === false)
	await page.evaluate(() => document.fonts.ready.then(() => undefined))
	return response
}

/** Serious and critical accessibility faults, one line per rule with the elements it points at. */
export async function axe(page: Page): Promise<string[]> {
	const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
	return violations
		.filter(({ impact }) => impact === 'serious' || impact === 'critical')
		.map(({ id, nodes }) => `${id}: ${nodes.map(node => node.target.join(' ')).join(', ')}`)
}

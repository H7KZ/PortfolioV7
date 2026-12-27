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

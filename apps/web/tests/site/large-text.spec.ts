import type { LaunchOptions, Locator, Page } from '@playwright/test'
import type { LayoutData, ProjectData } from '../../shared/types/content'
import { unreadable } from './_reading'
import { LOCALES, localized, PAGES } from './_routes'
import { test as base, expect, fetchContent, open, openWith } from './_test'

/**
 * The text size a visitor sets in the browser, twice the normal one. Media queries follow this setting and ignore a size that a page sets on
 * itself, so an added style could not show whether the layout switches in time.
 */
const LARGE: Record<string, LaunchOptions> = {
	chromium: { args: ['--blink-settings=defaultFontSize=32,defaultFixedFontSize=26'] },
	firefox: { firefoxUserPrefs: { 'font.size.variable.x-western': 32, 'font.size.variable.x-unicode': 32, 'font.size.monospace.x-western': 26 } }
}

const test = base.extend<object, object>({
	launchOptions: [
		async ({ browserName, launchOptions }, use) => {
			await use({ ...launchOptions, ...LARGE[browserName] })
		},
		{ scope: 'worker' }
	]
})

test.skip(({ browserName }) => browserName === 'webkit', 'WebKit has no setting for the text size; navigation.spec.ts enlarges it there')

const POSTS = ['/blog/traefik_with_cloudflare_inside_docker_simplified', '/blog/ohlidame_61_days_with_ai_agents'].flatMap(post =>
	LOCALES.map(locale => localized(post, locale))
)
const WIDTHS = [375, 768, 1024, 1280]

const header = (page: Page) => page.getByRole('banner')
const menuButton = (page: Page) => page.locator('button[aria-controls="mobile-menu"]')
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
/** On how many lines each word of an element stands. */
const linesPerWord = (text: Locator) =>
	text.evaluate(element => {
		const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
		const words: Record<string, number> = {}
		while (walker.nextNode()) {
			const node = walker.currentNode
			for (const match of node.textContent!.matchAll(/[^\s-]+/g)) {
				const range = document.createRange()
				range.setStart(node, match.index)
				range.setEnd(node, match.index + match[0].length)
				words[match[0]] = new Set([...range.getClientRects()].map(rect => Math.round(rect.top))).size
			}
		}
		return words
	})
const broken = async (text: Locator) => Object.entries(await linesPerWord(text)).filter(([, lines]) => lines > 1)

for (const { path } of PAGES)
	test(`${path} stays readable at every width`, async ({ page }) => {
		for (const width of WIDTHS) {
			// Loaded anew for each width: right after a resize a browser can still answer with the old layout.
			await page.setViewportSize({ width, height: 900 })
			await open(page, path)
			expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe('32px')
			expect.soft(await sideways(page), `sideways scroll at ${width}`).toBeLessThanOrEqual(0)
			expect.soft(await unreadable(page), `unreadable at ${width}`).toEqual([])
		}
	})

test('the dot of a long title stays on its line on a phone', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 900 })
	await openWith<ProjectData>(page, 'projects/disenchantment', '/projects/disenchantment', ({ project }) => (project.title = 'Disenchantment.'))
	const title = page.locator('main h1')
	await expect(title).toHaveText('Disenchantment.')
	expect(await title.evaluate(element => element.getBoundingClientRect().height / Number.parseFloat(getComputedStyle(element).lineHeight))).toBeLessThan(1.5)
	expect(await sideways(page)).toBeLessThanOrEqual(0)
})

for (const path of ['/projects/kreditozrouti', '/cs/projects/kreditozrouti'])
	test(`${path} keeps the words of an opened diagram apart on a phone`, async ({ page }) => {
		await page.setViewportSize({ width: 375, height: 900 })
		await open(page, path)
		const section = page.locator('section[aria-labelledby="architecture"]')
		await section.getByRole('button').click()
		await expect(section.locator('[data-edge-label]').first()).toBeVisible()
		expect(await unreadable(page, 'section[aria-labelledby="architecture"]')).toEqual([])
		expect(await sideways(page)).toBeLessThanOrEqual(0)
	})

for (const path of POSTS)
	test(`${path} keeps the words of the share box whole`, async ({ page }) => {
		for (const width of WIDTHS) {
			await page.setViewportSize({ width, height: 900 })
			await open(page, path)
			expect(await broken(page.locator('main aside h2')), `at ${width}`).toEqual([])
		}
	})

for (const path of ['/now', '/cs/now']) {
	test(`${path} offers the menu button where the links have no room`, async ({ page }) => {
		for (const width of [768, 1024, 1280]) {
			await page.setViewportSize({ width, height: 900 })
			await open(page, path)
			await expect(menuButton(page)).toBeInViewport({ ratio: 1 })
			await expect(header(page).getByRole('listitem').first()).toBeHidden()
			await menuButton(page).click()
			const menu = page.locator('#mobile-menu')
			await expect(menu).toBeVisible()
			const links = await menu.getByRole('link').all()
			expect(links.length).toBeGreaterThan(3)
			for (const link of links) await expect(link).toBeVisible()
			expect(await menu.evaluate(element => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0)
			expect(await unreadable(page, '#mobile-menu')).toEqual([])
			await menuButton(page).click()
			await expect(menu).toHaveCount(0)
		}
	})

	test(`${path} shows the links again on a screen with room for them`, async ({ page }) => {
		await page.setViewportSize({ width: 1920, height: 900 })
		await open(page, path)
		await expect(menuButton(page)).toBeHidden()
		const { navigation } = await fetchContent<LayoutData>(page, 'layout', path.startsWith('/cs') ? 'cs' : 'en')
		const items = header(page).getByRole('listitem').filter({ visible: true })
		await expect(items).toHaveText(navigation.items!.filter(({ visible }) => visible !== false).map(({ label }) => label))
		for (const item of await items.all()) await expect(item).toBeInViewport({ ratio: 1 })
		expect(await unreadable(page, 'header')).toEqual([])
	})

	test(`${path} keeps the words of the contact block whole`, async ({ page }) => {
		for (const width of [375, 768, 1280]) {
			await page.setViewportSize({ width, height: 900 })
			await open(page, path)
			expect(await broken(page.locator('#contact-cta-title')), `at ${width}`).toEqual([])
		}
		await page.setViewportSize({ width: 375, height: 900 })
		await open(page, path)
		const address = await linesPerWord(page.locator('section[aria-labelledby="contact-cta-title"] a[href^="mailto:"]'))
		expect(address['jankominek.com']).toBe(1)
	})
}

for (const [path, title] of [
	['/', 'main h1'],
	['/cs', 'main h1'],
	['/', '#work h3'],
	['/blog', 'main h2'],
	['/cs/contact', 'main h1'],
	['/projects/ohlidame', 'main nav .type-h3'],
	['/projects/corac_scorecard', 'main nav .type-h3']
] as const)
	test(`${path} breaks no word of ${title} on a phone`, async ({ page }) => {
		await page.setViewportSize({ width: 375, height: 900 })
		await open(page, path)
		const titles = await page.locator(title).all()
		expect(titles.length).toBeGreaterThan(0)
		for (const one of titles) expect(await broken(one)).toEqual([])
	})

test('a long title of the next case study stays whole and leaves room for its arrow on a phone', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 900 })
	await openWith<ProjectData>(
		page,
		'projects/corac_scorecard',
		'/projects/corac_scorecard',
		data => (data.next = { slug: 'disenchantment', title: 'Disenchantment.' })
	)
	const card = page.locator('main nav a').last()
	await expect(card).toContainText('Disenchantment')
	expect(await broken(card.locator('.type-h3'))).toEqual([])
	const [box, arrow] = [await card.boundingBox(), await card.locator('svg').boundingBox()]
	expect(arrow!.x + arrow!.width).toBeLessThan(box!.x + box!.width)
})

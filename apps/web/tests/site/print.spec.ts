import type { Page } from '@playwright/test'
import { expect, open, test, type Theme } from './_test'

/** Width of an A4 page between the usual margins, where the phone layout applies. */
const PAPER = { width: 718, height: 1000 }

/** Lightness of the text and of what lies behind it, from 0 (black) to 1 (white). */
const lightness = (page: Page, selector: string, property: 'color' | 'backgroundColor') =>
	page
		.locator(selector)
		.first()
		.evaluate((element, name) => {
			const context = document.createElement('canvas').getContext('2d')!
			context.fillStyle = getComputedStyle(element)[name]
			context.fillRect(0, 0, 1, 1)
			const [r, g, b] = context.getImageData(0, 0, 1, 1).data
			return (0.2126 * r! + 0.7152 * g! + 0.0722 * b!) / 255
		}, property)

for (const theme of ['dark', 'light'] as Theme[])
	test.describe(theme, () => {
		test.use({ theme, viewport: PAPER })

		for (const path of ['/', '/cs/resume', '/projects/ohlidame', '/blog/traefik_with_cloudflare_inside_docker_simplified', '/cs/privacy', '/contact'])
			test(`${path} prints dark text on a light page without anything to press`, async ({ page }) => {
				await open(page, path)
				await page.emulateMedia({ media: 'print' })
				expect(await lightness(page, 'body', 'backgroundColor')).toBeGreaterThan(0.9)
				expect(await lightness(page, 'main h1', 'color')).toBeLessThan(0.2)
				expect(await lightness(page, 'main p', 'color')).toBeLessThan(0.5)
				await expect(page.getByRole('banner')).toBeHidden()
				await expect(page.locator('#contact-cta-title')).toBeHidden()
				await expect(page.locator('button:visible')).toHaveCount(0)
				await expect(page.locator('footer a:visible')).toHaveCount(0)
				await expect(page.locator('footer')).toContainText('contact@jankominek.com')
			})
	})

test.describe('content', () => {
	test.use({ viewport: PAPER })

	test('the résumé prints the details of every role', async ({ page }) => {
		await open(page, '/resume')
		const details = page.locator('#experience li:has(h3) > div:last-child > div')
		await expect(details.last()).toBeHidden()
		await page.emulateMedia({ media: 'print' })
		expect(await details.count()).toBeGreaterThan(3)
		for (const detail of await details.all()) await expect(detail).toBeVisible()
	})

	test('code prints dark on light and in full', async ({ page }) => {
		await open(page, '/blog/traefik_with_cloudflare_inside_docker_simplified')
		await page.emulateMedia({ media: 'print' })
		expect(await lightness(page, '.code-block pre span span', 'color')).toBeLessThan(0.5)
		expect(await lightness(page, '.code-block', 'backgroundColor')).toBeGreaterThan(0.9)
		for (const code of await page.locator('.code-block pre').all()) {
			expect(await code.evaluate(element => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0)
		}
	})
})

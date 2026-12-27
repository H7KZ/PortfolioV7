import { PAGES } from './_routes'
import { axe, expect, open, test, type Theme } from './_test'

const THEMES: Theme[] = ['dark', 'light']
const WIDTHS = [375, 1280]

/** Blocks that fade in while scrolling would hide their text from the checks. */
test.use({ contextOptions: { reducedMotion: 'reduce' }, viewport: { width: WIDTHS[0]!, height: 900 } })

for (const theme of THEMES) {
	test.describe(theme, () => {
		test.use({ theme })

		for (const { locale, path, status } of PAGES) {
			// One load per page and theme; every check is soft, so one run lists all faults of a page.
			test(`${path}`, async ({ page }) => {
				const problems: string[] = []
				page.on('console', message => {
					// Browsers log the missing page itself as an error.
					const expected = status === 404 && message.location().url.endsWith(path)
					if (message.type() === 'error' && !expected) problems.push(message.text())
				})
				page.on('pageerror', error => problems.push(error.message))

				const response = await open(page, path)
				expect.soft(response?.status(), 'status').toBe(status)
				await expect.soft(page.locator('html')).toHaveAttribute('lang', locale)
				expect.soft(await page.evaluate(() => document.documentElement.dataset.theme ?? 'dark'), 'theme').toBe(theme)

				for (const width of WIDTHS) {
					await page.setViewportSize({ width, height: 900 })
					await expect.soft(page.locator('h1'), `h1 at ${width}`).toHaveCount(1)
					// A resized window shows the picture of the old width for a moment, so the page gets time to settle.
					await expect
						.configure({ soft: true })
						.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), {
							message: `sideways scroll at ${width}`
						})
						.toBeLessThanOrEqual(0)
					expect.soft(await axe(page), `axe at ${width}`).toEqual([])
				}
				expect.soft(problems, 'console').toEqual([])
			})
		}
	})
}

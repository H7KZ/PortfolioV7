import type { Page } from '@playwright/test'
import { localized, NOT_FOUND } from './_routes'
import { expect, open, test } from './_test'

const link = (page: Page, path: string) => page.getByRole('banner').locator(`a[href="${path}"]`).first()
const title = (page: Page) => page.locator('main h1')
const description = (page: Page) => page.locator('main h1 + p')

for (const locale of ['en', 'cs'] as const) {
	test.describe(locale, () => {
		test('a missing page keeps out of search and names the site in its tab', async ({ page }) => {
			const response = await open(page, localized(NOT_FOUND, locale))
			expect(response!.status()).toBe(404)
			await expect(page).toHaveTitle(/[^.] · Jan Komínek$/)
			await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
			await expect(page.locator('link[rel="canonical"], link[hreflang], meta[property="og:url"], meta[property="og:locale:alternate"]')).toHaveCount(0)
		})

		test('leaving a missing page brings the search tags back', async ({ page }) => {
			await open(page, localized(NOT_FOUND, locale))
			await link(page, localized('/resume', locale)).click()
			await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /^index/)
			await expect(page.locator('link[rel="canonical"]')).toHaveCount(1)
		})

		test('a server fault is told in plain words with the e-mail address', async ({ page }) => {
			await open(page, localized('/', locale))
			await page.route('**/api/content/resume**', route => route.fulfill({ status: 500, json: { statusCode: 500, statusMessage: 'Server Error' } }))
			await link(page, localized('/resume', locale)).click()
			await expect(title(page)).toHaveText(locale === 'en' ? 'Something broke.' : 'Něco se pokazilo.')
			await expect(description(page)).not.toBeEmpty()
			await expect(page.locator('main a[href^="mailto:"]')).toHaveText(/@jankominek\.com$/)
			await expect(page.locator('main')).not.toContainText('Server Error')
			await expect(page).toHaveTitle(/ · Jan Komínek$/)
		})

		test('without a connection the page says so and opens on the next try', async ({ page, context }) => {
			await open(page, localized('/', locale))
			// The code of the page is there already, as it is after the browser fetched it ahead for a visible link.
			await page.waitForLoadState('networkidle')
			await context.setOffline(true)
			await link(page, localized('/resume', locale)).click()
			await expect(title(page)).toHaveText(locale === 'en' ? "You're offline." : 'Jste offline.')
			await expect(description(page)).not.toBeEmpty()
			await expect(page.getByRole('banner')).toBeVisible()
			const retry = page.locator('main button')
			await expect(retry).toHaveText(/\S/)
			// The page stays as it is while it tries again, so only the failed requests tell that the try is over. Nuxt sends each one twice.
			let failed = 0
			page.on('requestfailed', request => {
				if (request.url().includes('/api/content/resume')) failed++
			})
			await retry.click()
			await expect.poll(() => failed).toBe(2)
			await expect(title(page)).toHaveText(locale === 'en' ? "You're offline." : 'Jste offline.')
			await context.setOffline(false)
			await retry.click()
			await expect(page.locator('#experience')).toBeVisible()
			await expect(page).toHaveURL(new RegExp(`${localized('/resume', locale)}$`))
		})
	})
}

test('a request that never gets an answer counts as offline', async ({ page }) => {
	await open(page, '/')
	await page.waitForLoadState('networkidle')
	await page.route('**/api/content/**', route => route.abort())
	await link(page, '/resume').click()
	await expect(title(page)).toHaveText("You're offline.")
	// The page that had the focus is gone, and a screen reader says only what gets it.
	await expect(title(page)).toBeFocused()
})

test.describe('without the CMS', () => {
	/** Address of a second copy of the site whose CMS does not answer. */
	const down = process.env.SITE_WITHOUT_CMS_URL
	test.skip(!down, 'needs SITE_WITHOUT_CMS_URL')

	for (const path of ['/', '/cs/resume'])
		test(`${path} still shows the way to write and the way home`, async ({ page }) => {
			const response = await page.goto(down + path)
			expect(response!.status()).toBeGreaterThanOrEqual(500)
			await expect(title(page)).toHaveText(String(response!.status()))
			await expect(page.locator('main a[href="mailto:contact@jankominek.com"]')).toBeVisible()
			await expect(page.locator('main').getByRole('link', { name: 'jankominek.com', exact: true })).toHaveAttribute(
				'href',
				path.startsWith('/cs') ? '/cs' : '/'
			)
			await expect(page.locator('main')).not.toContainText(/error/i)
			for (const control of await page.locator('a:visible, button:visible').all()) await expect(control).toHaveAccessibleName(/\S/)
			await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
			await expect(page).toHaveTitle(/ · jankominek\.com$/)
		})
})

test('a change of the language without a connection says so in the new language and opens on the next try', async ({ page, context }) => {
	await open(page, '/')
	await page.waitForLoadState('networkidle')
	await context.setOffline(true)
	await link(page, '/resume').click()
	await expect(title(page)).toHaveText("You're offline.")
	await page.getByRole('banner').locator('a[hreflang="cs"]').first().click()
	await expect(title(page)).toHaveText('Jste offline.')
	await expect(description(page)).not.toBeEmpty()
	await expect(page.locator('html')).toHaveAttribute('lang', 'cs')
	await context.setOffline(false)
	await page.locator('main button').click()
	await expect(page.locator('#experience')).toBeVisible()
	await expect(page).toHaveURL(/\/cs\/resume$/)
})

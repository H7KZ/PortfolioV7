import type { Page } from '@playwright/test'
import { BASE_URL } from './_routes'
import { expect, open, test } from './_test'

const PHONE = { width: 375, height: 780 }
const DESKTOP = { width: 1280, height: 900 }

const menuButton = (page: Page) => page.locator('button[aria-controls="mobile-menu"]')
const menu = (page: Page) => page.locator('#mobile-menu')
const header = (page: Page) => page.getByRole('banner')
const hire = (page: Page) => header(page).locator('a[href*="/contact"]').first()
const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY))
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

async function scrollTo(page: Page, top: number): Promise<void> {
	await page.evaluate(y => window.scrollTo(0, y), top)
	await expect.poll(() => scrollY(page)).toBe(top)
}

/** Doubles every size that follows the text size a visitor set in the browser. */
async function doubleText(page: Page): Promise<void> {
	await page.addStyleTag({ content: 'html { font-size: 200% }' })
}

test.describe('phone menu', () => {
	test.use({ viewport: PHONE })

	test('closes when the screen becomes wide, and the page scrolls again', async ({ page }) => {
		await open(page, '/resume')
		await menuButton(page).click()
		await expect(menu(page)).toBeVisible()
		await page.setViewportSize({ width: 844, height: 390 })
		await expect(menu(page)).toHaveCount(0)
		await expect(page.locator('main')).toHaveJSProperty('inert', false)
		await page.mouse.move(400, 200)
		await page.mouse.wheel(0, 600)
		await expect.poll(() => scrollY(page)).toBeGreaterThan(300)
	})

	test('shows everything on a phone held sideways', async ({ page }) => {
		await page.setViewportSize({ width: 667, height: 375 })
		await open(page, '/')
		await menuButton(page).click()
		for (const link of await menu(page).getByRole('link').all()) await expect(link).toBeInViewport({ ratio: 1 })
	})

	for (const path of ['/', '/cs/resume'])
		test(`marks one item as the open page on ${path}`, async ({ page }) => {
			await open(page, path)
			await menuButton(page).click()
			await expect(menu(page).locator('nav [aria-current="page"]')).toHaveCount(1)
		})

	test('starts right below the header, also with large text', async ({ page }) => {
		await open(page, '/')
		await doubleText(page)
		await menuButton(page).click()
		const bar = await header(page).evaluate(element => element.getBoundingClientRect().bottom)
		const panel = await menu(page).boundingBox()
		expect(Math.abs(panel!.y - bar)).toBeLessThanOrEqual(1)
		expect(Math.round(panel!.y + panel!.height)).toBe(PHONE.height)
		expect(await menu(page).evaluate(element => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0)
	})

	test('gives the focus back to its button when the language changes', async ({ page }) => {
		await open(page, '/resume')
		await menuButton(page).click()
		await menu(page).locator('a[hreflang="cs"]').click()
		await expect(page).toHaveURL(/\/cs\/resume$/)
		await expect(menu(page)).toHaveCount(0)
		await expect(menuButton(page)).toBeFocused()
	})

	test('a link to a section takes the focus there', async ({ page }) => {
		await open(page, '/')
		await menuButton(page).click()
		await menu(page).locator('a[href="/#services"]').press('Enter')
		await expect(page.locator('#services')).toBeFocused()
		await expect(page.locator('#services')).toBeInViewport()
	})

	test('is not offered without JavaScript', async ({ browser }) => {
		const context = await browser.newContext({ javaScriptEnabled: false, viewport: PHONE })
		const page = await context.newPage()
		// WebKit follows the upgrade to https on localhost, which only concerns scripts and styles here.
		await page.goto(`${BASE_URL}/resume`)
		await expect(page.locator('button[aria-controls="mobile-menu"]')).toBeHidden()
		await expect(page.getByRole('banner').locator('a[href="/blog"]').last()).toBeVisible()
		await context.close()
	})
})

test.describe('header', () => {
	for (const width of [320, 360])
		for (const [path, label] of [
			['/', 'Hire me'],
			['/cs', 'Napsat mi']
		] as const)
			test(`keeps "${label}" at ${width}`, async ({ page }) => {
				await page.setViewportSize({ width, height: 700 })
				await open(page, path)
				await expect(hire(page)).toHaveText(label)
				await expect(hire(page)).toBeInViewport({ ratio: 1 })
				await expect(menuButton(page)).toBeInViewport({ ratio: 1 })
				expect(await sideways(page)).toBeLessThanOrEqual(0)
				await expect(header(page).getByRole('link', { name: 'jankominek.com' })).toBeVisible()
			})

	test('fits a tablet with room beside the logo and at the margin', async ({ page }) => {
		await page.setViewportSize({ width: 768, height: 900 })
		await open(page, '/cs')
		const first = header(page).getByRole('listitem').first()
		await expect(first).toHaveText('Projekty')
		const name = await header(page).getByText('jankominek').boundingBox()
		const logoEnd = name!.x + name!.width
		expect(name!.y).toBeLessThan(40)
		expect((await first.boundingBox())!.x - logoEnd).toBeGreaterThanOrEqual(16)
		const theme = await header(page).locator('button[title]').boundingBox()
		const margin = await header(page).evaluate(element => {
			const row = element.firstElementChild!
			return row.getBoundingClientRect().right - Number.parseFloat(getComputedStyle(row).paddingRight)
		})
		expect(theme!.x + theme!.width).toBeLessThanOrEqual(margin + 0.5)
	})

	test('never hides the element that has the focus on the way back up', async ({ page, browserName }) => {
		await page.setViewportSize(DESKTOP)
		await open(page, '/resume')
		await page.getByRole('contentinfo').getByRole('link').last().focus()
		const hidden: string[] = []
		let stops = 0
		for (; stops < 80; stops++) {
			// Safari leaves links out of the Tab order unless Alt is held.
			await page.keyboard.press(browserName === 'webkit' ? 'Alt+Shift+Tab' : 'Shift+Tab')
			const stop = await page.evaluate(() => {
				const active = document.activeElement!
				const bar = document.querySelector('header')!
				return {
					inside: bar.contains(active),
					text: active.textContent!.trim(),
					below: active.getBoundingClientRect().bottom - bar.getBoundingClientRect().bottom
				}
			})
			if (stop.inside) break
			if (stop.below <= 0) hidden.push(stop.text)
		}
		expect(stops).toBeGreaterThan(10)
		expect(stops).toBeLessThan(80)
		expect(hidden).toEqual([])
	})

	test('leads to the form on the contact page itself', async ({ page }) => {
		await page.setViewportSize(PHONE)
		await open(page, '/contact')
		await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
		await hire(page).click()
		await expect(page.locator('#contact-fullName')).toBeFocused()
		await expect(page.locator('#contact-fullName')).toBeInViewport({ ratio: 1 })
	})

	test('scrolls away on a very low screen', async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 256 })
		await open(page, '/')
		await scrollTo(page, 400)
		await expect(header(page)).not.toBeInViewport()
	})

	test('shows a readable skip link', async ({ page, browserName }) => {
		await open(page, '/')
		const link = page.locator('a[href="#main"]')
		// Safari leaves links out of the Tab order until the visitor changes a setting.
		if (browserName === 'webkit') await link.focus()
		else await page.keyboard.press('Tab')
		await expect(link).toBeFocused()
		const box = await link.boundingBox()
		expect(box!.height).toBeGreaterThan(35)
	})
})

test.describe('page change', () => {
	test.use({ viewport: DESKTOP })

	test('tells screen readers the title of the new page', async ({ page }) => {
		await open(page, '/')
		await header(page).locator('a[href="/resume"]').first().click()
		await expect(page).toHaveURL(/\/resume$/)
		await expect(page.locator('[aria-live]').filter({ hasText: await page.title() })).toHaveCount(1)
	})

	test('shows a line while the page loads, and the old page still moves', async ({ page }) => {
		await open(page, '/')
		let answer = () => {}
		const held = new Promise<void>(resolve => (answer = resolve))
		await page.route('**/api/content/blog**', async route => {
			await held
			await route.continue()
		})
		await header(page).locator('a[href="/blog"]').first().click()
		await expect.poll(() => page.evaluate(() => Number(getComputedStyle(document.querySelector('.nuxt-loading-indicator')!).opacity))).toBe(1)
		await page.mouse.move(600, 500)
		await page.mouse.wheel(0, 500)
		await expect.poll(() => scrollY(page)).toBeGreaterThan(200)
		answer()
		await expect(page.locator('main h1')).not.toHaveText(/production/)
	})

	test('starts a new page at the top at once', async ({ page }) => {
		await open(page, '/')
		await scrollTo(page, 2000)
		await page.evaluate(() => {
			const old = document.querySelector('main h1')
			const observer = new MutationObserver(() => {
				const now = document.querySelector('main h1')
				if (!now || now === old) return
				observer.disconnect()
				// The timer runs after the first frame that shows the new page, so this is the place a visitor sees first.
				requestAnimationFrame(() => setTimeout(() => ((window as unknown as { first: number }).first = window.scrollY)))
			})
			observer.observe(document.body, { childList: true, subtree: true })
		})
		await header(page).locator('a[href="/resume"]').first().click()
		await expect.poll(() => page.evaluate(() => (window as unknown as { first?: number }).first)).toBe(0)
	})

	test('back returns to the old place', async ({ page }) => {
		await open(page, '/resume')
		await scrollTo(page, 1500)
		await header(page).locator('a[href="/blog"]').first().click()
		await expect(page).toHaveURL(/\/blog$/)
		await expect.poll(() => scrollY(page)).toBe(0)
		await page.goBack()
		await expect.poll(() => scrollY(page)).toBe(1500)
	})

	for (const [name, link] of [
		['logo', 'a[href="/"]'],
		['current item', 'a[aria-current="page"][href="/resume"]']
	] as const)
		test(`${name} of the open page leads to its top`, async ({ page }) => {
			await open(page, name === 'logo' ? '/' : '/resume')
			await scrollTo(page, 2000)
			await header(page).locator(link).first().click()
			await expect.poll(() => scrollY(page)).toBe(0)
		})

	test('a link to a section stops below the header, from the same page, another page and cold', async ({ page }) => {
		const gap = () =>
			page
				.locator('#work')
				.evaluate(element => Math.round(element.getBoundingClientRect().top - document.querySelector('header')!.getBoundingClientRect().bottom))
		const nearTop = async () => {
			await expect.poll(gap).toBeGreaterThanOrEqual(0)
			await expect.poll(gap).toBeLessThan(60)
		}
		await open(page, '/')
		await header(page).locator('a[href="/#work"]').first().click()
		await nearTop()
		await open(page, '/resume')
		await header(page).locator('a[href="/#work"]').first().click()
		await nearTop()
		await open(page, '/#work')
		await nearTop()
	})

	for (const from of ['/', '/resume'])
		test(`the keyboard goes on from the section a link leads to, from ${from}`, async ({ page }) => {
			await open(page, from)
			await header(page).locator('a[href="/#work"]').first().press('Enter')
			await expect(page.locator('#work')).toBeFocused()
			await page.locator('#work').getByRole('link').first().focus()
			await expect(page.locator('#work')).not.toBeFocused()
		})

	test('sections are visible before anybody scrolls to them', async ({ page }) => {
		await open(page, '/')
		expect(await page.locator('#services').evaluate(element => getComputedStyle(element).opacity)).toBe('1')
	})
})

test.describe('language', () => {
	test.use({ viewport: DESKTOP })

	const cookies = async (page: Page) => (await page.context().cookies()).filter(cookie => cookie.name === 'locale').map(cookie => cookie.value)

	test('first visit of the start page follows the browser, other addresses never do', async ({ request }) => {
		const target = async (path: string, headers: Record<string, string>) => {
			const response = await request.get(BASE_URL + path, { headers, maxRedirects: 0 })
			return [response.status(), response.headers().location, response.headers()['set-cookie']]
		}
		expect(await target('/', { 'accept-language': 'cs-CZ,cs;q=0.9,en;q=0.8' })).toEqual([302, '/cs', undefined])
		expect(await target('/?utm_source=x', { 'accept-language': 'sk-SK,sk;q=0.9,en;q=0.8' })).toEqual([302, '/cs?utm_source=x', undefined])
		expect(await target('/', { 'accept-language': 'de-DE,de;q=0.9' })).toEqual([200, undefined, undefined])
		expect(await target('/', { 'accept-language': 'cs', cookie: 'locale=en' })).toEqual([200, undefined, undefined])
		expect(await target('/', { 'accept-language': 'en', cookie: 'locale=cs' })).toEqual([302, '/cs', undefined])
		expect(await target('/resume', { 'accept-language': 'cs' })).toEqual([200, undefined, undefined])
	})

	test('is remembered only after a choice', async ({ page }) => {
		await open(page, '/cs/resume')
		await header(page).locator('a[href="/cs/blog"]').first().click()
		await expect(page).toHaveURL(/\/cs\/blog$/)
		expect(await cookies(page)).toEqual([])
		await header(page).locator('a[hreflang="en"]').click()
		await expect(page).toHaveURL(/[^s]\/blog$/)
		expect(await cookies(page)).toEqual(['en'])
	})

	test('the switch keeps the place on the page and has a name', async ({ page }) => {
		await open(page, '/projects/ohlidame')
		await scrollTo(page, 900)
		const pair = header(page).getByRole('group')
		await expect(pair).toHaveAccessibleName(/\S/)
		await pair.getByRole('link').last().click()
		await expect(page.locator('html')).toHaveAttribute('lang', 'cs')
		await expect(page).toHaveURL(/\/cs\/projects\/ohlidame$/)
		await page.waitForTimeout(300)
		expect(await scrollY(page)).toBe(900)
	})

	test('a page in one language leads to the services in the other', async ({ page }) => {
		await open(page, '/cs/vyvoj-aplikaci')
		await header(page).locator('a[hreflang="en"]').click()
		await expect(page).toHaveURL(`${BASE_URL}/#services`)
		await expect(page.locator('#services')).toBeInViewport()
	})
})

test.describe('theme', () => {
	test.use({ viewport: DESKTOP })

	const colors = (page: Page) =>
		page.evaluate(() => {
			const [r, g, b] = getComputedStyle(document.body).backgroundColor.match(/\d+/g)!.map(Number)
			const hex = `#${[r!, g!, b!].map(part => part.toString(16).padStart(2, '0')).join('')}`
			return { page: hex, bars: [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].map(meta => meta.content) }
		})
	const expectSame = (page: Page, color: string) => expect.poll(() => colors(page)).toEqual({ page: color, bars: [color] })

	test.describe('light', () => {
		test.use({ theme: 'light' })

		test('colors the bar of the browser at load, after a page change and after the switch', async ({ page }) => {
			await page.goto('/', { waitUntil: 'commit' })
			await page.waitForSelector('main')
			expect(await colors(page)).toEqual({ page: '#f7f8f9', bars: ['#f7f8f9'] })
			await open(page, '/')
			await expectSame(page, '#f7f8f9')
			await header(page).locator('a[href="/resume"]').first().click()
			await expect(page).toHaveURL(/\/resume$/)
			await expectSame(page, '#f7f8f9')
			await header(page).locator('button[title]').click()
			await expectSame(page, '#0b0d10')
		})
	})
})

test.describe('contact block and buttons', () => {
	test('the button for a call keeps to one line on a phone', async ({ page }) => {
		await page.setViewportSize(PHONE)
		await open(page, '/cs')
		const call = page.locator('section[aria-labelledby="contact-cta-title"] a[target="_blank"]').first()
		expect((await call.boundingBox())!.height).toBe(48)
	})

	test('links are tall enough for a finger and lead somewhere', async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 700 })
		await open(page, '/')
		const block = page.getByRole('region').filter({ has: page.locator('#contact-cta-title') })
		await expect(block.locator('dl > div')).toHaveCount(await block.locator('dl a').count())
		for (const link of await block.locator('dl a').all()) expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44)
	})

	test('every link to another site carries one arrow', async ({ page }) => {
		await open(page, '/projects/kreditozrouti')
		const labels = await page
			.locator('main header a[target="_blank"], section[aria-labelledby="contact-cta-title"] a[target="_blank"], footer a[target="_blank"]')
			.allTextContents()
		expect(labels.length).toBeGreaterThan(3)
		for (const label of labels) expect(label.match(/↗/g), label).toHaveLength(1)
		await expect(page.locator('footer a[href^="/"]').filter({ hasText: '↗' })).toHaveCount(0)
	})

	test('a button that is sending keeps its color', async ({ page }) => {
		await open(page, '/contact')
		await page.route('**/api/contact', () => {})
		await page.fill('#contact-fullName', 'Jana Nováková')
		await page.fill('#contact-email', 'jana@example.com')
		await page.fill('#contact-message', 'A scheduler for a team of twenty people.')
		const send = page.locator('form button[type="submit"]')
		await send.click()
		await expect(send).toHaveAttribute('aria-disabled', 'true')
		await expect(send).toHaveCSS('opacity', '1')
		await expect(send).toHaveCSS('cursor', 'wait')
	})

	test('the main button keeps a box in a contrast theme', async ({ page, browserName }) => {
		test.skip(browserName !== 'chromium', 'only Chromium emulates contrast themes')
		await page.emulateMedia({ forcedColors: 'active' })
		await open(page, '/')
		await expect(page.locator('main a[href="/contact"]').first()).toHaveCSS('border-top-width', '1px')
	})
})

test.describe('large text', () => {
	test.use({ viewport: PHONE })

	for (const path of ['/projects/ohlidame', '/cs/privacy', '/blog', '/cs/blog/ohlidame_61_days_with_ai_agents', '/cs/vyvoj-aplikaci'])
		test(`${path} grows and stays inside a phone`, async ({ page }) => {
			await open(page, path)
			const size = () =>
				page
					.locator('main p')
					.first()
					.evaluate(element => Number.parseFloat(getComputedStyle(element).fontSize))
			const before = await size()
			await doubleText(page)
			expect(await size()).toBe(2 * before)
			expect(await sideways(page)).toBeLessThanOrEqual(0)
			await expect(menuButton(page)).toBeInViewport({ ratio: 1 })
		})
})

test('the address of a Czech page leads an English visitor to the services', async ({ page }) => {
	const answer = await page.request.get('/vyvoj-aplikaci', { maxRedirects: 0 })
	expect(answer.status()).toBe(302)
	expect(answer.headers().location).toMatch(/\/#services$/)
	await open(page, '/vyvoj-aplikaci')
	await expect(page).toHaveURL(`${BASE_URL}/#services`)
	await expect(page.locator('#services')).toBeInViewport()
})

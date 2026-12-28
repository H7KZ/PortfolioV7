import type { Locator, Page } from '@playwright/test'
import type { HomeData, PageData } from '../../shared/types/content'
import { BASE_URL, LOCALES, localized, type Locale } from './_routes'
import { expect, fetchContent, open, openWith, test } from './_test'

const PHONE = { width: 375, height: 812 }
const DESKTOP = { width: 1280, height: 800 }

test.use({ viewport: PHONE })

const content = (page: Page, locale?: Locale) => fetchContent<HomeData>(page, 'home', locale)
const openChanged = (page: Page, change: (data: HomeData) => void) => openWith(page, 'home', '/', change)

const box = async (locator: Locator) => (await locator.boundingBox())!
const now = (page: Page) => page.locator('section[aria-labelledby="now-label"]')
const services = (page: Page) => page.locator('#services')
const more = (page: Page) => page.locator('#more-work')
const cards = (page: Page) => page.locator('#work ul > li:has(h3)')
const fold = (page: Page, { page: { more: texts } }: HomeData) =>
	page.getByRole('button', { name: `${texts.openLabel} (${texts.items!.filter(item => item.kind === 'open').length})` })
const lastRow = (page: Page) => more(page).locator('ul').last().locator('li').last()

test.describe('first screen', () => {
	// Lower than the screens themselves, because the bars of the browser take a part of them.
	for (const viewport of [
		{ width: 375, height: 640 },
		{ width: 1280, height: 720 }
	])
		for (const locale of LOCALES)
			test(`says what Jan does and leads to the form at ${viewport.width}, ${locale}`, async ({ page }) => {
				await page.setViewportSize(viewport)
				await open(page, localized('/', locale))
				const { page: texts } = await content(page, locale)
				const headline = page.locator('main h1')
				await expect(headline).toHaveText(texts.headline!, { useInnerText: true })
				await expect(headline).toBeInViewport({ ratio: 1 })
				await expect(page.getByText(texts.valueProp)).toBeInViewport({ ratio: 1 })
				const button = page.locator('main').getByRole('link', { name: texts.primaryCta.label, exact: true }).first()
				await expect(button).toBeInViewport({ ratio: 1 })
				await button.click()
				await expect(page).toHaveURL(BASE_URL + localized('/contact', locale))
				await expect(page.locator('#contact-fullName')).toBeVisible()
			})
})

test.describe('order', () => {
	for (const locale of LOCALES) {
		test(`the offer comes right after the best work, ${locale}`, async ({ page }) => {
			await open(page, localized('/', locale))
			const quote = page.locator('blockquote').first()
			const tops: number[] = []
			for (const block of [now(page), page.locator('#work'), services(page), quote, more(page), page.locator('#contact-cta-title')])
				tops.push((await box(block)).y)
			expect(tops).toEqual([...tops].sort((a, b) => a - b))
		})
	}

	test('sections stand equally far apart', async ({ page }) => {
		await page.setViewportSize(DESKTOP)
		await open(page, '/')
		const gaps = await page.locator('#work').evaluate(work => {
			const sections = [...work.parentElement!.children].slice(1)
			return sections
				.slice(1)
				.map(
					(section, index) =>
						section.firstElementChild!.getBoundingClientRect().top - sections[index]!.lastElementChild!.getBoundingClientRect().bottom
				)
		})
		expect(gaps.length).toBeGreaterThan(2)
		// A small link at the end reaches a little into the gap, so that a finger can hit it.
		for (const gap of gaps) expect(Math.abs(gap - 120)).toBeLessThanOrEqual(16)
	})
})

test.describe('right now', () => {
	test('shows only the rows chosen for the home page', async ({ page }) => {
		await openChanged(page, data => {
			data.page.now.items = [
				{ key: 'Building', value: 'A shown thing', onHome: true },
				{ key: 'Teaching', value: 'A hidden thing', onHome: false }
			]
		})
		await expect(now(page)).toContainText('A shown thing')
		await expect(now(page)).not.toContainText('A hidden thing')
	})

	test('says when Jan is free in text of the normal size', async ({ page }) => {
		await open(page, '/')
		const { page: texts } = await content(page)
		await expect(now(page).getByText(texts.availability.detail!)).toHaveCSS('font-size', '16px')
	})
})

test.describe('services', () => {
	test('say a shared price once, under the intro, and leave out chips and labels', async ({ page }) => {
		await openChanged(page, ({ services }) => {
			for (const service of services) Object.assign(service, { price: 'One price for all', label: 'A label', chips: ['A chip'] })
		})
		await expect(services(page).getByText('One price for all')).toHaveCount(1)
		// The block with the heading ends with a line; the price stands above it.
		await expect(services(page).locator('div:has(> h2)').getByText('One price for all')).toBeVisible()
		await expect(services(page).getByText(/^A (label|chip)$/)).toHaveCount(0)
	})

	test('keep each price on its card when they differ', async ({ page }) => {
		const { services: list } = await openChanged(page, data => data.services.forEach((service, index) => (service.price = `Price number ${index}`)))
		for (const [index, { title }] of list.entries())
			await expect(services(page).getByRole('listitem').filter({ hasText: title })).toContainText(`Price number ${index}`)
	})

	test('look the same on a page from the CMS', async ({ page }) => {
		await page.setViewportSize(DESKTOP)
		const home = await content(page, 'cs')
		const list = (scope: Locator) =>
			scope.evaluate(section => {
				const [intro, cards] = [section.querySelector('h2')!.parentElement!, section.querySelector('ul')!].map(part => part.getBoundingClientRect())
				return { text: section.querySelector('h2')!.parentElement!.innerText, gap: Math.round(cards!.top - intro!.bottom) }
			})
		await open(page, '/cs')
		const expected = await list(services(page))
		await openWith<PageData>(page, 'pages/vyvoj-aplikaci', '/cs/vyvoj-aplikaci', data =>
			Object.assign(data, { services: home.services, servicesHeader: home.page.services })
		)
		await expect(services(page)).toHaveCount(0)
		const section = page.locator('main section').filter({ has: page.getByRole('heading', { name: home.page.services.heading! }) })
		await expect(section.getByRole('heading', { level: 3 })).toHaveCount(home.services.length)
		expect(expected.text).toContain(home.services[0]!.price!)
		expect(await list(section)).toEqual(expected)
	})

	test('open the form with their topic', async ({ page }) => {
		await open(page, '/')
		const { services: list } = await content(page)
		expect(list.length).toBeGreaterThan(0)
		for (const { title, topic } of list)
			await expect(services(page).getByRole('listitem').filter({ hasText: title }).getByRole('link')).toHaveAttribute('href', `/contact?topic=${topic}`)
	})

	test('lead on to the page about working together when there is one', async ({ page }) => {
		const link = services(page).getByRole('link', { name: 'How it works' })
		await openChanged(page, data => Object.assign(data.page.services, { moreLabel: 'How it works', moreHref: '/ai-workflow' }))
		await expect(link).toHaveAttribute('href', '/ai-workflow')
		expect((await box(link)).height).toBeGreaterThan(43.5)
		await openChanged(page, data => Object.assign(data.page.services, { moreLabel: 'How it works', moreHref: '' }))
		await expect(services(page)).toBeVisible()
		await expect(services(page).getByText('How it works')).toHaveCount(0)
	})
})

test.describe('more work', () => {
	test('a row on a phone ends with its description and has an arrow at the right', async ({ page }) => {
		await open(page, '/')
		const { page: texts } = await content(page)
		const rows = texts.more.items!.filter(item => item.kind !== 'open' && item.href)
		expect(rows.length).toBeGreaterThan(0)
		for (const { title, description, linkLabel } of rows) {
			const row = more(page)
				.getByRole('listitem')
				.filter({ has: page.getByRole('heading', { name: title, exact: true }) })
			const link = row.getByRole('link')
			const [whole, arrow, text] = [await box(row), await box(link), await box(row.getByText(description!))]
			expect(arrow.width).toBeLessThan(40)
			expect(Math.abs(arrow.x + arrow.width - whole.x - whole.width)).toBeLessThanOrEqual(1)
			expect(arrow.y + arrow.height).toBeLessThanOrEqual(text.y + text.height)
			// The words are still there for a screen reader.
			await expect(link).toContainText(linkLabel!.replace(/\s*[↗→]$/, ''))
		}
	})

	test('open source and study open on tap', async ({ page }) => {
		await open(page, '/')
		const button = fold(page, await content(page))
		await expect(button).toHaveAttribute('aria-expanded', 'false')
		await expect(lastRow(page)).toBeHidden()
		await button.click()
		await expect(button).toHaveAttribute('aria-expanded', 'true')
		await expect(lastRow(page)).toBeVisible()
	})

	test('everything is open on a wide screen and on paper', async ({ page }) => {
		await page.setViewportSize(DESKTOP)
		await open(page, '/')
		const data = await content(page)
		const name = more(page).getByText(data.page.more.openLabel!, { exact: true })
		await expect(lastRow(page)).toBeVisible()
		await expect(name).toBeVisible()
		await expect(more(page).locator('button')).toBeHidden()
		await page.setViewportSize({ width: 718, height: 1000 })
		await expect(lastRow(page)).toBeHidden()
		await page.emulateMedia({ media: 'print' })
		await expect(lastRow(page)).toBeVisible()
		await expect(name).toBeVisible()
	})

	test.describe('without JavaScript', () => {
		test.use({ javaScriptEnabled: false })

		test('everything is open', async ({ page }) => {
			await page.goto('/')
			await expect(lastRow(page)).toBeVisible()
			await expect(more(page).locator('button')).toBeHidden()
		})
	})
})

test.describe('pictures and cards', () => {
	test('the portrait fills its card on a tablet', async ({ page }) => {
		await page.setViewportSize({ width: 768, height: 1024 })
		await open(page, '/')
		const figure = page.locator('main figure').first()
		const [card, picture] = [await box(figure), await box(figure.locator('img'))]
		expect(picture.width).toBeGreaterThanOrEqual(card.width - 2)
		expect(picture.y).toBeLessThanOrEqual(card.y + 1)
		expect(picture.y + picture.height).toBeGreaterThanOrEqual(card.y + card.height - 1)
	})

	test('titles of a row start at the same height', async ({ page }) => {
		await page.setViewportSize(DESKTOP)
		await openChanged(page, ({ projects }) => {
			const [, first, second] = projects
			Object.assign(first!.card!, { meta: 'Own product', badge: 'Live' })
			Object.assign(second!.card!, { meta: 'A company with a long name / Senior frontend engineer', badge: null })
		})
		const tops = await cards(page)
			.locator('h3')
			.evaluateAll(titles => titles.slice(0, 3).map(title => title.getBoundingClientRect().top))
		expect(tops).toHaveLength(3)
		expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(1)
	})

	for (const width of [320, 1024, 1280]) {
		test(`years stay in one piece at ${width}`, async ({ page }) => {
			await page.setViewportSize({ width, height: 800 })
			for (const locale of LOCALES) {
				await open(page, localized('/', locale))
				const years = await page.locator('#work article').evaluateAll(articles =>
					articles.flatMap(article => {
						const walker = document.createTreeWalker(article, NodeFilter.SHOW_TEXT)
						const found: { text: string; lines: number }[] = []
						while (walker.nextNode()) {
							const range = document.createRange()
							const at = walker.currentNode.textContent!.search(/\d{4}–\d{4}/)
							if (at < 0) continue
							range.setStart(walker.currentNode, at)
							range.setEnd(walker.currentNode, at + 9)
							found.push({ text: range.toString(), lines: new Set([...range.getClientRects()].map(({ top }) => Math.round(top))).size })
						}
						return found
					})
				)
				expect(years.length, locale).toBeGreaterThan(0)
				expect(
					years.filter(({ lines }) => lines > 1),
					locale
				).toEqual([])
			}
		})
	}

	test('the sentence about a project has the normal text size', async ({ page }) => {
		await page.setViewportSize(DESKTOP)
		await open(page, '/')
		const [, project] = (await content(page)).projects
		await expect(cards(page).getByText(project!.card!.description!)).toHaveCSS('font-size', '16px')
	})

	test('a project or a row without a title is left out', async ({ page }) => {
		const errors: string[] = []
		page.on('pageerror', error => errors.push(error.message))
		const { projects } = await openChanged(page, data => {
			data.projects[1]!.title = null as unknown as string
			data.page.more.items![0]!.title = null as unknown as string
		})
		await expect(page.locator('#work article')).toHaveCount(projects.length - 1)
		await expect(page.locator('#work > ul > li:not(:has(h3))')).toHaveCount(0)
		await expect(more(page).locator('li:not(:has(h3, h4))')).toHaveCount(0)
		await expect(more(page).getByRole('heading').filter({ hasNotText: /\S/ })).toHaveCount(0)
		expect(errors).toEqual([])
	})
})

test('an empty intro or caption leaves no gap', async ({ page }) => {
	await openChanged(page, ({ page: texts }) => {
		texts.work.sub = ''
		texts.portraitCaption = { user: 'jan@prague', path: null, note: '' }
	})
	/** Space between the end of the last text in a box and the inner edge of the box. */
	const rest = (block: Locator, side: 'bottom' | 'right') =>
		block.evaluate((element, edge) => {
			const range = document.createRange()
			range.selectNodeContents(element.lastElementChild!)
			const style = getComputedStyle(element)
			const inner = element.getBoundingClientRect()[edge] - Number.parseFloat(edge === 'right' ? style.paddingRight : style.paddingBottom)
			return Math.round(inner - range.getBoundingClientRect()[edge])
		}, side)
	const caption = page.locator('main figcaption').first()
	expect(await rest(page.locator('#work > div:has(> h2)'), 'bottom')).toBeLessThanOrEqual(6)
	expect(await rest(caption, 'right')).toBeLessThanOrEqual(2)
	await expect(caption).toHaveText('jan@prague')
})

test('service and row titles follow the text size of the browser', async ({ page }) => {
	/** Narrow screens cap a title so that no word breaks. */
	await page.setViewportSize(DESKTOP)
	await open(page, '/')
	const titles = [services(page).locator('li h3').first(), more(page).locator('li h4').first()]
	const sizes = () => Promise.all(titles.map(title => title.evaluate(element => Number.parseFloat(getComputedStyle(element).fontSize))))
	const before = await sizes()
	await page.addStyleTag({ content: 'html { font-size: 200% }' })
	expect(await sizes()).toEqual(before.map(size => size * 2))
})

test.describe('size of the headline on a phone', () => {
	const headline = (page: Page) => page.locator('main h1')

	for (const width of [320, 360, 375, 390, 430])
		test(`the Czech one keeps its two lines at ${width}`, async ({ page }) => {
			await page.setViewportSize({ width, height: 800 })
			await open(page, '/cs')
			const lines = await headline(page).evaluate(element => {
				const range = document.createRange()
				range.selectNodeContents(element)
				return new Set([...range.getClientRects()].filter(({ width }) => width > 1).map(({ top }) => Math.round(top))).size
			})
			expect(lines).toBe((await headline(page).innerText()).trim().split('\n').length)
		})

	test('the English one and the Czech one on a tablet keep their size', async ({ page }) => {
		await page.setViewportSize({ width: 375, height: 800 })
		await open(page, '/')
		await expect(headline(page)).toHaveCSS('font-size', '40px')
		await page.setViewportSize({ width: 768, height: 900 })
		await open(page, '/cs')
		await expect(headline(page)).toHaveCSS('font-size', '52px')
	})
})

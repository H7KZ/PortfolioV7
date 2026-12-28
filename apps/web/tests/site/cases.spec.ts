import type { Locator, Page } from '@playwright/test'
import type { HomeData, ProjectData } from '../../shared/types/content'
import { BASE_URL, LOCALES, localized, type Locale } from './_routes'
import { expect, fetchContent, open, openWith, test } from './_test'

const PHONE = { width: 375, height: 812 }
const SMALL_PHONE = { width: 320, height: 640 }
const DESKTOP = { width: 1280, height: 800 }
const WITH_DIAGRAM = ['ohlidame', 'kreditozrouti', 'insis_mcp', 'proofstone']

test.use({ contextOptions: { reducedMotion: 'reduce' }, viewport: PHONE })

const content = (page: Page, slug: string, locale?: Locale) => fetchContent<ProjectData>(page, `projects/${slug}`, locale)
const openChanged = (page: Page, slug: string, change: (data: ProjectData) => void) => openWith(page, `projects/${slug}`, `/projects/${slug}`, change)

async function structuredData(page: Page): Promise<Record<string, unknown>> {
	const scripts = await page.locator('script[type="application/ld+json"]').allTextContents()
	return scripts.map(text => JSON.parse(text)).find(data => data['@type'] === 'CreativeWork')
}

const box = async (locator: Locator) => (await locator.boundingBox())!
const firstZoom = (page: Page) => page.getByRole('link', { name: /^Open full size/ }).first()
const drawing = (page: Page) => page.locator('section[aria-labelledby="architecture"] ol')

/** Label left, value right of it. The value of a result stands in the middle of its label and small text, so it is compared with the row. */
async function expectRow(row: Locator): Promise<void> {
	const [whole, left, right] = [await box(row), await box(row.locator('dt')), await box(row.locator('dd').first())]
	expect(right.x).toBeGreaterThanOrEqual(left.x + left.width)
	expect(right.y).toBeLessThan(whole.y + whole.height / 2)
}

test.describe('intro', () => {
	for (const locale of LOCALES) {
		test(`says who is speaking and leads to the form, ${locale}`, async ({ page }) => {
			await open(page, localized('/projects/deeptrace', locale))
			const { labels } = await content(page, 'deeptrace', locale)
			const link = page.locator('article header').getByRole('link', { name: labels.aboutCtaLabel! })
			await expect(link).toHaveAttribute('href', localized('/contact', locale))
			await expect(page.locator('article header')).toContainText(labels.aboutLine!)
			expect((await box(link)).y).toBeLessThan(2 * PHONE.height)
		})
	}

	test('shows nothing when the CMS has no such line', async ({ page }) => {
		await openChanged(page, 'deeptrace', ({ labels }) => {
			labels.aboutLine = null
			labels.aboutCtaLabel = null
		})
		await expect(page.locator('article header a[href="/contact"]')).toHaveCount(0)
	})

	for (const viewport of [SMALL_PHONE, PHONE]) {
		test(`puts facts and results in one row each at ${viewport.width}`, async ({ page }) => {
			await page.setViewportSize(viewport)
			await open(page, '/projects/kmk_family')
			const rows = await page.locator('article dl > div').all()
			expect(rows.length).toBeGreaterThan(0)
			for (const row of rows) await expectRow(row)
		})
	}

	test('leads back to the list that holds the project', async ({ page }) => {
		const { projects, page: home } = await fetchContent<HomeData>(page, 'home')
		const cards = projects.map(({ slug }) => `/projects/${slug}`)
		const row = home.more.items!.find(({ href }) => href?.startsWith('/projects/') && !cards.includes(href))!
		const { labels } = await content(page, projects[0]!.slug)
		await open(page, cards[0]!)
		await expect(page.locator('article header').getByRole('link', { name: labels.backLabel.replace(/^← /, '') })).toHaveAttribute('href', '/#work')
		await open(page, `/cs${row.href}`)
		await expect(page.locator('article header a').first()).toHaveAttribute('href', '/cs#more-work')
	})
})

test.describe('diagram', () => {
	test('opens on a phone with one button and always shows its caption', async ({ page }) => {
		await open(page, '/projects/ohlidame')
		const { project, labels } = await content(page, 'ohlidame')
		const button = page.getByRole('button', { name: labels.diagramLabel! })
		await expect(button).toHaveAttribute('aria-expanded', 'false')
		await expect(drawing(page)).toBeHidden()
		await expect(page.getByText(project.architecture!.caption!)).toBeVisible()
		await button.click()
		await expect(button).toHaveAttribute('aria-expanded', 'true')
		await expect(drawing(page)).toBeVisible()
		await expect(page.locator('[data-edge]')).toHaveCount(project.architecture!.edges!.length)
	})

	test('is open on a wide screen, and on a phone when the button has no name', async ({ page }) => {
		await page.setViewportSize(DESKTOP)
		await open(page, '/projects/ohlidame')
		await expect(drawing(page)).toBeVisible()
		await expect(page.locator('section[aria-labelledby="architecture"] button')).toHaveCount(1)
		await expect(page.locator('section[aria-labelledby="architecture"] button')).toBeHidden()
		await page.setViewportSize(PHONE)
		await openChanged(page, 'proofstone', ({ labels }) => (labels.diagramLabel = null))
		await expect(drawing(page)).toBeVisible()
	})

	for (const viewport of [SMALL_PHONE, PHONE]) {
		for (const locale of LOCALES) {
			test(`keeps every word inside at ${viewport.width}, ${locale}`, async ({ page }) => {
				await page.setViewportSize(viewport)
				for (const slug of WITH_DIAGRAM) {
					await open(page, localized(`/projects/${slug}`, locale))
					const button = page.locator('section[aria-labelledby="architecture"] button')
					if (await button.count()) await button.click()
					await expect(drawing(page)).toBeVisible()
					// Compares the text itself with the box around it, so a cut word counts even when nothing scrolls.
					const cut = await drawing(page).evaluate(list => {
						const root = list.parentElement!
						const outside = (text: Element, frame: Element) => {
							const range = document.createRange()
							range.selectNodeContents(text)
							const [inner, outer] = [range.getBoundingClientRect(), frame.getBoundingClientRect()]
							return inner.left < outer.left - 0.5 || inner.right > outer.right + 0.5
						}
						const labels = [...root.querySelectorAll(':scope > span')].filter(label => outside(label, root))
						const words = [...list.querySelectorAll('li > span')].filter(text => outside(text, text.parentElement!))
						return [...labels, ...words].map(element => element.textContent)
					})
					expect(cut, slug).toEqual([])
				}
			})
		}
	}

	test('runs no line through a box, whatever the order and direction', async ({ page }) => {
		await page.setViewportSize(DESKTOP)
		await openChanged(page, 'insis_mcp', ({ project }) => {
			const node = (key: string, row?: number, column?: 'left' | 'right' | 'full') => ({ key, name: key, row, column })
			const edge = (from: string, to: string) => ({ from, to, kind: 'request' as const, label: `${from} ${to}` })
			project.architecture = {
				...project.architecture,
				nodes: [node('shop'), node('bank'), node('hall', 2, 'full'), node('desk', 3, 'right'), node('safe', 3, 'left'), node('roof', 4, 'full')],
				edges: [edge('bank', 'shop'), edge('desk', 'bank'), edge('safe', 'hall'), edge('shop', 'roof'), edge('desk', 'safe')],
				legend: { request: 'Payment' }
			}
		})
		await expect(page.locator('section[aria-labelledby="architecture"] svg').first()).toBeVisible()
		const faults = await drawing(page).evaluate(list => {
			const root = list.parentElement!
			const nodes = [...list.children].map(item => ({ name: item.textContent!.trim(), rect: item.getBoundingClientRect() }))
			const shapes = [...root.querySelectorAll<SVGGeometryElement>('svg > path, svg > polyline')]
			const found = shapes.length === 5 ? [] : [`${shapes.length} lines`]
			for (const shape of shapes) {
				const matrix = shape.getScreenCTM()!
				const length = shape.getTotalLength()
				for (let at = 0; at <= length; at += 2) {
					const { x, y } = shape.getPointAtLength(at).matrixTransform(matrix)
					const hit = nodes.find(({ rect }) => x > rect.left + 1 && x < rect.right - 1 && y > rect.top + 1 && y < rect.bottom - 1)
					if (hit) {
						found.push(`a line runs through ${hit.name}`)
						break
					}
				}
			}
			return found
		})
		expect(faults).toEqual([])
		// Only the kind of line that has words is explained.
		await expect(page.locator('section[aria-labelledby="architecture"] ul li')).toHaveText(['Payment'])
	})

	test('separates the tools with commas for a screen reader', async ({ page }) => {
		await open(page, '/projects/ohlidame')
		const { project } = await content(page, 'ohlidame')
		const tools = project.architecture!.observability!.split('→').map(tool => tool.trim())
		expect(tools.length).toBeGreaterThan(1)
		const text = (await page.locator('section[aria-labelledby="architecture"]').textContent())!
		expect(text.replace(/\s+/g, ' ').replace(/ ?, ?/g, ', ')).toContain(tools.join(', '))
	})
})

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false })

	test('the diagram is open and explains no lines, because there are none', async ({ page }) => {
		await page.goto('/projects/ohlidame')
		await expect(drawing(page)).toBeVisible()
		await expect(page.locator('section[aria-labelledby="architecture"] button')).toBeHidden()
		const legend = page.locator('section[aria-labelledby="architecture"] ul')
		await expect(legend).toHaveCount(1)
		await expect(legend).toBeHidden()
	})
})

test.describe('enlarged picture', () => {
	const view = (page: Page) =>
		page.locator('dialog img').evaluate(img => {
			const { left, right, width, top, height } = img.getBoundingClientRect()
			return { left, right, width, middle: (innerWidth / 2 - left) / width, centre: (innerHeight / 2 - top) / height, screen: innerWidth }
		})

	test('opens in the middle and runs over both edges of a phone', async ({ page }) => {
		await open(page, '/projects/ohlidame')
		await firstZoom(page).click()
		await expect(page.getByRole('dialog')).toBeVisible()
		await expect.poll(async () => (await view(page)).middle).toBeCloseTo(0.5, 1)
		const { left, right, screen } = await view(page)
		expect(left).toBeLessThan(0)
		expect(right).toBeGreaterThan(screen)
	})

	test('opens in the middle on a desktop as well', async ({ page }) => {
		await page.setViewportSize(DESKTOP)
		await open(page, '/projects/ohlidame')
		await firstZoom(page).click()
		await expect.poll(async () => (await view(page)).middle).toBeCloseTo(0.5, 1)
		expect((await view(page)).centre).toBeCloseTo(0.5, 1)
	})

	for (const viewport of [PHONE, DESKTOP]) {
		test(`opens at the important part set in the CMS at ${viewport.width}`, async ({ page }) => {
			await page.setViewportSize(viewport)
			await openChanged(page, 'ohlidame', ({ project }) => Object.assign(project.thumbnail as object, { focalX: 70, focalY: 50 }))
			await firstZoom(page).click()
			await expect.poll(async () => (await view(page)).middle).toBeCloseTo(0.7, 1)
		})
	}

	for (const viewport of [{ width: 768, height: 1024 }, DESKTOP, { width: 1920, height: 1080 }]) {
		test(`is clearly larger than on the page at ${viewport.width}`, async ({ page }) => {
			await page.setViewportSize(viewport)
			await open(page, '/projects/ohlidame')
			const onPage = (await box(firstZoom(page))).width
			await firstZoom(page).click()
			await expect.poll(async () => (await view(page)).width).toBeGreaterThan(onPage * 1.09)
		})
	}

	test('closes with Back, stays on the page and keeps the place', async ({ page }) => {
		await open(page, '/')
		await open(page, '/projects/ohlidame')
		const zoom = page.getByRole('link', { name: /^Open full size/ }).nth(1)
		await zoom.scrollIntoViewIfNeeded()
		const place = await page.evaluate(() => scrollY)
		for (const close of [() => page.goBack(), () => page.keyboard.press('Escape'), () => page.getByRole('button', { name: 'Close' }).click()]) {
			await zoom.click()
			await expect(page.getByRole('dialog')).toBeVisible()
			await close()
			await expect(page.getByRole('dialog')).toHaveCount(0)
			await expect(page).toHaveURL(/\/projects\/ohlidame$/)
			await expect(zoom).toBeFocused()
			// The router and the browser scroll after the entry changed, so a jump would come late.
			await page.waitForTimeout(300)
			expect(Math.abs((await page.evaluate(() => scrollY)) - place)).toBeLessThan(2)
		}
		// No entry is left behind: the next Back leaves the page.
		await page.goBack()
		await expect(page).not.toHaveURL(/ohlidame/)
	})

	test('a jump further back leaves the page', async ({ page }) => {
		await openChanged(page, 'ohlidame', () => {})
		await firstZoom(page).click()
		await expect(page.getByRole('dialog')).toBeVisible()
		await page.evaluate(() => history.go(-2))
		await expect(page).toHaveURL(/\/privacy$/)
		await expect(page.locator('main article dl')).toHaveCount(0)
		await expect(page.getByRole('dialog')).toHaveCount(0)
		await expect(page.locator('html')).not.toHaveCSS('overflow', 'hidden')
	})

	test('is described once', async ({ page }) => {
		await open(page, '/projects/ohlidame')
		const { project } = await content(page, 'ohlidame')
		const { alt } = project.thumbnail as { alt: string }
		await expect(page.getByRole('link', { name: `Open full size: ${alt}` })).toHaveCount(1)
		await expect(page.getByRole('img', { name: alt })).toHaveCount(0)
	})
})

test.describe('tablet', () => {
	test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true })

	test('shows without a mouse that a picture opens', async ({ page, browserName }) => {
		// Only Chromium can be told that there is no mouse.
		test.skip(browserName !== 'chromium', 'no way to emulate a screen without hover')
		const session = await page.context().newCDPSession(page)
		await session.send('Emulation.setDeviceMetricsOverride', { width: 820, height: 1180, deviceScaleFactor: 1, mobile: true })
		await open(page, '/projects/deeptrace')
		expect(await page.evaluate(() => matchMedia('(hover: hover)').matches)).toBe(false)
		await expect(firstZoom(page).locator('span')).toHaveCSS('opacity', '1')
	})
})

test.describe('video', () => {
	test('fills the screen after it started', async ({ page }) => {
		await open(page, '/projects/ohlidame')
		const { labels } = await content(page, 'ohlidame')
		await page.getByRole('button', { name: labels.playLabel! }).click()
		await page.getByRole('button', { name: /^Open full size/ }).click()
		await expect.poll(() => page.evaluate(() => document.fullscreenElement?.tagName)).toBe('VIDEO')
	})

	test('goes back to the picture and says so when it does not load', async ({ page }) => {
		// A wrong address, because WebKit loads a video past the routes of a test.
		const { labels } = await openChanged(page, 'ohlidame', ({ project }) => Object.assign(project.video as object, { url: '/media/missing.mp4' }))
		await page.getByRole('button', { name: labels.playLabel! }).click()
		await expect(page.getByRole('button', { name: labels.videoErrorLabel! })).toBeVisible()
		await expect(page.locator('video')).toHaveCount(0)
		await expect(firstZoom(page)).toBeVisible()
	})
})

test.describe('end and data', () => {
	test('the related post and the next case study both look like a way on', async ({ page }) => {
		await open(page, '/projects/ohlidame')
		const { labels, post: related, next: following } = await content(page, 'ohlidame')
		const post = page.getByRole('link', { name: `${labels.relatedPostLabel} ${related!.title}` })
		const next = page.getByRole('link', { name: `${labels.nextLabel} ${following!.title.replace(/\.$/, '')}` })
		for (const link of [post, next]) await expect(link.locator('svg')).toBeVisible()
		expect((await box(post)).width).toBe((await box(next)).width)
	})

	for (const locale of LOCALES) {
		test(`structured data names the page in its language, ${locale}`, async ({ page }) => {
			await open(page, localized('/projects/ohlidame', locale))
			const { project } = await content(page, 'ohlidame', locale)
			const data = await structuredData(page)
			expect(data.url).toBe(BASE_URL + localized('/projects/ohlidame', locale))
			expect(data.inLanguage).toBe(locale)
			expect(project.date).toBeTruthy()
			expect(data.dateCreated).toBe(project.date)
		})
	}

	test('structured data leaves out a date that only says when the record was made', async ({ page }) => {
		await openChanged(page, 'deeptrace', ({ project }) => {
			project.createdAt = '2026-12-26T22:29:22.955Z'
			project.date = '2026-12-26T22:29:23.010Z'
		})
		await expect.poll(async () => (await structuredData(page))?.name).toBe('DeepTrace')
		expect(await structuredData(page)).not.toHaveProperty('dateCreated')
	})

	test('a missing screenshot leaves nothing behind', async ({ page }) => {
		await openChanged(page, 'deeptrace', ({ project }) => {
			project.thumbnail = null
			project.heroPlaceholderLabel = 'Hero to come'
			project.screens = [{ path: '~/to-come', placeholderLabel: 'Shot to come' }]
		})
		await expect(page.getByText(/to come/i)).toHaveCount(0)
		await expect(page.getByText('to-come')).toHaveCount(0)
	})

	test('a project without a title still opens', async ({ page }) => {
		const errors: string[] = []
		page.on('pageerror', error => errors.push(error.message))
		await openChanged(page, 'deeptrace', data => {
			data.project.title = null as unknown as string
			data.project.meta = {}
			data.next!.title = null as unknown as string
		})
		await expect(page.getByText((await content(page, 'deeptrace')).project.lede!)).toBeVisible()
		expect(errors).toEqual([])
	})
})

import type { Page } from '@playwright/test'
import type { Privacy } from '@portfolio/content'
import type { BlogData, LegalPage, PageData, PostData } from '../../shared/types/content'
import { BASE_URL, LOCALES, localized, type Locale } from './_routes'
import { expect, fetchContent, open, openWith, test } from './_test'

const PHONE = { width: 375, height: 812 }
const DESKTOP = { width: 1280, height: 800 }
const TRAEFIK = 'traefik_with_cloudflare_inside_docker_simplified'
const GUIDE = `/blog/${TRAEFIK}`
const STORY = '/blog/ohlidame_61_days_with_ai_agents'

test.use({ contextOptions: { reducedMotion: 'reduce' }, viewport: DESKTOP })

const guide = (page: Page, locale?: Locale) => fetchContent<PostData>(page, `posts/${TRAEFIK}`, locale)

async function article(page: Page): Promise<Record<string, unknown>> {
	const scripts = await page.locator('script[type="application/ld+json"]').allTextContents()
	return scripts.map(text => JSON.parse(text)).find(data => data['@type'] === 'BlogPosting')
}

/** Stands in for the clipboard, which tests may not read in every browser. */
async function fakeClipboard(page: Page, works: boolean): Promise<void> {
	await page.addInitScript(allowed => {
		const writeText = async (text: string) => {
			if (!allowed) throw new Error('refused')
			;(window as unknown as { copied: string }).copied = text
		}
		Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
	}, works)
}

const copied = (page: Page) => page.evaluate(() => (window as unknown as { copied?: string }).copied)
const spoken = (page: Page, text: string) => page.locator('[aria-live="polite"]').filter({ hasText: text })
const share = (page: Page) => page.locator('main aside')

test.describe('long text', () => {
	for (const [viewport, heading] of [
		[PHONE, '20px'],
		[DESKTOP, '22px']
	] as const)
		test(`looks the same in posts, legal pages and other pages at ${viewport.width}`, async ({ page }) => {
			await page.setViewportSize(viewport)
			for (const path of [GUIDE, '/privacy', '/ai-workflow']) {
				await open(page, path)
				const look = await page.evaluate(() => {
					const style = (selector: string, pseudo?: string) => getComputedStyle(document.querySelector(`.prose-site ${selector}`)!, pseudo)
					const strong = document.querySelector('.prose-site strong')!
					return {
						heading: [style('h2').fontSize, style('h2').fontWeight],
						text: style('li').fontSize,
						bold: [getComputedStyle(strong).fontWeight, getComputedStyle(strong).fontSize === getComputedStyle(strong.parentElement!).fontSize],
						bullet: style('ul > li', '::before').content.includes('›')
					}
				})
				expect(look, path).toEqual({ heading: [heading, '500'], text: '17px', bold: ['500', true], bullet: true })
			}
		})

	test('numbers the steps of a list', async ({ page }) => {
		await openWith<PostData>(page, `posts/${TRAEFIK}`, GUIDE, ({ post }) => {
			post.contentHtml = '<p>Intro.</p><ol class="list-number"><li>First</li><li>Second</li></ol><ul class="list-bullet"><li>Point</li></ul>'
		})
		const step = page.locator('main ol > li').first()
		await expect(step).toHaveCSS('list-style-type', 'decimal')
		expect(await step.evaluate(element => getComputedStyle(element, '::before').content)).toBe('none')
		expect(await page.locator('main ul > li', { hasText: 'Point' }).evaluate(element => getComputedStyle(element, '::before').content)).toContain('›')
	})

	test('grows with the text size of the browser', async ({ page }) => {
		await open(page, GUIDE)
		const sizes = () =>
			page.evaluate(() =>
				['p', 'h2', 'li', 'strong', 'code', 'pre'].map(name =>
					Number.parseFloat(getComputedStyle(document.querySelector(`.prose-site ${name}`)!).fontSize)
				)
			)
		const before = await sizes()
		await page.addStyleTag({ content: 'html { font-size: 200% }' })
		// With reduced motion every style still changes through a transition of 0.01 ms, so the first look can find the old size.
		await expect.poll(async () => (await sizes()).map((size, index) => Number((size / before[index]!).toFixed(2)))).toEqual(before.map(() => 2))
	})
})

test.describe('top of a post', () => {
	for (const locale of LOCALES)
		test(`says who wrote it and when it was updated, ${locale}`, async ({ page }) => {
			await open(page, localized(GUIDE, locale))
			const { site } = await fetchContent<{ site: { name: string; jobTitle: string } }>(page, 'layout', locale)
			const { page: labels, post } = await guide(page, locale)
			expect(post.updatedOn).toBeTruthy()
			const day = new Date(post.updatedOn!)
			const month = day.toLocaleDateString(locale, { month: locale === 'en' ? 'short' : 'numeric', year: 'numeric', timeZone: 'UTC' })
			const author = page.getByRole('link', { name: `${site.name} · ${site.jobTitle}` })
			await expect(author).toHaveAttribute('href', localized('/', locale))
			const updated = `${labels.updatedLabel} ${month}`
			await expect(page.locator('main article p').filter({ has: author })).toContainText(updated)
			expect((await article(page)).dateModified).toBe(day.toISOString())
			await expect(page.locator('meta[property="article:modified_time"]')).toHaveAttribute('content', day.toISOString())

			await open(page, localized('/blog', locale))
			await expect(page.locator('main li').filter({ has: page.locator(`a[href$="${GUIDE}"]`) })).toContainText(updated)
		})

	test('names no update when there was none', async ({ page }) => {
		await openWith<PostData>(page, `posts/${TRAEFIK}`, GUIDE, ({ post }) => (post.updatedOn = null))
		const { page: labels } = await guide(page)
		await expect(page.locator('main article p').filter({ has: page.locator('time') })).not.toContainText(labels.updatedLabel!)
		await expect.poll(async () => (await article(page))?.datePublished).toBeTruthy()
		expect(await article(page)).not.toHaveProperty('dateModified')
	})
})

test.describe('post without Czech text', () => {
	const untranslated = ({ post }: PostData) => (post.untranslated = true)

	test('says so and belongs to the English address', async ({ page }) => {
		await openWith<PostData>(page, `posts/${TRAEFIK}`, `/cs${GUIDE}`, untranslated)
		const { page: labels } = await guide(page, 'cs')
		const note = page.getByText(labels.untranslatedNote!)
		await expect(note).toBeVisible()
		expect((await note.boundingBox())!.y).toBeLessThan((await page.locator('main h1').boundingBox())!.y)
		await expect(page.locator('main h1')).toHaveAttribute('lang', 'en')
		await expect(page.locator('.prose-site').first()).toHaveAttribute('lang', 'en')
		await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', BASE_URL + GUIDE)
		await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', BASE_URL + GUIDE)
		expect(await article(page)).toMatchObject({ url: BASE_URL + GUIDE, inLanguage: 'en' })
	})

	test('leaves no gap when the CMS has no such sentence', async ({ page }) => {
		await openWith<PostData>(page, `posts/${TRAEFIK}`, `/cs${GUIDE}`, data => {
			untranslated(data)
			data.page.untranslatedNote = null
		})
		await expect(page.locator('main h1')).toHaveAttribute('lang', 'en')
		await expect(page.locator('main article p:empty:not([aria-live])')).toHaveCount(0)
	})

	test('carries its language in the list', async ({ page }) => {
		await openWith<BlogData>(page, 'blog', '/cs/blog', ({ posts }) => (posts[0]!.untranslated = true))
		const cards = page.locator('main article')
		await expect(cards.first().getByText('EN', { exact: true })).toBeVisible()
		await expect(cards.first().getByRole('heading')).toHaveAttribute('lang', 'en')
		await expect(cards.nth(1).getByText('EN', { exact: true })).toHaveCount(0)
	})
})

test.describe('sharing', () => {
	for (const locale of LOCALES)
		test(`sends the address and the title in the language of the page, ${locale}`, async ({ page }) => {
			await fakeClipboard(page, true)
			await open(page, localized(STORY, locale))
			const { post, page: labels } = await fetchContent<PostData>(page, STORY.replace('/blog', 'posts'), locale)
			const address = BASE_URL + localized(STORY, locale)
			const [linkedIn, x] = await share(page)
				.getByRole('link')
				.evaluateAll(links => links.map(link => (link as HTMLAnchorElement).href))
			expect(new URL(linkedIn!).searchParams.get('url')).toBe(address)
			expect(new URL(x!).searchParams.get('url')).toBe(address)
			expect(new URL(x!).searchParams.get('text')).toBe(`${post.title.replace(/\.$/, '')} · @jankominek`)
			expect(await article(page)).toMatchObject({ url: address, inLanguage: locale })
			await expect(page.locator('main a[href="/feed.xml"]')).toHaveCount(0)

			await share(page).getByRole('button', { name: labels.copyLinkLabel! }).click()
			expect(await copied(page)).toBe(address)
			await expect(spoken(page, labels.copiedLinkLabel!)).toHaveCount(1)
			await expect(share(page).getByRole('button', { name: labels.copyLinkLabel! })).toBeVisible()
		})

	for (const locale of LOCALES)
		test(`keeps its title on one line and its buttons inside at every width, ${locale}`, async ({ page }) => {
			// At 1024 the contents stand beside the text, so the box is narrower there than at 768.
			for (const width of [320, 768, 1024, 1280]) {
				// Loaded anew for each width: right after a resize a browser can still answer with the old layout.
				await page.setViewportSize({ width, height: 800 })
				await open(page, localized(STORY, locale))
				const title = await share(page).getByRole('heading').boundingBox()
				expect(title!.height, `title at ${width}`).toBeLessThan(30)
				const box = (await share(page).boundingBox())!
				const buttons = await share(page).locator('a, button').all()
				expect(buttons.length).toBeGreaterThan(1)
				for (const button of buttons) {
					const { x, width: wide } = (await button.boundingBox())!
					expect(x, `button at ${width}`).toBeGreaterThan(box.x)
					expect(x + wide, `button at ${width}`).toBeLessThan(box.x + box.width)
				}
			}
		})

	test('offers the address for copying by hand when the browser refuses', async ({ page }) => {
		await fakeClipboard(page, false)
		await open(page, STORY)
		const { page: labels } = await guide(page)
		const dialog = page.waitForEvent('dialog')
		const click = share(page).getByRole('button', { name: labels.copyLinkLabel! }).click()
		const shown = await dialog
		expect(shown.defaultValue()).toBe(BASE_URL + STORY)
		await shown.dismiss()
		await click
	})

	test('stays off paper', async ({ page }) => {
		await open(page, STORY)
		await page.emulateMedia({ media: 'print' })
		await expect(share(page)).toBeHidden()
	})
})

test.describe('contents', () => {
	const contents = async (page: Page) => page.getByRole('navigation', { name: (await fetchContent<LegalPage>(page, 'legal/privacy')).tocLabel! })

	test('come before the article for a keyboard and stand right of it', async ({ page }) => {
		for (const path of [GUIDE, '/privacy']) {
			await open(page, path)
			const box = await contents(page)
			const title = page.locator('main h1')
			expect((await box.boundingBox())!.x).toBeGreaterThan((await title.boundingBox())!.x + 600)
			const first = await box.evaluate(element => element.compareDocumentPosition(document.querySelector('main h1')!) & Node.DOCUMENT_POSITION_FOLLOWING)
			expect(first, path).toBeTruthy()
		}
	})

	test('mark the section being read, down and up again', async ({ page }) => {
		await open(page, GUIDE)
		const box = await contents(page)
		const marked = box.locator('[aria-current="location"]')
		const { toc } = await guide(page)
		await expect(marked).toHaveCount(0)

		/** Pictures load on the way and move the text, so the place is set again until it holds. */
		const expectMarked = (id: string, top: number, text: string) =>
			expect(async () => {
				await page.evaluate(([to, offset]) => window.scrollBy(0, document.getElementById(to)!.getBoundingClientRect().top - offset), [id, top] as const)
				await expect(marked).toHaveText(text, { timeout: 500 })
			}).toPass()

		for (const { id, text } of toc) await expectMarked(id, 96, text)
		// The next heading is in sight, but the text above it is still the section before.
		for (let index = toc.length - 1; index > 0; index--) await expectMarked(toc[index]!.id, 450, toc[index - 1]!.text)
	})

	test('mark a section opened by its link, and the last one at the end of the page', async ({ page }) => {
		await open(page, '/privacy')
		const box = await contents(page)
		const links = box.getByRole('link')
		for (const link of [links.nth(1), links.last()]) {
			await link.click()
			await expect(link).toHaveAttribute('aria-current', 'location')
			await expect(box.locator('[aria-current]')).toHaveCount(1)
		}
	})

	test('fold on a phone and open with one tap', async ({ page }) => {
		await page.setViewportSize(PHONE)
		for (const path of [GUIDE, '/privacy']) {
			await open(page, path)
			const box = await contents(page)
			await expect(box).toBeVisible()
			await expect(box.getByRole('link')).toHaveCount(0)
			expect((await box.boundingBox())!.height).toBeLessThan(60)
			const sign = () => box.locator('summary span').evaluate(element => getComputedStyle(element, '::before').content)
			expect(await sign()).toBe('"+"')
			await box.locator('summary').click()
			await expect.poll(sign).toBe('"\u2212"')
			for (const link of await box.getByRole('link').all()) expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(36)
			await box.getByRole('link').nth(2).click()
			// Near the top, but not behind the header.
			await expect
				.poll(() =>
					page.evaluate(() => {
						const { top } = document.getElementById(location.hash.slice(1))!.getBoundingClientRect()
						return top >= document.querySelector('header')!.getBoundingClientRect().bottom && top < 200
					})
				)
				.toBe(true)
		}
	})
})

test.describe('code', () => {
	test('copies, says so and names every button after its file', async ({ page }) => {
		await fakeClipboard(page, true)
		await open(page, GUIDE)
		const { page: labels } = await guide(page)
		const block = page.locator('.code-block').first()
		const file = await block.locator('.code-file').innerText()
		const button = page.getByRole('button', { name: `${labels.copyLabel} ${file}`, exact: true })
		await expect(button).toHaveText(labels.copyLabel!)
		await button.click()
		expect(await copied(page)).toBe((await block.locator('pre').innerText()).replace(/\n$/, ''))
		await expect(page.getByRole('button', { name: `${labels.copiedLabel} ${file}`, exact: true })).toHaveText(labels.copiedLabel!)
		await expect(spoken(page, labels.copiedLabel!)).toHaveCount(1)
		await expect(button).toHaveText(labels.copyLabel!)
	})

	test('is selected when the browser refuses to copy', async ({ page }) => {
		await fakeClipboard(page, false)
		await open(page, GUIDE)
		const block = page.locator('.code-block').first()
		await block.getByRole('button').click()
		const text = (await block.locator('pre').innerText()).trim()
		// Firefox on Windows ends the selected lines with \r\n.
		await expect.poll(() => page.evaluate(() => getSelection()!.toString().replaceAll('\r\n', '\n').trim())).toBe(text)
	})

	test('shows the whole focus ring', async ({ page }) => {
		await open(page, GUIDE)
		await page.keyboard.press('Tab')
		const code = page.locator('.code-block pre').first()
		await code.focus()
		await expect(code).toHaveCSS('outline-style', 'solid')
		const outside = () =>
			code.evaluate(element => {
				const { outlineOffset, outlineWidth } = getComputedStyle(element)
				return Number.parseFloat(outlineOffset) + Number.parseFloat(outlineWidth)
			})
		await expect.poll(outside).toBeLessThanOrEqual(0)
	})
})

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false, viewport: PHONE })

	test('the contents are open and nothing dead is offered', async ({ page }) => {
		await page.goto(GUIDE)
		await expect(page.locator('main details a').first()).toBeVisible()
		await expect(page.locator('main button:visible')).toHaveCount(0)
		await page.goto('/privacy')
		await expect(page.locator('main details a').first()).toBeVisible()
		await expect(page.locator('#analytics-opt-out')).toBeHidden()
	})
})

test.describe('statistics box', () => {
	test('stops the statistics and starts them again, and a reload keeps the choice', async ({ page }) => {
		const { optOutTitle, optOutActive, optOutInactive, optOutButton, optInButton } = await fetchContent<Privacy>(page, 'legal/privacy')
		const box = page.getByRole('region', { name: optOutTitle })
		/** The statistics script sends nothing while this value is set. */
		const stored = () => page.evaluate(() => localStorage.getItem('umami.disabled'))
		const expectState = async (text: string, button: string, value: string | null) => {
			await expect(box.locator('p')).toHaveText(text)
			await expect(box.getByRole('button')).toHaveText(button)
			expect(await stored()).toBe(value)
		}

		await open(page, '/privacy')
		await expectState(optOutActive, optOutButton, null)
		await box.getByRole('button').click()
		await expectState(optOutInactive, optInButton, '1')
		await open(page, '/privacy')
		await expectState(optOutInactive, optInButton, '1')
		await box.getByRole('button').click()
		await expectState(optOutActive, optOutButton, null)
		await open(page, '/privacy')
		await expectState(optOutActive, optOutButton, null)
	})

	test('is honest with a browser that asks not to be tracked', async ({ page }) => {
		await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'doNotTrack', { get: () => '1', configurable: true }))
		await open(page, '/privacy')
		const { optOutInactive, optOutActive } = await fetchContent<Privacy>(page, 'legal/privacy')
		await expect(page.getByText(optOutInactive)).toBeVisible()
		await expect(page.getByText(optOutActive)).toHaveCount(0)
		await expect(page.getByRole('region').filter({ hasText: optOutInactive }).getByRole('button')).toHaveCount(0)
	})
})

test.describe('page from the CMS', () => {
	test('gives its lists the same headings as its text', async ({ page }) => {
		await open(page, '/cs/vyvoj-aplikaci')
		const style = (selector: string) =>
			page
				.locator(selector)
				.first()
				.evaluate(element => {
					const { fontSize, fontWeight, color } = getComputedStyle(element)
					return { fontSize, fontWeight, color }
				})
		const text = await style('.prose-site h2')
		expect(await style('#page-projects')).toEqual(text)
		expect(await style('#page-faq')).toEqual(text)
	})

	test('shows no empty heading and keeps the lists in place', async ({ page }) => {
		await openWith<PageData>(page, 'pages/vyvoj-aplikaci', '/cs/vyvoj-aplikaci', data => {
			data.page!.projectsHeading = null
			data.page!.faqHeading = ''
		})
		await expect(page.locator('main dl').last()).toBeVisible()
		expect(await page.locator('main :is(h1, h2, h3)').evaluateAll(headings => headings.filter(heading => !heading.textContent!.trim()).length)).toBe(0)
		const left = async (selector: string) => (await page.locator(selector).last().boundingBox())!.x
		expect(await left('main dl')).toBe(await left('.prose-site'))
	})
})

test.describe('list and end of a post', () => {
	test('the list starts with its title', async ({ page }) => {
		await open(page, '/blog')
		expect(await page.locator('main header > :first-child').evaluate(element => element.tagName)).toBe('H1')
	})

	test('both ways on look alike and repeat nothing', async ({ page }) => {
		await open(page, STORY)
		const { project, next, page: labels } = await fetchContent<PostData>(page, STORY.replace('/blog', 'posts'))
		const rows = [
			page.locator('main').getByRole('link', { name: `${labels.relatedProjectLabel} ${project!.title}` }),
			page.locator('main').getByRole('link', { name: `${labels.nextPostLabel} ${next!.title}` })
		]
		for (const row of rows) await expect(row.locator('svg')).toBeVisible()
		const [first, second] = await Promise.all(rows.map(row => row.boundingBox()))
		expect([second!.x, second!.width]).toEqual([first!.x, first!.width])
		await expect(page.locator('main article')).not.toContainText(project!.lede!)
	})
})

test.describe('pictures', () => {
	const ratio = (image: Element) => {
		const { width, height } = image.getBoundingClientRect()
		const { naturalWidth, naturalHeight } = image as HTMLImageElement
		return Math.abs(width / height - naturalWidth / naturalHeight)
	}

	test('covers show in full on a wide screen', async ({ page }) => {
		await open(page, '/blog')
		const covers = await page.locator('main article img').all()
		expect(covers.length).toBeGreaterThan(0)
		for (const cover of covers) {
			await cover.scrollIntoViewIfNeeded()
			await expect.poll(() => cover.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
			expect(await cover.evaluate(ratio)).toBeLessThan(0.03)
		}
	})

	for (const viewport of [PHONE, DESKTOP])
		test(`in a post load late, keep their shape and start where the text starts at ${viewport.width}`, async ({ page }) => {
			await page.setViewportSize(viewport)
			await open(page, GUIDE)
			const left = (await page.locator('.prose-site p').first().boundingBox())!.x
			const pictures = await page.locator('.prose-site img').all()
			expect(pictures.length).toBeGreaterThan(0)
			for (const picture of pictures) {
				await expect(picture).toHaveAttribute('loading', 'lazy')
				const { height } = (await picture.boundingBox())!
				await picture.scrollIntoViewIfNeeded()
				await expect.poll(() => picture.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
				const box = (await picture.boundingBox())!
				expect(box.x).toBeCloseTo(left, 0)
				expect(box.height).toBeLessThanOrEqual(561)
				// The place was kept before the file came.
				expect(box.height).toBeCloseTo(height, 0)
				expect(await picture.evaluate(ratio)).toBeLessThan(0.03)
				await expect(picture).toHaveCSS('border-top-left-radius', '10px')
			}
		})
})

test.describe('pictures of a post in full size', () => {
	for (const locale of LOCALES)
		test(`${locale}: each one is a named link to its file`, async ({ page }) => {
			await open(page, localized(GUIDE, locale))
			const { zoomLabel } = await guide(page, locale)
			expect(zoomLabel).toMatch(/\S/)
			const links = await page.locator('.prose-site a:has(> img)').all()
			expect(links.length).toBeGreaterThan(0)
			await expect(page.locator('.prose-site img')).toHaveCount(links.length)
			for (const link of links) {
				const picture = link.locator('img')
				await expect(link).toHaveAccessibleName(`${zoomLabel}: ${await picture.getAttribute('alt')}`)
				const file = await link.getAttribute('href')
				expect(file).toBe(await picture.getAttribute('src'))
				expect((await page.request.get(file!)).headers()['content-type']).toMatch(/^image\//)
				// The link is as large as the picture, so its focus ring goes around it.
				expect(await link.boundingBox()).toEqual(await picture.boundingBox())
			}
		})

	test.describe('without JavaScript', () => {
		test.use({ javaScriptEnabled: false })

		test('a picture still opens', async ({ page }) => {
			await page.goto(GUIDE)
			await page.locator('.prose-site a:has(> img)').first().click()
			await expect(page).toHaveURL(/\/media\/[^/]+$/)
		})
	})
})

test.describe('project rows of a page from the CMS', () => {
	for (const viewport of [PHONE, DESKTOP])
		test(`each has an arrow at its end at ${viewport.width}`, async ({ page }) => {
			await page.setViewportSize(viewport)
			await open(page, '/ai-workflow')
			const rows = await page.locator('main li:has(h3 a[href^="/projects/"])').all()
			expect(rows.length).toBeGreaterThan(0)
			for (const row of rows) {
				const arrow = row.locator('svg')
				await expect(arrow).toBeVisible()
				const [box, end] = await Promise.all([row.boundingBox(), arrow.boundingBox()])
				expect(end!.x + end!.width).toBeCloseTo(box!.x + box!.width, 0)
				expect(Math.abs(end!.y + end!.height / 2 - box!.y - box!.height / 2)).toBeLessThanOrEqual(1)
			}
		})
})

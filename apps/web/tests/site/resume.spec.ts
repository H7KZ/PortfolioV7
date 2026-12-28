import type { Page } from '@playwright/test'
import type { MediaView, ResumeData } from '../../shared/types/content'
import { LOCALES, localized, type Locale } from './_routes'
import { expect, fetchContent, open, openWith, test } from './_test'

const PHONE = { width: 375, height: 812 }
const DESKTOP = { width: 1280, height: 800 }

test.use({ viewport: PHONE })

const content = (page: Page, locale?: Locale) => fetchContent<ResumeData>(page, 'resume', locale)
const openChanged = (page: Page, change: (data: ResumeData) => void) => openWith(page, 'resume', '/resume', change)

/** Free space at the right end of every row of a grid. */
const freeSpace = (page: Page, selector: string) =>
	page.locator(selector).evaluate(grid => {
		const rows = new Map<number, number>()
		for (const child of grid.children) {
			const { top, right } = child.getBoundingClientRect()
			rows.set(Math.round(top), Math.max(rows.get(Math.round(top)) ?? 0, right))
		}
		return [...rows.values()].map(right => Math.round(grid.getBoundingClientRect().right - right))
	})

const schools = (page: Page) => page.locator('#education ol > li')

for (const locale of LOCALES) {
	test(`the way to write stays in the header, the page offers the download, ${locale}`, async ({ page }) => {
		await open(page, localized('/resume', locale))
		await expect(page.getByRole('banner').locator(`a[href="${localized('/contact', locale)}"]:visible`)).toHaveCount(1)
		await expect(page.locator('main header a')).toHaveCount(1)
		await expect(page.locator('main header a')).toHaveAttribute('download')
	})

	test(`the download is the PDF of the language, ${locale}`, async ({ page }) => {
		const { cv, cvLocal } = (await content(page, locale)).page
		const own = locale === 'cs' ? cvLocal : null
		await open(page, localized('/resume', locale))
		const address = (await page.locator('main header a').getAttribute('href'))!
		expect(address).toBe(own ? '/cs/cv.pdf' : '/cv.pdf')
		const answer = await page.request.get(address)
		expect(answer.status()).toBe(200)
		expect(answer.headers()['content-type']).toBe('application/pdf')
		const [file, expected] = [await answer.body(), await (await page.request.get(((own ?? cv) as MediaView).url)).body()]
		expect(file.subarray(0, 5).toString()).toBe('%PDF-')
		expect(file.equals(expected)).toBe(true)
	})
}

test('headings and buttons name the company', async ({ page }) => {
	await open(page, '/resume')
	const jobs = (await content(page)).experience.filter(({ kind }) => kind === 'work')
	const names = jobs.map(({ role, organization }) => `${role}, ${organization.split(' · ')[0]}`)
	await expect(page.locator('#experience h3')).toHaveText(names)
	const buttons = await page.locator('#experience button').allTextContents()
	expect(buttons.length).toBeGreaterThan(1)
	expect(new Set(buttons).size).toBe(buttons.length)
})

test.describe('education on a phone', () => {
	test('opens on tap, also the school that still runs', async ({ page }) => {
		await open(page, '/resume')
		const count = await schools(page).count()
		expect(count).toBeGreaterThan(0)
		await expect(page.locator('#education button')).toHaveCount(count)
		const { description } = (await content(page)).experience.find(({ kind }) => kind === 'education')!
		await expect(page.getByText(description!)).toBeHidden()
		await page.locator('#education button').first().click()
		await expect(page.getByText(description!)).toBeVisible()
	})

	test('is open on a wide screen and on paper', async ({ page }) => {
		await open(page, '/resume')
		const details = schools(page).first().locator('ul')
		await expect(details).toBeHidden()
		await page.emulateMedia({ media: 'print' })
		await expect(details).toBeVisible()
		await page.emulateMedia({ media: 'screen' })
		await page.setViewportSize(DESKTOP)
		await expect(details).toBeVisible()
		await expect(page.locator('#education button').first()).toBeHidden()
	})

	test.describe('without JavaScript', () => {
		test.use({ javaScriptEnabled: false })

		test('is open', async ({ page }) => {
			await page.goto('/resume')
			await expect(schools(page).first().locator('ul')).toBeVisible()
			await expect(page.locator('#education button').first()).toBeHidden()
		})
	})
})

for (const count of [2, 3, 4]) {
	test(`${count} number tiles fill their rows`, async ({ page }) => {
		for (const viewport of [PHONE, DESKTOP]) {
			// Loaded anew for each width: right after a resize a browser can still answer with the old layout.
			await page.setViewportSize(viewport)
			await openChanged(page, data => (data.page.impact = data.page.impact!.slice(0, count)))
			await expect(page.locator('main dl > div')).toHaveCount(count)
			for (const space of await freeSpace(page, 'main dl')) expect(space, `at ${viewport.width}`).toBeLessThanOrEqual(1)
		}
	})
}

test('a fifth group of skills does not stand alone in a corner', async ({ page }) => {
	for (const viewport of [PHONE, DESKTOP]) {
		await page.setViewportSize(viewport)
		await openChanged(page, data => {
			const group = { title: 'Group', skills: [{ name: 'A skill' }, { name: 'Another skill' }] }
			data.page.skillGroups = [1, 2, 3, 4, 5].map(number => ({ ...group, id: String(number), title: `Group ${number}` }))
		})
		await expect(page.locator('section[aria-labelledby="skills-heading"] h3')).toHaveCount(5)
		for (const space of await freeSpace(page, 'section[aria-labelledby="skills-heading"] > div:last-child'))
			expect(space, `at ${viewport.width}`).toBeLessThanOrEqual(1)
	}
})

for (const [viewport, expected] of [
	[PHONE, 72],
	[DESKTOP, 120]
] as const) {
	test(`sections stand equally far apart at ${viewport.width}`, async ({ page }) => {
		await page.setViewportSize(viewport)
		await open(page, '/resume')
		const gaps = await page.locator('main section[aria-labelledby$="-heading"]').evaluateAll(sections =>
			sections.slice(1).map((section, index) => {
				const texts = [...sections[index]!.querySelectorAll('p, ul, h3, button')].map(element => element.getBoundingClientRect().bottom)
				return section.querySelector('h2')!.getBoundingClientRect().top - Math.max(...texts)
			})
		)
		expect(gaps.length).toBeGreaterThan(2)
		for (const gap of gaps) expect(Math.abs(gap - expected)).toBeLessThanOrEqual(16)
	})
}

test('a section without entries is left out', async ({ page }) => {
	await openChanged(page, data => (data.experience = data.experience.filter(({ kind }) => kind !== 'leadership')))
	await expect(page.locator('#education')).toBeVisible()
	await expect(page.locator('#leadership')).toHaveCount(0)
})

test('the text of a role follows the text size of the browser', async ({ page }) => {
	await page.setViewportSize(DESKTOP)
	await open(page, '/resume')
	const { description } = (await content(page)).experience.find(({ kind }) => kind === 'work')!
	const size = () => page.getByText(description!).evaluate(element => Number.parseFloat(getComputedStyle(element).fontSize))
	const before = await size()
	await page.addStyleTag({ content: 'html { font-size: 200% }' })
	expect(await size()).toBe(before * 2)
})

import type { Page } from '@playwright/test'
import type { ResumeData } from '../../shared/types/content'
import { LOCALES, localized } from './_routes'
import { expect, open, test } from './_test'

const PHONE = { width: 375, height: 812 }
const DESKTOP = { width: 1280, height: 800 }

test.use({ viewport: PHONE })

async function content(page: Page, locale = 'en'): Promise<ResumeData> {
	return (await page.request.get(`/api/content/resume?locale=${locale}`)).json()
}

/** Opens the résumé the way a link does, with content the CMS could hold but does not. */
async function openChanged(page: Page, change: (data: ResumeData) => void): Promise<void> {
	const data = await content(page)
	change(data)
	await page.route('**/api/content/resume?*', route => route.fulfill({ json: data }))
	await open(page, '/privacy')
	await page.evaluate(() => (window as unknown as { useNuxtApp: () => { $router: { push: (to: string) => unknown } } }).useNuxtApp().$router.push('/resume'))
	await expect(page.locator('#skills-heading')).toBeVisible()
}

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
		await openChanged(page, data => (data.page.impact = data.page.impact!.slice(0, count)))
		await expect(page.locator('main dl > div')).toHaveCount(count)
		for (const viewport of [PHONE, DESKTOP]) {
			await page.setViewportSize(viewport)
			for (const space of await freeSpace(page, 'main dl')) expect(space, `at ${viewport.width}`).toBeLessThanOrEqual(1)
		}
	})
}

test('a fifth group of skills does not stand alone in a corner', async ({ page }) => {
	await openChanged(page, data => {
		const group = { title: 'Group', skills: [{ name: 'A skill' }, { name: 'Another skill' }] }
		data.page.skillGroups = [1, 2, 3, 4, 5].map(number => ({ ...group, id: String(number), title: `Group ${number}` }))
	})
	for (const viewport of [PHONE, DESKTOP]) {
		await page.setViewportSize(viewport)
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

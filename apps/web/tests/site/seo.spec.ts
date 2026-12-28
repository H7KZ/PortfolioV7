import type { Page } from '@playwright/test'
import type { LayoutData } from '../../shared/types/content'
import { BASE_URL, CZECH_ONLY, LOCALES, localized, ROUTES } from './_routes'
import { expect, fetchContent, openWith, test } from './_test'

const meta = (page: Page, property: string) => page.locator(`meta[property="${property}"]`)
const structured = async (page: Page) => {
	const texts = await page.locator('script[type="application/ld+json"]').allTextContents()
	return texts.map(text => JSON.parse(text) as Record<string, unknown> & { mainEntity?: { hasOccupation?: { name: string }; jobTitle?: string } })
}

for (const [path, own, other] of [
	['/', 'en_US', 'cs_CZ'],
	['/cs/projects/ohlidame', 'cs_CZ', 'en_US'],
	['/blog', 'en_US', 'cs_CZ']
] as const)
	test(`${path} tells networks its language and the size of its picture`, async ({ page }) => {
		await page.goto(path)
		await expect(meta(page, 'og:locale')).toHaveAttribute('content', own)
		await expect(meta(page, 'og:locale:alternate')).toHaveAttribute('content', other)
		await expect(meta(page, 'og:image')).toHaveCount(1)
		for (const side of ['width', 'height']) await expect(meta(page, `og:image:${side}`)).toHaveAttribute('content', /^\d{3,}$/)
	})

for (const locale of LOCALES)
	test(`every page names its own address and both languages, ${locale}`, async ({ page }) => {
		const { untranslatedPaths } = await fetchContent<LayoutData>(page, 'layout', locale)
		const address = (path: string) => new URL(path, BASE_URL).href
		for (const route of ROUTES.filter(path => !untranslatedPaths.includes(path))) {
			await page.goto(localized(route, locale), { waitUntil: 'domcontentloaded' })
			const links = await page
				.locator('link[rel="canonical"], link[hreflang]')
				.evaluateAll(all => all.map(link => `${link.getAttribute('hreflang') ?? 'canonical'} ${(link as HTMLLinkElement).href}`))
			const [english, czech] = [address(localized(route, 'en')), address(localized(route, 'cs'))]
			expect(links.sort(), route).toEqual(
				[`canonical ${address(localized(route, locale))}`, `x-default ${english}`, `en ${english}`, `cs ${czech}`].sort()
			)
		}
	})

for (const path of CZECH_ONLY)
	test(`${path} leads English visitors to the services`, async ({ page }) => {
		const answer = await page.request.get(path, { maxRedirects: 0 })
		expect([answer.status(), answer.headers().location]).toEqual([302, '/#services'])
		await page.goto(path)
		await expect(page).toHaveURL(`${BASE_URL}/#services`)
		await expect(page.locator('html')).toHaveAttribute('lang', 'en')
		await expect(page.locator('#services')).toBeInViewport()
	})

test('a page in one language names no other version', async ({ page }) => {
	await page.goto('/cs/vyvoj-aplikaci')
	await expect(meta(page, 'og:locale')).toHaveAttribute('content', 'cs_CZ')
	await expect(page.locator('meta[property="og:locale:alternate"], link[hreflang]')).toHaveCount(0)
})

for (const path of ['/blog/ohlidame_61_days_with_ai_agents', '/cs/blog/ohlidame_61_days_with_ai_agents'])
	test(`${path} names no other version while the Czech text is missing`, async ({ page }) => {
		const alternates = page.locator('meta[property="og:locale:alternate"], link[hreflang]')
		await page.goto(path)
		await expect(alternates).not.toHaveCount(0)
		await openWith<LayoutData>(page, 'layout', path, layout => (layout.untranslatedPaths = ['/blog/ohlidame_61_days_with_ai_agents']))
		await expect(alternates).toHaveCount(0)
	})

test('a link to a post without Czech text marks its English title on a Czech page', async ({ page }) => {
	const path = '/cs/blog/traefik_with_cloudflare_inside_docker_simplified'
	await openWith<LayoutData>(page, 'layout', path, layout => (layout.untranslatedPaths = ['/blog/ohlidame_61_days_with_ai_agents']))
	await expect(page.locator('main a[href="/cs/blog/ohlidame_61_days_with_ai_agents"] [lang="en"]')).toHaveText(/\S/)
})

for (const path of ['/privacy', '/cs/terms', '/blog/traefik_with_cloudflare_inside_docker_simplified'])
	test(`${path} has no full stop inside its tab title`, async ({ page }) => {
		await page.goto(path)
		await expect(page).toHaveTitle(/[^.] · Jan Komínek$/)
	})

for (const [path, language] of [
	['/', 'en'],
	['/cs', 'cs'],
	['/resume', 'en'],
	['/cs/resume', 'cs']
] as const)
	test(`${path} describes the profile at its own address and in its own language`, async ({ page }) => {
		await page.goto(path)
		const profile = (await structured(page)).find(data => data['@type'] === 'ProfilePage')!
		expect(profile.url).toBe(BASE_URL + path)
		expect(profile.inLanguage).toBe(language)
		expect(profile.mainEntity!.hasOccupation!.name).toBe(profile.mainEntity!.jobTitle)
	})

test('structured data of an article names its language', async ({ page }) => {
	await page.goto('/cs/projects/ohlidame')
	expect((await structured(page)).map(data => data.inLanguage)).toEqual(['cs'])
})

for (const locale of LOCALES)
	test(`${locale}: pages without a picture of their own share the card of the site in their language`, async ({ page }) => {
		for (const path of ['/', '/resume', '/contact', '/blog', '/privacy', '/ai-workflow']) {
			await page.goto(localized(path, locale))
			await expect(meta(page, 'og:image')).toHaveAttribute('content', new RegExp(`/media/share-site-${locale}-v2\\.jpg$`))
			await expect(meta(page, 'og:image:alt')).toHaveAttribute('content', /^Jan Komínek · /)
		}
	})

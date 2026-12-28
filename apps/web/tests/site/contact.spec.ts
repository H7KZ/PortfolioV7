import type { APIRequestContext, Page, Request } from '@playwright/test'
import type { ContactData } from '../../shared/types/content'
import { BASE_URL, localized, type Locale } from './_routes'
import { axe, expect, open, test } from './_test'

const PHONE = { width: 375, height: 780 }
const DESKTOP = { width: 1280, height: 900 }
const VISITOR = { fullName: 'Jana Nováková', email: 'jana@example.com', message: 'A booking page for a bakery.\nTwo shops, ready by May.' }
const ADDRESS = 'contact@jankominek.com'

test.use({ contextOptions: { reducedMotion: 'reduce' }, viewport: PHONE })

async function texts(request: APIRequestContext, locale: Locale = 'en'): Promise<ContactData> {
	return (await request.get(`/api/content/contact?locale=${locale}`)).json()
}

function field(page: Page, name: string) {
	return page.locator(`#contact-${name}`)
}

const submit = (page: Page) => page.locator('#brief button[type="submit"]')
const alert = (page: Page) => page.locator('#brief [role="alert"]')

async function fill(page: Page, values: Partial<typeof VISITOR> = VISITOR): Promise<void> {
	for (const [name, value] of Object.entries(values)) await field(page, name).fill(value)
}

async function expectFilled(page: Page): Promise<void> {
	for (const [name, value] of Object.entries(VISITOR)) await expect(field(page, name)).toHaveValue(value)
}

interface Sent {
	submissionId: string
	values: Record<string, unknown>
}

/** Stands in for the server, so no test message is stored. Returns what the form sent. */
async function answer(page: Page, ...answers: ({ status: number; json: unknown } | 'offline')[]): Promise<Sent[]> {
	const sent: Sent[] = []
	await page.route('**/api/contact', async route => {
		sent.push(route.request().postDataJSON())
		const next = answers.length > 1 ? answers.shift()! : answers[0]!
		await (next === 'offline' ? route.abort() : route.fulfill(next))
	})
	return sent
}

/** The only messages of these specs that really reach the CMS. The text says what they are to whoever finds them there. */
function realMessage(browser: string, way: string): string {
	return `Automatic test of the contact form (${browser}, ${way}), ${new Date().toISOString()}.`
}

const OK = { status: 200, json: { ok: true } }

async function expectHeld(page: Page): Promise<void> {
	const started = await page.evaluate(() => (window as unknown as { useNuxtApp?: () => { isHydrating?: boolean } }).useNuxtApp?.().isHydrating === false)
	expect(started, 'the app started although its scripts are held back').toBe(false)
}

/** Holds the scripts of the app back, as a slow phone does. The returned function checks that it worked and lets them through. */
async function holdApp(page: Page): Promise<() => Promise<void>> {
	let release = () => {}
	const held = new Promise<void>(resolve => (release = resolve))
	await page.route('**/_nuxt/**', async route => {
		// By the name, so it does not matter what kind of request a browser calls a preloaded script.
		if (new URL(route.request().url()).pathname.endsWith('.js')) await held
		await route.continue().catch(() => {})
	})
	return async () => {
		await expectHeld(page)
		release()
	}
}

async function appReady(page: Page): Promise<void> {
	await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating?: boolean } }).useNuxtApp?.().isHydrating === false)
}

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false })

	for (const locale of ['en', 'cs'] as const) {
		test(`the form carries everything the server needs (${locale})`, async ({ page }) => {
			await page.goto(localized('/contact', locale))
			const form = page.locator('#brief form')
			await expect(form).toHaveAttribute('method', 'post')
			await expect(form).toHaveAttribute('action', '/api/contact')
			await expect(form.locator('[name="locale"]')).toHaveValue(locale)
			await expect(form.locator('[name="submissionId"]')).toHaveValue(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/)
			for (const name of ['fullName', 'email', 'message']) await expect(form.locator(`[name="${name}"]`)).toBeVisible()
			await expect(submit(page)).toBeEnabled()

			const trap = form.locator('[name="website"]')
			await expect(trap).toHaveAttribute('tabindex', '-1')
			await expect(trap).toHaveAttribute('aria-hidden', 'true')
			expect((await trap.boundingBox())?.width ?? 0).toBeLessThanOrEqual(1)
		})

		test(`the sent page says so and offers the next steps (${locale})`, async ({ page, request }) => {
			const { form, page: contact } = await texts(request, locale)
			await page.goto(localized('/contact?sent=1', locale))
			await expect(page.getByRole('heading', { name: form.success!.titleNoName! })).toBeVisible()
			await expect(page.locator('#brief').getByRole('link', { name: contact.bookCallLabel })).toHaveAttribute('href', /^https:\/\/cal\.com\//)
			await page.locator('#brief').getByRole('link', { name: form.success!.sendAnotherLabel! }).click()
			await expect(field(page, 'message')).toBeVisible()
			expect(new URL(page.url()).search).toBe('')
		})
	}

	test('the page after a refused message says what happened', async ({ page, request }) => {
		const { form } = await texts(request)
		const expected = {
			rate_limited: form.errorRateLimited!,
			forbidden: form.errorForbidden!,
			unavailable: form.errorMessage,
			too_long: form.validation.tooLong.replace('{max}', '5000')
		}
		for (const [code, text] of Object.entries(expected)) {
			await page.goto(`/contact?error=${code}`)
			await expect(alert(page)).toBeVisible()
			await expect(page.locator('#brief')).toContainText(text)
			await expect(submit(page)).toBeVisible()
		}
		await page.goto('/contact?error=unavailable')
		await expect(alert(page).getByRole('link', { name: ADDRESS })).toHaveAttribute('href', `mailto:${ADDRESS}`)
	})

	test('the browser stops an incomplete form, so its text is not lost', async ({ page }) => {
		const posts: Request[] = []
		page.on('request', request => request.method() === 'POST' && posts.push(request))
		await page.goto('/contact')
		await fill(page, { ...VISITOR, email: 'jana' })
		await submit(page).click()
		// The browser goes to the field it refuses, so its answer is there before the requests are counted.
		await expect(field(page, 'email')).toBeFocused()
		await expect(field(page, 'message')).toHaveValue(VISITOR.message)
		expect(posts).toHaveLength(0)
	})

	test('a chosen budget shows', async ({ page }) => {
		await page.goto('/contact')
		const chip = page.locator('#contact-budget label').nth(1)
		await expect(chip.getByText('✓')).toBeHidden()
		await chip.click()
		await expect(chip.getByText('✓')).toBeVisible()
	})

	test('a message arrives', async ({ page, request, browserName }) => {
		const { form } = await texts(request, 'cs')
		await page.goto('/cs/contact')
		await fill(page, { ...VISITOR, message: realMessage(browserName, 'plain form') })
		await submit(page).click()
		await expect(page).toHaveURL(/\/cs\/contact\?sent=1$/)
		await expect(page.getByRole('heading', { name: form.success!.titleNoName! })).toBeVisible()
	})
})

test.describe('before the app is ready', () => {
	test('everything typed stays', async ({ page }) => {
		const release = await holdApp(page)
		await page.goto('/contact', { waitUntil: 'commit' })
		await fill(page)
		await page.locator('#contact-budget label').nth(2).click()
		await release()
		await appReady(page)
		await expectFilled(page)
		await expect(page.locator('#contact-budget input').nth(2)).toBeChecked()

		const sent = await answer(page, OK)
		await submit(page).click()
		await expect(page.locator('#brief h3')).toBeFocused()
		expect(sent[0]!.values).toMatchObject({ ...VISITOR, budget: '5-10k' })
	})

	test('a message the server refused comes back with its text', async ({ page, request }) => {
		const { form } = await texts(request)
		const release = await holdApp(page)
		// A redirect cannot be faked in WebKit, so the answer moves on by itself.
		await page.route('**/api/contact', route =>
			route.fulfill({ contentType: 'text/html', body: '<script>location.replace("/contact?error=unavailable")</script>' })
		)
		await page.goto('/contact', { waitUntil: 'commit' })
		await fill(page)
		await submit(page).click()
		await expect(alert(page)).toContainText(form.errorMessage)
		await expectFilled(page)
		await release()
		await appReady(page)
		await expectFilled(page)
		await expect(alert(page)).toContainText(form.errorMessage)
		await expect(page).toHaveURL(/\/contact$/)
	})

	test('a message the server took is not kept', async ({ page, request }) => {
		const { form } = await texts(request)
		const release = await holdApp(page)
		await page.route('**/api/contact', route => route.fulfill({ contentType: 'text/html', body: '<script>location.replace("/contact?sent=1")</script>' }))
		await page.goto('/contact', { waitUntil: 'commit' })
		await fill(page)
		await submit(page).click()
		await expect(page.locator('#brief h3')).toHaveText(form.success!.titleNoName!)
		await release()
		await appReady(page)
		await expect(page.locator('#brief h3')).toHaveText(form.success!.titleNoName!)
		await open(page, '/contact')
		await expect(field(page, 'message')).toHaveValue('')
	})

	test('a kept message is there at once after a reload', async ({ page }) => {
		await open(page, '/contact')
		await fill(page)
		await holdApp(page)
		// WebKit runs scripts it has in memory although they are held back, so after the reload they get addresses it has not seen.
		await page.route('**/contact', async route => {
			const response = await route.fetch()
			const html = await response.text()
			await route.fulfill({ response, body: html.replace(/((?:src|href)="\/_nuxt\/[^"]+\.js)"/g, '$1?held"') })
		})
		await page.reload({ waitUntil: 'commit' })
		await expectFilled(page)
		await expectHeld(page)
	})
})

test.describe('an unsent message', () => {
	test('survives a reload, another page and the other language', async ({ page, request }) => {
		const { page: czech } = await texts(request, 'cs')
		await open(page, '/contact')
		await fill(page)
		await page.locator('#contact-budget label').first().click()

		await page.reload()
		await appReady(page)
		await expectFilled(page)

		await page.locator('header a[href="/"]').first().click()
		await expect(page).toHaveURL(/\/$/)
		// The address changes first and the old page stays until the new one has its content, so only something of the new page proves it.
		await expect(page.locator('#work')).toBeVisible()
		await page.goBack()
		await expectFilled(page)

		await page.setViewportSize(DESKTOP)
		await page.locator('header a[href="/cs/contact"]').first().click()
		await expect(page).toHaveURL(/\/cs\/contact$/)
		await expect(page.locator('#brief-title')).toHaveText(czech.briefTitle)
		await expectFilled(page)
		await expect(page.locator('#contact-budget input').first()).toBeChecked()
		await expect(field(page, 'company')).toBeHidden()
	})

	test('opens the closed part only when something in it was filled in', async ({ page }) => {
		await open(page, '/contact')
		await expect(field(page, 'company')).toBeHidden()
		await page.locator('#brief form details summary').click()
		await field(page, 'company').fill('Pekárna Novák')
		await page.reload()
		await appReady(page)
		await expect(field(page, 'company')).toBeVisible()
		await expect(field(page, 'company')).toHaveValue('Pekárna Novák')
	})

	test('is gone once it was sent', async ({ page }) => {
		await answer(page, OK)
		await open(page, '/contact')
		await fill(page)
		await submit(page).click()
		await expect(page.locator('#brief h3')).toBeFocused()
		await page.reload()
		await appReady(page)
		await expect(field(page, 'message')).toHaveValue('')
		expect(await page.evaluate(() => Object.keys(sessionStorage).filter(key => key.includes('contact')))).toEqual([])
	})

	test('is not taken for sent because an old address says so', async ({ page }) => {
		await open(page, '/contact')
		await fill(page)
		await open(page, '/contact?sent=1')
		await expectFilled(page)
		await expect(page.locator('#brief h3')).toHaveCount(0)
		await expect(page).toHaveURL(/\/contact$/)
		await page.reload()
		await appReady(page)
		await expectFilled(page)
	})

	test('can still be sent when the browser blocks storage', async ({ page }) => {
		await page.addInitScript(() => {
			Object.defineProperty(window, 'sessionStorage', {
				get() {
					throw new DOMException('Blocked', 'SecurityError')
				}
			})
		})
		const sent = await answer(page, OK)
		await open(page, '/contact')
		await fill(page)
		await submit(page).click()
		await expect(page.locator('#brief h3')).toBeFocused()
		expect(sent).toHaveLength(1)
	})
})

test.describe('the way to the button', () => {
	test('asks for six things and nothing else', async ({ page }) => {
		await open(page, '/contact')
		const names = await page
			.locator('#brief form [name]:not([type="hidden"]):not([name="website"])')
			.evaluateAll(all => [...new Set(all.map(element => element.getAttribute('name')))])
		expect(names).toEqual(['fullName', 'email', 'message', 'budget', 'company', 'deadline'])
	})

	test('is as short from a service card, which the message names', async ({ page, request }) => {
		const { form } = await texts(request)
		const { services } = await (await request.get('/api/content/home?locale=en')).json()
		expect(services.length).toBeGreaterThan(0)
		await open(page, '/contact')
		const usual = (await submit(page).boundingBox())!.y

		for (const { topic } of services) {
			const label = form.projectType.options!.find(option => option.key === topic)!.label
			const sent = await answer(page, OK)
			await open(page, `/contact?topic=${topic}`)
			await expect(page.locator('#brief').getByText(form.topicLine!.replace('{topic}', label), { exact: true })).toBeVisible()
			await expect(field(page, 'company')).toBeHidden()
			expect((await submit(page).boundingBox())!.y - usual).toBeLessThan(80)
			await fill(page)
			await submit(page).click()
			await expect(page.locator('#brief h3')).toBeFocused()
			expect(sent[0]!.values.projectType).toBe(topic)
		}
	})

	test('ignores a service the form does not know', async ({ page }) => {
		const sent = await answer(page, OK)
		await open(page, '/contact?topic=nonsense')
		await expect(page.locator('#brief')).not.toContainText('nonsense')
		await fill(page)
		await submit(page).click()
		await expect(page.locator('#brief h3')).toBeFocused()
		expect(sent[0]!.values.projectType).toBe('')
	})

	test('sends everything that was chosen', async ({ page, request }) => {
		const { form } = await texts(request)
		const { services } = await (await request.get('/api/content/home?locale=en')).json()
		const sent = await answer(page, OK)
		await open(page, `/contact?topic=${services[0].topic}`)
		await fill(page)
		await page.locator('#contact-budget label').nth(1).click()
		await page.locator('#brief form details summary').click()
		await field(page, 'company').fill('Pekárna Novák')
		await field(page, 'deadline').fill('2099-05-01')
		await submit(page).click()
		await expect(page.locator('#brief h3')).toBeFocused()
		expect(sent[0]!.values).toMatchObject({
			...VISITOR,
			projectType: services[0].topic,
			budget: form.budget.options![1]!.key,
			company: 'Pekárna Novák',
			deadline: '2099-05-01'
		})
	})

	test('starts with the form on a phone and keeps both columns on desktop', async ({ page }) => {
		await open(page, '/contact')
		const form = page.locator('#brief')
		const channels = page.locator('main ul').filter({ has: page.locator('a[href^="mailto:"]') })
		expect((await form.boundingBox())!.y).toBeLessThan((await channels.boundingBox())!.y)
		expect((await field(page, 'fullName').boundingBox())!.y).toBeLessThan(500)

		await page.setViewportSize(DESKTOP)
		// Loaded anew: right after a resize a browser can still answer with the old layout.
		await open(page, '/contact')
		const [left, right, heading] = [(await channels.boundingBox())!, (await form.boundingBox())!, (await page.locator('h1').boundingBox())!]
		expect(left.x + left.width).toBeLessThan(right.x)
		expect(left.x).toBe(heading.x)
		expect(right.y).toBeLessThanOrEqual(heading.y)
		expect(left.y).toBeLessThan(500)
	})

	test('never breaks the heading inside a word', async ({ page }) => {
		for (const width of [320, 1024, 1100, 1280]) {
			await page.setViewportSize({ width, height: 900 })
			await open(page, '/cs/contact')
			const broken = await page.locator('h1').evaluate(heading => {
				const words: string[] = []
				const texts = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT)
				for (let node = texts.nextNode(); node; node = texts.nextNode())
					for (const { 0: word, index } of node.textContent!.matchAll(/\S+/g)) {
						const range = document.createRange()
						range.setStart(node, index)
						range.setEnd(node, index + word.length)
						if (new Set([...range.getClientRects()].map(rect => rect.top)).size > 1) words.push(word)
					}
				return words
			})
			expect(broken, `at ${width}`).toEqual([])
		}
	})

	test('goes on with Enter until every required field has text', async ({ page }) => {
		const sent = await answer(page, OK)
		await open(page, '/contact')
		await field(page, 'fullName').fill(VISITOR.fullName)
		await field(page, 'fullName').press('Enter')
		await expect(field(page, 'email')).toBeFocused()
		await field(page, 'email').fill(VISITOR.email)
		await field(page, 'email').press('Enter')
		await expect(field(page, 'message')).toBeFocused()
		expect(sent).toHaveLength(0)
		await field(page, 'message').fill(VISITOR.message)
		await field(page, 'email').press('Enter')
		await expect(page.locator('#brief h3')).toBeFocused()
	})
})

test.describe('fields', () => {
	test('a message over the limit is kept whole and explained', async ({ page, request }) => {
		const { form } = await texts(request)
		const sent = await answer(page, OK)
		const long = `${'word '.repeat(1000)}the important end`
		await open(page, '/contact')
		await fill(page, { ...VISITOR, message: long })
		await submit(page).click()
		await expect(page.locator('#contact-message-error')).toContainText(form.validation.tooLong.replace('{max}', '5000'))
		await expect(field(page, 'message')).toHaveValue(long)
		expect(sent).toHaveLength(0)
	})

	test('the message box grows with the text up to about half the screen', async ({ page }) => {
		await open(page, '/contact')
		test.skip(!(await page.evaluate(() => CSS.supports('field-sizing', 'content'))), 'This browser has no growing text boxes.')
		const height = async () => (await field(page, 'message').boundingBox())!.height
		const empty = await height()
		await field(page, 'message').fill('line\n'.repeat(9))
		expect(await height()).toBeGreaterThan(empty + 80)
		await field(page, 'message').fill('line\n'.repeat(60))
		expect(await height()).toBeLessThanOrEqual(PHONE.height / 2 + 1)
	})

	test('the budget can be chosen and cleared with the keyboard', async ({ page }) => {
		await open(page, '/contact')
		const options = page.locator('#contact-budget input')
		await options.first().focus()
		await page.keyboard.press('Space')
		await expect(options.first()).toBeChecked()
		await page.keyboard.press('Space')
		await expect(options.first()).not.toBeChecked()
		await page.keyboard.press('ArrowRight')
		await expect(options.nth(1)).toBeChecked()
		await page.keyboard.press('Delete')
		await expect(options.nth(1)).not.toBeChecked()
	})

	test('an address with an international domain is accepted', async ({ page }) => {
		const sent = await answer(page, OK)
		await open(page, '/contact')
		await fill(page, { ...VISITOR, email: 'jana@příklad.cz' })
		await submit(page).click()
		await expect(page.locator('#brief h3')).toBeFocused()
		expect(sent[0]!.values.email).toBe('jana@xn--pklad-zsa96e.cz')
	})

	test('the deadline starts today', async ({ page }) => {
		await open(page, '/contact')
		const today = await page.evaluate(() => {
			const now = new Date()
			return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(part => String(part).padStart(2, '0')).join('-')
		})
		await expect(field(page, 'deadline')).toHaveAttribute('min', today)
	})
})

test.describe('when it goes wrong', () => {
	test('a lost connection keeps the text, and sending again cannot store it twice', async ({ page, request }) => {
		const { form } = await texts(request)
		const sent = await answer(page, 'offline', OK)
		await open(page, '/contact')
		await fill(page)
		await submit(page).click()
		await expect(alert(page)).toBeFocused()
		await expect(alert(page)).toBeInViewport()
		await expect(alert(page)).toContainText(form.errorMessage)
		await expectFilled(page)
		const href = await alert(page).getByRole('link', { name: ADDRESS }).getAttribute('href')
		expect(new URL(href!).pathname).toBe(ADDRESS)
		expect(new URL(href!).searchParams.get('body')).toBe(VISITOR.message.replace('\n', '\r\n'))

		await page.reload()
		await appReady(page)
		await submit(page).click()
		await expect(page.locator('#brief h3')).toBeFocused()
		expect(sent[1]!.submissionId).toBe(sent[0]!.submissionId)
		expect(sent[0]!.submissionId).toMatch(/^[0-9a-f-]{36}$/)

		await page.locator('#brief').getByRole('link', { name: form.success!.sendAnotherLabel! }).click()
		await expect(field(page, 'fullName')).toBeFocused()
		await expect(field(page, 'message')).toHaveValue('')
		await fill(page)
		await submit(page).click()
		await expect(page.locator('#brief h3')).toBeFocused()
		expect(sent[2]!.submissionId).not.toBe(sent[0]!.submissionId)
	})

	test('each refusal has its own words', async ({ page, request }) => {
		const { form } = await texts(request)
		await answer(
			page,
			{ status: 429, json: { ok: false, code: 'rate_limited' } },
			{ status: 403, json: { ok: false, code: 'forbidden' } },
			{ status: 503, json: { ok: false, code: 'unavailable' } },
			{ status: 400, json: { ok: false, errors: { company: 'Not this one.' } } }
		)
		await open(page, '/contact')
		await fill(page)
		for (const text of [form.errorRateLimited!, form.errorForbidden!, form.errorMessage]) {
			await submit(page).click()
			await expect(alert(page)).toContainText(text)
		}
		await submit(page).click()
		await expect(page.locator('#contact-company-error')).toBeVisible()
		await alert(page).getByRole('link').click()
		await expect(field(page, 'company')).toBeFocused()
	})

	test('a field is checked when it is left, and typing only takes errors away', async ({ page, request }) => {
		const { form } = await texts(request)
		await open(page, '/contact')
		await fill(page, { fullName: VISITOR.fullName, message: VISITOR.message })
		await submit(page).click()
		await expect(page.locator('#contact-email-error')).toContainText(form.validation.required)
		await field(page, 'email').pressSequentially('jana@ex')
		await expect(page.locator('#contact-email-error')).toHaveCount(0)
		await expect(alert(page)).toHaveCount(0)
		await page.keyboard.press('Tab')
		await expect(page.locator('#contact-email-error')).toContainText(form.validation.invalidEmail)
		await field(page, 'email').fill(VISITOR.email)
		await expect(page.locator('#contact-email-error')).toHaveCount(0)
	})

	test('one click sends, even right after a wrong correction', async ({ page }) => {
		await open(page, '/contact')
		await submit(page).click()
		await expect(alert(page)).toBeFocused()
		await fill(page, { ...VISITOR, email: 'jana@' })
		await field(page, 'email').focus()
		await submit(page).scrollIntoViewIfNeeded()
		const box = (await submit(page).boundingBox())!
		await page.mouse.move(box.x + box.width / 2, box.y + 4)
		await page.mouse.down()
		await page.waitForTimeout(150)
		await page.mouse.up()
		await expect(alert(page)).toBeFocused()
	})

	test('a screen reader hears the sending once and the button keeps the focus', async ({ page, request }) => {
		const { form } = await texts(request)
		let finish = () => {}
		const held = new Promise<void>(resolve => (finish = resolve))
		let posts = 0
		await page.route('**/api/contact', async route => {
			posts += 1
			await held
			await route.fulfill(OK)
		})
		await open(page, '/contact')
		await fill(page)
		await submit(page).focus()
		await page.keyboard.press('Enter')
		await expect(page.locator('#brief [role="status"]')).toHaveText(form.sendingLabel)
		await expect(submit(page)).toBeFocused()
		await page.keyboard.press('Enter')
		expect(await field(page, 'message').evaluate(element => element.closest('[aria-live], [role="status"], [role="alert"]'))).toBeNull()
		finish()
		await expect(page.locator('#brief h3')).toBeFocused()
		expect(posts).toBe(1)
	})
})

test.describe('with the real server', () => {
	test('a message with every field filled in is taken', async ({ page, request, browserName }) => {
		const { services } = await (await request.get('/api/content/home?locale=en')).json()
		await open(page, `/contact?topic=${services[0].topic}`)
		await fill(page, { ...VISITOR, message: realMessage(browserName, 'app') })
		await page.locator('#contact-budget label').nth(1).click()
		await page.locator('#brief form details summary').click()
		await field(page, 'company').fill('Pekárna Novák')
		await field(page, 'deadline').fill('2099-05-01')
		await submit(page).click()
		await expect(page.locator('#brief h3')).toBeFocused()
	})

	test('a message whose answer was lost can be sent again', async ({ page, browserName }) => {
		let posts = 0
		await page.route('**/api/contact', async route => {
			posts += 1
			if (posts > 1) return route.continue()
			expect((await route.fetch()).status()).toBe(200)
			await route.abort()
		})
		await open(page, '/contact')
		await fill(page, { ...VISITOR, message: realMessage(browserName, 'sent twice') })
		await submit(page).click()
		await expect(alert(page)).toBeFocused()
		await submit(page).click()
		await expect(page.locator('#brief h3')).toBeFocused()
		expect(posts).toBe(2)
	})
})

test.describe('after sending', () => {
	test('greets by name, shows the message and offers the call', async ({ page, request }) => {
		const { form, page: contact } = await texts(request)
		await answer(page, OK)
		await open(page, '/contact')
		await fill(page)
		await submit(page).click()
		const brief = page.locator('#brief')
		await expect(brief.locator('h3')).toHaveText(form.success!.title!.replace('{name}', 'Jana'))
		await expect(brief.locator('h3')).toBeInViewport()
		await expect(brief.getByRole('link', { name: contact.bookCallLabel })).toHaveAttribute('href', /^https:\/\/cal\.com\//)
		await expect(brief.getByRole('link', { name: ADDRESS })).toHaveAttribute('href', `mailto:${ADDRESS}`)
		await expect(brief.getByText('A booking page')).toBeHidden()
		await brief.locator('details summary').click()
		await expect(brief.getByText('A booking page')).toBeVisible()
	})

	test('a reload does not thank again', async ({ page, request }) => {
		const { form } = await texts(request)
		await open(page, '/contact?sent=1')
		await expect(page.locator('#brief h3')).toHaveText(form.success!.titleNoName!)
		await expect(page.locator('#brief h3')).toBeFocused()
		await expect(page).toHaveURL(/\/contact$/)
		await page.reload()
		await expect(field(page, 'message')).toBeVisible()
	})
})

test.describe('other ways to write', () => {
	test('links that leave the site say so, the address does not', async ({ page }) => {
		await open(page, '/contact')
		await expect(page.locator('main ul a[href^="https://www.linkedin.com"]')).toContainText('↗')
		await expect(page.locator('main ul a[href^="https://cal.com"]')).toContainText('↗')
		await expect(page.locator('main ul a[href^="mailto:"]')).not.toContainText('↗')
		await expect(page.locator('main ul a[href^="mailto:"] svg')).toHaveCount(0)
	})

	test('the address breaks only after the @ on the smallest phone', async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 640 })
		await open(page, '/contact')
		const lines = await page.locator('main ul a[href^="mailto:"]').evaluate(link => {
			const texts = document.createTreeWalker(link, NodeFilter.SHOW_TEXT)
			for (let node = texts.nextNode(); node; node = texts.nextNode()) {
				const start = node.textContent!.indexOf('jankominek.com')
				if (start < 0) continue
				const range = document.createRange()
				range.setStart(node, start)
				range.setEnd(node, start + 'jankominek.com'.length)
				return new Set([...range.getClientRects()].map(rect => rect.top)).size
			}
		})
		expect(lines).toBe(1)
	})
})

for (const theme of ['dark', 'light'] as const) {
	test.describe(`accessibility (${theme})`, () => {
		test.use({ theme })

		test('errors, the open part and the sent state have no serious faults', async ({ page }) => {
			await answer(page, OK)
			await open(page, '/contact')
			await page.locator('#brief form details summary').click()
			await submit(page).click()
			await expect(alert(page)).toBeFocused()
			expect(await axe(page)).toEqual([])
			await fill(page)
			await submit(page).click()
			await expect(page.locator('#brief h3')).toBeFocused()
			expect(await axe(page)).toEqual([])
		})
	})
}

test('the heading of the form keeps its words together on the smallest phone', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 640 })
	for (const path of ['/contact', '/cs/contact']) {
		await open(page, path)
		const lines = await page
			.locator('#brief-title')
			.evaluate(title => title.getBoundingClientRect().height / parseFloat(getComputedStyle(title).lineHeight))
		expect(Math.round(lines), path).toBeLessThanOrEqual(2)
	}
})

test('the names of the fields in the error summary do not break over two lines', async ({ page }) => {
	for (const width of [320, 768, 1280]) {
		await page.setViewportSize({ width, height: 800 })
		for (const path of ['/contact', '/cs/contact']) {
			await open(page, path)
			await submit(page).click()
			await expect(alert(page)).toBeFocused()
			const links = await alert(page)
				.locator('a')
				.evaluateAll(all => all.map(link => link.getClientRects().length))
			expect(links, `${path} at ${width}`).toEqual([1, 1, 1])
			const inside = await alert(page).evaluate(box => box.scrollWidth <= box.clientWidth)
			expect(inside, `${path} at ${width}`).toBe(true)
		}
	}
})

test.describe('while a message is on its way', () => {
	test.use({ viewport: DESKTOP })

	/** Holds the answer of the server back until the test asks for it. */
	async function holdAnswer(page: Page, result: { status: number; json: unknown }): Promise<{ sent: Sent[]; release: () => void }> {
		const sent: Sent[] = []
		let release = () => {}
		const held = new Promise<void>(resolve => (release = resolve))
		await page.route('**/api/contact', async route => {
			sent.push(route.request().postDataJSON())
			await held
			await route.fulfill(result)
		})
		return { sent, release }
	}

	test('the thanks show what was sent, not what was added meanwhile', async ({ page }) => {
		const { release } = await holdAnswer(page, OK)
		await open(page, '/contact')
		await fill(page)
		await submit(page).click()
		await expect(submit(page)).toHaveAttribute('aria-disabled', 'true')
		await field(page, 'message').fill('Added later.')
		release()
		await expect(page.locator('#brief h3')).toBeFocused()
		await expect(page.locator('#brief')).toContainText(VISITOR.message.split('\n')[0]!)
		await expect(page.locator('#brief')).not.toContainText('Added later.')
	})

	test('a change of the language takes the answer along, so nobody sends it twice', async ({ page, request }) => {
		const { form } = await texts(request, 'cs')
		const { sent, release } = await holdAnswer(page, OK)
		await open(page, '/contact')
		await fill(page)
		await submit(page).click()
		await page.locator('header a[href="/cs/contact"]').first().click()
		await expect(submit(page)).toHaveText(form.sendingLabel)
		// Forced, because Playwright would wait for a button marked as disabled, and a person taps it all the same.
		await submit(page).click({ force: true })
		release()
		await expect(page.locator('#brief h3')).toBeFocused()
		expect(sent).toHaveLength(1)
		await page.reload()
		await appReady(page)
		await expect(field(page, 'message')).toHaveValue('')
	})

	test('a failure after leaving the page is told on the way back', async ({ page }) => {
		const { release } = await holdAnswer(page, { status: 503, json: { ok: false, code: 'unavailable' } })
		await open(page, '/contact')
		await fill(page)
		await submit(page).click()
		await page.locator('header a[href="/"]').first().click()
		await expect(page).toHaveURL(/\/$/)
		release()
		await page.goBack()
		await expect(alert(page)).toBeVisible()
		await expectFilled(page)
	})
})

test.describe('refused without JavaScript', () => {
	test.use({ javaScriptEnabled: false })

	for (const [name, message] of [
		['email', 'invalidEmail'],
		['deadline', 'invalidDate']
	] as const)
		test(`the page says what is wrong with ${name}`, async ({ page, request }) => {
			const { form } = await texts(request)
			// WebKit follows the upgrade to https on localhost, which only concerns scripts and styles here.
			await page.goto(`${BASE_URL}/contact?error=invalid&field=${name}#brief`)
			await expect(field(page, name)).toBeVisible()
			await expect(field(page, name)).toHaveAccessibleDescription(new RegExp(form.validation[message].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
			await expect(alert(page)).toBeVisible()
			await expect(alert(page)).not.toContainText(form.errorForbidden ?? form.errorMessage)
		})

	test('the page says how long a field may be', async ({ page, request }) => {
		const { form } = await texts(request)
		await page.goto(`${BASE_URL}/contact?error=too_long&field=email#brief`)
		await expect(field(page, 'email')).toHaveAccessibleDescription(form.validation.tooLong.replace('{max}', '254'))
	})

	test('a field nobody knows changes nothing', async ({ page, request }) => {
		const { form } = await texts(request)
		await page.goto(`${BASE_URL}/contact?error=invalid&field=password`)
		await expect(alert(page)).toContainText(form.errorForbidden || form.errorMessage)
	})
})

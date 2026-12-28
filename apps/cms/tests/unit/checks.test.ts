import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { calEventProblem, checked, headingOf, linkProblem, needed, webAddressProblem } from '../../src/hooks/content/checks'

const CONTENT = path.resolve(import.meta.dirname, '../../../../docs/redesign/content')
const COPY = ['copy.en.json', 'copy.cs.json', 'base/globals.json'].map(file => JSON.parse(fs.readFileSync(path.join(CONTENT, file), 'utf8')) as unknown)

/** Every filled value stored under one of the keys, at any depth of the copy files. */
function valuesOf(...keys: string[]): string[] {
	const found = new Set<string>()
	const visit = (value: unknown, key = ''): void => {
		if (typeof value === 'string' && value && keys.includes(key)) found.add(value)
		if (Array.isArray(value)) for (const item of value) visit(item, key)
		else if (typeof value === 'object' && value !== null) for (const [name, item] of Object.entries(value)) visit(item, name)
	}
	for (const file of COPY) visit(file)
	return [...found]
}

const options = (more: object = {}) => ({ req: { locale: 'en', t: (key: string) => key, payload: { config: {} } }, ...more }) as never

describe('the target of a link', () => {
	it('may be everything the site links to today', () => {
		const links = valuesOf('href', 'ctaHref', 'moreHref')
		expect(links).toEqual(expect.arrayContaining(['/#work', '/feed.xml', '/projects/ohlidame', 'mailto:contact@jankominek.com', 'https://uzo.com']))
		expect(links.filter(link => linkProblem(link))).toEqual([])
	})

	it.each(['/', '#brief', 'http://example.com', 'mailto:jan@example.com?subject=Hello', ' /contact '])('may be %j', link =>
		expect(linkProblem(link)).toBeNull()
	)

	it.each([
		'contcat',
		'example.com',
		'www.example.com',
		'//example.com',
		'#',
		'https://',
		'mailto:jan',
		'javascript:alert(1)',
		'/my page',
		'https:/example.com'
	])('may not be %j', link => expect(linkProblem(link)).toMatch(/^Start with \//))
})

describe('an address outside the site', () => {
	it('may be every one in use today', () => {
		const addresses = valuesOf('linkedinUrl', 'siteUrl', 'allRecommendationsUrl')
		expect(addresses).toContain('https://jankominek.com')
		expect(addresses.filter(address => webAddressProblem(address))).toEqual([])
	})

	it.each(['/contact', 'linkedin.com/in/jan', 'mailto:jan@example.com'])('may not be %j', address => expect(webAddressProblem(address)).not.toBeNull())
})

describe('the Cal.com event', () => {
	it('may be the one in use today', () => {
		const events = valuesOf('calLink')
		expect(events).toHaveLength(1)
		expect(events.filter(event => calEventProblem(event))).toEqual([])
	})

	it.each(['https://cal.com/jan/30min', 'cal.com:jan/30min', '/jan/30min', 'jan', 'jan/', 'jan/30 min'])('may not be %j', event =>
		expect(calEventProblem(event)).toMatch(/after cal\.com\//)
	)
})

describe('a checked field', () => {
	const validate = checked(linkProblem)

	it('may stay empty when it is optional', async () => {
		expect(await validate(undefined, options())).toBe(true)
		expect(await validate('', options())).toBe(true)
	})

	it('may not stay empty when it is required', async () => {
		expect(await validate('', options({ required: true }))).toBe('validation:required')
	})

	it('says what is wrong with the value', async () => {
		expect(await validate('contcat', options())).toMatch(/^Start with \//)
		expect(await validate('/contact', options())).toBe(true)
	})
})

it('refuses an empty text that the page needs', () => {
	const validate = needed('Write the headline.')
	expect(validate(' \n', options())).toBe('Write the headline.')
	expect(validate(null, options())).toBe('Write the headline.')
	expect(validate('From empty repo\nto production.', options())).toBe(true)
})

describe('the heading of a list', () => {
	const validate = headingOf('faq')
	const page = (language: string, faq: unknown[] | null, locale: string) => options({ data: { language, faq }, req: { locale } })

	it('is needed once the list has a row', () => {
		expect(validate('', page('both', [{}], 'en'))).toMatch(/^Write a heading/)
		expect(validate('Questions', page('both', [{}], 'en'))).toBe(true)
		expect(validate('', page('both', [], 'en'))).toBe(true)
		expect(validate(undefined, page('both', null, 'en'))).toBe(true)
	})

	it('may be missing in Czech, where the English one shows', () => expect(validate('', page('both', [{}], 'cs'))).toBe(true))

	it('is asked for in the language of a page that has only one', () => {
		expect(validate('', page('cs', [{}], 'en'))).toBe(true)
		expect(validate('', page('cs', [{}], 'cs'))).toMatch(/^Write a heading/)
	})
})

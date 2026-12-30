import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { normalizePath } from '@portfolio/content/addresses'
import { Redirects } from '../../src/collections/redirects'
import { isBuiltIn, redirectToProblem, slugProblem } from '../../src/hooks/addresses'

const WEB = path.resolve(import.meta.dirname, '../../../web')

describe('slugs', () => {
	it.each(['deeptrace', 'corac_sith', '61-days', 'a', 'x'.repeat(120)])('takes %s', slug => {
		expect(slugProblem(slug, 'posts')).toBeNull()
	})

	it.each(['MyPost', 'článek', 'two words', ' lead', 'a/b', 'a?b', '..', 'a.b', '', 'x'.repeat(121)])('refuses %j', slug => {
		expect(slugProblem(slug, 'posts')).toMatch(/small letters/)
	})

	it('keeps the addresses the web answers itself away from pages, but not from posts', () => {
		const pages = fs.readdirSync(path.join(WEB, 'app/pages')).map(name => name.replace(/\.vue$/, ''))
		const taken = pages.filter(name => /^[a-z]+$/.test(name) && name !== 'index')
		expect(taken).toContain('contact')
		for (const slug of [...taken, 'cs', 'api', 'media']) expect(slugProblem(slug, 'pages'), slug).toMatch(/already uses/)
		expect(slugProblem('contact', 'posts')).toBeNull()
		expect(slugProblem('now', 'pages')).toBeNull()
	})
})

it.each([
	['/\\[', '/['],
	['/\t/[', '/['],
	['\\', '\\'],
	['/\\other.test/page', '/other.test/page'],
	['//other.test/Page/', '/other.test/page']
])('%j is an address of this site', (typed, stored) => expect(normalizePath(typed)).toBe(stored))

describe('addresses of the site', () => {
	it('knows every file the web serves', () => {
		const files = fs
			.readdirSync(path.join(WEB, 'server/routes'), { recursive: true, encoding: 'utf8' })
			.map(name => name.replaceAll('\\', '/'))
			.filter(name => /\.\w+\.get\.ts$/.test(name))
			.map(name => `/${name.replace(/\.get\.ts$/, '')}`)
		const assets = fs.readdirSync(path.join(WEB, 'public')).map(name => `/${name}`)
		expect(files).toContain('/cs/cv.pdf')
		for (const address of [...files, ...assets]) expect(isBuiltIn(address), address).toBe(true)
	})

	it.each(['/', '/cs', '/contact', '/cs/contact', '/media/a.png', '/_nuxt/x.js'])('counts %s', address => expect(isBuiltIn(address)).toBe(true))
	it.each(['/projects', '/projects/old', '/cs/old', '/now', '/contacts'])('leaves %s', address => expect(isBuiltIn(address)).toBe(false))
})

describe('redirects', () => {
	type AnyField = {
		name: string
		defaultValue?: unknown
		validate: (...args: unknown[]) => unknown
		hooks: { beforeValidate: ((args: unknown) => unknown)[] }
	}
	const field = (name: string) => Redirects.fields.find(entry => 'name' in entry && entry.name === name) as unknown as AnyField
	const store = (value: string) => field('from').hooks.beforeValidate[0]!({ value })
	const from = (value: string) => field('from').validate(value, {})
	const to = (value: string, source = '/old') => field('to').validate(value, { siblingData: { from: source } })

	it.each([
		['/Foo', '/foo'],
		['/foo/', '/foo'],
		['/foo?x=1#y', '/foo'],
		[' /foo ', '/foo'],
		['//foo//bar', '/foo/bar'],
		['/článek', '/%c4%8dl%c3%a1nek'],
		['/Files/CV_08.pdf', '/files/cv_08.pdf'],
		['/', '/']
	])('stores %j as %s', (value, stored) => expect(store(value)).toBe(stored))

	it('refuses an address the site has', () => {
		for (const value of ['/', '/contact', '/Contact/', '/cs/privacy', '/robots.txt', '/media/a.png'])
			expect(from(value), value).toMatch(/cannot be redirected/)
		for (const value of ['foo', 'https://site.test/foo', '']) expect(from(value), value).toMatch(/Start with \//)
		expect(from('/projects/corac_sith')).toBe(true)
	})

	it.each(['/resume', '/', '/blog/a?b=1#c', 'https://example.com/x', '/cv.pdf'])('sends to %s', value => expect(to(value)).toBe(true))
	it.each(['', ' ', 'contact', '//evil.example', 'javascript:alert(1)', 'http://example.com', '/a b', '/a\\b', '/a\nb', 'https://', 'https:///x'])(
		'refuses the target %j',
		value => expect(to(value)).toMatch(/Start with one \//)
	)

	it('refuses a redirect to itself however it is written', () => {
		for (const value of ['/old', '/OLD/', '/old?x=1']) expect(to(value), value).toMatch(/same address/)
		expect(to('/old', '/OLD/')).toMatch(/same address/)
		expect(redirectToProblem('https://site.test/old', '/old', 'https://site.test')).toMatch(/same address/)
		expect(redirectToProblem('https://other.test/old', '/old', 'https://site.test')).toBeNull()
	})
})

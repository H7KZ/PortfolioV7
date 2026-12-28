import type { Field } from 'payload'
import { describe, expect, it } from 'vitest'
import { Experience } from '../../src/collections/experience'
import { Pages } from '../../src/collections/pages'
import { Posts } from '../../src/collections/posts'
import { Projects } from '../../src/collections/projects'
import { Services } from '../../src/collections/services'
import { Testimonials } from '../../src/collections/testimonials'
import { Blog } from '../../src/globals/blog'
import { Contact } from '../../src/globals/contact'
import { ContactForm } from '../../src/globals/contact-form'
import { Errors } from '../../src/globals/errors'
import { Footer } from '../../src/globals/footer'
import { Home } from '../../src/globals/home'
import { Privacy, Terms } from '../../src/globals/legal'
import { Navigation } from '../../src/globals/navigation'
import { ProjectPage } from '../../src/globals/project-page'
import { Resume } from '../../src/globals/resume'
import { Site } from '../../src/globals/site'

interface Named {
	path: string
	name: string
	type: string
	label?: unknown
	required?: boolean
	hidden: boolean
	description?: unknown
	validate?: (value: unknown, options: unknown) => unknown
}

/** Every field with a value, at any depth. What stands inside something hidden is hidden too. */
function fieldsOf(fields: Field[], path: string, hidden = false): Named[] {
	return fields.flatMap(field => {
		if (field.type === 'ui') return []
		if (field.type === 'tabs') return field.tabs.flatMap(tab => fieldsOf(tab.fields, path, hidden))
		const isHidden = hidden || Boolean(field.admin?.hidden)
		if (!('name' in field) || !field.name) return 'fields' in field ? fieldsOf(field.fields, path, isHidden) : []
		const own = { ...field, path: `${path}.${field.name}`, hidden: isHidden, description: field.admin?.description } as Named
		return [own, ...('fields' in field ? fieldsOf(field.fields, own.path, isHidden) : [])]
	})
}

const ENTITIES = [
	...[Experience, Pages, Posts, Projects, Services, Testimonials],
	...[Blog, Contact, ContactForm, Errors, Footer, Home, Privacy, Terms, Navigation, ProjectPage, Resume, Site]
]
const all = ENTITIES.flatMap(({ slug, fields }) => fieldsOf(fields, slug))
const visible = all.filter(field => !field.hidden)
const paths = (fields: Named[]) => fields.map(({ path }) => path)

describe('the forms', () => {
	it('say at every text where it shows', () => {
		const texts = visible.filter(({ type }) => ['text', 'textarea', 'richText'].includes(type))
		expect(texts.length).toBeGreaterThan(200)
		expect(paths(texts.filter(({ description }) => !description))).toEqual([])
	})

	it('use plain words instead of the names in the code', () => {
		// Payload makes the label from the name when there is none, so "ctaLabel" would read "Cta Label".
		const unlabelled = visible.filter(({ name, label }) => label === undefined && /[a-z][A-Z]|lede|kicker/.test(name))
		expect(paths(unlabelled)).toEqual([])
		expect(visible.filter(({ label }) => /\b(lede|kicker|cta|eyebrow|value prop|placeholder)\b/i.test(String(label))).map(({ path }) => path)).toEqual([])
	})

	it('check every link', async () => {
		const links = visible.filter(({ name, type }) => type === 'text' && /href$|url$/i.test(name))
		expect(links.length).toBeGreaterThan(15)
		const options = { req: { locale: 'en', t: (key: string) => key, payload: { config: {} } } }
		for (const { path, validate } of links) expect(await validate?.('contcat', options), path).toEqual(expect.any(String))
	})

	it('say what is wrong without a colon, after which Payload would show a list of fields', async () => {
		const options = { data: {}, req: { locale: 'en', t: () => 'Required', payload: { config: {} } } }
		const messages = await Promise.all(visible.flatMap(({ validate }) => ['Not valid!', ''].map(value => validate?.(value, options))))
		const problems = messages.filter(message => typeof message === 'string')
		expect(problems.length).toBeGreaterThan(20)
		expect(problems.filter(problem => problem.includes(':'))).toEqual([])
	})

	it('name no field with a comma, at which Payload cuts the list of wrong fields', () => {
		expect(visible.filter(({ label }) => String(label).includes(',')).map(({ path }) => path)).toEqual([])
	})

	it('never stop a save because of a field that nobody sees', () => {
		const blocking = all.filter(({ hidden, required, validate }) => hidden && required && validate?.(null, {}) !== true)
		expect(paths(blocking)).toEqual([])
	})

	it.each([
		...['home.headline', 'navigation.wordmark', 'project-page.architectureLabel', 'project-page.closeLabel', 'errors.backLabel'],
		...['success.title', 'success.titleNoName', 'validation.summaryOne', 'validation.summaryMany'].map(name => `contact-form.${name}`)
	])('do not accept an empty %s', async path => {
		const field = visible.find(entry => entry.path === path)!
		expect(field.required === true || typeof (await field.validate?.('', {})) === 'string').toBe(true)
	})

	it.each(['resume.hireCta', 'resume.hireCta.label', 'resume.hireCta.href', 'blog.label', 'blog.rssLabel', 'services.label', 'services.chips'])(
		'do not offer %s, which no page shows',
		path => expect(all.find(entry => entry.path === path)?.hidden).toBe(true)
	)

	it('do not take two boxes of a diagram with one name', () => {
		const { validate } = all.find(({ path }) => path === 'projects.architecture.nodes.key')!
		const data = { architecture: { nodes: [{ key: 'api' }, { key: 'web' }, { key: 'web' }] } }
		const options = { data, req: { t: (key: string) => key, payload: { config: {} } } }
		expect(validate!('api', options)).toBe(true)
		expect(validate!('web', options)).toMatch(/^Another box/)
	})

	it('warn before the language is switched wherever nothing is saved while typing', () => {
		const warned = ENTITIES.filter(({ admin }) => /Save before you switch the language/.test(String(admin?.description))).map(({ slug }) => slug)
		expect(warned.sort()).toEqual(
			ENTITIES.filter(({ versions }) => !(versions as { drafts?: unknown }).drafts)
				.map(({ slug }) => slug)
				.sort()
		)
		expect(warned).toEqual(expect.arrayContaining(['contact-form', 'errors', 'project-page', 'site']))
	})

	it('begin a post with what every post needs', () => {
		const top = Posts.fields.flatMap(field =>
			'name' in field && field.admin && 'position' in field.admin && field.admin.position ? [] : 'name' in field ? [field.name] : []
		)
		expect(top.slice(0, 6)).toEqual(['title', 'slug', 'date', 'thumbnail', 'description', 'content'])
	})
})

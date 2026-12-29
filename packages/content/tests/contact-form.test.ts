import { describe, expect, it } from 'vitest'
import { buildContactSchema, contactFieldErrors, describeSelections, initialContactValues, type ContactFormConfig } from '../src/contact-form'

const options = [{ key: 'web', label: 'Website' }]
const select = { label: 'Choice', options }
const config = {
	budget: select,
	projectType: { ...select, label: 'Type' },
	hosting: select,
	support: select,
	priority: select,
	features: { ...select, label: 'Features' },
	technologies: select,
	assets: select,
	audiences: select,
	legals: select,
	validation: {
		required: 'required',
		invalidEmail: 'email',
		invalidDate: 'date',
		invalidOption: 'option',
		tooLong: 'max {max}',
		tooShort: 'short'
	}
} as unknown as ContactFormConfig

const valid = { ...initialContactValues(), fullName: 'Jana', email: 'jana@example.com', message: 'I need a website for my shop.' }
const errors = (values: object) => {
	const parsed = buildContactSchema(config).safeParse({ ...valid, ...values })
	return parsed.success ? {} : contactFieldErrors(parsed.error)
}

describe('contact form schema', () => {
	it('accepts the three required fields alone', () => expect(errors({})).toEqual({}))
	it('names what is wrong in the words of the CMS', () => {
		expect(errors({ fullName: ' ' })).toEqual({ fullName: 'required' })
		expect(errors({ email: 'jana@' })).toEqual({ email: 'email' })
		expect(errors({ message: 'too short' })).toEqual({ message: 'short' })
	})
	it('says nothing instead of English words of its own when the CMS has no sentence', () => {
		const silent = { ...config, validation: {} } as unknown as ContactFormConfig
		const wrong = { fullName: 5, email: 'jana@', message: 'x'.repeat(6000), projectType: 'x'.repeat(1000), features: 'web', deadline: 'soon' }
		const parsed = buildContactSchema(silent).safeParse({ ...valid, ...wrong })
		expect(contactFieldErrors(parsed.error!)).toEqual({ fullName: '', email: '', message: '', projectType: '', features: '', deadline: '' })
	})
	it('takes no half characters, which the database refuses', () => {
		const parsed = buildContactSchema(config).parse({ ...valid, message: `${valid.message} \ud83d`, projectType: '\ud800', features: ['\udc00', '😀'] })
		expect(parsed.message).toBe(`${valid.message} \ufffd`)
		expect([parsed.projectType, parsed.features]).toEqual(['\ufffd', ['\ufffd', '😀']])
	})
	it('refuses a message over the limit instead of cutting it', () => {
		expect(errors({ message: 'x'.repeat(5000) })).toEqual({})
		expect(errors({ message: 'x'.repeat(5001) })).toEqual({ message: 'max 5000' })
	})
	it('takes keys and as many choices as the form can offer, and explains more in the right words', () => {
		expect(errors({ projectType: 'x'.repeat(50), features: Array(20).fill('web') })).toEqual({})
		expect(errors({ projectType: 'x'.repeat(51) })).toEqual({ projectType: 'max 50' })
		expect(errors({ features: Array(21).fill('web') })).toEqual({ features: 'option' })
	})
	it('stores choices as the labels the visitor saw', () =>
		expect(describeSelections({ ...valid, projectType: 'web', features: ['web'] }, config)).toEqual({ Type: 'Website', Features: ['Website'] }))
	it('takes a plain calendar date as the deadline and nothing else', () => {
		for (const deadline of ['', '2027-05-01', '2028-02-29']) expect(errors({ deadline })).toEqual({})
		for (const deadline of ['20267-05-01', '+099999-01-01', '0000-01-01', '2027-02-29', '2027-13-01', '1', '2027-05-01T10:00', '2027-05-01 '])
			expect(errors({ deadline })).toEqual({ deadline: 'date' })
	})
	it('drops null bytes, which the database cannot store', () => {
		const parsed = buildContactSchema(config).parse({ ...valid, fullName: 'Ja\0na', message: `${valid.message}\0`, features: ['we\0b'] })
		expect(parsed).toMatchObject({ fullName: 'Jana', message: valid.message, features: ['web'] })
	})
	it('counts a line break as one character, however the browser sent it', () => {
		const lines = 'xxxx\r\n'.repeat(1000)
		expect(errors({ message: `${lines}x` })).toEqual({ message: 'max 5000' })
		expect(errors({ message: lines })).toEqual({})
	})
	it('keeps a choice the CMS no longer offers as text', () => {
		const values = { ...valid, projectType: 'gone', features: ['web', 'gone'], budget: 'gone' }
		expect(errors(values)).toEqual({})
		expect(describeSelections(values, config)).toEqual({ Type: 'gone', Features: ['Website', 'gone'] })
	})
	it('needs none of the optional fields, neither from the visitor nor from the CMS', () => {
		const { fullName, email, message } = valid
		const parsed = buildContactSchema(config).parse({ fullName, email, message })
		expect(parsed).toEqual({ ...initialContactValues(), fullName, email, message })
		const values = { ...valid, projectType: 'web', features: ['web'] }
		expect(describeSelections(values, { validation: config.validation } as unknown as ContactFormConfig)).toEqual({ projectType: 'web', features: ['web'] })
	})
	it('explains a value of the wrong type in the words of the CMS', () =>
		expect(errors({ fullName: 5, features: 'web', deadline: {} })).toEqual({ fullName: 'required', features: 'option', deadline: 'date' }))
	it('accepts exactly the addresses the CMS accepts', () => {
		for (const email of ['a+b@example.com', "o'brien@example.com", 'j&j@example.com', 'x@a.b.museum']) expect(errors({ email })).toEqual({})
		for (const email of ['jan@firma-.cz', 'jan@-firma.cz', 'a..b@example.com', 'jan@example', 'a b@example.com'])
			expect(errors({ email })).toEqual({ email: 'email' })
	})
})

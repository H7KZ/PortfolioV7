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
	it('refuses a message over the limit instead of cutting it', () => {
		expect(errors({ message: 'x'.repeat(5000) })).toEqual({})
		expect(errors({ message: 'x'.repeat(5001) })).toEqual({ message: 'max 5000' })
	})
	it('stores choices as the labels the visitor saw', () =>
		expect(describeSelections({ ...valid, projectType: 'web', features: ['web'] }, config)).toEqual({ Type: 'Website', Features: ['Website'] }))
})

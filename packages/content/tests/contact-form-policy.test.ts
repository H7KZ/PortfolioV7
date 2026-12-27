import { afterEach, expect, it, vi } from 'vitest'
import { buildContactSchema, initialContactValues, type ContactFormConfig } from '../src/contact-form'

afterEach(() => {
	vi.unstubAllGlobals()
})

it('checks the form without building code from text, which the script policy of the site forbids', () => {
	const build = vi.fn()
	vi.stubGlobal('Function', build)
	const select = { label: 'Choice', options: [] }
	const config = Object.fromEntries(
		['budget', 'projectType', 'hosting', 'support', 'priority', 'features', 'technologies', 'assets', 'audiences', 'legals'].map(name => [name, select])
	)
	const validation = { required: 'r', invalidEmail: 'e', invalidDate: 'd', invalidOption: 'o', tooLong: 'l', tooShort: 's' }
	const schema = buildContactSchema({ ...config, validation } as unknown as ContactFormConfig)
	const parsed = schema.safeParse({ ...initialContactValues(), fullName: 'Jana', email: 'jana@example.com', message: 'I need a website for my shop.' })
	expect(parsed.success).toBe(true)
	expect(build).not.toHaveBeenCalled()
})

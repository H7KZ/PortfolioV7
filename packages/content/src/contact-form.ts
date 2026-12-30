import { z } from 'zod'
import { OPTION_KEY_MAX } from './limits'
import type { ContactForm } from './payload-types'

// Zod would first try whether it may build code from text. The script policy of the site forbids that, and every try is a violation in the console.
z.config({ jitless: true })

export const SINGLE_SELECTS = ['projectType', 'hosting', 'support', 'priority'] as const
export const MULTI_SELECTS = ['features', 'technologies', 'assets', 'audiences', 'legals'] as const

export const MESSAGE_MIN_LENGTH = 20
export const MESSAGE_MAX_LENGTH = 5000

export type SingleSelect = (typeof SINGLE_SELECTS)[number]
export type MultiSelect = (typeof MULTI_SELECTS)[number]

export interface ContactFormValues {
	fullName: string
	email: string
	company: string
	message: string
	budget: string
	projectType: string
	features: string[]
	technologies: string[]
	assets: string[]
	audiences: string[]
	hosting: string
	support: string
	legals: string[]
	deadline: string
	priority: string
}

export type ContactFormErrors = Partial<Record<keyof ContactFormValues, string>>

export type ContactFormConfig = Omit<ContactForm, 'id' | 'updatedAt' | 'createdAt'>

export function initialContactValues(): ContactFormValues {
	return {
		fullName: '',
		email: '',
		company: '',
		message: '',
		budget: '',
		projectType: '',
		features: [],
		technologies: [],
		assets: [],
		audiences: [],
		hosting: '',
		support: '',
		legals: [],
		deadline: '',
		priority: ''
	}
}

/** What a visitor can pick in a field. A row the CMS holds without a key or a label is left out. */
export function choices(config: ContactFormConfig, field: SingleSelect | MultiSelect): { key: string; label: string }[] {
	return (config[field]?.options ?? []).flatMap(({ key, label }) => (key && label ? [{ key, label }] : []))
}

/** The pattern of Payload's own email field, so the form never accepts an address the CMS then refuses. */
const EMAIL =
	/^(?!.*\.\.)[\w!#$%&'*+/=?^`{|}~-](?:[\w!#$%&'*+/=?^`{|}~.-]*[\w!#$%&'*+/=?^`{|}~-])?@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}$/i

/** Postgres has no date before year 1. */
function isCalendarDate(value: string): boolean {
	return !value.startsWith('0000') && z.iso.date().safeParse(value).success
}

/** Postgres refuses null bytes and half characters, and a form post sends each line break as two characters. */
function clean(value: string): string {
	return value
		.replaceAll('\0', '')
		.replace(/\p{Surrogate}/gu, '\ufffd')
		.replaceAll('\r\n', '\n')
}

/**
 * Only the name, the email and the message are required. A choice is never compared with the options on offer: they
 * can change while the page is open, and a message must not be lost over one.
 */
export function buildContactSchema(config: ContactFormConfig) {
	const messages = config.validation
	/** A text the CMS does not have stays empty, or Zod would say it in English words of its own. */
	const say = (text: string | null | undefined) => ({ error: text ?? '' })
	const tooLong = (max: number) => say(messages.tooLong?.replace('{max}', String(max)))
	const text = (error: string) => z.string(say(error)).overwrite(clean)
	const option = () => text(messages.invalidOption).max(OPTION_KEY_MAX, tooLong(OPTION_KEY_MAX))
	const single = () => option().default('')
	const multi = () => z.array(option(), say(messages.invalidOption)).max(20, say(messages.invalidOption)).default([])

	return z.object({
		fullName: text(messages.required).trim().min(1, say(messages.required)).max(100, tooLong(100)),
		email: text(messages.required).trim().min(1, say(messages.required)).max(254, tooLong(254)).regex(EMAIL, say(messages.invalidEmail)),
		company: text(messages.required).trim().max(100, tooLong(100)).default(''),
		message: text(messages.required)
			.trim()
			.min(1, say(messages.required))
			.min(MESSAGE_MIN_LENGTH, say(messages.tooShort ?? messages.required))
			.max(MESSAGE_MAX_LENGTH, tooLong(MESSAGE_MAX_LENGTH)),
		budget: single(),
		projectType: single(),
		features: multi(),
		technologies: multi(),
		assets: multi(),
		audiences: multi(),
		hosting: single(),
		support: single(),
		legals: multi(),
		deadline: text(messages.invalidDate)
			.refine(value => value === '' || isCalendarDate(value), say(messages.invalidDate))
			.default(''),
		priority: single()
	})
}

export function contactFieldErrors(error: z.ZodError): ContactFormErrors {
	const errors: ContactFormErrors = {}
	for (const issue of error.issues) {
		const field = issue.path[0] as keyof ContactFormValues | undefined
		if (field && errors[field] === undefined) errors[field] = issue.message
	}
	return errors
}

/** The optional selections as the labels the visitor saw, so a stored submission stays readable after options change. A key without a label stays a key. */
export function describeSelections(values: ContactFormValues, config: ContactFormConfig): Record<string, string | string[]> {
	const name = (field: SingleSelect | MultiSelect): string => config[field]?.label ?? field
	const label = (field: SingleSelect | MultiSelect, key: string): string => choices(config, field).find(option => option.key === key)?.label ?? key
	const details: Record<string, string | string[]> = {}

	for (const field of SINGLE_SELECTS) {
		if (values[field]) details[name(field)] = label(field, values[field])
	}
	for (const field of MULTI_SELECTS) {
		if (values[field].length > 0) details[name(field)] = values[field].map(key => label(field, key))
	}
	return details
}

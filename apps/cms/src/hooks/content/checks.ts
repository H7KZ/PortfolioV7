import type { FieldHook, TextareaFieldValidation, TextFieldSingleValidation } from 'payload'
import { text as validateText } from 'payload/shared'

const LINK = /^(\/(?!\/)|#[^\s]|https?:\/\/[^\s/]|mailto:[^\s@]+@[^\s@])\S*$/i
const WEB_ADDRESS = /^https?:\/\/[^\s/]\S*$/i
const CAL_EVENT = /^[\w.-]+(\/[\w.-]+)+$/

// No message may contain a colon: where Payload shows one as a notice, it takes the rest for a list of fields and cuts it at every comma.

/** What is wrong with the target of a link, or null. */
export function linkProblem(value: string): string | null {
	if (LINK.test(value.trim())) return null
	return 'Start with / for a page of this site or # for a place on the same page, or paste the whole address of another site. For an e-mail address write mailto, a colon and the address, without spaces.'
}

/** For addresses that also leave the site as data, where a path of this site means nothing. */
export function webAddressProblem(value: string): string | null {
	return WEB_ADDRESS.test(value.trim()) ? null : 'Paste the whole address as the browser shows it, with "https" at the start.'
}

/** The site puts https://cal.com/ in front of the value. */
export function calEventProblem(value: string): string | null {
	return CAL_EVENT.test(value.trim()) ? null : 'Write only the part after cal.com/, for example jankominek/30min, without a / at the start.'
}

/** Payload's own check of a text field, then one of the above. An empty optional field is fine. */
export function checked(problem: (value: string) => string | null): TextFieldSingleValidation {
	return async (value, options) => {
		const valid = await validateText(value, options)
		if (valid !== true || typeof value !== 'string' || !value) return valid
		return problem(value) ?? true
	}
}

/** For a text the page cannot do without, in a column that allows an empty value. */
export function needed(message: string): TextFieldSingleValidation & TextareaFieldValidation {
	return (value: unknown) => (typeof value === 'string' ? value.trim() !== '' : Boolean(value)) || message
}

/** A list without its heading leaves an empty heading on the page. Czech may stay empty, because the English heading then shows there. */
export function headingOf(list: 'projects' | 'faq'): TextFieldSingleValidation {
	return (value, { data, req }) => {
		const page = data as { language?: string; projects?: unknown[] | null; faq?: unknown[] | null }
		const source = page.language === 'cs' ? 'cs' : 'en'
		if (value?.trim() || !page[list]?.length || req.locale !== source) return true
		return 'Write a heading for the list below, or remove everything from the list.'
	}
}

/** A copied address often brings a space along. */
export const trimmed: FieldHook = ({ value }) => (typeof value === 'string' ? value.trim() : value)

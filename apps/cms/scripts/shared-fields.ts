import type { FlattenedField } from 'payload'

type Json = Record<string, unknown>

const isEmpty = (value: unknown) => value === null || value === undefined || value === ''
const rows = (value: unknown) => (Array.isArray(value) ? value : []) as Json[]

export function same(a: unknown, b: unknown): boolean {
	if (isEmpty(a) && isEmpty(b)) return true
	if (typeof a === 'number' || typeof b === 'number') return Number(a) === Number(b)
	return a === b || (typeof a === 'object' && JSON.stringify(a) === JSON.stringify(b))
}

/** In full and with the non-breaking spaces that Czech copy gets, because two values that look the same would explain nothing. */
const visible = (value: unknown) => JSON.stringify(value).replaceAll('\u00a0', '\\u00a0')

/**
 * Fields the CMS stores once for both languages, but that `en` and `cs` set to different values. The language written last would win, and every
 * further run would change the value back and forth. A field only one of them sets is no conflict, because the other one leaves it as it is.
 */
export function sharedConflicts(fields: FlattenedField[], en: Json, cs: Json, prefix = ''): string[] {
	return fields.flatMap(field => {
		const [english, czech] = [en[field.name], cs[field.name]]
		if (('localized' in field && field.localized) || english === undefined || czech === undefined) return []
		const path = `${prefix}${field.name}`
		if (field.type === 'array') {
			const [first, second] = [rows(english), rows(czech)]
			if (first.length !== second.length) return [`${path}: ${first.length} rows in English, ${second.length} in Czech`]
			return first.flatMap((row, index) => sharedConflicts(field.flattenedFields, row, second[index]!, `${path}[${index}].`))
		}
		if (field.type === 'group' || field.type === 'tab') {
			return sharedConflicts(field.flattenedFields, (english ?? {}) as Json, (czech ?? {}) as Json, `${path}.`)
		}
		return same(english, czech) ? [] : [`${path}: ${visible(english)} in English, ${visible(czech)} in Czech`]
	})
}

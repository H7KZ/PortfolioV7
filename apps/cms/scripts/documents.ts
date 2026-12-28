import type { Payload } from 'payload'

export type Json = Record<string, unknown>
export type GlobalSlug = Parameters<Payload['updateGlobal']>[0]['slug']

export function isObject(value: unknown): value is Json {
	return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Array rows of the two languages belong together through their id, which exists only once the English rows are saved. Rich text has no such rows. */
export function withRowIds(stored: unknown, next: unknown): unknown {
	if (Array.isArray(next) && Array.isArray(stored)) {
		return next.map((row, index) => {
			const storedRow = stored[index]
			if (!isObject(row) || !isObject(storedRow)) return row
			return { ...(withRowIds(storedRow, row) as Json), id: storedRow.id }
		})
	}
	if (isObject(next) && isObject(stored) && !next.root) {
		return Object.fromEntries(Object.entries(next).map(([key, value]) => [key, withRowIds(stored[key], value)]))
	}
	return next
}

/** A global with drafts stays unpublished unless the write says otherwise. */
export function hasDrafts(payload: Payload, slug: GlobalSlug): boolean {
	const versions = payload.config.globals.find(global => global.slug === slug)?.versions
	return typeof versions === 'object' && Boolean(versions.drafts)
}

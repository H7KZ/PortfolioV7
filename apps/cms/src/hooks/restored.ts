import type { PayloadRequest } from 'payload'

/** "Restore as draft" hands the hooks the old version as it was, so it says published although nothing changes for visitors. */
export function isRestoredAsDraft({ context, query }: PayloadRequest): boolean {
	return Boolean(context.isRestoringVersion) && isOn(query?.draft)
}

/** A switch in the address. Payload turns the text into a boolean in place before it runs an operation, but not everywhere. */
export function isOn(value: unknown): boolean {
	return value === true || value === 'true'
}

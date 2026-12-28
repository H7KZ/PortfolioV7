import type { PayloadRequest } from 'payload'

/** "Restore as draft" hands the hooks the old version as it was, so it says published although nothing changes for visitors. */
export function isRestoredAsDraft({ context, query }: PayloadRequest): boolean {
	return Boolean(context.isRestoringVersion) && query?.draft === 'true'
}

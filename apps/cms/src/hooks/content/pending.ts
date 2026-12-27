type Values = Record<string, unknown>

/** What the CMS keeps for itself or makes from the rest. Rows get new ids when a version is written. */
const OWN_KEYS = ['id', 'createdAt', 'updatedAt', 'deletedAt', '_status', 'globalType']

/** The value without own keys and without anything empty, which a version may store as null and the document not at all. */
function content(value: unknown): unknown {
	if (Array.isArray(value)) return value.length ? value.map(content) : undefined
	if (typeof value !== 'object' || value === null) return value === null || value === '' ? undefined : value
	const filled = Object.keys(value)
		.filter(key => !OWN_KEYS.includes(key) && !key.endsWith('Html'))
		.sort()
		.map(key => [key, content((value as Values)[key])] as const)
		.filter(([, inside]) => inside !== undefined)
	return filled.length ? Object.fromEntries(filled) : undefined
}

/**
 * Whether the newest version holds something that visitors do not see. Its status cannot tell: after publishing one language Payload leaves a
 * version marked as a draft on top, also when nothing in it differs. Both have to be read with `locale: 'all'`.
 */
export function isPending(newest: object, online: object | undefined): boolean {
	if (!online || (online as Values)._status === 'draft') return true
	return JSON.stringify(content(newest)) !== JSON.stringify(content(online))
}

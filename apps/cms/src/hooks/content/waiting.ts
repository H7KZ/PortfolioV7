import type { Payload, TypedUser } from 'payload'
import { readMissingCzech, TRANSLATED } from './translations'

const DAY_MS = 24 * 60 * 60 * 1000

/** A number with the admin page that lists what was counted. Never a name, an address or a text: the dashboard is the first thing on screen. */
export interface Count {
	label: string
	count: number
	path: `/${string}`
}

export interface Waiting {
	messages: Count
	drafts: Count[]
	czech: Count[]
}

function listPath(collection: string, conditions: Record<string, string>, locale?: string): `/${string}` {
	const params = new URLSearchParams(Object.entries(conditions).map(([condition, value]) => [`where[or][0][and][0]${condition}`, value]))
	if (locale) params.set('locale', locale)
	return `/collections/${collection}?${params}`
}

const text = (label: unknown, slug: string) => (typeof label === 'string' ? label : slug)

/** What Jan should look at next. Reads with the rights of the signed-in person. */
export async function readWaiting(payload: Payload, user: TypedUser | undefined, now = Date.now()): Promise<Waiting> {
	const { collections, globals } = payload.config
	const own = { user, overrideAccess: false, depth: 0 }
	const plural = (slug: string) => text(collections.find(collection => collection.slug === slug)?.labels.plural, slug)
	const since = new Date(now - 7 * DAY_MS).toISOString()

	const [messages, drafts, pages, czech] = await Promise.all([
		payload.count({ ...own, collection: 'contact-submissions', where: { createdAt: { greater_than: since } } }),
		Promise.all(
			collections
				.filter(({ versions }) => versions?.drafts)
				.map(async ({ slug }) => {
					// A count would miss a published entry with newer, unpublished changes.
					const { totalDocs } = await payload.find({ ...own, collection: slug, draft: true, limit: 1, where: { _status: { equals: 'draft' } } })
					return { label: plural(slug), count: totalDocs, path: listPath(slug, { '[_status][equals]': 'draft' }) }
				})
		),
		Promise.all(
			globals
				.filter(({ versions }) => versions?.drafts)
				.map(async ({ slug, label }) => {
					const { _status } = (await payload.findGlobal({ ...own, slug, draft: true })) as { _status?: string }
					return { label: text(label, slug), count: _status === 'draft' ? 1 : 0, path: `/globals/${slug}` as const }
				})
		),
		Promise.all(
			TRANSLATED.map(async slug => {
				const ids = [...(await readMissingCzech(payload, slug))].filter(([, missing]) => missing.length).map(([id]) => id)
				const conditions = Object.fromEntries(ids.map((id, index) => [`[id][in][${index}]`, String(id)]))
				return { label: plural(slug), count: ids.length, path: listPath(slug, conditions, 'cs') }
			})
		)
	])

	const some = (counts: Count[]) => counts.filter(({ count }) => count > 0)
	return {
		messages: {
			label: 'New messages in the last 7 days',
			count: messages.totalDocs,
			path: listPath('contact-submissions', { '[createdAt][greater_than]': since })
		},
		drafts: some([...drafts, ...pages]),
		czech: some(czech)
	}
}

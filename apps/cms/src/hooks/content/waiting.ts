import type { Payload, TypedUser } from 'payload'
import { isPending } from './pending'
import { readCzech, TRANSLATED } from './translations'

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

/** Opens the list with exactly these entries. */
function entriesPath(collection: string, ids: (number | string)[], locale?: string): `/${string}` {
	return listPath(collection, Object.fromEntries(ids.map((id, index) => [`[id][in][${index}]`, String(id)])), locale)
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
					const read = (draft: boolean) => payload.find({ ...own, collection: slug, draft, locale: 'all', pagination: false })
					const [newest, published] = await Promise.all([read(true), read(false)])
					const online = new Map(published.docs.map(doc => [doc.id, doc]))
					const ids = newest.docs.filter(doc => isPending(doc, online.get(doc.id))).map(({ id }) => id)
					return { label: plural(slug), count: ids.length, path: entriesPath(slug, ids) }
				})
		),
		Promise.all(
			globals
				.filter(({ versions }) => versions?.drafts)
				.map(async ({ slug, label }) => {
					const read = (draft: boolean) => payload.findGlobal({ ...own, slug, draft, locale: 'all' })
					const [newest, online] = await Promise.all([read(true), read(false)])
					return { label: text(label, slug), count: isPending(newest, online) ? 1 : 0, path: `/globals/${slug}` as const }
				})
		),
		Promise.all(
			TRANSLATED.map(async slug => {
				const ids = [...(await readCzech(payload, slug))].filter(([, { missing }]) => missing.length).map(([id]) => id)
				return { label: plural(slug), count: ids.length, path: entriesPath(slug, ids, 'cs') }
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

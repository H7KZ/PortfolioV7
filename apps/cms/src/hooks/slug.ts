import { isolateObjectProperty, type CollectionBeforeChangeHook, type PayloadRequest, type TextFieldSingleValidation } from 'payload'
import { text as validateText } from 'payload/shared'
import { normalizePath } from '@portfolio/content/addresses'
import { isBuiltIn, slugProblem } from './addresses'
import { isRestoredAsDraft } from './restored'

type SlugCollection = 'pages' | 'posts' | 'projects'

const PREFIX: Record<SlugCollection, string> = { pages: '/', posts: '/blog/', projects: '/projects/' }

/** The published slug and whether visitors can open it. The newest version may be a draft, so only the document itself knows. */
async function published(req: PayloadRequest, collection: SlugCollection, id: number | string): Promise<{ slug: string; isInBin: boolean } | null> {
	const doc = await req.payload.findByID({
		collection,
		id,
		depth: 0,
		draft: false,
		trash: true,
		disableErrors: true,
		select: { slug: true, _status: true, deletedAt: true },
		// The Local API writes its own locale into the request it is given.
		req: isolateObjectProperty(req, ['locale', 'fallbackLocale'])
	})
	return doc?._status === 'published' ? { slug: doc.slug as string, isInBin: Boolean(doc.deletedAt) } : null
}

/** An address from before this rule stays valid until it is changed, otherwise nothing else in that document could be saved. */
export const validateSlug: TextFieldSingleValidation = async (value, options) => {
	const valid = validateText(value, options)
	if (valid !== true) return valid
	const collection = options.collectionSlug as SlugCollection
	const problem = slugProblem(value!, collection)
	if (!problem) return true
	const isUnchanged = options.id !== undefined && (await published(options.req, collection, options.id))?.slug === value
	return isUnchanged || problem
}

/**
 * Keeps old links alive when a published document gets another slug. The redirect is temporary, because a browser remembers a permanent
 * one even after the slug is changed back. A row at the address the document takes is removed: it would hide the document or close a loop.
 */
export const redirectOldSlug: CollectionBeforeChangeHook = async ({ collection, data, originalDoc, req }) => {
	const slug = data.slug as string | undefined
	const kind = collection.slug as SlugCollection
	if (data._status !== 'published' || data.deletedAt || !slug || slugProblem(slug, kind) || isRestoredAsDraft(req)) return data

	const old = originalDoc?.id ? await published(req, kind, originalDoc.id) : null
	const before = old && !old.isInBin ? old.slug : null
	if (before === slug) return data

	const own = isolateObjectProperty(req, ['locale', 'fallbackLocale'])
	const to = `${PREFIX[kind]}${slug}`
	await req.payload.delete({ collection: 'redirects', where: { from: { in: [to, `/cs${to}`] } }, req: own })

	const from = before && normalizePath(`${PREFIX[kind]}${before}`)
	if (!from || from === to || isBuiltIn(from)) return data
	const { docs } = await req.payload.find({ collection: 'redirects', where: { from: { equals: from } }, limit: 1, depth: 0, req: own })
	const row = { from, to, permanent: false }
	if (docs[0]) await req.payload.update({ collection: 'redirects', id: docs[0].id, data: row, req: own })
	else await req.payload.create({ collection: 'redirects', data: row, req: own })
	return data
}

import { APIError, isolateObjectProperty, type CollectionConfig, type CollectionSlug, type GlobalConfig, type GlobalSlug, type PayloadRequest } from 'payload'
import { isPending } from './content/pending'

interface Args {
	id?: number | string
	data?: Record<string, unknown>
	draft?: boolean
}

const UNFINISHED =
	'This has changes that are not published yet, and an edit now would mix with them. Send draft: true to add to the draft, or ask a person to publish or discard it in the admin first.'

async function isUnfinished(req: PayloadRequest, target: { collection: string; id: number | string } | { global: string }): Promise<boolean> {
	const read = (draft: boolean) => {
		// The Local API writes its own locale into the request it is given.
		const own = { depth: 0, draft, locale: 'all' as const, req: isolateObjectProperty(req, ['locale', 'fallbackLocale']) }
		return 'global' in target
			? req.payload.findGlobal({ ...own, slug: target.global as GlobalSlug })
			: req.payload.findByID({ ...own, collection: target.collection as CollectionSlug, id: target.id })
	}
	return isPending(await read(true), await read(false))
}

/** Payload would take a page offline when an edit without a status meets an unfinished draft, so the status never depends on what the draft says. */
async function withStatus(args: Args, unfinished: () => Promise<boolean>): Promise<Args> {
	const { _status, ...data } = args.data ?? {}
	if (args.draft) return { ...args, data }
	if (await unfinished()) throw new APIError(UNFINISHED, 409, null, true)
	return { ...args, data: { ...data, _status: 'published' } }
}

/** An assistant edits one document at a time and cannot put any in the bin or take it offline. */
export function guardCollection(collection: CollectionConfig): CollectionConfig {
	const hasDrafts = typeof collection.versions === 'object' && Boolean(collection.versions.drafts)
	return {
		...collection,
		hooks: {
			...collection.hooks,
			beforeOperation: [
				...(collection.hooks?.beforeOperation ?? []),
				async ({ args, operation, req }) => {
					if (req.payloadAPI !== 'MCP' || (operation !== 'create' && operation !== 'update')) return args
					const edit = args as Args
					if (edit.data?.deletedAt) throw new APIError('Documents cannot be put in the bin from here.', 403, null, true)
					if (operation === 'create') return args
					const { id } = edit
					if (!id) throw new APIError('Name one document by its id.', 400, null, true)
					return hasDrafts ? ((await withStatus(edit, () => isUnfinished(req, { collection: collection.slug, id }))) as typeof args) : args
				}
			]
		}
	}
}

export function guardGlobal(global: GlobalConfig): GlobalConfig {
	if (typeof global.versions !== 'object' || !global.versions.drafts) return global
	return {
		...global,
		hooks: {
			...global.hooks,
			beforeOperation: [
				...(global.hooks?.beforeOperation ?? []),
				async ({ args, operation, req }) =>
					req.payloadAPI === 'MCP' && operation === 'update' ? withStatus(args as Args, () => isUnfinished(req, { global: global.slug })) : args
			]
		}
	}
}

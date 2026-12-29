import { isolateObjectProperty, type CollectionSlug, type FlattenedField, type GlobalSlug, type PayloadRequest } from 'payload'

interface File {
	id: number
	filename: string
	/** Looks only for the address in texts and in the copies of other pictures. A field that shows the file follows it to a new address. */
	byAddress?: boolean
}

type Json = Record<string, unknown>

function label(field: FlattenedField): string {
	return 'label' in field && typeof field.label === 'string' ? field.label : field.name
}

function idOf(value: unknown): unknown {
	const target = typeof value === 'object' && value !== null && 'relationTo' in value ? (value as Json).value : value
	return typeof target === 'object' && target !== null ? (target as Json).id : target
}

function pointsAtMedia(field: FlattenedField): boolean {
	return (field.type === 'upload' || field.type === 'relationship') && [field.relationTo].flat().includes('media')
}

/** An address can be written with or without the codes of its letters, and the codes in small or capital letters. */
function decoded(text: string): string {
	return text.replace(/(?:%[0-9a-f]{2})+/gi, codes => {
		try {
			return decodeURIComponent(codes)
		} catch {
			return codes
		}
	})
}

/** Whether rich text shows the file, or any text links to its address. */
function mentions(value: unknown, file: File): boolean {
	if (typeof value === 'string') return decoded(value).includes(`/media/${file.filename}`)
	if (typeof value !== 'object' || value === null) return false
	const node = value as Json
	if (node.type === 'upload' && node.relationTo === 'media') return !file.byAddress && idOf(node.value) === file.id
	return Object.values(value).some(nested => mentions(nested, file))
}

/** The fields of one document that use the file, as the editor sees them named. `data` holds every language, as `locale: 'all'` returns it. */
export function fieldsUsing(file: File, fields: FlattenedField[], data: Json, insideLocalized = false): string[] {
	return fields.flatMap(field => {
		// Nobody could take the file out of a field that the admin does not show.
		if (field.admin && 'hidden' in field.admin && field.admin.hidden) return []
		const stored = data[field.name]
		if (stored === null || stored === undefined) return []
		const isPerLocale = 'localized' in field && Boolean(field.localized) && !insideLocalized
		const values: unknown[] = isPerLocale && typeof stored === 'object' ? Object.values(stored) : [stored]

		if ('flattenedFields' in field) {
			const inside = values.flat().flatMap(row => fieldsUsing(file, field.flattenedFields, (row ?? {}) as Json, insideLocalized || isPerLocale))
			return [...new Set(inside)].map(name => `${label(field)} > ${name}`)
		}
		const isUsed = pointsAtMedia(field) ? !file.byAddress && values.flat().some(value => idOf(value) === file.id) : mentions(values, file)
		return isUsed ? [label(field)] : []
	})
}

const SKIPPED = ['media', 'users', 'contact-submissions']

/** Every place that uses the file, in published documents, drafts and the bin. */
export async function findUses(req: PayloadRequest, file: File): Promise<string[]> {
	const { payload } = req
	// The Local API writes its own locale into the request it is given.
	const own = isolateObjectProperty(req, ['locale', 'fallbackLocale'])
	const uses = new Map<string, string>()
	/** The published use comes first, so "draft" is only said when nothing visible uses the file. */
	const add = (name: string, fields: string[], note: string) => {
		for (const field of fields) if (!uses.has(`${name}|${field}`)) uses.set(`${name}|${field}`, `${name}, ${field}${note}`)
	}

	for (const collection of payload.config.collections) {
		if (SKIPPED.includes(collection.slug) || collection.slug.startsWith('payload-')) continue
		for (const draft of collection.versions?.drafts ? [false, true] : [false]) {
			const { docs } = await payload.find({
				collection: collection.slug as CollectionSlug,
				locale: 'all',
				depth: 0,
				pagination: false,
				draft,
				trash: true,
				req: own
			})
			for (const doc of docs as unknown as Json[]) {
				const title = doc[collection.admin.useAsTitle ?? 'id']
				const name = typeof title === 'object' && title !== null ? ((title as Json).en ?? (title as Json).cs) : title
				const kind = typeof collection.labels.singular === 'string' ? collection.labels.singular : collection.slug
				const note = doc.deletedAt ? ' (in the bin)' : draft ? ' (draft)' : ''
				add(`${kind} "${String(name ?? doc.id)}"`, fieldsUsing(file, collection.flattenedFields, doc), note)
			}
		}
	}

	for (const global of payload.config.globals) {
		for (const draft of global.versions?.drafts ? [false, true] : [false]) {
			const doc = await payload.findGlobal({ slug: global.slug as GlobalSlug, locale: 'all', depth: 0, draft, req: own })
			const name = typeof global.label === 'string' ? global.label : global.slug
			add(name, fieldsUsing(file, global.flattenedFields, doc as unknown as Json), draft ? ' (draft)' : '')
		}
	}

	for (const other of await otherFiles(req, file.id)) {
		if (Object.values(other.formats).includes(file.filename)) add(`Media "${other.filename}"`, ['which shows it as its smaller or lighter copy'], '')
	}
	return [...uses.values()]
}

/** The other documents of the media library with the names of the copies each one shows. */
export async function otherFiles(req: PayloadRequest, id: number): Promise<{ filename: string; formats: Json }[]> {
	const { docs } = await req.payload.find({
		collection: 'media',
		where: { id: { not_equals: id } },
		depth: 0,
		pagination: false,
		select: { filename: true, formats: true },
		req: isolateObjectProperty(req, ['locale', 'fallbackLocale'])
	})
	return docs.map(doc => ({ filename: String(doc.filename ?? ''), formats: (doc.formats ?? {}) as Json }))
}

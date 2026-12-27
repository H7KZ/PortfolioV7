import type { Endpoint, Payload, UIField } from 'payload'
import { isAdmin } from '../../access'
import { missingCzech, type Czech } from './czech'

export const TRANSLATED = ['projects', 'posts', 'pages'] as const
export type TranslatedCollection = (typeof TRANSLATED)[number]

interface Entry {
	id: number
	_status?: 'draft' | 'published' | null
}

/** Per document what its newest version lacks in Czech, also when that is a draft. */
export async function readCzech(payload: Payload, collection: TranslatedCollection, id?: number | string): Promise<Map<number, Czech>> {
	const read = async (draft: boolean) => {
		const { docs } = await payload.find({
			collection,
			where: id === undefined ? {} : { id: { equals: id } },
			locale: 'all',
			draft,
			depth: 0,
			pagination: false,
			// The form of an entry in the bin asks too, the lists do not show it.
			trash: id !== undefined,
			// The rendered copy of the text is as long as the text itself and is not counted.
			select: { contentHtml: false } as never
		})
		return docs as unknown as Entry[]
	}
	const [newest, online] = await Promise.all([read(true), read(false)])
	const { fields } = payload.collections[collection].config
	const published = new Map(online.filter(doc => doc._status === 'published').map(doc => [doc.id, doc]))
	return new Map(
		newest.map(doc => {
			const missing = missingCzech(fields, doc)
			const shown = published.get(doc.id)
			return [doc.id, { missing, isWaiting: !missing.length && shown !== undefined && missingCzech(fields, shown).length > 0 }]
		})
	)
}

/** Lets the open form ask again after every save, because Payload renders a server component there only once. */
export const czechEndpoint: Omit<Endpoint, 'root'> = {
	path: '/:id/czech',
	method: 'get',
	handler: async req => {
		if (isAdmin({ req }) !== true) return Response.json(null, { status: 403 })
		const { collection, id } = req.routeParams as { collection: TranslatedCollection; id: string }
		return Response.json((await readCzech(req.payload, collection, id)).get(Number(id)) ?? null)
	}
}

export const czech: UIField = {
	name: 'czech',
	type: 'ui',
	label: 'Czech',
	admin: {
		position: 'sidebar',
		components: { Field: '/components/CzechField#CzechField', Cell: '/components/CzechCell#CzechCell' }
	}
}

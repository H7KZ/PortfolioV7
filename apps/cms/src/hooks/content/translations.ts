import type { Endpoint, Payload, UIField } from 'payload'
import { isAdmin } from '../../access'
import { missingCzech } from './czech'

export const TRANSLATED = ['projects', 'posts', 'pages'] as const
export type TranslatedCollection = (typeof TRANSLATED)[number]

/** Per document the labels of the texts without Czech, in the newest version, also when that is a draft. */
export async function readMissingCzech(payload: Payload, collection: TranslatedCollection, id?: number | string): Promise<Map<number | string, string[]>> {
	const { docs } = await payload.find({
		collection,
		where: id === undefined ? {} : { id: { equals: id } },
		locale: 'all',
		draft: true,
		depth: 0,
		pagination: false,
		// The rendered copy of the text is as long as the text itself and is not counted.
		select: { contentHtml: false } as never
	})
	const { fields } = payload.collections[collection].config
	return new Map(docs.map(doc => [doc.id, missingCzech(fields, doc)]))
}

/** Lets the open form ask again after every save, because Payload renders a server component there only once. */
export const czechEndpoint: Omit<Endpoint, 'root'> = {
	path: '/:id/czech',
	method: 'get',
	handler: async req => {
		if (isAdmin({ req }) !== true) return Response.json(null, { status: 403 })
		const { collection, id } = req.routeParams as { collection: TranslatedCollection; id: string }
		return Response.json((await readMissingCzech(req.payload, collection, id)).get(Number(id)) ?? null)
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

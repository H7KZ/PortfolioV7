import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, GlobalAfterChangeHook, PayloadRequest } from 'payload'
import { config } from '../config'
import { webAddresses } from '../webs'
import { isOn } from './restored'

/**
 * Never awaited by a hook: the save and its transaction would wait for every web. The web reads the CMS again after
 * a moment, when the save is committed, and every five minutes in case this call gets lost.
 */
export async function tellWebs(source: string): Promise<void> {
	if (!config.revalidateSecret) return

	await Promise.allSettled(
		(await webAddresses()).map(async url => {
			try {
				const response = await fetch(url, {
					method: 'POST',
					headers: { 'content-type': 'application/json', 'x-revalidate-secret': config.revalidateSecret },
					body: JSON.stringify({ source }),
					// The web answers before it reads anything, so only a broken one needs longer.
					signal: AbortSignal.timeout(5000)
				})
				if (!response.ok) console.warn(`revalidate.failed url=${url} status=${response.status}`)
			} catch (error) {
				console.warn(`revalidate.unreachable url=${url} error=${(error as Error).message}`)
			}
		})
	)
}

/** The admin saves a draft every two seconds while someone types, and no visitor sees a draft. */
function isAutosavedDraft(req: PayloadRequest, doc: { _status?: string | null }): boolean {
	return isOn(req.query?.autosave) && doc._status === 'draft'
}

export const revalidateCollectionAfterChange: CollectionAfterChangeHook = ({ collection, doc, req }) => {
	if (!isAutosavedDraft(req, doc)) void tellWebs(collection.slug)
	return doc
}

export const revalidateCollectionAfterDelete: CollectionAfterDeleteHook = ({ collection, doc }) => {
	void tellWebs(collection.slug)
	return doc
}

export const revalidateGlobalAfterChange: GlobalAfterChangeHook = ({ global, doc, req }) => {
	if (!isAutosavedDraft(req, doc)) void tellWebs(global.slug)
	return doc
}

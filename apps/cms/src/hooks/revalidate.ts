import { lookup } from 'node:dns/promises'
import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, GlobalAfterChangeHook, PayloadRequest } from 'payload'
import { config } from '../config'

/**
 * Every address behind a revalidate URL. A web with two replicas shares one network alias, and each
 * replica keeps its own copy of the content, so each one is told. A name that does not resolve keeps the URL as is.
 */
async function targets(url: string): Promise<string[]> {
	try {
		const addresses = await lookup(new URL(url).hostname, { all: true })
		return addresses.map(({ address, family }) => {
			const target = new URL(url)
			target.hostname = family === 6 ? `[${address}]` : address
			return target.href
		})
	} catch {
		return [url]
	}
}

/**
 * Never awaited by a hook: the save and its transaction would wait for every web. The web reads the CMS again after
 * a moment, when the save is committed, and every five minutes in case this call gets lost.
 */
async function notifySites(source: string): Promise<void> {
	if (!config.revalidateSecret || config.revalidateUrls.length === 0) return

	const urls = (await Promise.all(config.revalidateUrls.map(targets))).flat()
	await Promise.allSettled(
		urls.map(async url => {
			try {
				const response = await fetch(url, {
					method: 'POST',
					headers: { 'content-type': 'application/json', 'x-revalidate-secret': config.revalidateSecret },
					body: JSON.stringify({ source }),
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
	return req.query?.autosave === 'true' && doc._status === 'draft'
}

export const revalidateCollectionAfterChange: CollectionAfterChangeHook = ({ collection, doc, req }) => {
	if (!isAutosavedDraft(req, doc)) void notifySites(collection.slug)
	return doc
}

export const revalidateCollectionAfterDelete: CollectionAfterDeleteHook = ({ collection, doc }) => {
	void notifySites(collection.slug)
	return doc
}

export const revalidateGlobalAfterChange: GlobalAfterChangeHook = ({ global, doc, req }) => {
	if (!isAutosavedDraft(req, doc)) void notifySites(global.slug)
	return doc
}

import { createLocalReq, type Payload } from 'payload'
import { tellWebs } from '../hooks/revalidate'
import { renderStoredHtml } from './stored-html'

let running: Promise<void> | undefined

/**
 * Renders the stored HTML again after a release that changed the renderer, so nobody has to run a script or save every article. It works
 * next to the running CMS, a text that somebody saves meanwhile wins, and the next start does what a failed run left.
 */
export function refreshStoredHtml(payload: Payload): Promise<void> {
	running ??= refresh(payload).finally(() => (running = undefined))
	return running
}

async function refresh(payload: Payload): Promise<void> {
	try {
		const rows = await renderStoredHtml(await createLocalReq({}, payload))
		if (rows.length === 0) return
		payload.logger.info(`html.refreshed rows=${rows.length}`)
		await tellWebs('html')
	} catch (error) {
		payload.logger.error({ err: error, msg: 'html.refresh_failed' })
	}
}

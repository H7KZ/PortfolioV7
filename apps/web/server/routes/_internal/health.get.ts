import { stat } from 'node:fs/promises'

/** Green only when every page can be served without the CMS. Old content is not a fault of the web, so its age is shown and not judged. The same goes for a file that cannot be written. */
export default defineEventHandler(async event => {
	const media = await stat(useRuntimeConfig().mediaDir).then(
		info => info.isDirectory(),
		() => false
	)
	const { missing, ageSeconds, written } = storeState()
	const ok = media && missing.length === 0
	setResponseStatus(event, ok ? 200 : 503)
	setResponseHeader(event, 'cache-control', 'no-store')
	return { ok, media, missing, ageSeconds, written }
})

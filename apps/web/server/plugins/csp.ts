import { csp, inlineScriptHashes } from '../utils/csp'

/** Every page names its own inline scripts, so the policy fits whatever build and environment wrote it. */
export default defineNitroPlugin(nitro => {
	if (import.meta.dev) return
	nitro.hooks.hook('render:html', (html, { event }) => {
		// Nuxt writes its scripts into these two. HTML from the CMS is in `body` and must never get a hash.
		setResponseHeader(event, 'content-security-policy', csp(inlineScriptHashes([...html.head, ...html.bodyAppend].join('\n'))))
	})
})

import type { Server } from 'node:http'
import type { Socket } from 'node:net'

/**
 * Traefik uses a connection again that was idle for up to 90 seconds, and Node closes it after five. A request that arrives at that moment
 * is lost, and nobody sends a contact message a second time for the visitor. So the side that reuses connections is the one that closes them.
 */
const KEEP_ALIVE_MS = 95_000

export default defineNitroPlugin(({ hooks }) => {
	// Nitro shows its server to nobody, but every connection knows it.
	hooks.hookOnce('request', ({ node }) => {
		const { server } = node.req.socket as Socket & { server?: Server }
		if (server) server.keepAliveTimeout = KEEP_ALIVE_MS
	})
})

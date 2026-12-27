import type { EventHandler } from 'h3'
import { createApp, toWebHandler } from 'h3'

/** Sends one request through the given handlers in order, the way Nitro runs middleware before a route. */
export function ask(handlers: EventHandler[], path: string, init?: RequestInit): Promise<Response> {
	const app = createApp()
	for (const handler of handlers) app.use(handler)
	return toWebHandler(app)(new Request(`https://site.test${path}`, init))
}

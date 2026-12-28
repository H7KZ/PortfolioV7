import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { expect, it, vi } from 'vitest'

/** `idleConnTimeout` of Traefik, which stands in front of the web. */
const PROXY_IDLE_SECONDS = 90

it('keeps an idle connection longer than the proxy does, so that no request meets a closed one', async () => {
	vi.stubGlobal('defineNitroPlugin', <T>(plugin: T) => plugin)
	const { default: plugin } = await import('../../server/plugins/keep-alive')
	const onFirstRequest: ((event: object) => void)[] = []
	plugin({ hooks: { hookOnce: (_name: string, hook: (event: object) => void) => onFirstRequest.push(hook) } } as never)

	const server = http.createServer((req, res) => {
		onFirstRequest.shift()?.({ node: { req, res } })
		res.end('ok')
	})
	await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
	const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
	await (await fetch(url)).text()
	const second = await fetch(url)
	const seconds = Number(/timeout=(\d+)/.exec(second.headers.get('keep-alive') ?? '')?.[1])
	server.closeAllConnections()
	server.close()
	expect(seconds).toBeGreaterThan(PROXY_IDLE_SECONDS)
})

import { createHash } from 'node:crypto'
import { createEvent, type H3Event } from 'h3'
import { expect, it, vi } from 'vitest'
import { csp } from '../../server/utils/csp'

type Hook = (html: { head: string[]; body: string[]; bodyAppend: string[] }, context: { event: H3Event }) => void

const hash = (code: string) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`

async function scriptSources(html: { head?: string[]; body?: string[]; bodyAppend?: string[] }): Promise<string[]> {
	const hooks: Record<string, Hook> = {}
	vi.stubGlobal('defineNitroPlugin', <T>(plugin: T) => plugin)
	const { default: plugin } = await import('../../server/plugins/csp')
	plugin({ hooks: { hook: (name: string, hook: Hook) => (hooks[name] = hook) } } as never)

	const headers = new Map<string, string>()
	const event = createEvent({ headers: {} } as never, { setHeader: (name: string, value: string) => headers.set(name, value) } as never)
	hooks['render:html']!({ head: [], body: [], bodyAppend: [], ...html }, { event })
	const scripts = /script-src ([^;]*)/.exec(headers.get('content-security-policy') ?? '')?.[1]
	return scripts!.split(' ')
}

it('allows no inline script, outside image or https upgrade without a page', () => {
	expect(csp()).toContain("script-src 'self';")
	expect(csp()).toContain("img-src 'self';")
	expect(csp()).not.toContain('upgrade-insecure-requests')
})

it('allows exactly the inline scripts Nuxt wrote for this page', async () => {
	const sources = await scriptSources({
		head: ['<script>theme()</script>\n<script type="importmap">{"imports":{}}</script>', '<script type="module" src="/_nuxt/a.js" crossorigin></script>'],
		bodyAppend: ['<script type="application/json" data-nuxt-data="nuxt-app">[1]</script><script>window.__NUXT__={}</script>']
	})
	expect(sources).toEqual(["'self'", hash('theme()'), hash('{"imports":{}}'), hash('window.__NUXT__={}')])
})

it('never allows a script that comes from content', async () => {
	const evil = '<script>content()</script>'
	const sources = await scriptSources({
		head: [
			`<title>${evil}</title><meta name="description" content="${evil}"><meta name="x" content='"${evil}'><!-- ${evil} -->`,
			`<script type="application/ld+json">{"name":"<script>content()"}</script><style>a::after{content:"${evil}"}</style>`
		],
		body: [`<main>${evil}</main>`]
	})
	expect(sources).toEqual(["'self'"])
})

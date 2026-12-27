import { beforeEach, expect, it, vi } from 'vitest'

beforeEach(() => vi.resetModules())
const load = async (urls: string) => {
	vi.stubEnv('REVALIDATE_URLS', urls)
	return (await import('../../src/config')).config.revalidateUrls
}

it('reads the addresses of the sites', async () => {
	expect(await load('http://a:3000/x, https://b/y')).toEqual(['http://a:3000/x', 'https://b/y'])
	vi.resetModules()
	expect(await load(' ')).toEqual([])
})

it.each(['portfolio-web/_internal/revalidate', 'portfolio-web:3000/x', 'http://a/x,nope'])('refuses to start with %j', async urls => {
	await expect(load(urls)).rejects.toThrow('REVALIDATE_URLS')
})

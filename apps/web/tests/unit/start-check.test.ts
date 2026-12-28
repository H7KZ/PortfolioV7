import { expect, it, vi } from 'vitest'
import { runtimeConfig } from './setup'

async function start(change: Partial<typeof runtimeConfig>): Promise<void> {
	vi.stubGlobal('defineNitroPlugin', <T>(plugin: T) => plugin)
	vi.stubGlobal('useRuntimeConfig', () => ({ ...runtimeConfig, ...change }))
	const { default: plugin } = await import('../../server/plugins/secrets')
	plugin({} as never)
}

it('starts with real secrets', async () => expect(await start({})).toBeUndefined())

it.each([
	['NUXT_PREVIEW_SECRET', { previewSecret: '' }],
	['NUXT_PREVIEW_SECRET', { previewSecret: 'local-preview-secret' }],
	['NUXT_REVALIDATE_SECRET', { revalidateSecret: '' }],
	['NUXT_REVALIDATE_SECRET', { revalidateSecret: 'local-revalidate-secret' }],
	['NUXT_CMS_READ_API_KEY', { cmsReadApiKey: '' }],
	['NUXT_CMS_CONTACT_API_KEY', { cmsContactApiKey: '' }],
	['NUXT_CONTENT_DIR', { contentDir: '' }]
])('refuses to start and names %s for %j', async (name, change) => {
	await expect(start(change)).rejects.toThrow(name)
	const value = Object.values(change)[0]
	if (value) await expect(start(change)).rejects.not.toThrow(value)
})

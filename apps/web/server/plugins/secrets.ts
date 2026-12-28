/** The defaults in nuxt.config.ts are public, so a production server must not run on them. */
export default defineNitroPlugin(() => {
	if (import.meta.dev) return
	const { previewSecret, revalidateSecret, cmsReadApiKey, cmsContactApiKey, contentDir } = useRuntimeConfig()
	const unusable = Object.entries({
		NUXT_PREVIEW_SECRET: !previewSecret || previewSecret.startsWith('local-'),
		NUXT_REVALIDATE_SECRET: !revalidateSecret || revalidateSecret.startsWith('local-'),
		NUXT_CMS_READ_API_KEY: !cmsReadApiKey,
		NUXT_CMS_CONTACT_API_KEY: !cmsContactApiKey,
		NUXT_CONTENT_DIR: !contentDir
	})
		.filter(([, bad]) => bad)
		.map(([name]) => name)
	if (unusable.length > 0) throw new Error(`Missing or local-only environment variables: ${unusable.join(', ')}`)
})

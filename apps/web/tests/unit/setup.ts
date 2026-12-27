import * as h3 from 'h3'

/** Nitro auto-imports h3 and its own helpers into every server file, so the tests provide the same names as globals. */
export const runtimeConfig = {
	cmsInternalUrl: 'http://cms.test',
	cmsReadApiKey: 'reader',
	cmsContactApiKey: 'contact',
	umamiUrl: '',
	previewSecret: 'preview-secret-for-tests',
	revalidateSecret: 'revalidate-secret-for-tests',
	public: { siteUrl: 'https://site.test', umamiWebsiteId: '', noindex: false }
}

Object.assign(globalThis, h3, {
	useRuntimeConfig: () => runtimeConfig,
	defineCachedFunction: <T>(loader: T) => loader
})

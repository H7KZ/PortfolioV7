import type { MediaView, Relation } from '#shared/types/content'

interface SeoInput {
	title: string | null | undefined
	description?: string | null
	image?: Relation | string
	imageAlt?: string | null
	type?: 'website' | 'article' | 'profile'
	extra?: Record<string, unknown>[]
}

export function useAbsoluteUrl(): (path: string) => string {
	const siteUrl = useRuntimeConfig().public.siteUrl
	return path => `${siteUrl}${path}`
}

export function mediaUrl(value: Relation | string | undefined): string | null {
	if (!value) return null
	if (typeof value === 'string') return value
	return typeof value === 'object' ? (value as MediaView).url : null
}

/** Titles read "<Page> · Jan Komínek", without the full stop of the heading. One that already carries the name stays as written, and a page without a title has the name alone. */
export function pageTitle(title: string | null | undefined, name: string | null | undefined): string {
	if (!title || !name) return title || name || ''
	return title.includes(name) ? title : `${title.replace(/\.$/, '')} · ${name}`
}

/** Tags of the share picture. The size lets a network show the picture on the first share, before it has fetched the file. */
export function shareImage(image: Relation | string, alt: string | null | undefined, absoluteUrl: (path: string) => string) {
	const url = mediaUrl(image)
	if (!url) return []
	const { width, height } = asMedia(typeof image === 'string' ? null : image) ?? {}
	const content = url.startsWith('http') ? url : absoluteUrl(url)
	return [
		{ key: 'og:image', property: 'og:image', content },
		{ key: 'og:image:width', property: 'og:image:width', content: width ?? undefined },
		{ key: 'og:image:height', property: 'og:image:height', content: height ?? undefined },
		{ key: 'og:image:alt', property: 'og:image:alt', content: alt ?? undefined },
		{ key: 'twitter:image', name: 'twitter:image', content }
	]
}

/** Structured data for the page. A value the CMS does not have is left out, because `null` tells a search engine something else than no value. */
export function jsonLd(data: object): string {
	return JSON.stringify(data, (_key, value: unknown) => {
		if (Array.isArray(value)) return value.filter(entry => entry !== null && entry !== '')
		return value === null || value === '' ? undefined : value
	})
}

export function useSeo(input: () => SeoInput) {
	const route = useRoute()
	const locale = useLocaleCode()
	const absoluteUrl = useAbsoluteUrl()
	const { data: layout } = useLayoutContent()
	useHead(() => {
		const seo = input()
		const title = pageTitle(seo.title, layout.value?.site.name)
		const url = absoluteUrl(route.path)
		return {
			title,
			meta: [
				{ key: 'description', name: 'description', content: seo.description ?? undefined },
				{ key: 'og:type', property: 'og:type', content: seo.type ?? 'website' },
				{ key: 'og:title', property: 'og:title', content: title },
				{ key: 'og:description', property: 'og:description', content: seo.description ?? undefined },
				{ key: 'og:url', property: 'og:url', content: url },
				...shareImage(seo.image, seo.imageAlt ?? (asMedia(typeof seo.image === 'string' ? null : seo.image)?.alt || seo.title), absoluteUrl),
				{ key: 'twitter:card', name: 'twitter:card', content: 'summary_large_image' },
				{ key: 'twitter:title', name: 'twitter:title', content: title },
				{ key: 'twitter:description', name: 'twitter:description', content: seo.description ?? undefined }
			],
			link: [{ key: 'canonical', rel: 'canonical', href: url }],
			script: (seo.extra ?? []).map((data, index) => ({
				key: `ld-${index}`,
				type: 'application/ld+json',
				innerHTML: jsonLd({ inLanguage: locale.value, ...data })
			}))
		}
	})
}

<script setup lang="ts">
const { contactCta = true } = defineProps<{ contactCta?: boolean }>()

const offlineTexts = useOfflineTexts()
const { data: layout } = await useLayoutContent()
// Only in the browser, so that the texts are not sent twice.
if (import.meta.client && layout.value) offlineTexts.value = layout.value.offline
const absoluteUrl = useAbsoluteUrl()
const { public: config } = useRuntimeConfig()
const localeHead = useLocaleHead()
const preview = useState<boolean>('preview')
const route = useRoute()
const locale = useLocaleCode()
const barePath = useBarePath()
const error = useError()

const OG_LOCALES: Record<string, string> = { en: 'en_US', cs: 'cs_CZ' }

const site = computed(() => layout.value?.site)
const showContactCta = computed(() => contactCta && route.meta.contactCta !== false)
// SPEC 11: the Person profile belongs to the pages about Jan, not to every case study and post.
// Figma's desktop frames of posts and legal pages have no glow; their tablet and phone frames do.
const flatOnDesktop = computed(() => barePath.value.startsWith('/blog/') || ['/privacy', '/terms'].includes(barePath.value))
const isProfilePage = computed(() => ['/', '/resume'].includes(barePath.value))

useHead(() => {
	const s = site.value
	const robots = config.noindex || error.value ? 'noindex, nofollow' : 'index, follow, max-image-preview:large'
	const url = absoluteUrl(route.path)
	// A text in one language has no alternate to point search engines to, and an error has no address of its own.
	const singleLanguage = [...(layout.value?.singleLanguagePaths ?? []), ...(layout.value?.untranslatedPaths ?? [])].includes(barePath.value)
	const localeLinks = error.value ? [] : localeHead.value.link.filter(link => !singleLanguage || link.rel !== 'alternate')
	const localeMeta = localeHead.value.meta
		.filter(({ property }) => (property === 'og:url' ? !error.value : property !== 'og:locale:alternate' || !(singleLanguage || error.value)))
		.map(meta => (meta.property?.startsWith('og:locale') ? { ...meta, content: OG_LOCALES[meta.content ?? ''] } : meta))
	return {
		htmlAttrs: { lang: localeHead.value.htmlAttrs.lang },
		link: localeLinks,
		meta: [
			...localeMeta,
			{ key: 'robots', name: 'robots', content: robots },
			{ key: 'googlebot', name: 'googlebot', content: robots },
			{ key: 'author', name: 'author', content: s?.name ?? undefined },
			{ key: 'keywords', name: 'keywords', content: s?.keywords ?? undefined },
			{ key: 'og:site_name', property: 'og:site_name', content: s?.name ?? undefined },
			...shareImage(s?.image, s?.imageAlt ?? s?.name, absoluteUrl)
		],
		script:
			s && isProfilePage.value && !error.value
				? [
						{
							key: 'ld-profile',
							type: 'application/ld+json',
							innerHTML: JSON.stringify({
								'@context': 'https://schema.org',
								'@type': 'ProfilePage',
								'@id': `${url}#profilepage`,
								url,
								inLanguage: locale.value,
								name: [s.name, s.jobTitle].filter(Boolean).join(' · '),
								description: s.profileDescription ?? undefined,
								mainEntity: {
									'@type': 'Person',
									'@id': `${s.siteUrl}/#person`,
									name: s.name,
									alternateName: s.alternateName ?? undefined,
									jobTitle: s.jobTitle,
									description: s.personDescription,
									image: mediaUrl(s.portrait) ? absoluteUrl(mediaUrl(s.portrait)!) : undefined,
									email: s.email,
									url: s.siteUrl,
									sameAs: s.sameAs ?? [],
									address: { '@type': 'PostalAddress', addressLocality: s.locality ?? undefined, addressCountry: s.country ?? undefined },
									alumniOf: (s.alumniOf ?? []).map(school => ({
										'@type': 'EducationalOrganization',
										name: school.name,
										alternateName: school.alternateName ?? undefined
									})),
									hasOccupation: s.occupationSkills
										? {
												'@type': 'Occupation',
												name: s.jobTitle,
												occupationLocation: { '@type': 'City', name: s.locality ?? undefined },
												skills: s.occupationSkills
											}
										: undefined,
									knowsAbout: s.knowsAbout ?? [],
									hasOfferCatalog: s.services?.length
										? {
												'@type': 'OfferCatalog',
												name: s.offerCatalogName ?? undefined,
												itemListElement: withTexts(s.services, 'name').map(service => ({
													'@type': 'Offer',
													itemOffered: { '@type': 'Service', name: service.name }
												}))
											}
										: undefined
								}
							})
						}
					]
				: []
	}
})
</script>

<template>
	<div class="relative isolate flex min-h-screen flex-col">
		<a
			v-if="site?.skipToContent"
			href="#main"
			class="sr-only z-50 rounded-md bg-accent type-button text-accent-ink focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:px-4 focus:py-3"
			>{{ site.skipToContent }}</a
		>

		<div class="page-backdrop" :class="{ 'page-backdrop--home': barePath === '/', 'page-backdrop--flat-lg': flatOnDesktop }" aria-hidden="true"></div>

		<SiteNav />
		<main id="main" class="relative z-[1] flex-1" tabindex="-1" data-menu-inert>
			<slot />
		</main>
		<div class="relative z-[1]" data-menu-inert>
			<ContactCta v-if="showContactCta" />
			<SiteFooter />
		</div>

		<a
			v-if="preview"
			:href="`/_preview/exit?path=${encodeURIComponent(route.fullPath)}`"
			class="fixed right-5 bottom-5 z-50 rounded-full border border-accent bg-surface px-4 py-2 type-mono-label text-accent no-underline print:hidden"
			>Preview · exit</a
		>
	</div>
</template>

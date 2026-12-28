<script setup lang="ts">
import type { BlogData } from '#shared/types/content'

const data = await useContent<BlogData>('blog')
const href = useHref()
const locale = useLocaleCode()
const { data: layout } = useLayoutContent()

const page = computed(() => data.value.page)
/** The language switch names the languages in order, "EN / CS". */
const english = computed(() => layout.value?.navigation.toggleLanguageLabel?.split('/')[0]?.trim())
const cards = computed(() =>
	data.value.posts.map(post => ({
		post,
		image: asMedia(post.thumbnail ?? null),
		day: formatDay(post.date, locale.value),
		facts: postFacts(post, page.value, locale.value),
		tags: [...(post.tags ?? []), post.untranslated ? english.value : null].filter(Boolean),
		lang: post.untranslated ? 'en' : undefined
	}))
)
const heading = computed(() => {
	const text = page.value.heading
	return text.endsWith('.') ? { plain: text.slice(0, -1), accent: '.' } : { plain: text, accent: '' }
})

useSeo(() => ({
	title: page.value.meta?.title ?? page.value.heading.replace(/\.$/, ''),
	description: page.value.meta?.description ?? page.value.lead,
	image: page.value.meta?.image,
	type: 'website'
}))
const CARD_SIZES = '(min-width: 64rem) 360px, 100vw'
const firstImage = computed(() => cards.value.find(card => card.image)?.image ?? null)

useHead(() => ({
	link: [
		{ key: 'rss', rel: 'alternate', type: 'application/rss+xml', title: page.value.feedTitle, href: '/feed.xml' },
		...(firstImage.value ? [imagePreload('preload-first-post', firstImage.value, CARD_SIZES)] : [])
	]
}))
</script>

<template>
	<div class="site-container pb-[72px] md:pb-24 lg:pb-36">
		<header class="flex flex-col gap-4 pt-9 pb-7 md:pt-14 md:pb-9 lg:gap-5 lg:pt-[72px] lg:pb-12">
			<h1 class="type-display-l whitespace-pre-line">
				{{ heading.plain }}<span class="text-accent">{{ heading.accent }}</span>
			</h1>
			<p v-if="page.lead" class="type-body-l text-ink-soft">{{ page.lead }}</p>
		</header>

		<ul role="list" class="flex list-none flex-col gap-5 p-0 roomy:gap-0 roomy:border-t roomy:border-line">
			<li v-for="{ post, image, day, facts, tags, lang } in cards" :key="post.slug">
				<article
					class="group relative flex flex-col gap-3.5 overflow-hidden rounded-lg border border-line bg-surface transition-colors duration-150 ease-(--ease) hover:border-line-strong has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-focus roomy:flex-row roomy:gap-10 roomy:overflow-visible roomy:rounded-none roomy:border-0 roomy:border-b roomy:bg-transparent roomy:py-10 roomy:hover:border-line"
				>
					<div
						v-if="image"
						class="h-[200px] w-full shrink-0 overflow-hidden md:h-[320px] roomy:order-3 roomy:h-auto roomy:w-[360px] roomy:self-start roomy:rounded-md roomy:border roomy:border-line"
					>
						<ResponsiveImage :image="image" alt="" :priority="image === firstImage" :sizes="CARD_SIZES" img-class="h-full w-full object-cover" />
					</div>
					<div class="hidden w-40 shrink-0 flex-col gap-1.5 type-mono-s whitespace-nowrap roomy:flex">
						<time :datetime="post.date" class="text-ink-soft">{{ day }}</time>
						<span v-for="fact in facts" :key="fact" class="text-faint">{{ fact }}</span>
					</div>
					<div class="flex min-w-0 flex-1 flex-col gap-3 px-5 pt-1 pb-[22px] md:px-7 md:pb-7 roomy:gap-3.5 roomy:p-0">
						<p class="type-mono-s text-mute roomy:hidden">
							<time :datetime="post.date">{{ day }}</time><template v-for="fact in facts" :key="fact"> · {{ fact }}</template>
						</p>
						<h2 class="type-h2 text-ink" :lang="lang">
							<NuxtLink
								:to="href(`/blog/${post.slug}`)"
								class="text-ink no-underline after:absolute after:inset-0 after:content-[''] focus-visible:outline-none"
								>{{ post.title }}</NuxtLink
							>
						</h2>
						<p v-if="post.description" class="type-body text-ink-soft" :lang="lang">{{ post.description }}</p>
						<UiTags :tags="tags" />
						<p v-if="page.readLabel" class="flex gap-2 type-mono-s text-ink" aria-hidden="true">
							{{ page.readLabel }}<ArrowGlyph class="self-center text-accent" />
						</p>
					</div>
				</article>
			</li>
		</ul>

		<div
			v-if="page.draftingLabel || page.nextUpText"
			class="mt-5 flex flex-wrap items-center gap-x-2.5 gap-y-2 md:flex-nowrap md:gap-x-2.5 lg:mt-0 lg:gap-x-3 lg:pt-7"
		>
			<UiStatus v-if="page.draftingLabel" class="shrink-0">{{ page.draftingLabel }}</UiStatus>
			<p v-if="page.nextUpText" class="min-w-0 flex-1 type-mono-s break-words text-mute">{{ page.nextUpText }}</p>
		</div>
	</div>
</template>

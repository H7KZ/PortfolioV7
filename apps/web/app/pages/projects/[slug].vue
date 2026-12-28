<script setup lang="ts">
import type { ProjectData } from '#shared/types/content'

const route = useRoute()
const data = await useContent<ProjectData>(`projects/${String(route.params.slug)}`)
const { data: layout } = useLayoutContent()
const absoluteUrl = useAbsoluteUrl()
const href = useHref()
const locale = useLocaleCode()
const { trackLink } = useAnalytics()

const project = computed(() => data.value.project)
const labels = computed(() => data.value.labels)
const site = computed(() => layout.value?.site)
const hero = computed(() => asMedia(project.value.thumbnail))
const screens = computed(() =>
	(project.value.screens ?? []).flatMap(screen => {
		const media = asMedia(screen.image)
		return media ? [{ ...screen, media }] : []
	})
)
const facts = computed(() =>
	[
		{ label: labels.value.roleLabel, value: project.value.role },
		{ label: labels.value.timelineLabel, value: project.value.timeline },
		{ label: labels.value.sectorLabel, value: project.value.sector }
	].filter(item => item.label && item.value)
)
const links = computed(() => withTexts(project.value.links, 'label'))
const results = computed(() => withTexts(project.value.impact, 'label', 'value'))
const stack = computed(() => (project.value.stack ?? []).filter(Boolean))
const title = computed(() => splitDot(project.value.title).text)
/** The dot is colored apart from the title, so it needs the last word to hold on to. */
const lastWord = computed(() => title.value.split(' ').at(-1)!)
const postLang = usePostLang()
const SECTION = 'site-container grid grid-cols-1 roomy:grid-cols-[minmax(0,360fr)_minmax(0,840fr)] roomy:gap-0'
const HEADING = 'm-0 type-h3 text-ink'
const accent = computed(() => projectAccent(project.value.accent))
const contributions = computed(() => withTexts(project.value.contributions, 'title'))
const shown = computed(() =>
	contributions.value.flatMap(item => {
		const media = asMedia(item.image)
		return media ? [{ ...item, media }] : []
	})
)
const listed = computed(() => contributions.value.filter(item => !asMedia(item.image)))
const zoom = computed(() => ({ zoomLabel: labels.value.zoomLabel, closeLabel: labels.value.closeLabel }))
/** Screenshots show in full; only a shot marked as a strip is cropped, and only on desktop. */
const STRIP_RATIO = 'aspect-[348/203] md:aspect-[686/399] lg:aspect-[1198/400]'
const hasArchitecture = computed(() => withTexts(project.value.architecture?.nodes, 'name').length > 0)
/** A project saved without a date gets the day its record was made, which says nothing about the work. */
const dateCreated = computed(() => {
	const { date, createdAt } = project.value
	return date?.slice(0, 10) === createdAt?.slice(0, 10) ? undefined : date
})

useSeo(() => ({
	title: project.value.meta?.title ?? title.value,
	description: project.value.meta?.description ?? project.value.lede,
	image: project.value.meta?.image ?? project.value.thumbnail,
	imageAlt: hero.value?.alt,
	type: 'article',
	extra: [
		{
			'@context': 'https://schema.org',
			'@type': 'CreativeWork',
			name: title.value,
			description: project.value.lede ?? title.value,
			url: absoluteUrl(route.path),
			inLanguage: locale.value,
			dateCreated: dateCreated.value,
			creator: { '@type': 'Person', name: site.value?.name, url: site.value?.siteUrl },
			keywords: stack.value.join(', '),
			image: hero.value ? absoluteUrl(hero.value.url) : undefined
		}
	]
}))

const HERO_SIZES = '(min-width: 1280px) 1200px, 100vw'

useHead(() => ({
	link: hero.value ? [imagePreload('preload-hero', hero.value, HERO_SIZES)] : [],
	// The backdrop belongs to the layout, so its glow gets the color through the root element.
	htmlAttrs: accent.value.style ? { style: `--page-glow: ${project.value.accent}` } : {}
}))
</script>

<template>
	<article class="wrap-break-word" :class="accent.class" :style="accent.style">
		<header class="site-container">
			<div class="flex flex-col gap-4 pt-6 pb-7 md:gap-[18px] md:pt-11 md:pb-10 lg:pt-[72px] lg:pb-14 roomy:flex-row roomy:items-end roomy:gap-16">
				<div class="flex min-w-0 flex-col items-start gap-4 md:gap-[18px] lg:gap-5 roomy:flex-1">
					<NuxtLink
						v-if="labels.backLabel"
						:to="href(data.backTo === 'more' ? '/#more-work' : '/#work')"
						class="inline-flex min-h-target items-center type-mono-s text-ink-soft no-underline transition-colors duration-150 ease-(--ease) hover:text-ink [&>span[aria-hidden]]:mr-[0.6em] [&>span[aria-hidden]]:text-accent"
						><GlyphLabel :text="labels.backLabel"
					/></NuxtLink>
					<p v-if="project.kicker" class="type-mono-label text-accent">{{ project.kicker }}</p>
					<h1 v-if="title" class="type-display-l text-ink">
						{{ title.slice(0, title.length - lastWord.length)
						}}<span class="whitespace-nowrap">{{ lastWord }}<span v-if="project.title?.endsWith('.')" class="text-accent">.</span></span>
					</h1>
					<p v-if="project.lede" class="max-w-[700px] type-body-l text-ink-soft">{{ project.lede }}</p>
					<div v-if="links.length" class="flex w-full flex-col gap-3 pt-1 md:w-auto md:flex-row md:flex-wrap">
						<UiButton
							v-for="(link, index) in links"
							:key="link.id ?? link.href"
							:kind="index === 0 ? 'primary' : 'secondary'"
							:href="href(link.href)"
							:external="isExternal(link.href)"
							@click="trackLink(link.href)"
							><GlyphLabel :text="link.label" :new-tab="isExternal(link.href)"
						/></UiButton>
					</div>
					<p v-if="labels.aboutLine || labels.aboutCtaLabel" class="max-w-[700px] type-body-s text-mute">
						{{ labels.aboutLine }}
						<NuxtLink
							v-if="labels.aboutCtaLabel"
							:to="href('/contact')"
							class="inline-block text-balance text-ink underline decoration-control underline-offset-4 transition-colors duration-150 ease-(--ease) hover:decoration-ink"
							>{{ labels.aboutCtaLabel }}</NuxtLink
						>
					</p>
				</div>
				<dl v-if="facts.length" class="m-0 grid w-full wide:grid-cols-3 wide:gap-6 roomy:w-[340px] roomy:shrink-0 roomy:grid-cols-1 roomy:gap-0">
					<div
						v-for="fact in facts"
						:key="fact.label"
						class="flex flex-col gap-1 border-t border-line py-2 wide:py-3 roomy:py-3.5 phone:flex-row phone:items-baseline phone:justify-between phone:gap-6"
					>
						<dt class="shrink-0 type-mono-label text-faint">{{ fact.label }}</dt>
						<dd class="m-0 min-w-0 type-body text-balance text-ink phone:text-right">{{ fact.value }}</dd>
					</div>
				</dl>
			</div>
		</header>

		<div v-if="hero" class="site-container" :class="results.length ? 'pb-4 lg:pb-6' : 'pb-(--section-gap)'">
			<WindowFrame
				:path="project.heroPath"
				:image="hero"
				priority
				v-bind="zoom"
				:video="asMedia(project.video)"
				:video-label="project.videoLabel"
				:play-label="labels.playLabel"
				:pause-label="labels.pauseLabel"
				:video-error-label="labels.videoErrorLabel"
				:sizes="HERO_SIZES"
			/>
		</div>

		<div v-if="results.length" class="site-container pb-(--section-gap)">
			<ResultRow :items="results" />
		</div>

		<section v-if="project.contentHtml" :class="[SECTION, 'gap-4 pb-(--block-gap)']" aria-labelledby="challenge">
			<h2 v-if="labels.challengeLabel" id="challenge" :class="HEADING">{{ labels.challengeLabel }}</h2>
			<!-- eslint-disable-next-line vue/no-v-html -->
			<div class="prose-site max-w-[760px] [&>p]:type-body-l" v-html="demoteHeadings(project.contentHtml)"></div>
		</section>

		<section v-if="contributions.length" class="site-container flex flex-col gap-6 pb-(--block-gap) lg:gap-10" aria-labelledby="owned">
			<h2 v-if="labels.contributionsLabel" id="owned" :class="HEADING">{{ labels.contributionsLabel }}</h2>
			<div
				v-for="item in shown"
				:key="item.id ?? item.title"
				class="grid gap-5 border-t border-line pt-6 pb-4 lg:pt-8 lg:pb-6 roomy:grid-cols-[minmax(0,360fr)_minmax(0,840fr)] roomy:items-start roomy:gap-0"
			>
				<div class="flex flex-col gap-2.5 roomy:sticky roomy:top-28 roomy:pr-12">
					<h3 class="m-0 type-h4 text-ink">{{ item.title }}</h3>
					<p v-if="item.body" class="m-0 type-body text-ink-soft">{{ item.body }}</p>
				</div>
				<WindowFrame :path="item.path" :image="item.media" v-bind="zoom" sizes="(min-width: 1280px) 840px, 100vw" />
			</div>
			<ul v-if="listed.length" role="list" class="m-0 grid list-none gap-x-10 p-0 wide:grid-cols-2" :class="listed.length % 3 ? '' : 'roomy:grid-cols-3'">
				<li v-for="item in listed" :key="item.id ?? item.title" class="flex flex-col gap-2 border-t border-line py-6 lg:gap-2.5 lg:py-7">
					<h3 class="m-0 type-h4 text-ink">{{ item.title }}</h3>
					<p v-if="item.body" class="m-0 type-body text-ink-soft">{{ item.body }}</p>
				</li>
			</ul>
		</section>

		<section v-if="data.quote?.quote" class="site-container flex flex-col gap-6 pb-(--block-gap)" aria-labelledby="quote">
			<h2 v-if="labels.quoteLabel || data.quote.name" id="quote" :class="labels.quoteLabel ? HEADING : 'sr-only'">
				{{ labels.quoteLabel || data.quote.name }}
			</h2>
			<ClientQuote v-bind="data.quote" large />
		</section>

		<section v-if="hasArchitecture && project.architecture" :class="[SECTION, 'gap-3.5 pb-(--block-gap)']" aria-labelledby="architecture">
			<h2 v-if="labels.architectureLabel" id="architecture" :class="HEADING">{{ labels.architectureLabel }}</h2>
			<ArchitectureDiagram :architecture="project.architecture" :open-label="labels.diagramLabel" />
		</section>

		<section v-if="project.learned && labels.learnedLabel" :class="[SECTION, 'gap-3.5 pb-(--block-gap)']" aria-labelledby="learned">
			<h2 id="learned" :class="HEADING">{{ labels.learnedLabel }}</h2>
			<p class="m-0 max-w-[760px] type-body-l whitespace-pre-line text-ink-soft">{{ project.learned }}</p>
		</section>

		<section v-if="stack.length" :class="[SECTION, 'gap-3.5 pb-(--block-gap)']" aria-labelledby="stack">
			<h2 v-if="labels.stackLabel" id="stack" :class="HEADING">{{ labels.stackLabel }}</h2>
			<UiTags :tags="stack" class="lg:gap-2" />
		</section>

		<div v-if="screens.length" class="site-container grid gap-x-6 gap-y-8 pb-(--section-gap) lg:grid-cols-2 lg:gap-y-12">
			<figure
				v-for="(screen, index) in screens"
				:key="screen.id ?? screen.path ?? ''"
				class="m-0 flex min-w-0 flex-col gap-3"
				:class="screens.length % 2 && index === 0 ? 'lg:col-span-2' : ''"
			>
				<WindowFrame
					v-bind="zoom"
					:path="screen.path"
					:image="screen.media"
					:ratio="screen.crop === 'strip' ? STRIP_RATIO : undefined"
					:sizes="screens.length % 2 && index === 0 ? HERO_SIZES : '(min-width: 1280px) 590px, 100vw'"
				/>
				<figcaption v-if="screen.caption" class="max-w-[680px] type-body-s text-mute">{{ screen.caption }}</figcaption>
			</figure>
		</div>

		<aside v-if="data.post?.title && labels.relatedPostLabel" class="site-container pb-4 lg:pb-6">
			<NextRow :label="labels.relatedPostLabel" :title="data.post.title" :title-lang="postLang(data.post.slug)" :to="href(`/blog/${data.post.slug}`)" />
		</aside>

		<nav v-if="data.next?.title" class="site-container pb-[72px] md:pb-24" :aria-label="labels.nextLabel ?? undefined">
			<NextRow :label="labels.nextLabel" :title="splitDot(data.next.title).text" :to="href(`/projects/${data.next.slug}`)" />
		</nav>
	</article>
</template>

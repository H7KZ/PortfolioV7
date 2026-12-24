<script setup lang="ts">
import type { ProjectData } from '#shared/types/content'

const route = useRoute()
const data = await useContent<ProjectData>(`projects/${String(route.params.slug)}`)
const { data: layout } = useLayoutContent()
const absoluteUrl = useAbsoluteUrl()
const href = useHref()
const { trackLink } = useAnalytics()

const project = computed(() => data.value.project)
const labels = computed(() => data.value.labels)
const site = computed(() => layout.value?.site)
const hero = computed(() => asMedia(project.value.thumbnail))
const screens = computed(() =>
	[...(project.value.screens ?? [])]
		.map(screen => ({ ...screen, media: asMedia(screen.image ?? null) }))
		.sort((a, b) => Number(Boolean(b.media)) - Number(Boolean(a.media)))
)
const projectUrl = computed(() => absoluteUrl(`/projects/${project.value.slug}`))
const facts = computed(() =>
	[
		{ label: labels.value.roleLabel, value: project.value.role },
		{ label: labels.value.timelineLabel, value: project.value.timeline },
		{ label: labels.value.sectorLabel, value: project.value.sector }
	].filter(item => item.value)
)
const title = computed(() => {
	const raw = project.value.title
	return raw.endsWith('.') ? { text: raw.slice(0, -1), dot: true } : { text: raw, dot: false }
})
const SECTION = 'site-container grid lg:grid-cols-[minmax(0,360fr)_minmax(0,840fr)] lg:gap-0'
const HEADING = 'm-0 type-h3 text-ink'
const accent = computed(() => projectAccent(project.value.accent))
const contributions = computed(() => (project.value.contributions ?? []).map(item => ({ ...item, media: asMedia(item.image ?? null) })))
const shown = computed(() => contributions.value.filter(item => item.media))
const listed = computed(() => contributions.value.filter(item => !item.media))
const zoom = computed(() => ({ zoomLabel: labels.value.zoomLabel, closeLabel: labels.value.closeLabel }))
const HERO_PLACEHOLDER_RATIO = 'aspect-[348/271] md:aspect-[1198/671]'
const SHOT_PLACEHOLDER_RATIO = 'aspect-[348/271] md:aspect-16/10'
/** Screenshots show in full; only a shot marked as a strip is cropped, and only on desktop. */
const STRIP_RATIO = 'aspect-[348/203] md:aspect-[686/399] lg:aspect-[1198/400]'
const hasArchitecture = computed(() => (project.value.architecture?.nodes?.length ?? 0) > 0)

useSeo(() => ({
	title: project.value.meta?.title ?? project.value.title.replace(/\.$/, ''),
	description: project.value.meta?.description ?? project.value.lede,
	image: project.value.meta?.image ?? project.value.thumbnail,
	imageAlt: hero.value?.alt,
	type: 'article',
	extra: [
		{
			'@context': 'https://schema.org',
			'@type': 'CreativeWork',
			name: project.value.title.replace(/\.$/, ''),
			description: project.value.lede ?? project.value.title,
			url: projectUrl.value,
			dateCreated: project.value.date,
			creator: { '@type': 'Person', name: site.value?.name, url: site.value?.siteUrl },
			keywords: (project.value.stack ?? []).join(', '),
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
	<article :class="accent.class" :style="accent.style">
		<header class="site-container">
			<div class="flex flex-col gap-4 pt-6 pb-7 md:gap-[18px] md:pt-11 md:pb-10 lg:flex-row lg:items-end lg:gap-16 lg:pt-[72px] lg:pb-14">
				<div class="flex min-w-0 flex-col items-start gap-4 md:gap-[18px] lg:flex-1 lg:gap-5">
					<NuxtLink
						:to="href('/#work')"
						class="inline-flex min-h-target items-center type-mono-s text-ink-soft no-underline transition-colors duration-150 ease-(--ease) hover:text-ink [&>span[aria-hidden]]:mr-[0.6em] [&>span[aria-hidden]]:text-accent"
						><GlyphLabel :text="labels.backLabel"
					/></NuxtLink>
					<p v-if="project.kicker" class="type-mono-label text-accent">{{ project.kicker }}</p>
					<h1 class="type-display-l text-ink">{{ title.text }}<span v-if="title.dot" class="text-accent">.</span></h1>
					<p v-if="project.lede" class="max-w-[700px] type-body-l text-ink-soft">{{ project.lede }}</p>
					<div v-if="project.links?.length" class="flex w-full flex-col gap-3 pt-1 md:w-auto md:flex-row md:flex-wrap">
						<UiButton
							v-for="(link, index) in project.links"
							:key="link.id ?? link.href"
							:kind="index === 0 ? 'primary' : 'secondary'"
							:href="link.href"
							external
							@click="trackLink(link.href)"
							><GlyphLabel :text="link.label" new-tab
						/></UiButton>
					</div>
				</div>
				<dl v-if="facts.length" class="m-0 grid w-full md:grid-cols-3 md:gap-6 lg:w-[340px] lg:shrink-0 lg:grid-cols-1 lg:gap-0">
					<div v-for="fact in facts" :key="fact.label" class="flex flex-col gap-1 border-t border-line py-3 lg:py-3.5">
						<dt class="type-mono-label text-faint">{{ fact.label }}</dt>
						<dd class="m-0 type-body text-ink">{{ fact.value }}</dd>
					</div>
				</dl>
			</div>
		</header>

		<div class="site-container" :class="project.impact?.length ? 'pb-4 lg:pb-6' : 'pb-(--section-gap)'">
			<WindowFrame
				:path="project.heroPath"
				:image="hero"
				priority
				:style="{ viewTransitionName: `project-${project.slug}` }"
				v-bind="zoom"
				:video="asMedia(project.video ?? null)"
				:video-label="project.videoLabel"
				:play-label="labels.playLabel"
				:pause-label="labels.pauseLabel"
				:ratio="hero ? undefined : HERO_PLACEHOLDER_RATIO"
				:sizes="HERO_SIZES"
				:placeholder-kicker="labels.placeholderLabel"
				:placeholder-suffix="labels.placeholderSuffix"
				:placeholder-label="project.heroPlaceholderLabel"
				:placeholder-spec="project.heroPlaceholderSpec"
			/>
		</div>

		<div v-if="project.impact?.length" class="site-container pb-(--section-gap)">
			<ResultRow :items="project.impact" />
		</div>

		<section v-if="project.contentHtml" :class="[SECTION, 'gap-4 pb-(--block-gap)']" aria-labelledby="challenge">
			<h2 id="challenge" :class="HEADING">{{ labels.challengeLabel }}</h2>
			<!-- eslint-disable-next-line vue/no-v-html -->
			<div
				class="prose-site prose max-w-[760px]! [&>p]:m-0 [&>p]:type-body-l [&>p+p]:mt-4 lg:[&>p+p]:mt-5"
				v-html="demoteHeadings(project.contentHtml)"
			></div>
		</section>

		<section v-if="contributions.length" class="site-container flex flex-col gap-6 pb-(--block-gap) lg:gap-10" aria-labelledby="owned">
			<h2 id="owned" :class="HEADING">{{ labels.contributionsLabel }}</h2>
			<div
				v-for="item in shown"
				:key="item.id ?? item.title"
				class="reveal grid gap-5 border-t border-line pt-6 pb-4 lg:grid-cols-[minmax(0,360fr)_minmax(0,840fr)] lg:items-start lg:gap-0 lg:pt-8 lg:pb-6"
			>
				<div class="flex flex-col gap-2.5 lg:sticky lg:top-28 lg:pr-12">
					<h3 class="m-0 type-h4 text-ink">{{ item.title }}</h3>
					<p class="m-0 type-body text-ink-soft">{{ item.body }}</p>
				</div>
				<WindowFrame :path="item.path" :image="item.media" v-bind="zoom" sizes="(min-width: 1280px) 840px, 100vw" />
			</div>
			<ul v-if="listed.length" class="m-0 grid list-none gap-x-10 p-0 md:grid-cols-2" :class="listed.length % 3 ? '' : 'lg:grid-cols-3'">
				<li v-for="item in listed" :key="item.id ?? item.title" class="flex flex-col gap-2 border-t border-line py-6 lg:gap-2.5 lg:py-7">
					<h3 class="m-0 type-h4 text-ink">{{ item.title }}</h3>
					<p class="m-0 type-body text-ink-soft">{{ item.body }}</p>
				</li>
			</ul>
		</section>

		<section v-if="data.quote" class="reveal site-container flex flex-col gap-6 pb-(--block-gap)" aria-labelledby="quote">
			<h2 id="quote" :class="labels.quoteLabel ? HEADING : 'sr-only'">{{ labels.quoteLabel || data.quote.name }}</h2>
			<ClientQuote v-bind="data.quote" large />
		</section>

		<section v-if="hasArchitecture && project.architecture" :class="[SECTION, 'gap-3.5 pb-(--block-gap)']" aria-labelledby="architecture">
			<h2 id="architecture" :class="HEADING">{{ labels.architectureLabel }}</h2>
			<ArchitectureDiagram :architecture="project.architecture" />
		</section>

		<section v-if="project.learned && labels.learnedLabel" :class="[SECTION, 'gap-3.5 pb-(--block-gap)']" aria-labelledby="learned">
			<h2 id="learned" :class="HEADING">{{ labels.learnedLabel }}</h2>
			<p class="m-0 max-w-[760px] type-body-l whitespace-pre-line text-ink-soft">{{ project.learned }}</p>
		</section>

		<section v-if="project.stack?.length" :class="[SECTION, 'gap-3.5 pb-(--block-gap)']" aria-labelledby="stack">
			<h2 id="stack" :class="HEADING">{{ labels.stackLabel }}</h2>
			<UiTags :tags="project.stack" class="lg:gap-2" />
		</section>

		<div v-if="screens.length" class="site-container grid gap-x-6 gap-y-8 pb-(--section-gap) lg:grid-cols-2 lg:gap-y-12">
			<figure
				v-for="(screen, index) in screens"
				:key="screen.id ?? screen.path ?? ''"
				class="reveal m-0 flex min-w-0 flex-col gap-3"
				:class="screens.length % 2 && index === 0 ? 'lg:col-span-2' : ''"
			>
				<WindowFrame
					v-bind="zoom"
					:path="screen.path"
					:image="screen.media"
					:ratio="screen.media ? (screen.crop === 'strip' ? STRIP_RATIO : undefined) : SHOT_PLACEHOLDER_RATIO"
					:sizes="screens.length % 2 && index === 0 ? HERO_SIZES : '(min-width: 1280px) 590px, 100vw'"
					:placeholder-kicker="labels.placeholderLabel"
					:placeholder-suffix="labels.placeholderSuffix"
					:placeholder-label="screen.placeholderLabel"
					:placeholder-spec="screen.placeholderSpec"
				/>
				<figcaption v-if="screen.caption" class="max-w-[680px] type-body-s text-mute">{{ screen.caption }}</figcaption>
			</figure>
		</div>

		<aside v-if="data.post && labels.relatedPostLabel" class="site-container pb-4 lg:pb-6">
			<NuxtLink
				:to="href(`/blog/${data.post.slug}`)"
				class="group flex flex-col gap-1.5 rounded-md border border-line px-5 py-5 no-underline transition-colors duration-150 ease-(--ease) hover:border-line-strong md:px-7 lg:px-9 lg:py-7"
			>
				<span class="type-mono-label text-mute">{{ labels.relatedPostLabel }}</span>
				<span class="type-h4 text-ink group-hover:underline group-hover:underline-offset-4">{{ data.post.title }}</span>
			</NuxtLink>
		</aside>

		<nav v-if="data.next" class="site-container pb-[72px] md:pb-24" :aria-label="labels.nextLabel ?? undefined">
			<NuxtLink
				:to="href(`/projects/${data.next.slug}`)"
				class="group grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 rounded-md border border-line-strong bg-surface p-5 no-underline md:p-7 lg:gap-y-2 lg:rounded-lg lg:px-9 lg:py-8"
			>
				<span class="type-mono-label text-accent">{{ labels.nextLabel }}</span>
				<span class="col-start-1 row-start-2 type-h3 text-ink">{{ data.next.title.replace(/\.$/, '') }}</span>
				<svg
					class="col-start-2 row-start-2 my-[5.5px] h-4 w-5 shrink-0 text-accent transition-transform duration-200 ease-(--ease) group-hover:translate-x-1 md:my-2 md:h-[19px] md:w-[26px] lg:row-span-2 lg:row-start-1 lg:my-0"
					viewBox="0 0 26 19"
					fill="none"
					stroke="currentColor"
					stroke-width="3"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
				>
					<path d="M2 9.5H23M15.5 2L23 9.5L15.5 17" />
				</svg>
			</NuxtLink>
		</nav>
	</article>
</template>

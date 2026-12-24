<script setup lang="ts">
import type { HomeData } from '#shared/types/content'

const data = await useContent<HomeData>('home')
const { data: layout } = useLayoutContent()
const href = useHref()
const { track, trackLink } = useAnalytics()

const page = computed(() => data.value.page)
const portrait = computed(() => asMedia(page.value.portrait))
const recommendations = computed(() => {
	const label = page.value.allRecommendationsLabel
	const url = page.value.allRecommendationsUrl || layout.value?.site.linkedinUrl
	if (!label || !url) return null
	return { href: url, text: label.replace('{count}', String(data.value.testimonialCount)) }
})
const featured = computed(() => data.value.projects.find(project => project.card?.size === 'featured') ?? data.value.projects[0])
const others = computed(() => data.value.projects.filter(project => project !== featured.value))
const moreGroups = computed(() => {
	const items = page.value.more.items ?? []
	return [
		{ id: 'more-client', label: page.value.more.clientLabel, items: items.filter(item => item.kind !== 'open') },
		{ id: 'more-open', label: page.value.more.openLabel, items: items.filter(item => item.kind === 'open') }
	].filter(group => group.items.length)
})
const leadQuote = computed(() => data.value.testimonials[0])
const otherQuotes = computed(() => data.value.testimonials.slice(1))

function quoteProps({ quote, name, initials, role, quoteLanguage }: HomeData['testimonials'][number]) {
	return { quote, name, initials, role, quoteLanguage }
}

const caption = computed(() => page.value.portraitCaption)
const headlineLines = computed(() => {
	const lines = (page.value.headline ?? '').split('\n')
	const last = lines.pop() ?? ''
	const cut = last.lastIndexOf(' ') + 1
	return { lines, lead: last.slice(0, cut), accent: last.slice(cut) }
})

useSeo(() => ({
	title: page.value.meta?.title ?? layout.value?.site.title ?? '',
	description: page.value.meta?.description,
	image: page.value.meta?.image,
	type: 'website'
}))

const PORTRAIT_SIZES = '(min-width: 1024px) 380px, 90vw'

useHead(() => ({ link: portrait.value ? [imagePreload('preload-portrait', portrait.value, PORTRAIT_SIZES)] : [] }))
</script>

<template>
	<div>
		<section
			class="site-container grid grid-cols-1 gap-y-[22px] pt-12 pb-10 md:grid-cols-[minmax(0,1fr)_300px] md:grid-rows-[auto_auto_auto_auto_auto_1fr] md:gap-x-8 md:gap-y-0 md:pt-18 md:pb-14 lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-none lg:items-center lg:gap-x-12 lg:gap-y-0 lg:pt-24 lg:pb-16"
		>
			<div class="contents lg:flex lg:flex-col lg:items-start lg:gap-7">
				<p v-if="page.eyebrowCommand" class="type-mono-s break-words whitespace-pre-wrap text-mute md:col-span-2 md:mb-[26px] lg:col-auto lg:mb-0">
					<span class="text-accent" aria-hidden="true">$ </span
					><template v-if="page.eyebrowCommandShort"
						><span class="md:hidden">{{ page.eyebrowCommandShort }}</span
						><span class="hidden md:inline">{{ page.eyebrowCommand }}</span></template
					><template v-else>{{ page.eyebrowCommand }}</template>
				</p>
				<h1 class="type-display-xl md:col-span-2 md:mb-[26px] lg:col-auto lg:mb-0">
					<template v-for="line in headlineLines.lines" :key="line">{{ line }}<br /></template>{{ headlineLines.lead
					}}<span :class="headlineLines.lines.length ? 'text-accent' : undefined">{{ headlineLines.accent }}</span>
				</h1>
				<p class="max-w-[600px] type-body-l text-ink-soft md:col-start-1 md:mb-7 lg:col-auto lg:mb-0">{{ page.valueProp }}</p>
				<div class="flex flex-col gap-3 md:col-start-1 md:mb-7 lg:col-auto lg:mb-0 lg:flex-row">
					<UiButton block class="lg:w-auto" :to="href(page.primaryCta.href)">{{ page.primaryCta.label }}</UiButton>
					<UiButton block kind="secondary" class="lg:w-auto" :to="href(page.secondaryCta.href)">{{ page.secondaryCta.label }}</UiButton>
				</div>
			</div>

			<figure
				class="relative m-0 h-[340px] w-full overflow-hidden rounded-lg border border-line bg-surface md:col-start-2 md:row-span-4 md:row-start-3 md:h-[400px] md:self-start lg:row-span-1 lg:row-start-auto lg:h-[520px] lg:self-auto"
			>
				<div class="absolute top-[-64px] left-1/2 aspect-[380/603] w-[330px] -translate-x-1/2 md:top-[23px] md:w-[244px] lg:top-[-43px] lg:w-[380px]">
					<ResponsiveImage v-if="portrait" :image="portrait" priority :sizes="PORTRAIT_SIZES" img-class="object-top" />
				</div>
				<figcaption
					v-if="caption?.user"
					class="absolute bottom-[13px] left-[13px] flex items-center gap-2 rounded-sm border border-line-strong bg-bg px-3 py-[9px] type-mono-s whitespace-nowrap lg:bottom-[15px] lg:left-[15px] lg:px-3.5 lg:py-2.5"
				>
					<span class="text-accent">{{ caption.user }}</span>
					<span v-if="caption.path" class="hidden text-mute lg:inline">{{ caption.path }}</span>
					<span v-if="caption.note" class="text-ink-soft"><span aria-hidden="true">· </span>{{ caption.note }}</span>
				</figcaption>
			</figure>
		</section>

		<section v-if="page.now.items?.length" class="site-container pb-18 md:pb-24 lg:pb-30" aria-labelledby="now-label">
			<div class="flex flex-col gap-4 border-y border-line py-6 lg:flex-row lg:gap-12 lg:py-8">
				<div class="flex flex-col items-start gap-3 lg:w-[300px] lg:shrink-0">
					<h2 id="now-label" class="m-0 flex">
						<UiStatus tone="live">{{ page.now.label }}</UiStatus>
					</h2>
					<p v-if="page.availability.detail" class="type-body-s text-mute">{{ page.availability.detail }}</p>
					<NuxtLink
						v-if="page.now.moreLabel"
						:to="href('/now')"
						class="group -my-3 inline-flex min-h-target items-center gap-2 type-mono-s text-accent no-underline hover:underline hover:underline-offset-4"
						>{{ page.now.moreLabel }}<ArrowGlyph
					/></NuxtLink>
				</div>
				<NowList :items="page.now.items" class="lg:flex-1" />
			</div>
		</section>

		<section id="work" class="site-container flex scroll-mt-24 flex-col gap-7 pb-18 md:gap-9 md:pb-24 lg:gap-10 lg:pb-30">
			<SectionHeader :heading="page.work.heading" :sub="page.work.sub" />
			<ProjectCard
				v-if="featured"
				:project="featured"
				:link-label="page.readCaseStudyLabel"
				featured
				@open="track('project-open', { project: featured.slug })"
			/>
			<ul class="-mt-3 grid list-none gap-4 p-0 md:-mt-5 md:grid-cols-2 lg:-mt-4 lg:grid-cols-3 lg:gap-6">
				<li
					v-for="(project, index) in others"
					:key="project.slug"
					class="min-w-0"
					:class="index === others.length - 1 && others.length % 2 ? 'md:max-lg:col-span-2' : ''"
				>
					<ProjectCard :project="project" :link-label="page.readCaseStudyLabel" @open="track('project-open', { project: project.slug })" />
				</li>
			</ul>
		</section>

		<section v-if="moreGroups.length" class="reveal site-container flex flex-col gap-7 pb-18 md:gap-9 md:pb-24 lg:gap-10 lg:pb-36">
			<SectionHeader :heading="page.more.heading" :sub="page.more.sub" />
			<div v-for="group in moreGroups" :key="group.id" class="flex flex-col lg:pt-2">
				<h3 v-if="group.label" :id="group.id" class="type-mono-label text-accent">{{ group.label }}</h3>
				<ul class="list-none p-0" :aria-labelledby="group.label ? group.id : undefined">
					<MoreWorkRow
						v-for="item in group.items"
						:key="item.id ?? item.title"
						:meta="item.meta"
						:title="item.title"
						:description="item.description"
						:link-label="item.linkLabel"
						:href="item.href"
						:external="item.external"
						:level="group.label ? 'h4' : 'h3'"
					/>
				</ul>
			</div>
		</section>

		<section
			v-if="data.services.length"
			id="services"
			class="reveal site-container flex scroll-mt-24 flex-col gap-7 pb-18 md:gap-9 md:pb-24 lg:gap-10 lg:pb-36"
		>
			<SectionHeader :heading="page.services.heading" :sub="page.services.sub" />
			<ServiceList :services="data.services" />
		</section>

		<section v-if="data.testimonials.length" class="reveal site-container flex flex-col gap-7 pb-18 md:gap-9 md:pb-24 lg:gap-10 lg:pb-36">
			<SectionHeader :heading="page.testimonials.heading" :sub="page.testimonials.sub" />
			<ClientQuote v-if="leadQuote" v-bind="quoteProps(leadQuote)" large class="lg:py-2" />
			<div v-if="otherQuotes.length" class="grid gap-9 pb-4 lg:grid-cols-2 lg:gap-12 lg:pt-4">
				<ClientQuote v-for="testimonial in otherQuotes" :key="testimonial.id" v-bind="quoteProps(testimonial)" />
			</div>
			<a
				v-if="recommendations"
				:href="recommendations.href"
				target="_blank"
				rel="noopener"
				class="-mt-[15px] inline-flex min-h-target items-center self-start type-mono-s text-accent underline underline-offset-[3px] transition-colors duration-150 ease-(--ease) hover:text-accent-hover md:-mt-[23px] lg:-mt-[27px] [&>span[aria-hidden]]:inline-block"
				@click="trackLink(recommendations.href)"
				><GlyphLabel :text="recommendations.text" new-tab
			/></a>
		</section>
	</div>
</template>

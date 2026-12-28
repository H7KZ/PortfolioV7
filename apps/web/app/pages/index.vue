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
const nowItems = computed(() => withTexts(page.value.now.items, 'key', 'value').filter(item => item.onHome))
const projects = computed(() => withTexts(data.value.projects, 'title'))
const services = computed(() => withTexts(data.value.services, 'title'))
const quotes = computed(() => withTexts(data.value.testimonials, 'quote'))
const featured = computed(() => projects.value.find(project => project.card?.size === 'featured') ?? projects.value[0])
const others = computed(() => projects.value.filter(project => project !== featured.value))
const moreGroups = computed(() => {
	const { items, clientLabel, openLabel } = page.value.more
	const rows = withTexts(items, 'title')
	return [
		{ id: 'more-client', label: clientLabel, items: rows.filter(item => item.kind !== 'open'), folds: false },
		{ id: 'more-open', label: openLabel, items: rows.filter(item => item.kind === 'open'), folds: Boolean(openLabel) }
	].filter(group => group.items.length)
})
/** On a phone the open source and study rows open on tap. */
const unfolded = ref(false)
const leadQuote = computed(() => quotes.value[0])
const otherQuotes = computed(() => quotes.value.slice(1))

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

const PORTRAIT_SIZES = '(min-width: 1024px) 380px, (min-width: 768px) 300px, 330px'
const SECTION = 'site-container flex flex-col gap-7 pb-(--section-gap) md:gap-9 lg:gap-10'

useHead(() => ({ link: portrait.value ? [imagePreload('preload-portrait', portrait.value, PORTRAIT_SIZES)] : [] }))
</script>

<template>
	<div>
		<section
			class="site-container grid grid-cols-1 gap-y-[22px] pt-12 pb-10 md:grid-cols-[minmax(0,1fr)_300px] md:grid-rows-[auto_auto_auto_auto_auto_1fr] md:gap-x-8 md:gap-y-0 md:pt-18 md:pb-14 lg:pt-24 lg:pb-16 roomy:grid-cols-[minmax(0,1fr)_380px] roomy:grid-rows-none roomy:items-center roomy:gap-x-12"
		>
			<div class="contents roomy:flex roomy:flex-col roomy:items-start roomy:gap-7">
				<p
					v-if="page.eyebrowCommand"
					class="type-mono-s break-words whitespace-pre-wrap text-mute md:col-span-2 md:mb-[26px] roomy:col-auto roomy:mb-0"
				>
					<span class="text-accent" aria-hidden="true">$ </span
					><template v-if="page.eyebrowCommandShort"
						><span class="md:hidden">{{ page.eyebrowCommandShort }}</span
						><span class="hidden md:inline">{{ page.eyebrowCommand }}</span></template
					><template v-else>{{ page.eyebrowCommand }}</template>
				</p>
				<h1 v-if="page.headline" class="type-display-xl md:col-span-2 md:mb-[26px] roomy:col-auto roomy:mb-0">
					<template v-for="line in headlineLines.lines" :key="line">{{ line }}<br /></template>{{ headlineLines.lead
					}}<span :class="headlineLines.lines.length ? 'text-accent' : undefined">{{ headlineLines.accent }}</span>
				</h1>
				<p v-if="page.valueProp" class="max-w-[600px] type-body-l text-ink-soft md:col-start-1 md:mb-7 roomy:col-auto roomy:mb-0">
					{{ page.valueProp }}
				</p>
				<div
					v-if="page.primaryCta.label || page.secondaryCta.label"
					class="flex flex-col gap-3 md:col-start-1 md:mb-7 roomy:col-auto roomy:mb-0 roomy:flex-row"
				>
					<UiButton v-if="page.primaryCta.label" block class="roomy:w-auto" :to="href(page.primaryCta.href)">{{ page.primaryCta.label }}</UiButton>
					<UiButton v-if="page.secondaryCta.label" block kind="secondary" class="roomy:w-auto" :to="href(page.secondaryCta.href)">{{
						page.secondaryCta.label
					}}</UiButton>
				</div>
			</div>

			<figure
				class="relative m-0 h-[340px] w-full overflow-hidden rounded-lg border border-line bg-surface md:col-start-2 md:row-span-4 md:row-start-3 md:h-[400px] md:self-start roomy:row-span-1 roomy:row-start-auto roomy:h-[520px] roomy:self-auto"
			>
				<div
					class="absolute top-[-64px] left-1/2 aspect-[380/603] w-[330px] -translate-x-1/2 md:top-[-34px] md:w-[300px] roomy:top-[-43px] roomy:w-[380px]"
				>
					<ResponsiveImage v-if="portrait" :image="portrait" priority :sizes="PORTRAIT_SIZES" img-class="object-top" />
				</div>
				<figcaption
					v-if="caption?.user"
					class="absolute bottom-[13px] left-[13px] flex flex-wrap items-center gap-x-2 rounded-sm border border-line-strong bg-bg px-3 py-[9px] type-mono-s lg:bottom-[15px] lg:left-[15px] lg:px-3.5 lg:py-2.5"
				>
					<span class="text-accent">{{ caption.user }}</span>
					<span v-if="caption.path" class="hidden text-mute lg:inline">{{ caption.path }}</span>
					<span v-if="caption.note" class="text-ink-soft"><span aria-hidden="true">· </span>{{ caption.note }}</span>
				</figcaption>
			</figure>
		</section>

		<section v-if="nowItems.length || page.availability.detail" class="site-container pb-(--section-gap)" aria-labelledby="now-label">
			<div class="flex flex-col gap-4 border-y border-line py-6 lg:py-8 roomy:flex-row roomy:gap-12">
				<div class="flex flex-col items-start gap-3 roomy:w-[300px] roomy:shrink-0">
					<h2 v-if="page.now.label" id="now-label" class="m-0 flex">
						<UiStatus tone="live">{{ page.now.label }}</UiStatus>
					</h2>
					<p v-if="page.availability.detail" class="type-body text-ink-soft">{{ page.availability.detail }}</p>
					<NuxtLink
						v-if="page.now.moreLabel"
						:to="href('/now')"
						class="group -my-3 inline-flex min-h-target items-center gap-2 type-mono-s text-accent no-underline hover:underline hover:underline-offset-4"
						>{{ page.now.moreLabel }}<ArrowGlyph
					/></NuxtLink>
				</div>
				<NowList v-if="nowItems.length" :items="nowItems" class="roomy:flex-1" />
			</div>
		</section>

		<section v-if="projects.length" id="work" :class="SECTION">
			<SectionHeader :heading="page.work.heading" :sub="page.work.sub" />
			<ProjectCard
				v-if="featured"
				:project="featured"
				:link-label="page.readCaseStudyLabel"
				featured
				@open="track('project-open', { project: featured.slug })"
			/>
			<ul v-if="others.length" role="list" class="-mt-3 grid list-none gap-4 p-0 md:-mt-5 lg:-mt-4 lg:gap-6 wide:grid-cols-2 roomy:grid-cols-3">
				<li
					v-for="(project, index) in others"
					:key="project.slug"
					class="min-w-0"
					:class="index === others.length - 1 && others.length % 2 ? 'wide:col-span-2 roomy:col-span-1' : ''"
				>
					<ProjectCard :project="project" :link-label="page.readCaseStudyLabel" @open="track('project-open', { project: project.slug })" />
				</li>
			</ul>
		</section>

		<section v-if="services.length" id="services" :class="SECTION">
			<ServiceList :services="services" :header="page.services" />
			<NuxtLink
				v-if="page.services.moreLabel && page.services.moreHref"
				:to="href(page.services.moreHref)"
				class="-my-3 self-start py-3 type-mono-s text-accent no-underline hover:underline hover:underline-offset-4"
				>{{ page.services.moreLabel }}<ArrowGlyph class="ml-2"
			/></NuxtLink>
		</section>

		<section v-if="quotes.length" :class="SECTION">
			<SectionHeader :heading="page.testimonials.heading" :sub="page.testimonials.sub" />
			<ClientQuote v-if="leadQuote" v-bind="quoteProps(leadQuote)" large class="lg:py-2" />
			<div v-if="otherQuotes.length" class="grid gap-9 pb-4 lg:gap-12 lg:pt-4 roomy:grid-cols-2">
				<ClientQuote v-for="testimonial in otherQuotes" :key="testimonial.id" v-bind="quoteProps(testimonial)" />
			</div>
			<a
				v-if="recommendations"
				:href="recommendations.href"
				target="_blank"
				rel="noopener"
				class="-mt-[15px] self-start py-3 type-mono-s wrap-anywhere text-accent underline underline-offset-[3px] transition-colors duration-150 ease-(--ease) hover:text-accent-hover md:-mt-[23px] lg:-mt-[27px] [&>span[aria-hidden]]:inline-block"
				@click="trackLink(recommendations.href)"
				><GlyphLabel :text="recommendations.text" new-tab
			/></a>
		</section>

		<section v-if="moreGroups.length" id="more-work" :class="SECTION">
			<SectionHeader :heading="page.more.heading" :sub="page.more.sub" />
			<div v-for="group in moreGroups" :key="group.id" class="flex flex-col lg:pt-2">
				<h3 v-if="group.label" :id="group.id" class="type-mono-label text-mute">
					<button
						v-if="group.folds"
						type="button"
						class="js-only flex min-h-target w-full items-center gap-2 type-mono-s text-accent md:hidden"
						:aria-expanded="unfolded"
						:aria-controls="`${group.id}-list`"
						@click="unfolded = !unfolded"
					>
						<span aria-hidden="true">{{ unfolded ? '−' : '+' }}</span>{{ group.label }} ({{ group.items.length }})
					</button>
					<!-- Takes the place of the button wherever that is hidden: on a wide screen, on paper and without JavaScript. -->
					<span :class="group.folds ? 'phone-collapsed' : ''">{{ group.label }}</span>
				</h3>
				<ul
					role="list"
					:id="`${group.id}-list`"
					class="list-none p-0"
					:class="group.folds && !unfolded ? 'phone-collapsed' : ''"
					:aria-labelledby="group.label ? group.id : undefined"
				>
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
	</div>
</template>

<script setup lang="ts">
import type { PageData } from '#shared/types/content'

const route = useRoute()
const data = await useContent<PageData>(`pages/${String(route.params.slug)}`)
const href = useHref()

// The page exists only in the other language. The services are the closest content, and the language switch leads there too.
if (!data.value.page) await navigateTo(href('/#services'), { redirectCode: 302, replace: true })

const page = computed(() => data.value.page)
const title = computed(() => splitDot(page.value?.title))
const nowItems = computed(() => withTexts(data.value.now?.items, 'key', 'value'))
const services = computed(() => withTexts(data.value.services, 'title'))
const projects = computed(() => withTexts(data.value.projects, 'title'))
const faq = computed(() => withTexts(page.value?.faq, 'question', 'answer'))
const ONE_COLUMN = 'site-container pb-(--block-gap)'
const SPLIT = 'site-container grid gap-4 pb-(--block-gap) lg:grid-cols-[minmax(0,360fr)_minmax(0,840fr)] lg:gap-0'

useSeo(() => ({
	title: page.value?.meta?.title ?? title.value.text,
	description: page.value?.meta?.description ?? page.value?.lede,
	image: page.value?.meta?.image,
	type: 'website',
	extra: faq.value.length
		? [
				{
					'@context': 'https://schema.org',
					'@type': 'FAQPage',
					mainEntity: faq.value.map(item => ({
						'@type': 'Question',
						name: item.question,
						acceptedAnswer: { '@type': 'Answer', text: item.answer }
					}))
				}
			]
		: []
}))
</script>

<template>
	<article v-if="page">
		<header class="site-container flex flex-col items-start gap-4 pt-9 pb-9 md:gap-5 md:pt-14 md:pb-12 lg:pt-[72px] lg:pb-16">
			<p v-if="page.label" class="type-mono-label text-mute">{{ page.label }}</p>
			<h1 v-if="title.text" class="max-w-[1000px] type-display-l text-ink">{{ title.text }}<span v-if="title.dot" class="text-accent">.</span></h1>
			<p v-if="page.lede" class="max-w-[760px] type-body-l text-ink-soft">{{ page.lede }}</p>
			<UiButton v-if="page.ctaLabel && page.ctaHref" :to="href(page.ctaHref)" class="mt-2 max-md:w-full">{{ page.ctaLabel }}</UiButton>
		</header>

		<section v-if="data.now && nowItems.length" :class="ONE_COLUMN" :aria-labelledby="data.now.label ? 'page-now' : undefined">
			<div class="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-5">
				<h2 v-if="data.now.label" id="page-now" class="m-0 flex">
					<UiStatus tone="live">{{ data.now.label }}</UiStatus>
				</h2>
				<p v-if="data.now.updated" class="type-mono-s text-mute">{{ data.now.updated }}</p>
			</div>
			<NowList :items="nowItems" detailed />
		</section>

		<section v-if="services.length" :class="[ONE_COLUMN, 'flex flex-col gap-7 lg:gap-10']">
			<ServiceList :services="services" :header="data.servicesHeader" />
		</section>

		<div v-if="page.contentHtml" :class="SPLIT">
			<!-- eslint-disable-next-line vue/no-v-html -->
			<div class="prose-site max-w-[760px] lg:col-start-2 [&>h2:first-child]:mt-0!" v-html="articleHtml(page.contentHtml)"></div>
		</div>

		<section v-if="projects.length" :class="SPLIT" :aria-labelledby="page.projectsHeading ? 'page-projects' : undefined">
			<h2 v-if="page.projectsHeading" id="page-projects" class="m-0 type-h3 text-ink">{{ page.projectsHeading }}</h2>
			<ul role="list" class="m-0 list-none border-t border-line p-0 lg:col-start-2">
				<li
					v-for="project in projects"
					:key="project.slug"
					class="group relative flex items-center gap-4 border-b border-line py-5 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-focus"
				>
					<div class="flex min-w-0 flex-1 flex-col gap-1.5">
						<p v-if="project.kicker" class="type-mono-label text-mute">{{ project.kicker }}</p>
						<h3 class="type-h4 text-ink">
							<NuxtLink
								:to="href(`/projects/${project.slug}`)"
								class="text-ink no-underline group-hover:underline group-hover:underline-offset-4 after:absolute after:inset-0 after:content-[''] focus-visible:outline-none"
								>{{ project.title }}</NuxtLink
							>
						</h3>
						<p v-if="project.lede" class="type-body text-ink-soft">{{ project.lede }}</p>
					</div>
					<RowArrow class="max-[20rem]:hidden" />
				</li>
			</ul>
		</section>

		<section v-if="faq.length" :class="SPLIT" :aria-labelledby="page.faqHeading ? 'page-faq' : undefined">
			<h2 v-if="page.faqHeading" id="page-faq" class="m-0 type-h3 text-ink">{{ page.faqHeading }}</h2>
			<dl class="m-0 border-t border-line lg:col-start-2">
				<div v-for="item in faq" :key="item.id ?? item.question" class="flex flex-col gap-2 border-b border-line py-6">
					<dt class="type-h4 text-ink">{{ item.question }}</dt>
					<dd class="m-0 max-w-[720px] type-body text-ink-soft">{{ item.answer }}</dd>
				</div>
			</dl>
		</section>
	</article>
</template>

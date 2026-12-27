<script setup lang="ts">
import type { LegalPage } from '#shared/types/content'

const { page } = defineProps<{ page: LegalPage }>()

const locale = useLocaleCode()

const title = computed(() => (page.title.endsWith('.') ? { plain: page.title.slice(0, -1), accent: '.' } : { plain: page.title, accent: '' }))

/** A section made of nothing but a bullet list is the short summary; the design lifts it into a callout above the text. */
const SUMMARY = /<h2(?:\s[^>]*)?>([^<]*)<\/h2>\s*(<ul class="list-bullet">(?:(?!<h2)[\s\S])*?<\/ul>)\s*(?=<h2|$)/
const split = computed(() => {
	const html = articleHtml(page.contentHtml)
	const match = SUMMARY.exec(html)
	if (!match) return { summary: null, body: html }
	return { summary: { label: match[1], list: match[2] }, body: html.replace(match[0], '') }
})
const toc = computed(() => page.toc.filter(item => split.value.body.includes(`id="${item.id}"`)))
</script>

<template>
	<article class="site-container pt-9 pb-[72px] md:pt-14 md:pb-24 lg:pt-16 lg:pb-36">
		<div class="roomy:flex roomy:items-start roomy:gap-[120px]">
			<TocBox rail :label="page.tocLabel" :items="toc" />
			<div class="flex max-w-[800px] min-w-0 flex-col gap-[18px] lg:gap-[22px] roomy:flex-1">
				<p v-if="page.label" class="type-mono-label text-mute">{{ page.label }}</p>
				<h1 class="type-display-l">
					{{ title.plain }}<span class="text-accent">{{ title.accent }}</span>
				</h1>
				<div
					v-if="page.effectiveDate || page.bindingNote"
					class="flex flex-col items-start gap-4 lg:flex-row lg:flex-wrap lg:items-center lg:gap-x-2 lg:gap-y-2"
				>
					<UiStatus v-if="page.effectiveDate">
						<span
							>{{ page.updatedLabel }} <time :datetime="page.effectiveDate">{{ formatDay(page.effectiveDate, locale) }}</time></span
						>
					</UiStatus>
					<p v-if="page.bindingNote" class="type-mono-s text-mute">{{ page.bindingNote }}</p>
				</div>

				<section v-if="split.summary" class="flex flex-col gap-2.5 rounded-md border border-accent bg-accent-soft px-5 py-[18px] lg:px-6 lg:py-[22px]">
					<p class="type-mono-label text-accent">{{ split.summary.label }}</p>
					<!-- eslint-disable-next-line vue/no-v-html -->
					<div class="prose-site max-w-[701px]" v-html="split.summary.list"></div>
				</section>

				<TocBox :label="page.tocLabel" :items="toc" />
				<!-- eslint-disable-next-line vue/no-v-html -->
				<div class="prose-site [--measure:42.5rem]" v-html="split.body"></div>
				<slot />
			</div>
		</div>
	</article>
</template>

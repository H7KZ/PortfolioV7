<script setup lang="ts">
import type { ProjectCard } from '#shared/types/content'

const {
	project,
	linkLabel,
	featured = false
} = defineProps<{
	project: ProjectCard
	linkLabel?: string | null
	/** One card across the whole row, with the image beside the text on desktop. */
	featured?: boolean
}>()
const emit = defineEmits<{ open: [] }>()

const href = useHref()
const image = computed(() => asMedia(project.thumbnail))
const accent = computed(() => projectAccent(project.accent))
const SIZES = '(min-width: 1440px) 384px, (min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw'
const FEATURED_SIZES = '(min-width: 1440px) 740px, (min-width: 1024px) 62vw, 100vw'
</script>

<template>
	<article
		class="group relative flex h-full flex-col overflow-hidden rounded-lg border border-line bg-surface transition-colors duration-150 ease-(--ease) hover:border-line-strong has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-focus"
		:class="[accent.class, featured ? 'roomy:grid roomy:grid-cols-[minmax(0,62fr)_minmax(0,38fr)]' : '']"
		:style="accent.style"
	>
		<div
			class="relative flex shrink-0 overflow-hidden bg-surface-2"
			:class="featured ? 'h-62 md:h-[420px] roomy:h-full roomy:min-h-[480px]' : 'h-62 md:h-56'"
		>
			<ResponsiveImage
				v-if="image"
				:image="image"
				alt=""
				class="absolute inset-0"
				:img-class="featured ? 'object-left-top' : 'object-top'"
				:sizes="featured ? FEATURED_SIZES : SIZES"
			/>
			<div
				v-else
				class="absolute inset-0 bg-[radial-gradient(circle,color-mix(in_srgb,var(--color-ink)_5%,transparent)_1px,transparent_1.5px)] bg-size-[20px_20px]"
				aria-hidden="true"
			></div>
		</div>
		<div class="flex flex-1 flex-col gap-3 px-6 pt-6 pb-[22px] wrap-anywhere" :class="featured ? 'lg:gap-4 lg:p-9' : ''">
			<!-- Beside other cards the line always takes the height of two, so the titles of a row start together. -->
			<p v-if="project.card?.meta || project.card?.year" class="type-mono-label text-mute" :class="featured ? '' : 'content-end wide:min-h-8'">
				{{ project.card.meta }}
				<span v-if="project.card.year" class="whitespace-nowrap"><template v-if="project.card.meta">· </template>{{ project.card.year }}</span>
			</p>
			<!-- The status sits beside the text, because on the screenshot it covered the product's own logo. -->
			<div class="flex flex-wrap items-center gap-x-3 gap-y-2">
				<h3 class="text-ink" :class="featured ? 'type-h2-section' : 'type-h3-desktop'">
					<NuxtLink
						:to="href(`/projects/${project.slug}`)"
						class="text-ink no-underline after:absolute after:inset-0 after:content-[''] focus-visible:outline-none"
						@click="emit('open')"
						>{{ splitDot(project.title).text }}</NuxtLink
					>
				</h3>
				<UiStatus v-if="project.card?.badge" tone="live">{{ project.card.badge }}</UiStatus>
			</div>
			<p v-if="project.card?.description" class="type-body text-ink-soft" :class="featured ? 'lg:type-body-l' : ''">{{ project.card.description }}</p>
			<UiTags :tags="project.card?.chips" />
			<div class="min-h-0 flex-1" aria-hidden="true"></div>
			<p v-if="linkLabel" class="flex items-start justify-between border-t border-line pt-4 type-mono-s" aria-hidden="true">
				<span class="text-ink">{{ linkLabel }}</span>
				<span class="text-accent transition-transform duration-200 ease-(--ease) group-hover:translate-x-1"><ArrowGlyph /></span>
			</p>
		</div>
	</article>
</template>

<script setup lang="ts">
const { label, title, description, tags, price, ctaLabel, ctaHref } = defineProps<{
	label?: string | null
	title: string
	description: string
	tags?: string[] | null
	price?: string | null
	ctaLabel?: string | null
	ctaHref?: string
}>()
</script>

<template>
	<article class="flex h-full flex-col items-start gap-3 rounded-md border border-line bg-surface p-[22px] lg:gap-3.5 lg:rounded-lg lg:p-7">
		<UiStatus v-if="label">{{ label }}</UiStatus>
		<h3 class="font-sans text-[20px] leading-[25px] font-medium tracking-[-0.3px] text-ink lg:text-[22px] lg:leading-[27px] lg:tracking-[-0.4px]">
			{{ title }}
		</h3>
		<p class="type-body text-ink-soft">{{ description }}</p>
		<UiTags :tags="tags" />
		<div v-if="price || (ctaLabel && ctaHref)" class="mt-auto flex w-full flex-col gap-1 pt-2">
			<p v-if="price" class="type-body-medium text-ink">{{ price }}</p>
			<NuxtLink
				v-if="ctaLabel && ctaHref"
				:to="ctaHref"
				class="group inline-flex min-h-target items-center gap-2 self-start type-mono-s text-accent no-underline hover:underline hover:underline-offset-4"
				>{{ ctaLabel }}<ArrowGlyph class="transition-transform duration-200 ease-(--ease) group-hover:translate-x-1" />
				<span class="sr-only">: {{ title }}</span>
			</NuxtLink>
		</div>
	</article>
</template>

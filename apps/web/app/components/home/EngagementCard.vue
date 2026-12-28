<script setup lang="ts">
const { title, description, price, ctaLabel, ctaHref } = defineProps<{
	title: string
	description?: string | null
	price?: string | null
	ctaLabel?: string | null
	ctaHref: string
}>()
</script>

<template>
	<article class="flex h-full flex-col items-start gap-3 rounded-lg border border-line bg-surface p-[22px] wrap-anywhere lg:gap-3.5 lg:p-7">
		<h3 class="type-h3 text-ink">{{ title }}</h3>
		<p v-if="description" class="type-body text-ink-soft">{{ description }}</p>
		<div v-if="price || ctaLabel" class="mt-auto flex w-full flex-col gap-1 pt-2">
			<p v-if="price" class="type-body-medium text-ink">{{ price }}</p>
			<NuxtLink
				v-if="ctaLabel"
				:to="ctaHref"
				class="group inline-flex min-h-target items-center gap-2 self-start type-mono-s text-accent no-underline hover:underline hover:underline-offset-4"
				>{{ ctaLabel }}<ArrowGlyph class="transition-transform duration-200 ease-(--ease) group-hover:translate-x-1" />
				<span class="sr-only">: {{ title }}</span>
			</NuxtLink>
		</div>
	</article>
</template>

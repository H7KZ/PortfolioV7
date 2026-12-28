<script setup lang="ts">
const { label, title, to } = defineProps<{
	label: string | null | undefined
	title: string
	to: string
	/** Language of the title when the page has another one. */
	titleLang?: string
}>()
</script>

<template>
	<NuxtLink
		:to="to"
		class="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 rounded-md border border-line-strong bg-surface p-5 wrap-break-word no-underline md:p-7 lg:gap-y-2 lg:rounded-lg lg:px-9 lg:py-8"
	>
		<span v-if="label" class="type-mono-label text-accent">{{ label }}</span>
		<span :lang="titleLang" class="col-start-1 row-start-2 type-h3 text-ink max-[20rem]:col-span-2">{{ title }}</span>
		<svg
			class="col-start-2 row-start-2 my-[5.5px] h-4 w-5 shrink-0 text-accent transition-transform duration-200 ease-(--ease) group-hover:translate-x-1 max-[20rem]:row-start-1 md:my-2 md:h-[19px] md:w-[26px] lg:row-span-2 lg:row-start-1 lg:my-0"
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
</template>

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
		<RowArrow class="col-start-2 row-start-2 my-[5.5px] max-[20rem]:row-start-1 md:my-2 lg:row-span-2 lg:row-start-1 lg:my-0" />
	</NuxtLink>
</template>

<script setup lang="ts">
const { name } = defineProps<{ name: string }>()

const href = useHref()
/** The Figma wordmark tints the dot before the TLD. */
const wordmark = computed(() => {
	const dot = name.lastIndexOf('.')
	return dot > 0 ? { head: name.slice(0, dot), dot: '.', tail: name.slice(dot + 1) } : { head: name, dot: '', tail: '' }
})
</script>

<template>
	<NuxtLink
		:to="href('/')"
		class="tap-target inline-flex min-h-control-sm min-w-0 items-center rounded-[4px] type-mono-m text-ink no-underline transition-colors duration-150 ease-(--ease) hover:text-accent"
	>
		<!-- Where the name does not fit beside the mark, it wraps out of the one visible line. Screen readers still read it. -->
		<span class="flex h-[1.4em] flex-wrap gap-x-2 overflow-hidden">
			<svg class="my-[0.1em] h-[1.2em] w-[0.6em] shrink-0 text-accent" viewBox="0 0 9 18" fill="currentColor" aria-hidden="true">
				<path d="M0 0H9L4.5 4.5L2.5 9L5.5 11L9 18H0V0Z" />
			</svg>
			<span class="whitespace-nowrap"
				>{{ wordmark.head }}<span v-if="wordmark.dot" class="text-accent">{{ wordmark.dot }}</span
				>{{ wordmark.tail }}</span
			>
		</span>
	</NuxtLink>
</template>

<script setup lang="ts">
import type { VNode } from 'vue'

const {
	kind = 'primary',
	to,
	href,
	type = 'button',
	external = false,
	disabled = false,
	dot = false,
	block = false,
	size = 'default'
} = defineProps<{
	kind?: 'primary' | 'secondary'
	to?: string
	href?: string
	type?: 'button' | 'submit'
	external?: boolean
	disabled?: boolean
	dot?: boolean
	block?: boolean
	size?: 'default' | 'small'
}>()
defineSlots<{ default(): VNode[] }>()

// The slot sits in a span so label and trailing glyph stay one inline run (a space apart, as in Figma) instead of two flex items a full gap apart.
const classes = computed(() => [
	'[--glyph-gap:0.3em] type-button inline-flex max-w-full shrink-0 items-center justify-center gap-2.5 rounded-sm text-center no-underline transition-colors duration-150 ease-(--ease)',
	size === 'small' ? 'tap-target min-h-control-sm px-4 py-1.5' : 'min-h-control-lg px-[22px] py-3.5',
	block ? 'w-full' : '',
	// A form that is sending marks its button with aria-disabled: it keeps the focus and its color, and only waits.
	'aria-disabled:cursor-wait disabled:cursor-not-allowed disabled:opacity-40',
	kind === 'primary'
		? // Contrast themes drop the fill, so only a border still makes it a button there.
			'bg-accent text-accent-ink hover:bg-accent-hover disabled:hover:bg-accent forced-colors:border'
		: 'border border-control text-ink hover:border-ink-soft hover:bg-surface-2 disabled:hover:border-control disabled:hover:bg-transparent'
])
const dotClass = computed(() => ['size-[7px] shrink-0 rounded-full', kind === 'primary' ? 'bg-accent-ink' : 'bg-accent'])
</script>

<template>
	<NuxtLink v-if="to" :to="to" :class="classes">
		<span v-if="dot" :class="dotClass" aria-hidden="true"></span>
		<span><slot /></span>
	</NuxtLink>
	<a v-else-if="href" :href="href" :class="classes" :target="external ? '_blank' : undefined" :rel="external ? 'noopener' : undefined">
		<span v-if="dot" :class="dotClass" aria-hidden="true"></span>
		<span><slot /><span v-if="external && !endsWithArrow($slots.default?.() ?? [])" class="ml-(--glyph-gap)" aria-hidden="true">↗</span></span>
	</a>
	<button v-else :type="type" :class="classes" :disabled="disabled">
		<span v-if="dot" :class="dotClass" aria-hidden="true"></span>
		<span><slot /></span>
	</button>
</template>

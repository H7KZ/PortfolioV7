<script setup lang="ts">
import type { VNode } from 'vue'

const { to, current } = defineProps<{ to: string; current?: 'page' | 'true' }>()
defineSlots<{ default(): VNode[] }>()
</script>

<template>
	<NuxtLink
		:to="to"
		:aria-current="current"
		class="tap-target inline-flex min-h-control-sm items-center justify-center rounded-[4px] type-button no-underline decoration-1 underline-offset-4 transition-colors duration-150 ease-(--ease)"
		:class="current ? 'text-ink' : 'text-ink-soft hover:text-ink hover:underline'"
	>
		<!-- The bar hangs below the label instead of stacking with it, so the label keeps one baseline across the links. -->
		<span class="relative"
			><slot /><span v-if="isExternal(to) && !endsWithArrow($slots.default?.() ?? [])" class="ml-[0.3em]" aria-hidden="true">↗</span
			><span
				v-if="current"
				class="absolute top-full left-1/2 mt-0.5 h-0.5 w-4 -translate-x-1/2 bg-accent forced-colors:bg-[CanvasText]"
				aria-hidden="true"
			></span
		></span>
	</NuxtLink>
</template>

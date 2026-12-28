<script setup lang="ts">
const { icon, label, sub, href, external } = defineProps<{
	icon: string
	label: string | null | undefined
	sub?: string | null
	href: string
	external?: boolean
}>()

/** An address too long for one line breaks after the @. */
const subParts = computed(() => (sub ?? '').split(/(@)/))
</script>

<template>
	<a
		:href="href"
		:target="external ? '_blank' : undefined"
		:rel="external ? 'noopener' : undefined"
		class="group flex items-center gap-3.5 rounded-md border border-line bg-surface py-3.5 pr-[18px] pl-3.5 no-underline transition-colors duration-150 ease-(--ease) hover:border-line-strong lg:gap-4 lg:py-4 lg:pr-5 lg:pl-4"
	>
		<span class="grid h-11 w-11 shrink-0 place-items-center rounded-sm border border-line-strong bg-bg type-mono-s text-accent" aria-hidden="true">{{
			icon
		}}</span>
		<span class="flex min-w-0 flex-1 flex-col gap-0.5">
			<span v-if="label" class="type-body-medium text-ink"><GlyphLabel :text="label" :new-tab="external" /></span>
			<span v-if="sub" class="type-mono-s break-words text-mute"
				><template v-for="(part, index) in subParts" :key="index">{{ part }}<wbr v-if="part === '@'" /></template
			></span>
		</span>
		<span
			v-if="!href.startsWith('mailto:')"
			class="flex w-[9px] justify-end type-mono-m text-accent transition-transform duration-150 ease-(--ease) group-hover:translate-x-0.5"
			aria-hidden="true"
			><template v-if="external">↗</template><ArrowGlyph v-else
		/></span>
	</a>
</template>

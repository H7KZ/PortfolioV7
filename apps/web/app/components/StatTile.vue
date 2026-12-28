<script setup lang="ts">
const { label, value, sub, variant } = defineProps<{
	label: string
	value: string
	sub?: string | null
	variant?: 'number' | 'text' | 'accent' | null
}>()
</script>

<template>
	<div class="flex flex-col gap-2 rounded-md border border-line bg-surface px-5 pt-5 pb-[19px] md:pb-[18px] lg:min-h-[158px] lg:gap-2.5 lg:p-6">
		<dt class="flex items-center gap-2 type-mono-label text-mute">
			<span class="h-1.5 w-1.5 shrink-0 rounded-full bg-line-strong" aria-hidden="true"></span>{{ label }}
		</dt>
		<dd class="m-0 type-h3" :class="[variant === 'accent' ? 'text-accent' : 'text-ink', !variant || variant === 'number' ? 'lg:type-stat' : '']">
			{{ value }}
		</dd>
		<dd v-if="sub" class="m-0 type-body-s text-mute">{{ sub }}</dd>
	</div>
</template>

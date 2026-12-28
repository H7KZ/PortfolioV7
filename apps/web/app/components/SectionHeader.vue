<script setup lang="ts">
const { heading, sub, id } = defineProps<{ heading: string | null | undefined; sub?: string | null; id?: string }>()
</script>

<template>
	<div v-if="heading || sub || $slots.default" class="flex break-inside-avoid break-after-avoid flex-col gap-3 border-b border-line pb-7 lg:gap-4 lg:pb-10">
		<h2 v-if="heading" :id="id" class="max-w-[760px] type-h2-section whitespace-pre-line text-ink">{{ heading }}</h2>
		<p v-if="sub" class="max-w-[640px] type-body-l-lg text-ink-soft">{{ sub }}</p>
		<slot />
	</div>
</template>

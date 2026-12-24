<script setup lang="ts">
const { items } = defineProps<{ items: { id?: string | null; label: string; value: string; sub?: string | null }[] }>()
</script>

<template>
	<dl class="m-0 grid border-t border-line md:grid-cols-(--cols) md:gap-x-10" :style="{ '--cols': `repeat(${Math.min(items.length, 3)}, minmax(0, 1fr))` }">
		<div v-for="item in items" :key="item.id ?? item.label" class="flex flex-col gap-1.5 py-6 max-md:border-b max-md:border-line lg:gap-2 lg:py-9">
			<dt class="type-mono-label text-mute">{{ item.label }}</dt>
			<dd class="m-0 type-figure text-ink">{{ item.value }}</dd>
			<dd v-if="item.sub" class="m-0 type-body-s text-mute">{{ item.sub }}</dd>
		</div>
	</dl>
</template>

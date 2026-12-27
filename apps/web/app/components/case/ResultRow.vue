<script setup lang="ts">
const { items } = defineProps<{ items: { id?: string | null; label: string; value: string; sub?: string | null }[] }>()
</script>

<template>
	<dl class="m-0 grid border-t border-line md:grid-cols-(--cols) md:gap-x-10" :style="{ '--cols': `repeat(${Math.min(items.length, 3)}, minmax(0, 1fr))` }">
		<div
			v-for="item in items"
			:key="item.id ?? item.label"
			class="grid grid-cols-[minmax(0,1fr)_fit-content(60%)] items-center gap-x-4 py-4 max-md:border-b max-md:border-line md:flex md:flex-col md:items-stretch md:gap-1.5 md:py-6 lg:gap-2 lg:py-9"
		>
			<dt class="type-mono-label text-mute max-md:self-end">{{ item.label }}</dt>
			<dd class="m-0 type-h2 text-ink max-md:col-start-2 max-md:row-span-2 max-md:row-start-1 max-md:text-right md:type-figure">{{ item.value }}</dd>
			<dd v-if="item.sub" class="m-0 type-body-s text-mute max-md:self-start">{{ item.sub }}</dd>
		</div>
	</dl>
</template>

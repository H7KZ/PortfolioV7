<script setup lang="ts">
const { items } = defineProps<{ items: { id?: string | null; label: string; value: string; sub?: string | null }[] }>()
</script>

<template>
	<dl class="m-0 grid border-t border-line wide:grid-cols-[repeat(auto-fit,minmax(max(12rem,28%),1fr))] wide:gap-x-10">
		<div
			v-for="item in items"
			:key="item.id ?? item.label"
			class="flex flex-col gap-1.5 py-4 wide:py-6 narrow:border-b narrow:border-line roomy:gap-2 roomy:py-9 phone:grid phone:grid-cols-[minmax(0,1fr)_fit-content(60%)] phone:items-center phone:gap-x-4 phone:gap-y-0"
		>
			<dt class="type-mono-label text-mute phone:self-end">{{ item.label }}</dt>
			<dd class="m-0 type-h2 text-ink wide:type-figure phone:col-start-2 phone:row-span-2 phone:row-start-1 phone:text-right">{{ item.value }}</dd>
			<dd v-if="item.sub" class="m-0 type-body-s text-mute phone:self-start">{{ item.sub }}</dd>
		</div>
	</dl>
</template>

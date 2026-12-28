<script setup lang="ts">
const { tags } = defineProps<{ tags: (string | null | undefined)[] | null | undefined }>()

const shown = computed(() => (tags ?? []).filter(Boolean))
</script>

<template>
	<ul v-if="shown.length" role="list" class="flex list-none flex-wrap gap-1.5 p-0">
		<li v-for="tag in shown" :key="tag!">
			<UiTag>{{ tag }}</UiTag>
		</li>
	</ul>
</template>

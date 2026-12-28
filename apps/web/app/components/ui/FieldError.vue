<script setup lang="ts">
const { id, text } = defineProps<{ id: string; text: string }>()
</script>

<template>
	<p :id="id" class="flex items-start gap-2 text-danger">
		<span aria-hidden="true" class="type-mono-s">!</span>
		<span class="type-body-s">{{ text }}</span>
	</p>
</template>

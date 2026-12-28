<script setup lang="ts">
const { address } = defineProps<{ address: string }>()

/** A narrow line breaks after the @, not in the middle of the domain. */
const parts = computed(() => address.split('@'))
</script>

<template>
	<template v-for="(part, index) in parts" :key="index"
		><template v-if="index">@<wbr /></template>{{ part }}</template
	>
</template>

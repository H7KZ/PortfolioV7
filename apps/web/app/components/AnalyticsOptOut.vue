<script setup lang="ts">
const { title, activeText, inactiveText, optOutLabel, optInLabel } = defineProps<{
	title?: string | null
	activeText?: string | null
	inactiveText?: string | null
	optOutLabel?: string | null
	optInLabel?: string | null
}>()

const STORAGE_KEY = 'umami.disabled'
const optedOut = ref(false)
/** The statistics script skips a browser that asks not to be tracked, so there is nothing left to switch. */
const doNotTrack = ref(false)
const ready = ref(false)

onMounted(() => {
	try {
		optedOut.value = localStorage.getItem(STORAGE_KEY) === '1'
	} catch {
		optedOut.value = false
	}
	doNotTrack.value = navigator.doNotTrack === '1'
	ready.value = true
})

function toggle(): void {
	try {
		if (optedOut.value) localStorage.removeItem(STORAGE_KEY)
		else localStorage.setItem(STORAGE_KEY, '1')
		optedOut.value = !optedOut.value
	} catch {
		optedOut.value = false
	}
}
</script>

<template>
	<section
		v-if="activeText && inactiveText"
		class="js-only flex flex-wrap items-center gap-4 rounded-md border border-line bg-surface px-5 py-[22px] lg:px-6"
		aria-labelledby="analytics-opt-out"
	>
		<div class="flex min-w-0 flex-[1_1_13.75rem] flex-col gap-1">
			<h2 v-if="title" id="analytics-opt-out" class="type-mono-label text-mute">{{ title }}</h2>
			<p class="type-body text-ink" aria-live="polite">{{ optedOut || doNotTrack ? inactiveText : activeText }}</p>
		</div>
		<UiButton v-if="!doNotTrack && optInLabel && optOutLabel" kind="secondary" :disabled="!ready" @click="toggle">{{
			optedOut ? optInLabel : optOutLabel
		}}</UiButton>
	</section>
</template>

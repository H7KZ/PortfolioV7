<script setup lang="ts">
const { darkLabel, lightLabel } = defineProps<{ darkLabel?: string | null; lightLabel?: string | null }>()

const STORAGE_KEY = 'theme'
const COLORS = { dark: '#0b0d10', light: '#f7f8f9' }
const light = useState('theme-light', () => false)

function paintBrowserBar(): void {
	document.querySelector('meta[name="theme-color"]')?.setAttribute('content', light.value ? COLORS.light : COLORS.dark)
}

onMounted(() => {
	light.value = document.documentElement.dataset.theme === 'light'
	paintBrowserBar()
})

function toggle(): void {
	light.value = !light.value
	if (light.value) document.documentElement.dataset.theme = 'light'
	else delete document.documentElement.dataset.theme
	paintBrowserBar()
	try {
		// Dark is the default, so going back to it leaves nothing stored in the browser.
		if (light.value) localStorage.setItem(STORAGE_KEY, 'light')
		else localStorage.removeItem(STORAGE_KEY)
	} catch {
		// Storage can be blocked; the theme then lasts until the page is closed.
	}
}
</script>

<template>
	<button
		v-if="darkLabel && lightLabel"
		type="button"
		class="grid place-items-center rounded-[6px] border border-line-strong text-mute transition-colors duration-150 ease-(--ease) hover:text-ink"
		:aria-label="light ? darkLabel : lightLabel"
		:title="light ? darkLabel : lightLabel"
		@click="toggle"
	>
		<!-- Both icons are in the markup and CSS picks one, because the server does not know the theme. -->
		<svg class="size-4 light:hidden" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" aria-hidden="true">
			<circle cx="8" cy="8" r="3" />
			<path d="M8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15M3 3l1.1 1.1M11.9 11.9 13 13M3 13l1.1-1.1M11.9 4.1 13 3" />
		</svg>
		<svg
			class="hidden size-4 light:block"
			viewBox="0 0 16 16"
			fill="none"
			stroke="currentColor"
			stroke-width="1.4"
			stroke-linejoin="round"
			aria-hidden="true"
		>
			<path d="M13.5 9.8A6 6 0 0 1 6.2 2.5a6 6 0 1 0 7.3 7.3Z" />
		</svg>
	</button>
</template>

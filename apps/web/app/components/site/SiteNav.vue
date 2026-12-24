<script setup lang="ts">
const { data: layout } = useLayoutContent()
const { items, currentOf, locales, currentLocale, otherLocale, languageNames, localePath, trackSwitch } = useNavigation(layout)
const href = useHref()
const route = useRoute()

const navigation = computed(() => layout.value?.navigation)
/** The Figma wordmark tints the dot before the TLD. */
const wordmark = computed(() => {
	const text = navigation.value?.wordmark ?? ''
	const dot = text.lastIndexOf('.')
	return dot > 0 ? { head: text.slice(0, dot), dot: '.', tail: text.slice(dot + 1) } : { head: text, dot: '', tail: '' }
})
/** The toggle label names the locales in order, "EN / CS", so the switcher's segments stay CMS copy. */
const languageLabels = computed(() => (navigation.value?.toggleLanguageLabel ?? '').split('/').map(label => label.trim()))
const menuOpen = useState('menu-open', () => false)
const menuButton = useTemplateRef<HTMLButtonElement>('menuButton')

function closeMenu(returnFocus = true): void {
	if (!menuOpen.value) return
	menuOpen.value = false
	if (returnFocus) nextTick(() => menuButton.value?.focus())
}

watch(
	() => route.fullPath,
	() => closeMenu(false)
)
</script>

<template>
	<header v-if="navigation" class="sticky top-0 z-40 border-b border-line bg-bg">
		<div class="site-container flex items-center justify-between gap-2 py-3.5 md:py-5">
			<NuxtLink
				:to="href('/')"
				class="tap-target inline-flex min-h-control-sm items-center gap-2 rounded-[4px] type-mono-m text-ink no-underline transition-colors duration-150 ease-(--ease) hover:text-accent"
				@click="closeMenu(false)"
			>
				<svg class="h-[18px] w-[9px] shrink-0 text-accent" viewBox="0 0 9 18" fill="currentColor" aria-hidden="true">
					<path d="M0 0H9L4.5 4.5L2.5 9L5.5 11L9 18H0V0Z" />
				</svg>
				<span
					>{{ wordmark.head }}<span v-if="wordmark.dot" class="text-accent">{{ wordmark.dot }}</span
					>{{ wordmark.tail }}</span
				>
			</NuxtLink>

			<div class="flex items-center gap-3.5 md:gap-8">
				<nav :aria-label="navigation.navLabel ?? undefined" class="max-md:hidden">
					<ul class="flex list-none items-center gap-7 p-0">
						<li v-for="item in items" :key="item.id ?? item.href">
							<UiLink :to="href(item.href)" :current="currentOf(item)">{{ item.label }}</UiLink>
						</li>
					</ul>
				</nav>

				<UiButton kind="secondary" size="small" dot class="max-[359px]:hidden" :to="href(navigation.hire.href)">{{ navigation.hire.label }}</UiButton>
				<div class="flex h-control-sm rounded-[6px] border border-line-strong max-md:hidden">
					<NuxtLink
						v-for="(code, index) in locales"
						:key="code"
						:to="localePath(code)"
						:hreflang="code"
						:lang="code"
						:aria-current="code === currentLocale ? 'true' : undefined"
						class="tap-target inline-flex h-full min-w-12 items-center justify-center rounded-[5px] type-mono-s no-underline transition-colors duration-150 ease-(--ease)"
						:class="code === currentLocale ? 'bg-surface-2 text-ink' : 'text-mute hover:text-ink'"
						@click="code !== currentLocale && trackSwitch(code)"
						>{{ languageLabels[index] ?? code }}<span v-if="languageNames?.[code]" class="sr-only"> ({{ languageNames[code] }})</span></NuxtLink
					>
				</div>
				<ThemeToggle
					:light-label="navigation.lightThemeLabel"
					:dark-label="navigation.darkThemeLabel"
					class="tap-target size-control-sm shrink-0 max-md:hidden"
				/>
				<button
					ref="menuButton"
					type="button"
					class="grid size-target place-items-center rounded-md text-ink transition-colors duration-150 ease-(--ease) hover:bg-surface-2 md:hidden"
					:aria-expanded="menuOpen"
					aria-controls="mobile-menu"
					:aria-label="(menuOpen ? navigation.closeMenuLabel : navigation.toggleMenuLabel) ?? undefined"
					@click="menuOpen = !menuOpen"
				>
					<svg
						v-if="menuOpen"
						class="size-[22px]"
						viewBox="0 0 22 22"
						fill="none"
						stroke="currentColor"
						stroke-width="1.8"
						stroke-linecap="round"
						aria-hidden="true"
					>
						<path d="M5 5L17 17M17 5L5 17" />
					</svg>
					<svg
						v-else
						class="size-[22px]"
						viewBox="0 0 22 22"
						fill="none"
						stroke="currentColor"
						stroke-width="1.8"
						stroke-linecap="round"
						aria-hidden="true"
					>
						<path d="M3 6H19M3 11H19M3 16H13" />
					</svg>
				</button>
			</div>
		</div>

		<!-- The panel renders in body so the sticky header's own stacking context never clips it. -->
		<Teleport to="body">
			<MobileMenu v-if="menuOpen && layout" :layout="layout" :menu-button="menuButton" @close="closeMenu()" />
		</Teleport>
		<!-- Without JavaScript the menu button does nothing, so phones get the links as a plain list instead. -->
		<nav :aria-label="navigation.navLabel ?? undefined" class="nojs-only site-container border-t border-line md:hidden">
			<ul class="flex list-none flex-wrap gap-x-6 p-0">
				<li v-for="item in items" :key="item.id ?? item.href">
					<UiLink :to="href(item.href)" :current="currentOf(item)">{{ item.label }}</UiLink>
				</li>
				<li>
					<UiLink :to="localePath(otherLocale)">{{ navigation.toggleLanguageLabel }}</UiLink>
				</li>
			</ul>
		</nav>
	</header>
</template>

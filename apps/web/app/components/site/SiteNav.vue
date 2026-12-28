<script setup lang="ts">
const { data: layout } = useLayoutContent()
const { items, currentOf, currentLocale, locales, otherLocale, languageNames, localePath, chooseLocale } = useNavigation(layout)
const href = useHref()
const route = useRoute()
const { contactEmail } = useRuntimeConfig().public

const navigation = computed(() => layout.value?.navigation)
/** The toggle label names the locales in order, "EN / CS", so the switcher's segments stay CMS copy. */
const languageLabels = computed(() => (navigation.value?.toggleLanguageLabel ?? '').split('/').map(label => label.trim()))
const menuOpen = useState('menu-open', () => false)
const menuButton = useTemplateRef<HTMLButtonElement>('menuButton')
const menuLabel = computed(() => (menuOpen.value && navigation.value?.closeMenuLabel) || navigation.value?.toggleMenuLabel || navigation.value?.navLabel)

/** On the contact page itself the button leads down to the form. */
const hireHref = computed(() => {
	const target = href(navigation.value?.hire.href)
	return target === route.path ? `${target}#brief` : target
})

function onHire(): void {
	if (hireHref.value.endsWith('#brief')) document.getElementById('contact-fullName')?.focus({ preventScroll: true })
}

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
	<!-- On a very low screen the header would take a third of the view, so there it scrolls away with the page. -->
	<header v-if="navigation" class="sticky top-0 z-40 border-b border-line bg-bg print:hidden" :class="menuOpen ? '' : '[@media(max-height:400px)]:static'">
		<div class="site-container flex items-center justify-between gap-2 py-3.5 md:py-5">
			<SiteLogo :name="navigation.wordmark || contactEmail.split('@')[1]!" @click="closeMenu(false)" />

			<div class="flex shrink-0 items-center gap-3.5 md:gap-5 lg:gap-8">
				<nav :aria-label="navigation.navLabel ?? undefined" class="narrow:hidden">
					<ul role="list" class="flex list-none items-center gap-5 p-0 lg:gap-7">
						<li v-for="item in items" :key="item.id ?? item.href">
							<UiLink :to="href(item.href)" :current="currentOf(item)">{{ item.label }}</UiLink>
						</li>
					</ul>
				</nav>

				<UiButton v-if="navigation.hire.label" kind="secondary" size="small" dot :to="hireHref" @click="onHire">{{ navigation.hire.label }}</UiButton>
				<div
					role="group"
					:aria-label="navigation.languageLabel ?? undefined"
					class="flex h-control-sm rounded-sm border border-line-strong narrow:hidden"
				>
					<NuxtLink
						v-for="(code, index) in locales"
						:key="code"
						:to="localePath(code)"
						:hreflang="code"
						:lang="code"
						:aria-current="code === currentLocale ? 'true' : undefined"
						class="tap-target inline-flex h-full min-w-12 items-center justify-center rounded-[5px] type-mono-s no-underline transition-colors duration-150 ease-(--ease)"
						:class="
							code === currentLocale ? 'bg-surface-2 text-ink inset-ring inset-ring-control forced-colors:border' : 'text-mute hover:text-ink'
						"
						@click="chooseLocale(code)"
						>{{ languageLabels[index] || code }}<span v-if="languageNames?.[code]" class="sr-only"> ({{ languageNames[code] }})</span></NuxtLink
					>
				</div>
				<ThemeToggle
					:light-label="navigation.lightThemeLabel"
					:dark-label="navigation.darkThemeLabel"
					class="tap-target size-control-sm shrink-0 narrow:hidden"
				/>
				<button
					v-if="menuLabel"
					ref="menuButton"
					type="button"
					class="js-only grid size-target place-items-center rounded-md text-ink transition-colors duration-150 ease-(--ease) hover:bg-surface-2 wide:hidden"
					:aria-expanded="menuOpen"
					aria-controls="mobile-menu"
					:aria-label="menuLabel"
					@click="menuOpen = !menuOpen"
				>
					<svg class="size-[22px]" viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
						<path :d="menuOpen ? 'M5 5L17 17M17 5L5 17' : 'M3 6H19M3 11H19M3 16H13'" />
					</svg>
				</button>
			</div>
		</div>

		<MobileMenu v-if="menuOpen && layout" :layout="layout" :menu-button="menuButton" @close="closeMenu()" />
		<!-- Without JavaScript the menu button does nothing, so phones get the links as a plain list instead. -->
		<nav :aria-label="navigation.navLabel ?? undefined" class="nojs-only site-container border-t border-line wide:hidden">
			<ul role="list" class="flex list-none flex-wrap gap-x-6 p-0">
				<li v-for="item in items" :key="item.id ?? item.href">
					<UiLink :to="href(item.href)" :current="currentOf(item)">{{ item.label }}</UiLink>
				</li>
				<li>
					<UiLink :to="localePath(otherLocale)" :lang="otherLocale" :hreflang="otherLocale">{{
						languageNames?.[otherLocale] || navigation.toggleLanguageLabel || otherLocale
					}}</UiLink>
				</li>
			</ul>
		</nav>
	</header>
</template>

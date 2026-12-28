<script setup lang="ts">
import type { LayoutData, Locale } from '#shared/types/content'

const { layout, menuButton } = defineProps<{ layout: LayoutData; menuButton: HTMLButtonElement | null }>()
const emit = defineEmits<{ close: [] }>()

const layoutRef = computed(() => layout)
const { items, currentOf, locales, currentLocale, languageNames, localePath, chooseLocale } = useNavigation(layoutRef)
const href = useHref()
const { trackLink } = useAnalytics()

const navigation = computed(() => layout.navigation)
const links = computed(() => [
	...items.value,
	...withTexts(navigation.value.mobileMenu?.extraItems, 'label').map(item => ({ ...item, match: 'exact' as const }))
])

const panel = useTemplateRef<HTMLElement>('panel')

function chooseLocaleAndClose(code: Locale): void {
	chooseLocale(code)
	emit('close')
}

function focusables(): HTMLElement[] {
	const inside = Array.from(panel.value?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])') ?? [])
	return menuButton ? [menuButton, ...inside] : inside
}

/** Keeps Tab inside the menu button and the panel. */
function onKeydown(event: KeyboardEvent): void {
	if (event.key === 'Escape') {
		event.preventDefault()
		emit('close')
		return
	}
	if (event.key !== 'Tab') return
	const list = focusables()
	if (list.length === 0) return
	event.preventDefault()
	const index = list.indexOf(document.activeElement as HTMLElement)
	const next = event.shiftKey ? (index <= 0 ? list.length - 1 : index - 1) : (index + 1) % list.length
	list[next]?.focus()
}

function setBackground(open: boolean): void {
	for (const element of document.querySelectorAll<HTMLElement>('[data-menu-inert]')) element.inert = open
	document.documentElement.style.overflow = open ? 'hidden' : ''
}

/** From this width on the header shows the links itself and the panel is hidden, as after turning a phone. */
const wide = import.meta.client ? window.matchMedia('(width >= 48rem)') : null
const onWide = (event: MediaQueryListEvent) => event.matches && emit('close')

onMounted(() => {
	wide?.addEventListener('change', onWide)
	setBackground(true)
	document.addEventListener('keydown', onKeydown)
	panel.value?.querySelector<HTMLElement>('a[href]')?.focus()
})

onBeforeUnmount(() => {
	wide?.removeEventListener('change', onWide)
	setBackground(false)
	document.removeEventListener('keydown', onKeydown)
})
</script>

<template>
	<div
		id="mobile-menu"
		ref="panel"
		class="absolute inset-x-0 top-[calc(100%+1px)] flex h-[calc(100dvh-100%-1px)] flex-col overflow-y-auto bg-bg px-(--gutter) pt-2 pb-8 low:px-5 wide:hidden"
	>
		<nav :aria-label="navigation.navLabel ?? undefined">
			<ul role="list" class="flex list-none flex-col gap-2 p-0 low:grid low:grid-cols-2 low:gap-x-6">
				<li v-for="item in links" :key="item.id ?? item.href" class="flex min-h-16 border-b border-line">
					<NuxtLink
						:to="href(item.href)"
						:aria-current="currentOf(item)"
						class="flex flex-1 flex-wrap content-center items-center gap-x-3 type-h2 no-underline"
						:class="currentOf(item) ? 'text-ink' : 'text-ink-soft'"
						@click="emit('close')"
					>
						{{ item.label }}
						<span v-if="currentOf(item) && navigation.currentLabel" class="type-mono-s text-accent">{{ navigation.currentLabel }}</span>
					</NuxtLink>
				</li>
			</ul>
		</nav>

		<div class="mt-auto flex flex-col items-start gap-4 pt-8 low:flex-row low:flex-wrap low:items-center low:pt-4">
			<div class="flex flex-wrap items-center gap-3">
				<div role="group" :aria-label="navigation.languageLabel ?? undefined" class="flex flex-wrap gap-2 rounded-[8px] border border-line-strong p-1">
					<NuxtLink
						v-for="code in locales"
						:key="code"
						:to="localePath(code)"
						:hreflang="code"
						:lang="code"
						:aria-current="code === currentLocale ? 'true' : undefined"
						class="flex min-h-target items-center rounded-sm px-4 type-body-s no-underline"
						:class="
							code === currentLocale ? 'bg-surface-2 text-ink inset-ring inset-ring-control forced-colors:border' : 'text-mute hover:text-ink'
						"
						@click="chooseLocaleAndClose(code)"
						>{{ languageNames?.[code] || code }}</NuxtLink
					>
				</div>
				<ThemeToggle :light-label="navigation.lightThemeLabel" :dark-label="navigation.darkThemeLabel" class="size-13 rounded-[8px]!" />
			</div>
			<UiButton
				v-if="navigation.mobileMenu?.primaryCta?.href && navigation.mobileMenu.primaryCta.label"
				block
				class="low:w-auto"
				:to="href(navigation.mobileMenu.primaryCta.href)"
				@click="emit('close')"
				>{{ navigation.mobileMenu.primaryCta.label }}</UiButton
			>
			<a
				v-if="navigation.mobileMenu?.email"
				:href="`mailto:${navigation.mobileMenu.email}`"
				class="relative max-w-full type-mono-s wrap-anywhere text-mute no-underline after:absolute after:inset-x-0 after:-inset-y-3 hover:text-ink"
				@click="trackLink('mailto:')"
				><MailAddress :address="navigation.mobileMenu.email"
			/></a>
		</div>
	</div>
</template>

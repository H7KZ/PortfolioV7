import type { LayoutData, Locale } from '#shared/types/content'

const LOCALES: Locale[] = ['en', 'cs']

interface NavItem {
	href: string
	match?: 'exact' | 'prefix' | null
}

/** The language the visitor picked with the switch, kept for a year. */
export function useLanguageChoice() {
	const secure = useRuntimeConfig().public.siteUrl.startsWith('https:')
	return useCookie<Locale | null>('locale', { maxAge: 365 * 24 * 60 * 60, sameSite: 'lax', secure })
}

/** The address without its language prefix. */
export function useBarePath() {
	const route = useRoute()
	return computed(() => route.path.replace(/^\/cs(?=\/|$)/, '') || '/')
}

/** Language of a post's title where the page has another one, because the post has no Czech text yet. */
export function usePostLang(): (slug: string) => 'en' | undefined {
	const locale = useLocaleCode()
	const { data: layout } = useLayoutContent()
	return slug => (locale.value === 'cs' && layout.value?.untranslatedPaths.includes(`/blog/${slug}`) ? 'en' : undefined)
}

export function useNavigation(layout: Ref<LayoutData | undefined>) {
	const locale = useLocaleCode()
	const barePath = useBarePath()
	const switchLocalePath = useSwitchLocalePath()
	const choice = useLanguageChoice()
	const { track } = useAnalytics()

	const otherLocale = computed<Locale>(() => (locale.value === 'en' ? 'cs' : 'en'))
	const items = computed(() => withTexts(layout.value?.navigation.items, 'label').filter(item => item.visible !== false))
	const languageNames = computed(() => layout.value?.navigation.languageNames)

	/** The work section stands for the start page; a link to any other section is not a page. */
	function isActive(item: NavItem): boolean {
		const [before, hash] = item.href.split('#')
		const path = before || '/'
		if (hash && hash !== 'work') return false
		return barePath.value === path || (item.match === 'prefix' && path !== '/' && barePath.value.startsWith(`${path}/`))
	}

	/** Case studies belong to the work section, so its link is current there without being the page itself. */
	function currentOf(item: NavItem): 'page' | 'true' | undefined {
		if (isActive(item)) return 'page'
		const [path, hash] = item.href.split('#')
		if ((path || '/') === '/' && hash === 'work' && barePath.value.startsWith('/projects/')) return 'true'
		return undefined
	}

	/** A page without a version in the other language leads to the services there, the closest content. */
	function localePath(target: Locale): string {
		const home = target === 'cs' ? '/cs' : '/'
		if (target !== locale.value && layout.value?.singleLanguagePaths.includes(barePath.value)) return `${home}#services`
		return switchLocalePath(target) || home
	}

	function chooseLocale(target: Locale): void {
		choice.value = target
		if (target !== locale.value) track('locale-switch', { to: target })
	}

	return { items, currentOf, locales: LOCALES, currentLocale: locale, otherLocale, languageNames, localePath, chooseLocale }
}

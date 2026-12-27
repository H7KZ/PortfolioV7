export const LOCALES = ['en', 'cs'] as const
export type Locale = (typeof LOCALES)[number]

export const BASE_URL = process.env.SITE_BASE_URL ?? process.env.REDESIGN_BASE_URL ?? 'http://localhost:3000'

/** Every page that exists in both languages. */
export const ROUTES = [
	'/',
	'/projects/ohlidame',
	'/projects/kreditozrouti',
	'/projects/deeptrace',
	'/projects/iont_platform',
	'/projects/kmk_family',
	'/projects/intedat',
	'/projects/corac_scorecard',
	'/projects/disenchantment',
	'/projects/insis_mcp',
	'/projects/proofstone',
	'/resume',
	'/contact',
	'/blog',
	'/blog/traefik_with_cloudflare_inside_docker_simplified',
	'/blog/ohlidame_61_days_with_ai_agents',
	'/now',
	'/ai-workflow',
	'/privacy',
	'/terms'
] as const

/** Pages without an English version. */
export const CZECH_ONLY = ['/vyvoj-aplikaci'] as const

export const NOT_FOUND = '/this-page-does-not-exist'

export function localized(path: string, locale: Locale): string {
	if (locale === 'en') return path
	return path === '/' ? '/cs' : `/cs${path}`
}

export interface SitePage {
	locale: Locale
	/** Address on the site, with the language prefix. */
	path: string
	status: 200 | 404
}

/** Every address to check, the error page included. */
export const PAGES: SitePage[] = [
	...LOCALES.flatMap(locale => [
		...ROUTES.map(route => ({ locale, path: localized(route, locale), status: 200 as const })),
		{ locale, path: localized(NOT_FOUND, locale), status: 404 as const }
	]),
	...CZECH_ONLY.map(route => ({ locale: 'cs' as const, path: localized(route, 'cs'), status: 200 as const }))
]

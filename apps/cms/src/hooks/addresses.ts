/** Pages the web renders itself. A CMS page or a redirect at one of these addresses would never show, or would hide the page. */
export const BUILT_IN_PAGES = ['resume', 'blog', 'contact', 'privacy', 'terms']

/** First parts of an address that the web keeps for itself, so nothing from the CMS is ever looked up there. */
const RESERVED = ['api', 'media', 'fonts', 'favicon', 'logo', '_nuxt', '_internal', '_preview']

/** Files the web writes itself. The PDF exists once per language. */
const BUILT_IN_FILES = [
	'cv.pdf',
	'cs/cv.pdf',
	'favicon.ico',
	'favicon.png',
	'feed.xml',
	'humans.txt',
	'llms.txt',
	'llms-full.txt',
	'robots.txt',
	'security.txt',
	'.well-known/security.txt',
	'sitemap.xml'
]

const TAKEN_PAGE_SLUGS = new Set([...BUILT_IN_PAGES, ...RESERVED, 'cs', 'projects'])

const SLUG = /^[a-z0-9_-]{1,120}$/

/** What is wrong with a slug, in one sentence, or null. */
export function slugProblem(slug: string, collection?: string): string | null {
	if (!SLUG.test(slug)) {
		return 'Use only small letters without accents, digits, "-" and "_", at most 120 characters, for example my-first-post.'
	}
	if (collection === 'pages' && TAKEN_PAGE_SLUGS.has(slug)) return `The site already uses the address /${slug}, so pick another slug.`
	return null
}

/** Whether the web answers this address itself, in either language. */
export function isBuiltIn(address: string): boolean {
	const path = address.replace(/^\/+/, '')
	if (BUILT_IN_FILES.includes(path) || RESERVED.includes(path.split('/')[0]!)) return true
	const page = path.replace(/^cs(\/|$)/, '')
	return page === '' || BUILT_IN_PAGES.includes(page)
}

/** The form in which the web compares addresses: small letters, one leading slash, none at the end, no query. */
export function normalizeAddress(value: string): string {
	const path = value.trim().replace(/[?#].*$/, '')
	if (!path.startsWith('/')) return path
	const encoded = new URL(path.replace(/^\/+/, '/'), 'http://site').pathname
	return (
		encoded
			.toLowerCase()
			.replace(/\/{2,}/g, '/')
			.replace(/\/$/, '') || '/'
	)
}

export function redirectFromProblem(from: string): string | null {
	if (!from.startsWith('/')) return 'Start with /, for example /old-page, and leave out the domain.'
	if (isBuiltIn(from)) return `${from} is a page or file the site has, so it cannot be redirected.`
	return null
}

export function redirectToProblem(to: string, from: string, siteUrl: string): string | null {
	const target = to.trim()
	if (!/^(\/(?!\/)|https:\/\/[^/])[^\s\\]*$/i.test(target) || !URL.canParse(target, siteUrl)) {
		return 'Start with one / for a page of this site, for example /resume, or with https:// for another site.'
	}
	const url = new URL(target, siteUrl)
	const isHere = url.origin === new URL(siteUrl).origin
	return isHere && normalizeAddress(url.pathname) === from ? 'This is the same address as "From", so the redirect would never end.' : null
}

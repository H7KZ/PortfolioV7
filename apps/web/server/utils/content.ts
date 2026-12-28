import type {
	BlogData,
	ContactData,
	ErrorsData,
	HomeData,
	LayoutData,
	LegalPage,
	Locale,
	OfflineTexts,
	PageData,
	PostData,
	PostSummary,
	ProjectCard,
	ProjectData,
	PublicQuote,
	Resolved,
	ResumeData,
	TocItem
} from '#shared/types/content'
import type {
	Blog,
	Contact,
	ContactForm,
	Error as ErrorPage,
	Experience,
	Footer,
	Home,
	Navigation,
	Page,
	Post,
	Privacy,
	Project,
	ProjectPage,
	Redirect,
	Resume,
	Service,
	Site,
	Term,
	Testimonial
} from '@portfolio/content'
import { normalizePath } from '@portfolio/content/addresses'
import { escapeHtml } from '@portfolio/content/html'
import { readCms } from './cms'
import { withLiveValues } from './live'
import { redirectTable } from './redirects'
import { czechOnlyPath, globalPath, listPath, liveCount, stored, type CollectionSlug, type GlobalSlug } from './store'

const HEADING = /<h2(\s[^>]*)?>([\s\S]*?)<\/h2>/g

function slugify(text: string): string {
	return text
		.normalize('NFKD')
		.replace(/\p{M}/gu, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
}

/** The CMS renders each code block's copy button with these markers, because the labels live in the blog global, not in the post. */
function withCodeLabels(html: string, copy: string | null | undefined, copied: string | null | undefined): string {
	if (!html.includes('%%copy%%')) return html
	if (!copy) return html.replace(/<button type="button" class="code-copy"[^>]*>%%copy%%<\/button>/g, '')
	return html.replaceAll('%%copy%%', escapeHtml(copy)).replaceAll('%%copied%%', escapeHtml(copied || copy))
}

/** Files have one address for both languages. */
const FILE = /^\/(?:media|fonts|favicon|files|images)\/|^\/[^?#]*\.[a-z0-9]+(?:[?#]|$)/i

/** A link typed into a text leads to `/contact` in both languages, so in Czech it gets its `/cs`, as every other link of the CMS does. */
function withLocalLinks(html: string | null | undefined, locale: Locale): string {
	if (locale === 'en' || !html) return html ?? ''
	return html.replace(/(<a\s(?:[^>]*\s)?href=")(\/(?![/"])[^"]*|\/)(?=")/g, (link, start: string, target: string) =>
		FILE.test(target) || /^\/cs(?:[/?#]|$)/.test(target) ? link : `${start}/cs${target.replace(/^\/(?=$|[?#])/, '')}`
	)
}

/** Gives every h2 a stable id and lists them, so the contents box and the in-page links need nothing at render time. */
function withHeadingIds(html: string | null | undefined): { html: string; toc: TocItem[] } {
	const toc: TocItem[] = []
	const used = new Set<string>()
	const body = (html ?? '').replace(HEADING, (match, attributes: string | undefined, inner: string) => {
		const text = inner
			.replace(/<[^>]*>/g, '')
			.replace(/&amp;/g, '&')
			.replace(/&lt;/g, '<')
			.replace(/&gt;/g, '>')
			.replace(/&quot;/g, '"')
			.replace(/&#0?39;/g, "'")
			.replace(/\s+/g, ' ')
			.trim()
		if (!text) return match
		const existing = /\sid="([^"]+)"/.exec(attributes ?? '')?.[1]
		const base = existing ?? (slugify(text) || 'section')
		let id = base
		for (let n = 2; used.has(id); n++) id = `${base}-${n}`
		used.add(id)
		toc.push({ id, text })
		return existing ? match : `<h2 id="${id}"${attributes ?? ''}>${inner}</h2>`
	})
	return { html: body, toc }
}

/** Visitors get what is stored; only a preview asks the CMS, and nothing it reads is kept. */
async function read<T>(path: string, draft: boolean): Promise<T> {
	return draft ? readCms<T>(path) : stored<T>(path)
}

function global<T>(slug: GlobalSlug, locale: Locale, draft = false): Promise<Resolved<T>> {
	return read(globalPath(slug, locale, draft), draft)
}

async function list<T>(slug: CollectionSlug, locale: Locale, draft = false): Promise<Resolved<T>[]> {
	return (await read<{ docs: Resolved<T>[] }>(listPath(slug, locale, draft), draft)).docs
}

/** Puts the Czech screenshots in place of the shared ones, so components only ever see one image per slot. */
function withLocalImages<T extends Partial<Pick<Resolved<Project>, 'thumbnail' | 'thumbnailLocal' | 'contributions' | 'screens'>>>(project: T): T {
	const local = <R extends { image?: unknown; imageLocal?: unknown }>(row: R): R => ({ ...row, image: row.imageLocal ?? row.image, imageLocal: undefined })
	return {
		...project,
		thumbnail: project.thumbnailLocal ?? project.thumbnail,
		thumbnailLocal: undefined,
		contributions: project.contributions?.map(local),
		screens: project.screens?.map(local)
	}
}

/** The lists hold no such document, but a relation is filled in even when it points at an unpublished one or one without a title. */
function visibleProjects(relations: unknown[], draft: boolean): Resolved<Project>[] {
	return (relations as (Resolved<Project> | number | null | undefined)[]).filter(
		(project): project is Resolved<Project> =>
			typeof project === 'object' &&
			project !== null &&
			!project.deletedAt &&
			Boolean(project.title?.trim()) &&
			(draft || project._status === 'published')
	)
}

function publicQuote({ id, name, initials, role, quote, quoteLanguage }: Resolved<Testimonial>): PublicQuote {
	return { id, name, initials, role, quote, quoteLanguage }
}

/** The posts without a Czech title or text. Every other read fills a gap with the English value, so this one goes without that fallback. */
async function untranslatedPosts(draft: boolean): Promise<Resolved<Post>[]> {
	const own = await read<{ docs: Resolved<Post>[] }>(czechOnlyPath(draft), draft)
	return own.docs.filter(post => !post.title || !post.contentHtml)
}

/** Ids of the posts that show their English text in this language. */
async function shownInEnglish(locale: Locale, draft: boolean): Promise<Set<number>> {
	return new Set(locale === 'cs' ? (await untranslatedPosts(draft)).map(post => post.id) : [])
}

function idOf(relation: { id: number } | number | null | undefined): number | undefined {
	return typeof relation === 'object' ? relation?.id : relation
}

const plainTitle = (title: string) => title.replace(/\.$/, '')

function offlineTexts({ offlineTitle, offlineMessage, retryLabel }: Resolved<ErrorPage>): OfflineTexts {
	return { offlineTitle, offlineMessage, retryLabel }
}

async function fetchRedirects(): Promise<Record<string, { to: string; permanent: boolean }>> {
	const redirects = await list<Redirect>('redirects', 'en')
	return Object.fromEntries(redirects.map(row => [row.from, { to: row.to, permanent: row.permanent !== false }]))
}

/** Archived V6 projects have no kicker and are never linked. A redirected one cannot be opened. */
async function linkedProjects<T extends Pick<Resolved<Project>, 'slug' | 'kicker'>>(projects: T[]): Promise<T[]> {
	const redirects = redirectTable(await fetchRedirects())
	return projects.filter(({ slug, kicker }) => kicker && !redirects.has(normalizePath(`/projects/${slug}`)))
}

export const loaders = {
	async layout(locale: Locale, draft: boolean): Promise<LayoutData> {
		const [site, navigation, footer, pages, errorsEn, errorsCs, untranslated] = await Promise.all([
			global<Site>('site', locale, draft),
			global<Navigation>('navigation', locale, draft),
			global<Footer>('footer', locale, draft),
			list<Page>('pages', locale, draft),
			global<ErrorPage>('errors', 'en', draft),
			global<ErrorPage>('errors', 'cs', draft),
			untranslatedPosts(draft)
		])
		const hidden = pages.filter(page => page.language !== 'both' && page.language !== locale).map(page => `/${page.slug}`)
		// The text files have their own routes; leaving them out keeps them out of every page payload.
		const { humansTxt: _humans, llmsTxt: _llms, llmsFullTxt: _llmsFull, ...pageSite } = site
		return {
			// Canonical links and the sitemap use the address the site runs at, so structured data has to name the same one.
			site: { ...pageSite, siteUrl: useRuntimeConfig().public.siteUrl },
			navigation,
			footer: { ...footer, links: footer.links?.filter(link => !hidden.includes(link.href)) },
			singleLanguagePaths: pages.filter(page => page.language !== 'both').map(page => `/${page.slug}`),
			untranslatedPaths: untranslated.map(post => `/blog/${post.slug}`),
			offline: { en: offlineTexts(errorsEn), cs: offlineTexts(errorsCs) }
		}
	},

	async home(locale: Locale, draft: boolean): Promise<HomeData> {
		const [page, projects, services, testimonials] = await Promise.all([
			global<Home>('home', locale, draft),
			list<Project>('projects', locale, draft),
			list<Service>('services', locale, draft),
			list<Testimonial>('testimonials', locale, draft)
		])
		const cards: ProjectCard[] = projects
			.filter(project => project.card?.show)
			.map(withLocalImages)
			.map(({ id, slug, title, date, accent, thumbnail, card }) => ({
				id,
				slug,
				title,
				date,
				accent,
				thumbnail,
				card
			}))
		// The V6 hidden summary is not shown since V7 (SPEC 8.4), so it stays out of the payload too.
		const { geoSummary: _geoSummary, ...homePage } = page
		return {
			page: homePage,
			projects: cards,
			testimonialCount: testimonials.length,
			services,
			testimonials: testimonials.filter(testimonial => testimonial.show !== false).map(publicQuote)
		}
	},

	async resume(locale: Locale, draft: boolean): Promise<ResumeData> {
		const [page, experience] = await Promise.all([global<Resume>('resume', locale, draft), list<Experience>('experience', locale, draft)])
		return { page, experience }
	},

	async blog(locale: Locale, draft: boolean): Promise<BlogData> {
		const [page, posts, untranslated] = await Promise.all([
			global<Blog>('blog', locale, draft),
			list<Post>('posts', locale, draft),
			shownInEnglish(locale, draft)
		])
		const summaries: PostSummary[] = posts.map(({ id, slug, title, date, updatedOn, description, tags, readingTime, thumbnail }) => ({
			id,
			slug,
			title,
			date,
			updatedOn,
			description,
			tags,
			readingTime,
			thumbnail,
			untranslated: untranslated.has(id)
		}))
		return { page, posts: summaries }
	},

	async post(slug: string, locale: Locale, draft: boolean): Promise<PostData | null> {
		const [page, labels, posts, untranslated] = await Promise.all([
			global<Blog>('blog', locale, draft),
			global<ProjectPage>('project-page', locale, draft),
			list<Post>('posts', locale, draft),
			shownInEnglish(locale, draft)
		])
		const index = posts.findIndex(doc => doc.slug === slug)
		if (!posts[index]) return null
		const { relatedProject, ...post } = posts[index]
		const next = posts.length > 1 ? posts[(index + 1) % posts.length] : undefined
		const project = visibleProjects([relatedProject], draft)[0]
		const { html, toc } = withHeadingIds(withLocalLinks(post.contentHtml, locale))
		return {
			page,
			post: { ...post, contentHtml: withCodeLabels(html, page.copyLabel, page.copiedLabel), untranslated: untranslated.has(post.id) },
			zoomLabel: labels.zoomLabel ?? null,
			toc,
			next: next ? { slug: next.slug, title: next.title } : null,
			project: project ? { slug: project.slug, title: plainTitle(project.title), lede: project.lede ?? null } : null
		}
	},

	async project(slug: string, locale: Locale, draft: boolean): Promise<ProjectData | null> {
		const [labels, projects, testimonials, posts] = await Promise.all([
			global<ProjectPage>('project-page', locale, draft),
			list<Project>('projects', locale, draft),
			list<Testimonial>('testimonials', locale, draft),
			list<Post>('posts', locale, draft)
		])
		const project = projects.find(doc => doc.slug === slug)
		if (!project) return null
		const impact = withLiveValues(project.impact, locale, liveCount)
		const quote = testimonials.find(doc => idOf(doc.project) === project.id)
		const post = posts.find(doc => idOf(doc.relatedProject) === project.id)
		const sequence = await linkedProjects(projects)
		const index = sequence.findIndex(doc => doc.slug === slug)
		const following = sequence.length > 1 ? sequence[(index + 1) % sequence.length] : undefined
		return {
			labels,
			project: withLocalImages({ ...project, contentHtml: withLocalLinks(project.contentHtml, locale), impact }),
			backTo: project.card?.show ? 'work' : 'more',
			next: following && following.slug !== slug ? { slug: following.slug, title: following.title } : null,
			quote: quote ? { name: quote.name, initials: quote.initials, role: quote.role, quote: quote.quote, quoteLanguage: quote.quoteLanguage } : null,
			post: post ? { slug: post.slug, title: post.title } : null
		}
	},

	async page(slug: string, locale: Locale, draft: boolean): Promise<PageData | null> {
		const found = (await list<Page>('pages', locale, draft)).find(doc => doc.slug === slug)
		if (!found) return null
		const { projects: related, ...page } = found
		if (page.language !== 'both' && page.language !== locale) return { page: null, now: null, servicesHeader: null, services: [], projects: [] }
		const [home, services] = await Promise.all([
			page.showNow || page.showServices ? global<Home>('home', locale, draft) : null,
			page.showServices ? list<Service>('services', locale, draft) : null
		])
		return {
			page: { ...page, contentHtml: withLocalLinks(page.contentHtml, locale) },
			now: page.showNow ? (home?.now ?? null) : null,
			servicesHeader: page.showServices ? (home?.services ?? null) : null,
			services: services ?? [],
			projects: visibleProjects(related ?? [], draft).map(({ slug, title, kicker, lede }) => ({
				slug,
				title: plainTitle(title),
				kicker: kicker ?? null,
				lede: lede ?? null
			}))
		}
	},

	async contact(locale: Locale, draft: boolean): Promise<ContactData> {
		const [page, form] = await Promise.all([global<Contact>('contact', locale, draft), global<ContactForm>('contact-form', locale, draft)])
		return { page, form }
	},

	async legal(slug: 'privacy' | 'terms', locale: Locale, draft: boolean): Promise<LegalPage> {
		const page = slug === 'privacy' ? await global<Privacy>('privacy', locale, draft) : await global<Term>('terms', locale, draft)
		const { html, toc } = withHeadingIds(withLocalLinks(page.contentHtml, locale))
		return { ...page, contentHtml: html, toc }
	},

	async errors(locale: Locale, draft: boolean): Promise<ErrorsData> {
		return global<ErrorPage>('errors', locale, draft)
	},

	redirects: fetchRedirects,

	async feed(): Promise<{ blog: Resolved<Blog>; site: Resolved<Site>; posts: Resolved<Post>[] }> {
		const [blog, site, posts] = await Promise.all([global<Blog>('blog', 'en'), global<Site>('site', 'en'), list<Post>('posts', 'en')])
		return { blog, site, posts }
	},

	async sitemap(): Promise<{
		projects: { slug: string; updatedAt: string }[]
		posts: { slug: string; updatedAt: string }[]
		pages: { slug: string; updatedAt: string; language: Page['language'] }[]
	}> {
		const [projects, posts, pages] = await Promise.all([list<Project>('projects', 'en'), list<Post>('posts', 'en'), list<Page>('pages', 'en')])
		return {
			projects: (await linkedProjects(projects)).map(({ slug, updatedAt }) => ({ slug, updatedAt })),
			posts: posts.map(({ slug, updatedAt }) => ({ slug, updatedAt })),
			pages: pages.map(({ slug, updatedAt, language }) => ({ slug, updatedAt, language }))
		}
	},

	async cv(locale: Locale): Promise<string | null> {
		const resume = await global<Resume>('resume', locale)
		const file = (locale === 'cs' ? resume.cvLocal : null) ?? resume.cv
		return typeof file === 'object' && file ? (file.filename ?? null) : null
	},

	async site(): Promise<Resolved<Site>> {
		return global<Site>('site', 'en')
	}
}

export const content = () => loaders

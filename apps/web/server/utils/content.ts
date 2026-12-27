import type {
	BlogData,
	ContactData,
	ErrorsData,
	HomeData,
	LayoutData,
	LegalPage,
	Locale,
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

function escapeHtml(value: string): string {
	return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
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

interface ListResponse<T> {
	docs: T[]
	totalDocs: number
}

type GlobalSlug = 'site' | 'navigation' | 'footer' | 'home' | 'resume' | 'blog' | 'contact' | 'contact-form' | 'project-page' | 'errors' | 'privacy' | 'terms'
type CollectionSlug = 'pages' | 'projects' | 'posts' | 'experience' | 'testimonials' | 'services' | 'redirects'

interface Options {
	locale?: Locale
	draft?: boolean
	/** False leaves a field empty that has no value in this language, instead of filling it with the English one. */
	fallback?: boolean
	where?: Record<string, unknown>
	sort?: string
	limit?: number
}

const PUBLISHED = { _status: { equals: 'published' } }

async function global<T>(slug: GlobalSlug, { locale, draft }: Options): Promise<Resolved<T>> {
	const doc = await cmsFetch<T>(`/globals/${slug}`, { locale, draft: draft ? 'true' : undefined, depth: 1 })
	return resolve(doc) as Resolved<T>
}

async function list<T>(
	collection: CollectionSlug,
	{ locale, draft, fallback, where, sort, limit }: Options,
	drafts = false
): Promise<ListResponse<Resolved<T>>> {
	const filter = drafts && !draft ? { and: [PUBLISHED, ...(where ? [where] : [])] } : where
	const response = await cmsFetch<ListResponse<T>>(`/${collection}`, {
		locale,
		'fallback-locale': fallback === false ? 'none' : undefined,
		draft: draft ? 'true' : undefined,
		depth: 1,
		sort,
		limit: limit ?? 100,
		where: filter as never
	})
	return { docs: resolve(response.docs) as Resolved<T>[], totalDocs: response.totalDocs }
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

/** The query filter covers only the document itself: a relation is filled in even when it points at an unpublished one. */
function visibleProjects(relations: unknown[], draft: boolean): Resolved<Project>[] {
	return (relations as (Resolved<Project> | number | null | undefined)[]).filter(
		(project): project is Resolved<Project> => typeof project === 'object' && project !== null && (draft || project._status === 'published')
	)
}

function publicQuote({ id, name, initials, role, quote, quoteLanguage }: Resolved<Testimonial>): PublicQuote {
	return { id, name, initials, role, quote, quoteLanguage }
}

/** Ids of the posts without a Czech title or text. Every other read fills a gap with the English value, so this one goes without that fallback. */
async function untranslatedPosts(locale: Locale, draft: boolean): Promise<Set<number>> {
	if (locale !== 'cs') return new Set()
	const own = await list<Post>('posts', { locale, draft, sort: '-date', fallback: false }, true)
	return new Set(own.docs.filter(post => !post.title || !post.contentHtml).map(post => post.id))
}

const plainTitle = (title: string) => title.replace(/\.$/, '')

async function fetchRedirects(): Promise<Record<string, { to: string; permanent: boolean }>> {
	const redirects = await list<Redirect>('redirects', { limit: 1000 })
	return Object.fromEntries(redirects.docs.map(row => [row.from, { to: row.to, permanent: row.permanent !== false }]))
}

export const loaders = {
	async layout(locale: Locale, draft: boolean): Promise<LayoutData> {
		const [site, navigation, footer, pages, errors] = await Promise.all([
			global<Site>('site', { locale, draft }),
			global<Navigation>('navigation', { locale, draft }),
			global<Footer>('footer', { locale, draft }),
			list<Page>('pages', { locale, draft, limit: 100 }, true),
			global<ErrorPage>('errors', { locale, draft })
		])
		const hidden = pages.docs.filter(page => page.language !== 'both' && page.language !== locale).map(page => `/${page.slug}`)
		// The text files have their own routes; leaving them out keeps them out of every page payload.
		const { humansTxt: _humans, llmsTxt: _llms, llmsFullTxt: _llmsFull, ...pageSite } = site
		return {
			site: pageSite,
			navigation,
			footer: { ...footer, links: footer.links?.filter(link => !hidden.includes(link.href)) },
			singleLanguagePaths: pages.docs.filter(page => page.language !== 'both').map(page => `/${page.slug}`),
			errors: { offlineTitle: errors.offlineTitle, offlineMessage: errors.offlineMessage, retryLabel: errors.retryLabel }
		}
	},

	async home(locale: Locale, draft: boolean): Promise<HomeData> {
		const [page, projects, services, testimonials] = await Promise.all([
			global<Home>('home', { locale, draft }),
			list<Project>('projects', { locale, draft, sort: 'order' }, true),
			list<Service>('services', { locale, draft, sort: 'order' }, true),
			list<Testimonial>('testimonials', { locale, draft, sort: 'order' }, true)
		])
		const cards: ProjectCard[] = projects.docs
			.filter(project => project.card?.show)
			.map(withLocalImages)
			.map(({ id, slug, title, date, accent, thumbnail, heroPlaceholderLabel, heroPlaceholderSpec, card }) => ({
				id,
				slug,
				title,
				date,
				accent,
				thumbnail,
				heroPlaceholderLabel,
				heroPlaceholderSpec,
				card
			}))
		// The V6 hidden summary is not shown since V7 (SPEC 8.4), so it stays out of the payload too.
		const { geoSummary: _geoSummary, ...homePage } = page
		return {
			page: homePage,
			projects: cards,
			projectCount: projects.totalDocs,
			testimonialCount: testimonials.totalDocs,
			services: services.docs,
			testimonials: testimonials.docs.filter(testimonial => testimonial.show !== false).map(publicQuote)
		}
	},

	async resume(locale: Locale, draft: boolean): Promise<ResumeData> {
		const [page, experience] = await Promise.all([
			global<Resume>('resume', { locale, draft }),
			list<Experience>('experience', { locale, draft, sort: 'order' }, true)
		])
		return { page, experience: experience.docs }
	},

	async blog(locale: Locale, draft: boolean): Promise<BlogData> {
		const [page, posts, untranslated] = await Promise.all([
			global<Blog>('blog', { locale, draft }),
			list<Post>('posts', { locale, draft, sort: '-date' }, true),
			untranslatedPosts(locale, draft)
		])
		const summaries: PostSummary[] = posts.docs.map(({ id, slug, title, date, updatedOn, description, tags, readingTime, thumbnail }) => ({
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
		const [page, posts, all, untranslated] = await Promise.all([
			global<Blog>('blog', { locale, draft }),
			list<Post>('posts', { locale, draft, where: { slug: { equals: slug } }, limit: 1 }, true),
			list<Post>('posts', { locale, draft, sort: '-date' }, true),
			untranslatedPosts(locale, draft)
		])
		if (!posts.docs[0]) return null
		const { relatedProject, ...post } = posts.docs[0]
		const index = all.docs.findIndex(doc => doc.slug === slug)
		const next = all.docs.length > 1 ? all.docs[(index + 1) % all.docs.length] : undefined
		const project = visibleProjects([relatedProject], draft)[0]
		const { html, toc } = withHeadingIds(post.contentHtml)
		return {
			page,
			post: { ...post, contentHtml: withCodeLabels(html, page.copyLabel, page.copiedLabel), untranslated: untranslated.has(post.id) },
			toc,
			next: next ? { slug: next.slug, title: next.title } : null,
			project: project ? { slug: project.slug, title: plainTitle(project.title), lede: project.lede ?? null } : null
		}
	},

	async project(slug: string, locale: Locale, draft: boolean): Promise<ProjectData | null> {
		const [labels, projects, all, redirects] = await Promise.all([
			global<ProjectPage>('project-page', { locale, draft }),
			list<Project>('projects', { locale, draft, where: { slug: { equals: slug } }, limit: 1 }, true),
			list<Project>('projects', { locale, draft, sort: 'order' }, true),
			fetchRedirects()
		])
		const project = projects.docs[0]
		if (!project) return null
		const [quotes, posts, impact] = await Promise.all([
			list<Testimonial>('testimonials', { locale, draft, where: { project: { equals: project.id } }, sort: 'order', limit: 1 }, true),
			list<Post>('posts', { locale, draft, where: { relatedProject: { equals: project.id } }, sort: '-date', limit: 1 }, true),
			withLiveValues(project.impact, locale)
		])
		const quote = quotes.docs[0]
		const post = posts.docs[0]
		// Archived V6 projects have no kicker and are never linked, so the case study sequence skips them, as it does redirected slugs.
		const sequence = all.docs.filter(doc => doc.kicker && !redirects[`/projects/${doc.slug}`])
		const index = sequence.findIndex(doc => doc.slug === slug)
		const following = sequence.length > 1 ? sequence[(index + 1) % sequence.length] : undefined
		return {
			labels,
			project: withLocalImages({ ...project, impact }),
			backTo: project.card?.show ? 'work' : 'more',
			next: following && following.slug !== slug ? { slug: following.slug, title: following.title } : null,
			quote: quote ? { name: quote.name, initials: quote.initials, role: quote.role, quote: quote.quote, quoteLanguage: quote.quoteLanguage } : null,
			post: post ? { slug: post.slug, title: post.title } : null
		}
	},

	async page(slug: string, locale: Locale, draft: boolean): Promise<PageData | null> {
		const pages = await list<Page>('pages', { locale, draft, where: { slug: { equals: slug } }, limit: 1 }, true)
		if (!pages.docs[0]) return null
		const { projects: related, ...page } = pages.docs[0]
		if (page.language !== 'both' && page.language !== locale) return { page: null, now: null, servicesHeader: null, services: [], projects: [] }
		const [home, services] = await Promise.all([
			page.showNow || page.showServices ? global<Home>('home', { locale, draft }) : null,
			page.showServices ? list<Service>('services', { locale, draft, sort: 'order' }, true) : null
		])
		return {
			page,
			now: page.showNow ? (home?.now ?? null) : null,
			servicesHeader: page.showServices ? (home?.services ?? null) : null,
			services: services?.docs ?? [],
			projects: visibleProjects(related ?? [], draft).map(({ slug, title, kicker, lede }) => ({
				slug,
				title: plainTitle(title),
				kicker: kicker ?? null,
				lede: lede ?? null
			}))
		}
	},

	async contact(locale: Locale, draft: boolean): Promise<ContactData> {
		const [page, form] = await Promise.all([global<Contact>('contact', { locale, draft }), global<ContactForm>('contact-form', { locale, draft })])
		return { page, form }
	},

	async legal(slug: 'privacy' | 'terms', locale: Locale, draft: boolean): Promise<LegalPage> {
		const page = slug === 'privacy' ? await global<Privacy>('privacy', { locale, draft }) : await global<Term>('terms', { locale, draft })
		const { html, toc } = withHeadingIds(page.contentHtml)
		return { ...page, contentHtml: html, toc }
	},

	/** Published slugs, so a request for any other slug is answered without a CMS query or a cache entry of its own. */
	async slugs(): Promise<{ posts: string[]; projects: string[]; pages: string[] }> {
		const query = { locale: 'en' as const, depth: 0, limit: 500, select: { slug: true }, where: PUBLISHED }
		const [posts, projects, pages] = await Promise.all([
			cmsFetch<{ docs?: { slug: string }[] } | null>('/posts', query),
			cmsFetch<{ docs?: { slug: string }[] } | null>('/projects', query),
			cmsFetch<{ docs?: { slug: string }[] } | null>('/pages', query)
		])
		const names = (response: { docs?: { slug: string }[] } | null) => (response?.docs ?? []).map(doc => doc.slug)
		return { posts: names(posts), projects: names(projects), pages: names(pages) }
	},

	async errors(locale: Locale, draft: boolean): Promise<ErrorsData> {
		return global<ErrorPage>('errors', { locale, draft })
	},

	redirects: fetchRedirects,

	async feed(): Promise<{ blog: Resolved<Blog>; site: Resolved<Site>; posts: Resolved<Post>[] }> {
		const [blog, site, posts] = await Promise.all([
			global<Blog>('blog', { locale: 'en' }),
			global<Site>('site', { locale: 'en' }),
			list<Post>('posts', { locale: 'en', sort: '-date' }, true)
		])
		return { blog, site, posts: posts.docs }
	},

	async sitemap(): Promise<{
		projects: { slug: string; updatedAt: string }[]
		posts: { slug: string; updatedAt: string }[]
		pages: { slug: string; updatedAt: string; language: Page['language'] }[]
	}> {
		const [projects, posts, pages, redirects] = await Promise.all([
			list<Project>('projects', { locale: 'en', sort: 'order' }, true),
			list<Post>('posts', { locale: 'en', sort: '-date' }, true),
			list<Page>('pages', { locale: 'en', sort: 'slug' }, true),
			fetchRedirects()
		])
		return {
			projects: projects.docs.filter(({ slug, kicker }) => kicker && !redirects[`/projects/${slug}`]).map(({ slug, updatedAt }) => ({ slug, updatedAt })),
			posts: posts.docs.map(({ slug, updatedAt }) => ({ slug, updatedAt })),
			pages: pages.docs.map(({ slug, updatedAt, language }) => ({ slug, updatedAt, language }))
		}
	},

	async cv(locale: Locale): Promise<string | null> {
		const resume = await global<Resume>('resume', { locale })
		const file = (locale === 'cs' ? resume.cvLocal : null) ?? resume.cv
		return typeof file === 'object' && file ? (file.filename ?? null) : null
	},

	async site(): Promise<Resolved<Site>> {
		return global<Site>('site', { locale: 'en' })
	}
}

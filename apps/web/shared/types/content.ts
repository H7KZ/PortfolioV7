import type {
	Blog,
	Contact,
	ContactForm,
	Error as ErrorPage,
	Experience,
	Footer,
	Home,
	Media,
	Navigation,
	Page,
	Post,
	Privacy,
	Project,
	ProjectPage,
	Resume,
	Service,
	Site,
	Term,
	Testimonial
} from '@portfolio/content'

export type Locale = 'en' | 'cs'

export interface MediaView {
	url: string
	filename: string
	alt: string
	mimeType: string | null
	width: number | null
	height: number | null
	/** The important part of the picture, in percent from the left and the top. */
	focalX: number | null
	focalY: number | null
	/** Other encodings uploaded next to the file, as site URLs. */
	formats: { avif: string | null; avif800: string | null; webp800: string | null; avif1600: string | null; webp1600: string | null }
}

type IsMedia<T> = [T] extends [Media] ? ([Media] extends [T] ? true : false) : false

export type Resolved<T> = T extends unknown ? ResolvedMember<T> : never

type ResolvedMember<T> =
	IsMedia<T> extends true
		? MediaView
		: T extends (infer U)[]
			? Resolved<U>[]
			: T extends object
				? { [K in keyof T as K extends 'content' ? never : K]: Resolved<T[K]> }
				: T

export type Relation = number | MediaView | null | undefined

export type OfflineTexts = Pick<ErrorsData, 'offlineTitle' | 'offlineMessage' | 'retryLabel'>

export interface LayoutData {
	site: Omit<Resolved<Site>, 'humansTxt' | 'llmsTxt' | 'llmsFullTxt'>
	navigation: Resolved<Navigation>
	footer: Resolved<Footer>
	/** Pages without a version in the other language. */
	singleLanguagePaths: string[]
	/** Posts whose Czech address shows the English text. */
	untranslatedPaths: string[]
	/** Travels with every page and in both languages, because nothing can be fetched any more once the connection drops. */
	offline: Record<Locale, OfflineTexts>
}

export type ProjectCard = Pick<Resolved<Project>, 'id' | 'slug' | 'title' | 'date' | 'accent' | 'thumbnail' | 'card'>

/** What a visitor may see of a testimonial; the document also holds the linked project. */
export type PublicQuote = Pick<Resolved<Testimonial>, 'id' | 'name' | 'initials' | 'role' | 'quote' | 'quoteLanguage'>

export interface HomeData {
	page: Omit<Resolved<Home>, 'geoSummary'>
	projects: ProjectCard[]
	/** Every published testimonial, including those the home page hides. */
	testimonialCount: number
	services: Resolved<Service>[]
	testimonials: PublicQuote[]
}

export interface ResumeData {
	page: Resolved<Resume>
	experience: Resolved<Experience>[]
}

export interface Translated {
	/** True on the Czech site when the post has no Czech title or text of its own, so the English one is shown. */
	untranslated: boolean
}

export type PostSummary = Pick<Resolved<Post>, 'id' | 'slug' | 'title' | 'date' | 'updatedOn' | 'description' | 'tags' | 'readingTime' | 'thumbnail'> &
	Translated

export interface BlogData {
	page: Resolved<Blog>
	posts: PostSummary[]
}

export interface TocItem {
	id: string
	text: string
}

export interface PostData {
	page: Resolved<Blog>
	post: Omit<Resolved<Post>, 'relatedProject'> & Translated
	/** Name of the link that opens a picture of the text in full size, shared with the case studies. */
	zoomLabel: string | null
	toc: TocItem[]
	next: { slug: string; title: string } | null
	project: { slug: string; title: string; lede: string | null } | null
}

export interface ProjectData {
	labels: Resolved<ProjectPage>
	project: Resolved<Project>
	/** The home section that holds the card or the row of this project, for the link back. */
	backTo: 'work' | 'more'
	next: { slug: string; title: string } | null
	quote: Omit<PublicQuote, 'id'> | null
	post: { slug: string; title: string } | null
}

export interface PageData {
	/** Null when the page exists only in the other language. */
	page: Omit<Resolved<Page>, 'projects'> | null
	now: Resolved<Home>['now'] | null
	servicesHeader: Resolved<Home>['services'] | null
	services: Resolved<Service>[]
	projects: { slug: string; title: string; kicker: string | null; lede: string | null }[]
}

export interface ContactData {
	page: Resolved<Contact>
	form: Resolved<ContactForm>
}

export type LegalPage = (Resolved<Privacy> | Resolved<Term>) & { toc: TocItem[] }

export type ErrorsData = Resolved<ErrorPage>

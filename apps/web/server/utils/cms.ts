import type { Locale, MediaView } from '#shared/types/content'
import type { H3Event } from 'h3'
import { mediaPath } from '@portfolio/content/addresses'

/**
 * The texts that a document cannot be shown without, by collection. The CMS asks for them only in the language that is published,
 * so the other one can lack them.
 */
const DOCUMENT_TEXTS: Record<string, string[]> = {
	pages: ['title'],
	projects: ['title'],
	posts: ['title'],
	services: ['title', 'description'],
	testimonials: ['quote', 'role'],
	experience: ['role', 'organization', 'dates']
}

/** The same for the rows inside a document or a global, by their place in it. */
const ROW_TEXTS: Record<string, string[]> = {
	taglines: ['text'],
	stats: ['value', 'label'],
	'now.items': ['key', 'value'],
	'more.items': ['meta', 'title'],
	impact: ['label', 'value'],
	skillGroups: ['title'],
	'skillGroups.skills': ['name'],
	items: ['label'],
	'mobileMenu.extraItems': ['label'],
	links: ['label'],
	'cta.terminalRows': ['key', 'value'],
	messages: ['title', 'message'],
	suggestions: ['label'],
	services: ['name'],
	contributions: ['title'],
	'architecture.nodes': ['name'],
	highlights: ['text'],
	faq: ['question', 'answer']
}

interface Listed extends Record<string, unknown> {
	id: number
	slug?: string
	/** Pages only. */
	language?: string | null
	_status?: string | null
	deletedAt?: string | null
}

export const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** A CMS that is half up, empty or not a CMS at all can answer 200. An empty database gives `{}` for every global, and `updatedAt` tells it apart. */
export function hasShape(path: string, value: unknown): boolean {
	if (!isObject(value)) return false
	if (path.startsWith('/globals/site?')) return typeof value.updatedAt === 'string'
	return path.startsWith('/globals/') || (Array.isArray(value.docs) && value.docs.every(isObject))
}

const reported = new Map<string, string>()

/** One line whenever something else is left out than the last time. */
function report(path: string, leftOut: string[]): void {
	const names = leftOut.join(',')
	if (names && reported.get(path) !== names) console.warn(`content.untitled path=${path.split('&')[0]} left_out=${names}`)
	reported.set(path, names)
}

const hasTexts = (value: Record<string, unknown>, names: string[]) => names.every(name => typeof value[name] === 'string' && value[name].trim())

function withoutEmptyRows<T>(value: T, leftOut: (place: string) => void, place = ''): T {
	if (Array.isArray(value)) {
		const texts = ROW_TEXTS[place]
		const rows = texts ? value.filter(row => isObject(row) && hasTexts(row, texts)) : value
		if (rows.length < value.length) leftOut(place)
		return rows.map(row => withoutEmptyRows(row, leftOut, place)) as T
	}
	if (!isObject(value)) return value
	return Object.fromEntries(Object.entries(value).map(([key, nested]) => [key, withoutEmptyRows(nested, leftOut, place ? `${place}.${key}` : key)])) as T
}

/** The query already asks for published documents only; this holds whatever the CMS makes of the query. */
function visible(path: string, docs: Listed[]): Listed[] {
	const draft = path.includes('&draft=true')
	const shown = docs.filter(doc => !doc.deletedAt && (draft || doc._status !== 'draft'))
	const texts = DOCUMENT_TEXTS[/^\/([\w-]+)\?/.exec(path)?.[1] ?? '']
	if (!texts || path.includes('fallback-locale=none')) return shown

	// A page of one language needs no title in the other. It stays in that list, so its address there leads home.
	const other = path.includes('locale=cs') ? 'en' : 'cs'
	const leftOut: string[] = []
	const complete = shown.flatMap(doc => {
		const name = String(doc.slug ?? doc.id)
		if (hasTexts(doc, texts) || (path.startsWith('/pages?') && doc.language === other))
			return [withoutEmptyRows(doc, place => leftOut.push(`${name}.${place}`))]
		leftOut.push(name)
		return []
	})
	report(path, leftOut)
	return complete
}

function completeGlobal(path: string, global: Record<string, unknown>): Record<string, unknown> {
	const leftOut: string[] = []
	const answer = withoutEmptyRows(global, place => leftOut.push(place))
	report(path, leftOut)
	return answer
}

/** One answer of the CMS, checked and ready for the loaders. Throws for everything else, a 404 included. */
export async function readCms<T>(path: string): Promise<T> {
	const { cmsInternalUrl, cmsReadApiKey } = useRuntimeConfig()
	const response = await fetch(`${cmsInternalUrl}/api${path}`, {
		headers: cmsReadApiKey ? { authorization: `users API-Key ${cmsReadApiKey}` } : {},
		// No visitor waits for this, so a CMS under load gets the time.
		signal: AbortSignal.timeout(10_000)
	})
	if (!response.ok) throw new Error(`status ${response.status}`)
	const value: unknown = await response.json()
	if (!hasShape(path, value)) throw new Error('unexpected answer')

	const answer = resolve(value) as Record<string, unknown>
	return (path.startsWith('/globals/') ? completeGlobal(path, answer) : { docs: visible(path, answer.docs as Listed[]) }) as T
}

function isMedia(value: Record<string, unknown>): boolean {
	return typeof value.filename === 'string' && 'mimeType' in value && 'filesize' in value
}

const variant = (filename: unknown) => (typeof filename === 'string' && filename ? mediaPath(filename) : null)

function toMediaView(value: Record<string, unknown>): MediaView {
	const formats = (value.formats ?? {}) as Record<string, unknown>
	return {
		url: mediaPath(value.filename as string),
		filename: value.filename as string,
		alt: (value.alt as string | null) ?? '',
		mimeType: (value.mimeType as string | null) ?? null,
		width: (value.width as number | null) ?? null,
		height: (value.height as number | null) ?? null,
		focalX: (value.focalX as number | null) ?? null,
		focalY: (value.focalY as number | null) ?? null,
		formats: {
			avif: variant(formats.avif),
			avif800: variant(formats.avif800),
			webp800: variant(formats.webp800),
			avif1600: variant(formats.avif1600),
			webp1600: variant(formats.webp1600)
		}
	}
}

/**
 * Rewrites populated media to site-relative views and drops raw Lexical JSON when its rendered HTML sibling exists. A cleared text field
 * holds an empty string, and becomes null like one never filled in, so that pages have one way to be empty.
 */
export function resolve<T>(value: T): T {
	if (value === '') return null as T
	if (Array.isArray(value)) return value.map(item => resolve(item)) as T
	if (typeof value !== 'object' || value === null) return value

	const record = value as Record<string, unknown>
	if (isMedia(record)) return toMediaView(record) as T

	const out: Record<string, unknown> = {}
	for (const [key, nested] of Object.entries(record)) {
		if (typeof record[`${key}Html`] === 'string') continue
		out[key] = resolve(nested)
	}
	return out as T
}

export function readLocale(event: H3Event): Locale {
	const locale = getQuery(event).locale
	return locale === 'cs' ? 'cs' : 'en'
}

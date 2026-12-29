import { readFileSync } from 'node:fs'
import { mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { hostname } from 'node:os'
import path from 'node:path'
import type { Locale } from '#shared/types/content'
import { hasShape, isObject, readCms } from './cms'
import { downloads, liveSources } from './live'

/**
 * Raise it when `readCms` returns something else for the same CMS answer, and when pages cannot do without a field that older
 * answers lack. A file with another number is ignored. Give the file a new name with it, so that a rollback still finds its own content.
 */
const FORMAT = 2
const FILE = 'content.json'

const SECOND = 1000
const MINUTE = 60 * SECOND
const DAY = 24 * 60 * MINUTE
/** The CMS has ten database connections, and editors need some of them. */
const AT_ONCE = 4

const LOCALES = ['en', 'cs'] as const
const GLOBALS = ['site', 'navigation', 'footer', 'home', 'resume', 'blog', 'contact', 'contact-form', 'project-page', 'errors', 'privacy', 'terms'] as const
const COLLECTIONS = ['pages', 'projects', 'posts', 'experience', 'testimonials', 'services', 'redirects'] as const

export type GlobalSlug = (typeof GLOBALS)[number]
export type CollectionSlug = (typeof COLLECTIONS)[number]

const SORT: Partial<Record<CollectionSlug, string>> = {
	pages: 'slug',
	projects: 'order',
	posts: '-date',
	experience: 'order',
	testimonials: 'order',
	services: 'order'
}

export function globalPath(slug: GlobalSlug, locale: Locale, draft = false): string {
	return `/globals/${slug}?locale=${locale}&depth=1${draft ? '&draft=true' : ''}`
}

export function listPath(slug: CollectionSlug, locale: Locale, draft = false): string {
	const sort = SORT[slug] ? `&sort=${SORT[slug]}` : ''
	const filter = draft ? '&draft=true' : slug === 'redirects' ? '' : '&where[_status][equals]=published'
	return `/${slug}?locale=${locale}&depth=1&limit=0${sort}${filter}`
}

/** The posts with only what they hold in Czech themselves. Every other read fills a gap with the English value. */
export function czechOnlyPath(draft = false): string {
	return `${listPath('posts', 'cs', draft)}&fallback-locale=none`
}

/** Everything a published page can need. Nothing a visitor sends ever adds to it. */
export const WANTED: readonly string[] = [
	...LOCALES.flatMap(locale => [...GLOBALS.map(slug => globalPath(slug, locale)), ...COLLECTIONS.map(slug => listPath(slug, locale))]),
	czechOnlyPath()
]

/** Asked first: when it fails the CMS is down, refuses the key or has an empty database, and nothing else is worth asking. */
const GATE = globalPath('site', 'en')

interface LiveCount {
	count: number
	at: number
}

const answers = new Map<string, unknown>()
const live = new Map<string, LiveCount>()
const askedAt = new Map<string, number>()
/** When every answer was last read without a failure. */
let completeAt = 0
/** The stored file can come from an older release or an older database, so its content counts only until the first full read. */
let readSinceStart = false
/** Whether the last try to write the file worked. */
let written: boolean | null = null

export function stored<T>(wanted: string): T {
	const answer = answers.get(wanted)
	if (answer === undefined) throw createError({ statusCode: 503, statusMessage: 'Service Unavailable' })
	return answer as T
}

/** The last good number of an outside source, also when the source is gone by now. */
export function liveCount(source: string): number | undefined {
	return live.get(source)?.count
}

export function storeState(): { missing: string[]; ageSeconds: number | null; written: boolean | null } {
	return {
		missing: WANTED.filter(wanted => !answers.has(wanted)),
		ageSeconds: completeAt ? Math.round((Date.now() - completeAt) / SECOND) : null,
		written
	}
}

const contentFile = () => path.join(useRuntimeConfig().contentDir, FILE)

/** Synchronous, because Nitro does not wait for a plugin and the first request must already find the content. */
export function loadStore(): void {
	try {
		const file = JSON.parse(readFileSync(contentFile(), 'utf8'))
		if (file.format !== FORMAT) throw new Error(`format ${file.format}, want ${FORMAT}`)
		for (const wanted of WANTED) if (hasShape(wanted, file.answers[wanted])) answers.set(wanted, file.answers[wanted])
		for (const [source, last] of Object.entries<LiveCount | null>(file.live ?? {})) {
			if (last && Number.isSafeInteger(last.count) && Number.isFinite(last.at)) live.set(source, last)
		}
		completeAt = Number(file.completeAt) || 0
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.warn(`content.file_ignored error=${(error as Error).message}`)
	}
}

/** Replicas share the file. Each writes its own copy and renames it, so a reader always finds a whole one. */
async function saveStore(): Promise<void> {
	const file = contentFile()
	const copy = `${file}.${hostname()}-${process.pid}`
	try {
		await mkdir(path.dirname(file), { recursive: true })
		const content = { format: FORMAT, completeAt, live: Object.fromEntries(live), answers: Object.fromEntries(answers) }
		await writeFile(copy, JSON.stringify(content), { flush: true })
		await rename(copy, file)
		written = true
	} catch (error) {
		written = false
		console.warn(`content.file_not_written error=${(error as Error).message}`)
		await rm(copy, { force: true }).catch(() => {})
	}
}

/** Asks each source once a day, and a failing one again every five minutes. */
async function refreshLive(): Promise<void> {
	const wanted = liveSources(LOCALES.map(locale => answers.get(listPath('projects', locale))))
	for (const source of live.keys()) if (!wanted.has(source)) live.delete(source)

	const now = Date.now()
	const due = [...wanted].filter(source => now - (live.get(source)?.at ?? 0) >= DAY && now - (askedAt.get(source) ?? 0) >= 5 * MINUTE)
	await Promise.all(
		due.map(async source => {
			askedAt.set(source, now)
			try {
				live.set(source, { count: await downloads(source), at: now })
			} catch (error) {
				console.warn(`live.unavailable source=${JSON.stringify(source)} error=${(error as Error).message}`)
			}
		})
	)
}

/** The CMS puts the time of the last save on every global, and leaves it out for one that was never saved. */
const wasSaved = (global: unknown) => isObject(global) && typeof global.updatedAt === 'string'

/** Whether the CMS was there to be asked for everything. */
async function run(): Promise<boolean> {
	const fresh = new Map<string, unknown>()
	const failed: string[] = []
	const unpublished: string[] = []
	const withheld: string[] = []
	const neverPublished: string[] = []
	let reason = ''
	const read = async (wanted: string) => {
		const name = wanted.split('&')[0]!
		try {
			const answer = await readCms<{ _status?: string }>(wanted)
			const isGlobal = wanted.startsWith('/globals/')
			if (isGlobal && !wasSaved(answer) && wasSaved(answers.get(wanted))) throw new Error('an empty global in place of a saved one')
			// The page of an unpublished global has to exist, so it keeps the text that was published last. Without one it stays missing: a draft is not for visitors.
			const isDraft = isGlobal && answer._status === 'draft'
			if (isDraft && wasSaved(answer)) (answers.has(wanted) ? unpublished : withheld).push(name)
			else fresh.set(wanted, answer)
			if (isDraft && !wasSaved(answer)) neverPublished.push(name)
		} catch (error) {
			failed.push(name)
			reason ||= (error as Error).message
		}
	}

	await read(GATE)
	if (fresh.has(GATE)) {
		const queue = WANTED.filter(wanted => wanted !== GATE)
		const worker = async () => {
			for (let wanted = queue.shift(); wanted; wanted = queue.shift()) await read(wanted)
		}
		await Promise.all(Array.from({ length: AT_ONCE }, worker))
	}

	if (failed.length > 0) console.warn(`content.refresh_failed kept=${failed.join(',')} error=${reason}`)
	if (unpublished.length > 0) console.warn(`content.unpublished kept=${unpublished.join(',')}`)
	if (withheld.length > 0) console.warn(`content.unpublished_missing publish=${withheld.join(',')}`)
	if (neverPublished.length > 0) console.warn(`content.never_published empty=${neverPublished.join(',')}`)
	if (!fresh.has(GATE)) return false

	for (const [wanted, answer] of fresh) answers.set(wanted, answer)
	if (failed.length === 0) {
		completeAt = Date.now()
		readSinceStart = true
	}
	await refreshLive()
	await saveStore()
	return true
}

let running: Promise<void> | undefined
let again = false
let next: NodeJS.Timeout | undefined
/** How long to wait while the CMS answers but not everything could be read. Reading it all is work for the CMS, so the wait doubles. */
let pause = 5 * SECOND

/** Replaces the content with what the CMS says now. Never rejects, and plans the next run itself. */
export function refresh(): Promise<void> {
	if (running) {
		again = true
		return running
	}
	clearTimeout(next)
	running = (async () => {
		let wasThere: boolean
		do {
			again = false
			wasThere = await run().catch((error: Error) => {
				console.error(`content.refresh_crashed error=${error.message}`)
				return true
			})
		} while (again)
		running = undefined
		if (readSinceStart && storeState().missing.length === 0) {
			pause = 5 * SECOND
			next = setTimeout(refresh, 5 * MINUTE)
		} else {
			next = setTimeout(refresh, wasThere ? pause : 5 * SECOND)
			if (wasThere) pause = Math.min(2 * pause, MINUTE)
		}
	})()
	return running
}

let firstCall = 0
let soon: NodeJS.Timeout | undefined
let later: NodeJS.Timeout | undefined

/**
 * The CMS calls before it commits, so the first read can still find the old text and the second one makes sure.
 * Calls in a row are answered together, but none waits longer than ten seconds.
 */
export function refreshSoon(): void {
	const now = Date.now()
	pause = 5 * SECOND
	firstCall ||= now
	clearTimeout(soon)
	clearTimeout(later)
	soon = setTimeout(
		() => {
			firstCall = 0
			void refresh()
		},
		Math.min(SECOND, Math.max(0, firstCall + 10 * SECOND - now))
	)
	later = setTimeout(refresh, 6 * SECOND)
}

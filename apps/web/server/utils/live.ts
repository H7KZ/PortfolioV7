import type { Locale } from '#shared/types/content'
import { isObject } from './cms'

/** A source that is slow today is asked again five minutes later. */
const TIMEOUT_MS = 3000
/** Real answers have about 30 kB. */
const MAX_BYTES = 1_000_000

interface LiveRow {
	live?: string | null
	liveSource?: string | null
	liveSub?: string | null
	value: string
	sub?: string | null
}

async function readCount(url: string): Promise<number> {
	const response = await fetch(url, {
		headers: { 'user-agent': `portfolio-web (+${useRuntimeConfig().public.siteUrl})` },
		signal: AbortSignal.timeout(TIMEOUT_MS)
	})
	const { hostname } = new URL(url)
	if (!response.ok || !response.body) throw new Error(`${hostname} responded ${response.status}`)

	const chunks: Uint8Array[] = []
	let size = 0
	for await (const chunk of response.body) {
		size += chunk.length
		if (size > MAX_BYTES) throw new Error(`${hostname} sent more than ${MAX_BYTES} bytes`)
		chunks.push(chunk)
	}
	const count = (JSON.parse(Buffer.concat(chunks).toString('utf8')) as { downloads?: unknown } | null)?.downloads
	if (!Number.isSafeInteger(count) || (count as number) < 0) throw new Error(`${hostname} sent no usable number`)
	return count as number
}

/** `modrinth:<slug>, spigot:<id>`, added up. One part that fails makes the whole number unknown. */
export async function downloads(source: string): Promise<number> {
	const counts = source.split(',').map(async part => {
		const [host, id = ''] = part.trim().split(':')
		if (host === 'modrinth' && /^[\w-]+$/.test(id)) return readCount(`https://api.modrinth.com/v2/project/${id}`)
		if (host === 'spigot' && /^\d+$/.test(id)) return readCount(`https://api.spiget.org/v2/resources/${id}`)
		throw new Error(`unknown source ${part.trim()}`)
	})
	const sum = (await Promise.all(counts)).reduce((total, count) => total + count, 0)
	if (!Number.isSafeInteger(sum)) throw new Error('the parts add up to no usable number')
	return sum
}

const isLive = (row: LiveRow) => row.live === 'pluginDownloads' && Boolean(row.liveSource)

/** Every source that the given lists of projects read a number from. */
export function liveSources(lists: unknown[]): Set<string> {
	const projects = lists.flatMap(list => (isObject(list) ? (list.docs as { impact?: LiveRow[] | null }[]) : []))
	return new Set(projects.flatMap(project => (project.impact ?? []).filter(isLive).map(row => row.liveSource!)))
}

/** Where a number comes from is only for the server. */
function publicRow<T extends LiveRow>({ live: _live, liveSource: _source, liveSub: _sub, ...row }: T): Omit<T, 'live' | 'liveSource' | 'liveSub'> {
	return row
}

/** Puts the last known number in place of the typed one. Downloads never fall, so a lower number than the typed one is wrong. */
export function withLiveValues<T extends LiveRow>(
	rows: T[] | null | undefined,
	locale: Locale,
	countOf: (source: string) => number | undefined
): ReturnType<typeof publicRow<T>>[] {
	const number = new Intl.NumberFormat(locale)
	return (rows ?? []).map(row => {
		const count = isLive(row) ? countOf(row.liveSource!) : undefined
		if (!count || count < Number(row.value.replace(/\D/g, ''))) return publicRow(row)
		const value = count >= 1000 ? `${number.format(Math.floor(count / 1000) * 1000)}+` : number.format(count)
		return { ...publicRow(row), value, sub: row.liveSub || row.sub }
	})
}

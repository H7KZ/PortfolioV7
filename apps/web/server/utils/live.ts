import type { Locale } from '#shared/types/content'

/** Short, because the caller renders a page: a source that is slow or blocked leaves the value typed in the CMS. */
const TIMEOUT_MS = 3000

interface LiveRow {
	live?: string | null
	liveSource?: string | null
	liveSub?: string | null
	value: string
	sub?: string | null
}

async function getJson<T>(url: string, headers: Record<string, string> = {}): Promise<T> {
	const response = await fetch(url, { headers: { 'user-agent': 'portfolio-web', ...headers }, signal: AbortSignal.timeout(TIMEOUT_MS) })
	if (!response.ok) throw new Error(`${new URL(url).hostname} responded ${response.status}`)
	return (await response.json()) as T
}

/** `modrinth:<slug>, spigot:<id>`, added up. */
async function pluginDownloads(source: string): Promise<number> {
	const counts = source.split(',').map(async part => {
		const [host, id = ''] = part.trim().split(':')
		if (host === 'modrinth' && /^[\w-]+$/.test(id)) return (await getJson<{ downloads: number }>(`https://api.modrinth.com/v2/project/${id}`)).downloads
		if (host === 'spigot' && /^\d+$/.test(id)) return (await getJson<{ downloads: number }>(`https://api.spiget.org/v2/resources/${id}`)).downloads
		throw new Error(`unknown source ${part}`)
	})
	return (await Promise.all(counts)).reduce((sum, count) => sum + count, 0)
}

/** `<share id>` or `<share id>@<from date>`. A share link only reads one site's statistics, so no Umami login is stored here. */
async function umamiVisitors(source: string): Promise<number> {
	const { umamiUrl } = useRuntimeConfig()
	const [id = '', from] = source.trim().split('@')
	if (!umamiUrl || !/^\w+$/.test(id)) throw new Error('Umami is not configured')
	const share = await getJson<{ websiteId: string; token: string }>(`${umamiUrl}/api/share/${id}`)
	const startAt = from ? Date.parse(from) : 0
	const stats = await getJson<{ visitors: number | { value: number } }>(
		`${umamiUrl}/api/websites/${share.websiteId}/stats?startAt=${startAt}&endAt=${Date.now()}`,
		{
			'x-umami-share-token': share.token
		}
	)
	return typeof stats.visitors === 'number' ? stats.visitors : stats.visitors.value
}

/** The source holds an Umami share id, which opens the site's whole statistics, so it stays on the server. */
function publicRow<T extends LiveRow>({ live: _live, liveSource: _source, liveSub: _sub, ...row }: T): Omit<T, 'live' | 'liveSource' | 'liveSub'> {
	return row
}

/** Replaces the value of rows that read a live number. The content cache holds the result for a day, so each source is asked about once a day. */
export async function withLiveValues<T extends LiveRow>(rows: T[] | null | undefined, locale: Locale): Promise<ReturnType<typeof publicRow<T>>[]> {
	const number = new Intl.NumberFormat(locale)
	return Promise.all(
		(rows ?? []).map(async row => {
			if (!row.live || row.live === 'none' || !row.liveSource) return publicRow(row)
			try {
				const plugin = row.live === 'pluginDownloads'
				const count = plugin ? await pluginDownloads(row.liveSource) : await umamiVisitors(row.liveSource)
				if (!Number.isFinite(count) || count <= 0) return publicRow(row)
				const value = plugin && count >= 1000 ? `${number.format(Math.floor(count / 1000) * 1000)}+` : number.format(count)
				return { ...publicRow(row), value, sub: row.liveSub || row.sub }
			} catch (error) {
				console.warn(`live.unavailable kind=${row.live} error=${(error as Error).message}`)
				return publicRow(row)
			}
		})
	)
}

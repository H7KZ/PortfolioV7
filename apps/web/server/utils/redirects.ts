import { isReserved, localizePath, normalizePath } from '@portfolio/content/addresses'
import { isLocalPath } from './preview'

interface RedirectRow {
	to: string
	permanent: boolean
}

type RedirectTable = Map<string, RedirectRow>

/** Answers that exist once for both languages, so a Czech address must not put `/cs` in front of them. */
const hasOneLanguage = (path: string) => isReserved(path) || /^[^?#]*\.(xml|txt|ico|png)(?=$|[?#])/.test(path)

/** The row that decides about an address. A Czech one without a row of its own follows the row of the English one. */
function sourceOf(table: RedirectTable, path: string): string {
	return table.has(path) || !/^\/cs(\/|$)/.test(path) ? path : normalizePath(path.slice('/cs'.length) || '/')
}

/** A path for a target on this site, a full address for one elsewhere, null for anything a browser could read differently. */
function readTarget(value: string | null | undefined): string | null {
	const to = (value ?? '').trim()
	if (!isLocalPath(to) && !/^https?:\/\/[^\s\\]+$/i.test(to)) return null
	const { siteUrl } = useRuntimeConfig().public
	const url = URL.parse(to, siteUrl)
	if (!url) return null
	if (url.origin !== new URL(siteUrl).origin) return url.href
	const local = `${url.pathname}${url.search}${url.hash}`
	return isLocalPath(local) ? local : null
}

/** True when a visitor who starts at this row would be sent in a circle that uses it. */
function loops(table: RedirectTable, from: string): boolean {
	const passed: string[] = []
	let path = from
	for (let row = findRedirect(table, path); row; row = findRedirect(table, path)) {
		passed.push(path)
		path = normalizePath(row.to)
		if (passed.includes(path)) {
			const circle = passed.slice(passed.indexOf(path))
			return circle.some(address => sourceOf(table, address) === from)
		}
	}
	return false
}

let built: { source: string; table: RedirectTable } | undefined

/** The rows that can be followed. The rest is logged once per change of the rows, not once per visit. */
export function redirectTable(rows: Record<string, RedirectRow>): RedirectTable {
	const source = JSON.stringify(rows)
	if (built?.source === source) return built.table

	const table: RedirectTable = new Map()
	const ignore = (from: string, reason: string) => console.warn(`redirect.ignored from=${JSON.stringify(from)} reason=${reason}`)
	for (const [address, row] of Object.entries(rows)) {
		const from = normalizePath(address)
		const to = readTarget(row.to)
		if (from === '/robots.txt') ignore(from, 'health_path')
		else if (!to) ignore(from, 'unusable_target')
		else table.set(from, { to, permanent: row.permanent })
	}
	// Without its own row a Czech address follows the English one, and that can close another circle.
	const looping = () => [...table.keys()].filter(from => loops(table, from))
	for (let rows = looping(); rows.length > 0; rows = looping()) {
		for (const from of rows) {
			table.delete(from)
			ignore(from, 'loop')
		}
	}

	built = { source, table }
	return table
}

/** Where an address leads. A Czech visitor who follows the row of an English address stays in Czech. */
export function findRedirect(table: RedirectTable, path: string): RedirectRow | undefined {
	const from = normalizePath(path)
	const source = sourceOf(table, from)
	const row = table.get(source)
	if (!row || source === from || !row.to.startsWith('/') || hasOneLanguage(row.to)) return row
	const to = /^\/cs(?=$|[/?#])/.test(row.to) ? row.to : localizePath(row.to, 'cs')
	return normalizePath(to) === from ? undefined : { ...row, to }
}

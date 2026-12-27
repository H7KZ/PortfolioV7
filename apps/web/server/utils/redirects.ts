import { isLocalPath } from './preview'

interface RedirectRow {
	to: string
	permanent: boolean
}

type RedirectTable = Map<string, RedirectRow>

/** Answers that exist once for both languages, so a Czech address must not put `/cs` in front of them. */
const ONE_LANGUAGE = /^\/((api|media|fonts|favicon|logo)\/|(?!cv\.pdf)[^?#]*\.(xml|txt|ico|png)(?=$|[?#]))/

/** The one form in which addresses are compared: lower case, one leading slash, none at the end. */
export function normalizePath(path: string): string {
	return path.toLowerCase().replace(/\/+$/, '').replace(/^\/+/, '/') || '/'
}

const pathOf = (target: string) => normalizePath(target.replace(/[?#].*$/, ''))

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

/** True when following the rows from this one leads back to it. */
function loops(table: RedirectTable, from: string): boolean {
	const seen = new Set<string>()
	let row = table.get(from)
	while (row) {
		const next = pathOf(row.to)
		if (next === from) return true
		if (seen.has(next)) return false
		seen.add(next)
		row = table.get(next)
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
		const from = normalizePath(address.trim())
		const to = readTarget(row.to)
		if (from === '/robots.txt') ignore(from, 'health_path')
		else if (!to) ignore(from, 'unusable_target')
		else table.set(from, { to, permanent: row.permanent })
	}
	const looping = [...table.keys()].filter(from => loops(table, from))
	for (const from of looping) {
		table.delete(from)
		ignore(from, 'loop')
	}

	built = { source, table }
	return table
}

/** A Czech address without a row of its own follows the row of the English one and stays Czech. */
export function findRedirect(table: RedirectTable, path: string): RedirectRow | undefined {
	const from = normalizePath(path)
	const own = table.get(from)
	if (own || !/^\/cs(\/|$)/.test(from)) return own

	const row = table.get(normalizePath(from.slice('/cs'.length)))
	if (!row || !row.to.startsWith('/') || ONE_LANGUAGE.test(row.to)) return row
	const to = /^\/cs(?=$|[/?#])/.test(row.to) ? row.to : `/cs${row.to.replace(/^\/(?=$|[?#])/, '')}`
	return pathOf(to) === from ? undefined : { ...row, to }
}

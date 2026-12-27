import { sql, type PostgresAdapter } from '@payloadcms/db-postgres'
import type { SerializedEditorState } from '@payloadcms/richtext-lexical/lexical'
import { isolateObjectProperty, type PayloadRequest } from 'payload'
import { renderRichText } from './render'

/** The collections and globals with a `content` field and its stored HTML. */
export const WITH_STORED_HTML = ['projects', 'posts', 'pages', 'privacy', 'terms']

/** Each keeps its versions in a table of its own. */
const TABLES = WITH_STORED_HTML.flatMap(name => [
	{ table: `${name}_locales`, prefix: '' },
	{ table: `_${name}_v_locales`, prefix: 'version_' }
])

interface Row {
	id: number
	locale: 'en' | 'cs'
	content: SerializedEditorState
	html: string | null
}

interface Node {
	type?: string
	relationTo?: string
	value?: unknown
	children?: Node[]
}

export function showsMedia(node: Node | null | undefined, id: number): boolean {
	if (!node) return false
	if (node.type === 'upload' && node.relationTo === 'media') {
		return (typeof node.value === 'object' && node.value !== null ? (node.value as { id?: unknown }).id : node.value) === id
	}
	return node.children?.some(child => showsMedia(child, id)) ?? false
}

/**
 * Renders the stored HTML of rich text again, in every language and version, and returns the rows that were different. Saving the documents
 * instead would publish drafts, add versions and move the date the sitemap shows, and reading them through Payload changes link addresses,
 * so this works on the columns. It runs in the transaction of the request, where a changed media document is already visible.
 */
export async function renderStoredHtml(req: PayloadRequest, options: { mediaId?: number; dryRun?: boolean } = {}): Promise<string[]> {
	const adapter = req.payload.db as unknown as PostgresAdapter
	const transaction = await req.transactionID
	const db = (transaction && adapter.sessions?.[transaction]?.db) || adapter.drizzle
	const changed: string[] = []

	for (const { table, prefix } of TABLES) {
		const content = sql.identifier(`${prefix}content`)
		const html = sql.identifier(`${prefix}content_html`)
		const { rows } = (await db.execute(
			sql`select id, _locale as locale, ${content} as content, ${html} as html from ${sql.identifier(table)} where ${content} is not null order by id`
		)) as unknown as { rows: Row[] }
		for (const row of rows) {
			if (options.mediaId !== undefined && !showsMedia(row.content.root as Node, options.mediaId)) continue
			const own = isolateObjectProperty(req, ['locale', 'fallbackLocale'])
			own.locale = row.locale
			const next = await renderRichText(row.content, own)
			if (next === (row.html ?? '')) continue
			changed.push(`${table}/${row.id} [${row.locale}]`)
			if (!options.dryRun) await db.execute(sql`update ${sql.identifier(table)} set ${html} = ${next} where id = ${row.id}`)
		}
	}
	return changed
}

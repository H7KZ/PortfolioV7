import type { Field } from 'payload'

type Values = Record<string, unknown>

interface LexicalNode {
	root?: LexicalNode
	children?: LexicalNode[]
	type?: string
	text?: string
}

export interface Czech {
	/** Labels of the texts without Czech. */
	missing: string[]
	/** All of it is written, but visitors still see English somewhere, because only English was published. */
	isWaiting: boolean
}

const TEXTS = ['text', 'textarea', 'richText']

function hasContent(value: unknown): boolean {
	if (typeof value === 'string') return value.trim() !== ''
	if (Array.isArray(value)) return value.some(hasContent)
	if (typeof value !== 'object' || value === null) return false
	const node = value as LexicalNode
	const inside = node.root ?? node.children
	if (inside) return hasContent(inside)
	// A picture or a code block counts, a line break alone does not.
	return node.text === undefined ? node.type !== 'linebreak' : hasContent(node.text)
}

/** The labels of one level. Everything inside a list or a named group goes by the name of that list or group. */
function gaps(fields: Field[], values: Values, container?: string): string[] {
	return fields.flatMap(field => {
		if (field.type === 'ui' || field.admin?.hidden) return []
		if (field.type === 'tabs') {
			return field.tabs.flatMap(tab => gaps(tab.fields, 'name' in tab && tab.name ? ((values[tab.name] ?? {}) as Values) : values, container))
		}
		if (!('name' in field) || !field.name) return 'fields' in field ? gaps(field.fields, values, container) : []

		const value = values[field.name]
		const label = container ?? (typeof field.label === 'string' ? field.label : undefined)
		if (field.type === 'group') return gaps(field.fields, (value ?? {}) as Values, label)
		if (field.type === 'array') return ((value ?? []) as Values[]).flatMap(row => gaps(field.fields, row, label ?? field.name))
		if (!TEXTS.includes(field.type) || !('localized' in field && field.localized)) return []

		const { en, cs } = (value ?? {}) as { en?: unknown; cs?: unknown }
		return hasContent(en) && !hasContent(cs) ? [label ?? field.name] : []
	})
}

/** Labels of the fields that have an English text and no Czech one. The document has to be read with `locale: 'all'`. */
export function missingCzech(fields: Field[], doc: object): string[] {
	const values = doc as Values
	return values.language === 'en' ? [] : [...new Set(gaps(fields, values))]
}

/** "complete", "complete, not published" or "missing title, content". Abbreviations such as SEO keep their capitals. */
export function czechStatus({ missing, isWaiting }: Czech): string {
	const names = missing.map(name => (/^\p{Lu}(?!\p{Lu})/u.test(name) ? name.charAt(0).toLowerCase() + name.slice(1) : name))
	if (names.length) return `missing ${names.join(', ')}`
	return isWaiting ? 'complete, not published' : 'complete'
}

import { convertLexicalToHTML, type HTMLConvertersFunction } from '@payloadcms/richtext-lexical/html'
import type { SerializedEditorState } from '@payloadcms/richtext-lexical/lexical'
import type { FieldHook, PayloadRequest } from 'payload'
import { createHighlighter, type Highlighter, type ThemeRegistration } from 'shiki'
import { mediaPath } from '@portfolio/content/addresses'
import { escapeHtml } from '@portfolio/content/html'
import { smartypants } from './smartypants'

export const CODE_LANGUAGES = {
	plaintext: 'Plain Text',
	bash: 'Bash',
	csharp: 'C#',
	css: 'CSS',
	dotenv: 'dotenv',
	html: 'HTML',
	java: 'Java',
	javascript: 'JavaScript',
	json: 'JSON',
	rust: 'Rust',
	sql: 'SQL',
	toml: 'TOML',
	typescript: 'TypeScript',
	vue: 'Vue',
	yaml: 'YAML'
} as const

const CODE_FORMAT = 16

interface LexicalNode {
	type: string
	text?: string
	format?: number
	children?: LexicalNode[]
	relationTo?: string
	value?: unknown
	fields?: Record<string, unknown>
}

const THEME_NAME = 'v7'

/** The Figma code blocks use three colors: green for keys, faint for comments, ink-soft for everything else. Keywords of programming languages join the green so they stay readable. */
const THEME: ThemeRegistration = {
	name: THEME_NAME,
	type: 'dark',
	colors: { 'editor.background': '#111419', 'editor.foreground': '#c9cfd6' },
	settings: [
		{ settings: { foreground: '#c9cfd6' } },
		{ scope: ['comment', 'punctuation.definition.comment'], settings: { foreground: '#949ca6' } },
		{
			scope: [
				'variable.key.dotenv',
				'entity.name.tag',
				'support.type.property-name',
				'meta.object-literal.key',
				'keyword',
				'storage',
				'entity.name.function',
				'entity.name.type',
				'support.class'
			],
			settings: { foreground: '#5be38f' }
		},
		{
			scope: ['keyword.operator', 'keyword.operator.assignment.dotenv', 'entity.name.command.shell', 'entity.name.function.call.shell'],
			settings: { foreground: '#c9cfd6' }
		}
	]
}

let highlighter: Promise<Highlighter> | undefined

function getHighlighter(): Promise<Highlighter> {
	highlighter ??= createHighlighter({ themes: [THEME], langs: Object.keys(CODE_LANGUAGES).filter(lang => lang !== 'plaintext') })
	return highlighter
}

/** The copy button's text is a CMS label (blog.copyLabel, blog.copiedLabel); the web fills these markers when it serves the post. */
export const COPY_LABEL_MARKER = '%%copy%%'
export const COPIED_LABEL_MARKER = '%%copied%%'

function codeBlockHtml(shiki: Highlighter, fields: Record<string, unknown>): string {
	const language = String(fields.language ?? 'plaintext')
	const code = String(fields.code ?? '')
	const lang = language in CODE_LANGUAGES && language !== 'plaintext' ? language : 'text'
	const filename = typeof fields.filename === 'string' ? fields.filename.trim() : ''
	const label = filename || (language === 'plaintext' ? 'text' : language)
	// It takes the focus so that long lines can be scrolled with the keyboard, and what takes the focus needs a name.
	const pre = shiki
		.codeToHtml(code, { lang, theme: THEME_NAME })
		.replace(/ style="[^"]*"/, '')
		.replace('<pre ', () => `<pre role="region" aria-label="${escapeHtml(label)}" `)
	return (
		'<div class="code-block"><div class="code-bar">' +
		'<span class="code-dots" aria-hidden="true"><i></i><i></i><i></i></span>' +
		`<span class="code-file">${escapeHtml(label)}</span>` +
		`<button type="button" class="code-copy" data-copied="${COPIED_LABEL_MARKER}">${COPY_LABEL_MARKER}</button>` +
		`</div>${pre}</div>`
	)
}

function walk(node: LexicalNode, visit: (node: LexicalNode) => void): void {
	visit(node)
	node.children?.forEach(child => walk(child, visit))
}

async function prepare(state: SerializedEditorState, req: PayloadRequest): Promise<SerializedEditorState> {
	const copy = structuredClone(state) as unknown as { root: LexicalNode }
	const shiki = await getHighlighter()
	const pending: Promise<void>[] = []
	let previousText = ' '

	walk(copy.root, node => {
		if (node.type === 'text' && typeof node.text === 'string' && !((node.format ?? 0) & CODE_FORMAT)) {
			node.text = smartypants(node.text, previousText.slice(-1))
			previousText = node.text
			return
		}

		if (node.type === 'paragraph' || node.type === 'heading' || node.type === 'listitem') previousText = ' '

		if (node.type === 'block' && node.fields?.blockType === 'Code') {
			node.fields.html = codeBlockHtml(shiki, node.fields)
			return
		}

		if (node.type === 'upload' && node.relationTo === 'media') {
			pending.push(
				(async () => {
					const id = typeof node.value === 'object' && node.value !== null ? (node.value as { id: number }).id : node.value
					const media = await req.payload.findByID({ collection: 'media', id: id as number, depth: 0, req, disableErrors: true })
					node.value = media ?? null
				})()
			)
		}
	})

	await Promise.all(pending)
	return copy as unknown as SerializedEditorState
}

interface MediaValue {
	filename?: string
	alt?: string
	mimeType?: string
	width?: number
	height?: number
	formats?: Record<string, unknown> | null
}

/** The smaller copies of a picture. An article is at most 800 px wide and shows a picture at three quarters of that. */
function webpSources({ filename, formats }: MediaValue, width: number): string {
	const copies = [800, 1600].flatMap(size => {
		const name = formats?.[`webp${size}`]
		return typeof name === 'string' && name ? [`${mediaPath(name)} ${size}w`] : []
	})
	if (copies.length === 0 || !(width > 0)) return ''
	return ` srcset="${[...copies, `${mediaPath(filename!)} ${width}w`].join(', ')}" sizes="(min-width: 848px) 600px, 75vw"`
}

const converters: HTMLConvertersFunction = ({ defaultConverters }) => ({
	...defaultConverters,
	blocks: {
		Code: ({ node }: { node: unknown }) => String((node as LexicalNode).fields?.html ?? '')
	},
	upload: ({ node }: { node: unknown }) => {
		const { relationTo, value } = node as LexicalNode
		const media = value as MediaValue | null
		if (relationTo !== 'media' || !media?.filename) return ''
		const src = mediaPath(media.filename)
		if (!media.mimeType?.startsWith('image/')) return `<p><a href="${src}" target="_blank" rel="noopener">${escapeHtml(media.filename)}</a></p>`
		const [width, height] = [Number(media.width), Number(media.height)]
		const size = width > 0 && height > 0 ? ` width="${width}" height="${height}"` : ''
		return (
			`<div class="flex justify-center items-center mb-16"><img src="${src}"${webpSources(media, width)}${size} loading="lazy" decoding="async"` +
			` alt="${escapeHtml(media.alt ?? '')}" class="w-3/4 object-cover" /></div>`
		)
	}
})

export async function renderRichText(state: SerializedEditorState | null | undefined, req: PayloadRequest): Promise<string> {
	if (!state?.root) return ''
	const prepared = await prepare(state, req)
	const html = convertLexicalToHTML({ converters, data: prepared, disableContainer: true })
	// Empty lines would count as a translation, and visitors would get an empty page instead of the other language.
	if (!/<(?:img|video|hr)\b/.test(html) && !html.replace(/<[^>]*>|&nbsp;/g, '').trim()) return ''
	// Lexical writes the item number on every <li>, which HTML only allows inside <ol>; the browser numbers an <ol> by itself.
	return html.replace(/(<li\b[^>]*?)\s+value="\d+"/g, '$1')
}

/** Renders the language that is saved. A script that saves both at once with `locale: 'all'` has to call `renderStoredHtml` afterwards. */
export function renderedHtmlHook(sourceField: string): FieldHook {
	return async ({ siblingData, req }) => renderRichText(siblingData[sourceField] as SerializedEditorState | undefined, req)
}

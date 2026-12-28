import type { VNode } from 'vue'

/** True when a label in a slot already ends with the arrow for other sites, because the CMS text has it. The label is plain text or a GlyphLabel. */
export function endsWithArrow(label: VNode[]): boolean {
	const last = label.at(-1)
	return String(last?.props?.text ?? last?.children)
		.trimEnd()
		.endsWith('↗')
}

const LEADING = /^([←↑↓→↗]\s?)/
const TRAILING = /(\s?[←↑↓→↗])$/

/** Splits decorative arrows off CMS labels such as "← All work" or "Read more ↗", so they can be hidden from screen readers. */
export function splitGlyphs(label: string | null | undefined): { before: string; text: string; after: string } {
	const value = label ?? ''
	const before = value.match(LEADING)?.[1] ?? ''
	const rest = value.slice(before.length)
	const after = rest.match(TRAILING)?.[1] ?? ''
	return { before, text: rest.slice(0, rest.length - after.length), after }
}

export function isExternal(href: string | null | undefined): boolean {
	return Boolean(href && /^(https?:)?\/\//.test(href))
}

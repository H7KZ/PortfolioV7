/**
 * The rows that have every text they cannot do without. The CMS can publish one language alone, so a text its type calls required may still
 * be missing here.
 */
export function withTexts<T>(rows: T[] | null | undefined, ...keys: (keyof T)[]): T[] {
	return (rows ?? []).filter(row => keys.every(key => row[key]))
}

/** Cuts the full stop off a heading, because the design colors it apart from the words. */
export function splitDot(heading: string | null | undefined): { text: string; dot: string } {
	const text = heading ?? ''
	return text.endsWith('.') ? { text: text.slice(0, -1), dot: '.' } : { text, dot: '' }
}

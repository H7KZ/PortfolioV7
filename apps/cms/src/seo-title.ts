/** The full stop that gets the accent color on the page would only look odd in a browser tab. */
export function seoTitle(title: unknown): string {
	return typeof title === 'string' && title ? `${title.replace(/\.$/, '')} · Jan Komínek` : 'Jan Komínek'
}

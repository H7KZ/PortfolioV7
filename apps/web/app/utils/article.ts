import type { BlogData, Locale, PostSummary } from '#shared/types/content'
import { demoteHeadings, formatDate } from './format'

/** A taller picture would push the text around it off the screen. */
const MAX_PICTURE_HEIGHT = 560

export function formatDay(date: string, locale: Locale): string {
	return formatDate(date, locale === 'en' ? 'en-GB' : locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
}

/** What stands beside the date of a post: the month of its last update and the reading time. */
export function postFacts(
	post: Pick<PostSummary, 'updatedOn' | 'readingTime'>,
	page: Pick<BlogData['page'], 'updatedLabel' | 'minutesLong'>,
	locale: Locale
): string[] {
	const facts: string[] = []
	if (post.updatedOn && page.updatedLabel) {
		// Czech writes a month beside other text as a number: 12/2026.
		const month = formatDate(post.updatedOn, locale, { month: locale === 'en' ? 'short' : 'numeric', year: 'numeric', timeZone: 'UTC' })
		facts.push(`${page.updatedLabel} ${month}`)
	}
	if (post.readingTime && page.minutesLong) facts.push(`${post.readingTime}\u00a0${page.minutesLong}`)
	return facts
}

/**
 * Stored rich text, ready for the page. The size attributes of a picture are its size on the page, so its place is kept until it loads,
 * and every copy button says which file it copies. With `zoomLabel` each picture links to its file, where it can be seen in full size.
 */
export function articleHtml(html: string | null | undefined, zoomLabel?: string | null): string {
	return demoteHeadings(html)
		.replace(/<img [^>]*>/g, tag => {
			const height = Number(/ height="(\d+)"/.exec(tag)?.[1] ?? 0)
			const scale = Math.min(1, MAX_PICTURE_HEIGHT / height)
			const picture = tag
				.replace(/ class="[^"]*"/, '')
				.replace(/ (width|height)="(\d+)"/g, (_match, side: string, size: string) => ` ${side}="${Math.round(Number(size) * scale)}"`)
				.replace(/<img(?![^>]* loading=)/, '<img loading="lazy" decoding="async"')
			const file = / src="([^"]+)"/.exec(tag)?.[1]
			if (!zoomLabel || !file) return picture
			const label = zoomLabel.replace(/&/g, '&amp;').replace(/"/g, '&quot;')
			const alt = / alt="([^"]+)"/.exec(tag)?.[1]
			return `<a href="${file}" aria-label="${alt ? `${label}: ${alt}` : label}">${picture}</a>`
		})
		.replace(/(<span class="code-file">([^<]*)<\/span><button type="button" class="code-copy")([^>]*>([^<]*)<)/g, '$1 aria-label="$4 $2"$3')
}

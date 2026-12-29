import { APIError, isolateObjectProperty, type CollectionBeforeChangeHook } from 'payload'
import { isRestoredAsDraft } from './restored'

const isFilled = (title: unknown) => typeof title === 'string' && title.trim() !== ''

/**
 * Lists, the feed and the Czech page fall back to the English title, so a published document needs one.
 * Runs only when something is published: a draft may be as empty as it likes. A page only in Czech is exempt, because the
 * site shows nothing of its English side: that address leads to the home page and the sitemap leaves it out.
 */
export const requireEnglishTitle: CollectionBeforeChangeHook = async ({ collection, data, originalDoc, req }) => {
	if (data._status !== 'published' || data.deletedAt || isRestoredAsDraft(req)) return data
	const onlyCzech = data.language === 'cs'

	if (req.locale === 'en' || req.locale === 'all' || !req.locale) {
		const title = req.locale === 'all' ? (data.title as { en?: unknown; cs?: unknown } | undefined)?.[onlyCzech ? 'cs' : 'en'] : data.title
		if (!isFilled(title)) {
			throw new APIError(
				onlyCzech
					? 'This page is only in Czech. Switch the language to Čeština at the top of the page, fill in Title and publish there. To bring back an old version, choose Restore as draft first.'
					: 'Fill in the English title before you publish.',
				400,
				null,
				true
			)
		}
		return data
	}
	if (onlyCzech) return data

	const english = async (draft: boolean) => {
		if (!originalDoc?.id) return null
		const doc = await req.payload.findByID({
			collection: collection.slug as 'posts',
			id: originalDoc.id,
			locale: 'en',
			fallbackLocale: false,
			depth: 0,
			draft,
			trash: true,
			disableErrors: true,
			select: { title: true },
			req: isolateObjectProperty(req, ['locale', 'fallbackLocale'])
		})
		return doc?.title
	}

	if (!isFilled(await english(true))) {
		throw new APIError(
			'The English title is missing. Switch the language to English at the top of the page, fill in Title and publish there first.',
			400,
			null,
			true
		)
	}
	// Publishing one language takes the other one from what visitors see now, not from its draft.
	if (req.query?.publishSpecificLocale && !isFilled(await english(false))) {
		throw new APIError(
			'The English version is still a draft. Switch the language to English at the top of the page and publish it first, or choose "Publish all locales" in the menu next to the publish button.',
			400,
			null,
			true
		)
	}
	return data
}

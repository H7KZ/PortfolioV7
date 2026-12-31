import type { CollectionConfig } from 'payload'
import { canReadContent, isAdmin } from '../access'
import { drafts, href, inForm, LINK_HINT, list, PUBLISH_NOTE, slug, text, textarea, withHint } from '../fields'
import { headingOf } from '../hooks/content/checks'
import { czech, czechEndpoint } from '../hooks/content/translations'
import { requireEnglishTitle } from '../hooks/english-title'
import { revalidateCollectionAfterChange, revalidateCollectionAfterDelete } from '../hooks/revalidate'
import { redirectOldSlug } from '../hooks/slug'
import { previewUrl } from '../preview'
import { richTextWithHtml } from '../rich-text/fields'

export const Pages: CollectionConfig = {
	slug: 'pages',
	admin: {
		group: 'Content',
		useAsTitle: 'title',
		defaultColumns: ['title', 'czech', '_status', 'language', 'slug'],
		description: `Single pages, such as /now. Home, Resume, Blog, Contact and the legal pages are under Pages in the menu. ${PUBLISH_NOTE}`,
		preview: (doc, { locale }) => previewUrl(`/${doc.slug as string}`, locale)
	},
	trash: true,
	versions: { drafts: drafts(), maxPerDoc: 25 },
	access: {
		read: canReadContent,
		readVersions: isAdmin,
		create: isAdmin,
		update: isAdmin,
		delete: isAdmin
	},
	endpoints: [czechEndpoint],
	hooks: {
		beforeChange: [requireEnglishTitle, redirectOldSlug],
		afterChange: [revalidateCollectionAfterChange],
		afterDelete: [revalidateCollectionAfterDelete]
	},
	fields: [
		text('title', { required: true, hint: 'Largest text of the page. Up to about 45 characters. A full stop at the end gets the accent color.' }),
		inForm(slug),
		text('label', { label: 'Small line above the title', hint: 'Two or three words, up to about 20 characters. Empty hides it.' }),
		textarea('lede', {
			label: 'Text under the title',
			hint: 'One or two sentences, up to about 165 characters. Also in search results when SEO below is empty.'
		}),
		{
			type: 'row',
			fields: [
				text('ctaLabel', { label: 'Text on the button', hint: 'Under that text. Up to about 15 characters. Empty hides the button.' }),
				href('ctaHref', { hint: `Without it the button does not show. ${LINK_HINT}` })
			]
		},
		{
			type: 'row',
			fields: [
				{ name: 'showNow', type: 'checkbox', label: 'Show the "Right now" rows from the home page' },
				{ name: 'showServices', type: 'checkbox', label: 'Show the services' }
			]
		},
		...withHint(richTextWithHtml('content', { label: 'Text' }), 'The main text of the page, under the rows and services above. May stay empty.'),
		text('projectsHeading', {
			label: 'Heading of the projects',
			validate: headingOf('projects'),
			hint: 'Above the projects below, needed when there are some. Up to about 15 characters.'
		}),
		{
			name: 'projects',
			type: 'relationship',
			relationTo: 'projects',
			hasMany: true,
			admin: { description: 'Links to case studies, in this order. Empty hides the part.' }
		},
		text('faqHeading', {
			label: 'Heading of the questions',
			validate: headingOf('faq'),
			hint: 'Above the questions below, needed when there are some. Up to about 15 characters.'
		}),
		list(
			'faq',
			'Questions',
			'question',
			[
				text('question', { required: true, hint: 'One sentence, up to about 40 characters.' }),
				textarea('answer', { required: true, hint: 'Under the question. One or two sentences, up to about 115 characters.' })
			],
			{ hint: 'At the end of the page. Search engines read them too. Empty hides the part.' }
		),
		czech,
		{
			name: 'language',
			type: 'select',
			required: true,
			defaultValue: 'both',
			options: [
				{ label: 'English and Czech', value: 'both' },
				{ label: 'Only English', value: 'en' },
				{ label: 'Only Czech', value: 'cs' }
			],
			admin: { position: 'sidebar', description: 'A page in one language sends visitors of the other one to the home page.' }
		}
	]
}

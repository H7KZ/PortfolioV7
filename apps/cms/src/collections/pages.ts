import type { CollectionConfig } from 'payload'
import { canReadContent, isAdmin } from '../access'
import { drafts, slug, text, textarea } from '../fields'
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
		defaultColumns: ['title', 'slug', 'language', '_status'],
		description: 'Single pages at /<slug>, such as Now. Slugs of built-in pages (resume, blog, contact, privacy, terms) are taken.',
		preview: (doc, { locale }) => previewUrl(`/${doc.slug as string}`, locale)
	},
	trash: true,
	versions: { drafts: drafts(), maxPerDoc: 25 },
	access: {
		read: canReadContent,
		create: isAdmin,
		update: isAdmin,
		delete: isAdmin
	},
	hooks: {
		beforeChange: [requireEnglishTitle, redirectOldSlug],
		afterChange: [revalidateCollectionAfterChange],
		afterDelete: [revalidateCollectionAfterDelete]
	},
	fields: [
		slug,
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
		},
		text('label', { admin: { description: 'Small line above the title.' } }),
		text('title', { required: true }),
		textarea('lede', { admin: { description: 'Intro under the title.' } }),
		{
			type: 'row',
			fields: [text('ctaLabel', { admin: { description: 'Button under the intro. Leave empty to hide it.' } }), { name: 'ctaHref', type: 'text' }]
		},
		{
			type: 'row',
			fields: [
				{ name: 'showNow', type: 'checkbox', label: 'Show the "Right now" rows from the home page' },
				{ name: 'showServices', type: 'checkbox', label: 'Show the services' }
			]
		},
		...richTextWithHtml('content'),
		text('projectsHeading'),
		{ name: 'projects', type: 'relationship', relationTo: 'projects', hasMany: true },
		text('faqHeading'),
		{ name: 'faq', type: 'array', fields: [text('question', { required: true }), textarea('answer', { required: true })] }
	]
}

import type { CollectionConfig } from 'payload'
import { canReadContent, isAdmin } from '../access'
import { drafts, order, text, textarea, unused } from '../fields'
import { revalidateCollectionAfterChange, revalidateCollectionAfterDelete } from '../hooks/revalidate'

export const Testimonials: CollectionConfig = {
	slug: 'testimonials',
	labels: { singular: 'Recommendation', plural: 'Recommendations' },
	admin: {
		group: 'Content',
		useAsTitle: 'name',
		defaultColumns: ['name', 'role', 'order'],
		description: 'What others say about you, on the home page and in case studies.'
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
	defaultSort: 'order',
	hooks: {
		afterChange: [revalidateCollectionAfterChange],
		afterDelete: [revalidateCollectionAfterDelete]
	},
	fields: [
		textarea('quote', {
			label: 'Their words',
			required: true,
			hint: 'Shown in full, word for word. The first one on the home page is the largest. Up to about 435 characters.'
		}),
		{
			type: 'row',
			fields: [
				text('name', { localized: false, required: true, hint: 'Under the quote. First name and surname.' }),
				text('initials', { localized: false, required: true, hint: 'Two letters in the circle beside the name.' })
			]
		},
		text('role', { label: 'Who they are', required: true, hint: 'Under the name: company and how you worked together. Up to about 25 characters.' }),
		{
			name: 'project',
			type: 'relationship',
			relationTo: 'projects',
			label: 'Case study',
			admin: { description: 'The quote also appears in this case study. With more quotes the first by order shows.' }
		},
		{
			type: 'row',
			fields: [
				{ name: 'show', type: 'checkbox', defaultValue: true, label: 'Show on the home page' },
				{
					name: 'quoteLanguage',
					type: 'select',
					localized: true,
					label: 'Language of the quote',
					defaultValue: 'en',
					options: [
						{ label: 'English', value: 'en' },
						{ label: 'Czech', value: 'cs' }
					],
					admin: { description: 'Language the quote is written in on this version of the site, so screen readers pronounce it correctly.' }
				}
			]
		},
		order,
		unused({ name: 'linkedinUrl', type: 'text' })
	]
}

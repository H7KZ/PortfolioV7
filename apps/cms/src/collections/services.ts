import type { CollectionConfig } from 'payload'
import { canReadContent, isAdmin } from '../access'
import { chips, drafts, order, text, textarea, unused } from '../fields'
import { revalidateCollectionAfterChange, revalidateCollectionAfterDelete } from '../hooks/revalidate'

export const Services: CollectionConfig = {
	slug: 'services',
	admin: {
		group: 'Content',
		useAsTitle: 'title',
		defaultColumns: ['title', 'order'],
		description: 'Cards on the home page and on pages that show the services.'
	},
	trash: true,
	versions: { drafts: drafts(), maxPerDoc: 25 },
	access: {
		read: canReadContent,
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
		text('title', { required: true, hint: 'Heading of the card. Up to about 40 characters.' }),
		textarea('description', { required: true, hint: 'What the client gets. One to three sentences, up to about 160 characters.' }),
		text('price', { hint: 'Under the text, e.g. From 30,000 CZK a week. Up to about 40 characters. Empty hides it.' }),
		{
			type: 'row',
			fields: [
				text('ctaLabel', { label: 'Link to the contact form', hint: 'At the bottom of the card. Up to about 25 characters. Empty hides it.' }),
				text('topic', {
					label: 'Service in the contact form',
					localized: false,
					hint: 'Internal name from Contact page: form (From a service card). The form then says which service the visitor came from.'
				})
			]
		},
		text('label', { label: 'Small line at the top', hint: 'With a dot, e.g. From scratch. Up to about 15 characters. Empty hides it.' }),
		chips,
		order,
		unused(text('number'))
	]
}

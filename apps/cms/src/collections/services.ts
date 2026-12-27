import type { CollectionConfig } from 'payload'
import { canReadContent, isAdmin } from '../access'
import { chips, drafts, order, text, textarea } from '../fields'
import { revalidateCollectionAfterChange, revalidateCollectionAfterDelete } from '../hooks/revalidate'

export const Services: CollectionConfig = {
	slug: 'services',
	admin: { group: 'Content', useAsTitle: 'title', defaultColumns: ['title', 'order'] },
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
		order,
		text('label', { admin: { description: 'Status label on the card, e.g. "From scratch".' } }),
		text('number', { admin: { hidden: true } }),
		text('title', { required: true }),
		textarea('description', { required: true }),
		text('price', { admin: { description: 'e.g. "From 30,000 CZK a week". Leave empty to hide it.' } }),
		{
			type: 'row',
			fields: [
				text('ctaLabel', { admin: { description: 'Link at the bottom of the card. Leave empty to hide it.' } }),
				{
					name: 'topic',
					type: 'text',
					admin: { description: 'Key of a project type in the contact form. The link opens the form with it selected.' }
				}
			]
		},
		chips
	]
}

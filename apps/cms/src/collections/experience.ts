import type { CollectionConfig } from 'payload'
import { canReadContent, isAdmin } from '../access'
import { drafts, href, LINK_HINT, list, order, text, textarea, unused } from '../fields'
import { revalidateCollectionAfterChange, revalidateCollectionAfterDelete } from '../hooks/revalidate'

export const Experience: CollectionConfig = {
	slug: 'experience',
	labels: { singular: 'Experience entry', plural: 'Experience' },
	admin: {
		group: 'Content',
		useAsTitle: 'role',
		defaultColumns: ['role', 'organization', 'kind', 'order'],
		description: 'Jobs, own products, teaching and schools on the resume page.'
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
		text('role', {
			label: 'What you did',
			required: true,
			hint: 'Heading of the entry: the position, product or field of study. Up to about 55 characters.'
		}),
		text('organization', { label: 'Where', required: true, hint: 'Small line under it: company, kind of contract, place. Up to about 55 characters.' }),
		{
			type: 'row',
			fields: [
				text('dates', { label: 'From and to', required: true, hint: 'Above the heading, e.g. Apr 2025 – Aug 2026. Up to about 25 characters.' }),
				text('duration', { label: 'How long', hint: 'After the dates, e.g. 1 yr 10 mos. Up to about 30 characters.' })
			]
		},
		textarea('description', { hint: 'Under the place. One to three sentences, up to about 205 characters.' }),
		list('highlights', 'Results', 'result', [text('text', { label: 'Result', required: true, hint: 'One sentence, up to about 175 characters.' })], {
			hint: 'Lines with a dash under the text. The page shows the first three.'
		}),
		list(
			'chips',
			'Technologies',
			'technology',
			[
				{
					type: 'row',
					fields: [
						text('label', { label: 'Name', localized: false, required: true, hint: 'One or two words, up to about 20 characters.' }),
						unused({ name: 'accent', type: 'checkbox' })
					]
				}
			],
			{ hint: 'Small labels at the end of the entry, the same in both languages. Schools do not show them.' }
		),
		href('href', { hint: `Makes the line with the place a link, e.g. to a case study: /projects/ohlidame. ${LINK_HINT}` }),
		{
			name: 'kind',
			type: 'select',
			required: true,
			defaultValue: 'work',
			label: 'Section of the page',
			admin: { position: 'sidebar' },
			options: [
				{ label: 'Experience', value: 'work' },
				{ label: 'Own product', value: 'ownProduct' },
				{ label: 'Leadership & teaching', value: 'leadership' },
				{ label: 'Education', value: 'education' }
			]
		},
		{
			name: 'current',
			type: 'checkbox',
			label: 'Still going on',
			admin: { position: 'sidebar', description: 'Fills the dot with the accent color and keeps the entry open on a phone.' }
		},
		order
	]
}

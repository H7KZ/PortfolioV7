import type { CollectionConfig } from 'payload'
import { normalizePath } from '@portfolio/content/addresses'
import { canReadContent, isAdmin } from '../access'
import { config } from '../config'
import { redirectFromProblem, redirectToProblem } from '../hooks/addresses'
import { revalidateCollectionAfterChange, revalidateCollectionAfterDelete } from '../hooks/revalidate'

export const Redirects: CollectionConfig = {
	slug: 'redirects',
	admin: {
		group: 'Settings',
		useAsTitle: 'from',
		defaultColumns: ['from', 'to', 'permanent'],
		description: 'Old URLs that forward to a new location. Changing the slug of a published document adds a row here by itself.'
	},
	access: {
		read: canReadContent,
		create: isAdmin,
		update: isAdmin,
		delete: isAdmin
	},
	hooks: {
		afterChange: [revalidateCollectionAfterChange],
		afterDelete: [revalidateCollectionAfterDelete]
	},
	fields: [
		{
			name: 'from',
			type: 'text',
			required: true,
			unique: true,
			index: true,
			hooks: { beforeValidate: [({ value }) => (typeof value === 'string' ? normalizePath(value) : value)] },
			validate: (value: string | null | undefined) => redirectFromProblem(normalizePath(value ?? '')) ?? true,
			admin: { description: 'Old address without the domain, for example /old-page. Stored in small letters, without a query and a slash at the end.' }
		},
		{
			name: 'to',
			type: 'text',
			required: true,
			hooks: { beforeValidate: [({ value }) => (typeof value === 'string' ? value.trim() : value)] },
			validate: (value: string | null | undefined, { siblingData }: { siblingData: { from?: string | null } }) =>
				redirectToProblem(value ?? '', normalizePath(siblingData.from ?? ''), config.siteUrl) ?? true,
			admin: { description: 'A page of this site, for example /resume, or a full https:// address.' }
		},
		{
			name: 'permanent',
			type: 'checkbox',
			defaultValue: false,
			admin: {
				description:
					'Leave it off unless the old address will never be used again. Browsers remember a permanent redirect even after you change or delete it.'
			}
		}
	]
}

import type { CollectionConfig } from 'payload'
import { canSubmitContact, isAdmin } from '../access'
import { day } from '../fields'

/** The privacy policy names this time, so change both together. */
export const CONTACT_RETENTION_MONTHS = 12

export const ContactSubmissions: CollectionConfig = {
	slug: 'contact-submissions',
	labels: { singular: 'Message', plural: 'Messages' },
	admin: {
		group: 'Inbox',
		useAsTitle: 'fullName',
		defaultColumns: ['fullName', 'company', 'email', 'createdAt'],
		description: `Messages from the contact form. Deleted automatically after ${CONTACT_RETENTION_MONTHS} months.`
	},
	access: {
		create: canSubmitContact,
		read: isAdmin,
		// A submission is a record of what the visitor sent; nobody edits it.
		update: () => false,
		delete: isAdmin
	},
	defaultSort: '-createdAt',
	fields: [
		{
			type: 'row',
			fields: [
				{ name: 'fullName', type: 'text', required: true },
				{ name: 'email', type: 'email', required: true }
			]
		},
		{
			type: 'row',
			fields: [
				{ name: 'company', type: 'text' },
				{ name: 'budgetRange', type: 'text', admin: { description: 'Internal name of the budget range the visitor picked.' } },
				{ name: 'budget', type: 'number', admin: { description: 'Amount from the form of the old site.' } }
			]
		},
		{ name: 'message', type: 'textarea', required: true },
		{ name: 'reply', type: 'ui', admin: { disableListColumn: true, components: { Field: '/components/ReplyLink#ReplyLink' } } },
		{
			name: 'details',
			type: 'json',
			admin: { description: 'Optional project details, as the labels the visitor saw.' }
		},
		day('deadline'),
		{ name: 'locale', type: 'text', admin: { position: 'sidebar' } },
		{
			name: 'possibleSpam',
			type: 'checkbox',
			defaultValue: false,
			admin: { position: 'sidebar', description: 'The field people cannot see was filled in. Usually a robot, sometimes a browser that fills in forms.' }
		},
		{
			name: 'notifiedAt',
			type: 'date',
			index: true,
			// Only the job sets it: a message that arrives with a time here would never be announced.
			access: { create: () => false },
			admin: {
				position: 'sidebar',
				date: { pickerAppearance: 'dayAndTime' },
				description: 'When the notice went to Discord. Empty while it still waits.'
			}
		},
		{
			name: 'submissionId',
			type: 'text',
			unique: true,
			admin: { position: 'sidebar', description: 'Made from the form and its content, so a repeated send is stored once.' }
		}
	]
}

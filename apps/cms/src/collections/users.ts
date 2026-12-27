import type { CollectionConfig } from 'payload'
import { isAdmin, isAdminField, isAdminOrSelf } from '../access'
import { isProduction } from '../config'

export const Users: CollectionConfig = {
	slug: 'users',
	admin: {
		useAsTitle: 'email',
		group: 'Settings',
		description: 'People who can sign in, plus the API-key accounts the websites use (reader for content, contact for the form).'
	},
	auth: {
		useAPIKey: true,
		maxLoginAttempts: 5,
		lockTime: 15 * 60 * 1000,
		cookies: { secure: isProduction, sameSite: 'Lax' }
	},
	access: {
		admin: ({ req }) => (req.user as { role?: string } | null)?.role === 'admin',
		create: isAdmin,
		read: isAdminOrSelf,
		update: isAdmin,
		delete: isAdmin
	},
	fields: [
		{
			name: 'role',
			type: 'select',
			required: true,
			defaultValue: 'admin',
			saveToJWT: true,
			access: { update: isAdminField },
			options: [
				{ label: 'Admin (full access)', value: 'admin' },
				{ label: 'Reader (website content API key)', value: 'reader' },
				{ label: 'Contact (contact form API key)', value: 'contact' }
			]
		}
	]
}

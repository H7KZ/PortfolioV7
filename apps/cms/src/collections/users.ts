import type { CollectionBeforeChangeHook, CollectionConfig } from 'payload'
import { isAdmin, isAdminField, isAdminOrSelf } from '../access'
import { isProduction } from '../config'

/** Only the form for the first user of an empty site creates one over the API without a sign-in. As a reader nobody could ever sign in there. */
const firstUserIsAdmin: CollectionBeforeChangeHook = ({ data, operation, req }) =>
	operation === 'create' && !req.user && req.payloadAPI === 'REST' ? { ...data, role: 'admin' } : data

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
	hooks: { beforeChange: [firstUserIsAdmin] },
	fields: [
		{
			name: 'role',
			type: 'select',
			required: true,
			// Whoever forgets to choose gives away nothing.
			defaultValue: 'reader',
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

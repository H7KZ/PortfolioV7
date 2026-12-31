import { mcpPlugin } from '@payloadcms/plugin-mcp'
import type { Plugin } from 'payload'
import { isAdmin } from './access'
import { guardCollection, guardGlobal } from './hooks/mcp'

const READ = { enabled: { find: true } }
// Nothing can be deleted, so a mistake of the assistant never costs more than a correction.
const WRITE = { enabled: { find: true, create: true, update: true } }
const WRITE_GLOBAL = { enabled: { find: true, update: true } }

/**
 * Lets an AI assistant read and edit the content at /api/mcp. Everything is off on a new key until somebody ticks it.
 * Messages from visitors and the accounts are left out, so no key can ever reach them.
 */
const plugin = mcpPlugin({
	collections: {
		projects: WRITE,
		posts: WRITE,
		pages: WRITE,
		experience: WRITE,
		testimonials: WRITE,
		services: WRITE,
		redirects: WRITE,
		media: READ
	},
	globals: {
		home: WRITE_GLOBAL,
		resume: WRITE_GLOBAL,
		blog: WRITE_GLOBAL,
		contact: WRITE_GLOBAL,
		'project-page': WRITE_GLOBAL,
		privacy: WRITE_GLOBAL,
		terms: WRITE_GLOBAL,
		errors: WRITE_GLOBAL,
		navigation: WRITE_GLOBAL,
		footer: WRITE_GLOBAL,
		site: WRITE_GLOBAL,
		'contact-form': WRITE_GLOBAL
	},
	overrideApiKeyCollection: collection => ({
		...collection,
		labels: { singular: 'AI access key', plural: 'AI access keys' },
		admin: {
			...collection.admin,
			group: 'Settings',
			description: 'Keys that let an AI assistant read and edit content. It acts as the person who made the key. Delete a key to stop it.'
		},
		// By default every account could make itself a key, also the ones the websites use.
		access: { create: isAdmin, read: isAdmin, update: isAdmin, delete: isAdmin, unlock: isAdmin }
	})
})

export const mcp: Plugin = config => plugin({ ...config, collections: config.collections?.map(guardCollection), globals: config.globals?.map(guardGlobal) })

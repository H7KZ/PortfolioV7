import type { Field, GlobalConfig } from 'payload'
import { canReadContent, isAdmin } from '../access'
import { drafts } from '../fields'
import { revalidateGlobalAfterChange } from '../hooks/revalidate'
import { previewUrl } from '../preview'

interface Options {
	slug: string
	label: string
	group: 'Pages' | 'Every page'
	fields: Field[]
	description?: string
	/** The page that shows this global. Gives it drafts, autosave and the preview button. */
	previewPath?: string
}

/** Without drafts nothing is saved while someone types, and Payload loads the form anew for the other language. */
const NO_DRAFTS = 'Every save is public at once. Save before you switch the language, or what you typed is lost.'

export function defineGlobal({ slug, label, group, fields, description, previewPath }: Options): GlobalConfig {
	return {
		slug,
		label,
		admin: {
			group,
			description: previewPath ? description : [description, NO_DRAFTS].filter(Boolean).join(' '),
			preview: previewPath ? (_doc, { locale }) => previewUrl(previewPath, locale) : undefined
		},
		versions: previewPath ? { drafts: drafts(), max: 25 } : { max: 25 },
		access: { read: canReadContent, readVersions: isAdmin, update: isAdmin },
		hooks: { afterChange: [revalidateGlobalAfterChange] },
		fields
	}
}

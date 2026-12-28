import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { CollectionConfig } from 'payload'
import { canReadContent, isAdmin } from '../access'
import { config } from '../config'
import { revalidateCollectionAfterChange, revalidateCollectionAfterDelete } from '../hooks/revalidate'
import { deleteVariants, prepareUpload, refreshUses, refuseWhenUsed, saveVariants } from '../media/hooks'

const dirname = path.dirname(fileURLToPath(import.meta.url))

export const Media: CollectionConfig = {
	slug: 'media',
	admin: {
		group: 'Content',
		useAsTitle: 'filename',
		description:
			'Images and files. Every file is public at /media/<filename> as soon as it is uploaded, even when no page uses it yet. Location and camera data are removed from pictures. A file can have up to 20 MB. A picture can also have up to 50 megapixels as JPEG or PNG, 25 as WebP or GIF (all frames together) and 10 as AVIF.'
	},
	access: {
		read: canReadContent,
		create: isAdmin,
		update: isAdmin,
		delete: isAdmin
	},
	upload: {
		staticDir: config.mediaDir || path.resolve(dirname, '../../media'),
		mimeTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/avif', 'image/gif', 'application/pdf', 'video/mp4'],
		// A crop rewrites the file under its old address, where browsers and the edge keep the old picture, and a pasted address skips the checks.
		crop: false,
		pasteURL: false
	},
	hooks: {
		beforeOperation: [prepareUpload],
		beforeChange: [saveVariants],
		afterChange: [refreshUses, revalidateCollectionAfterChange],
		beforeDelete: [refuseWhenUsed],
		afterDelete: [deleteVariants, revalidateCollectionAfterDelete]
	},
	fields: [
		{
			name: 'alt',
			type: 'text',
			localized: true,
			admin: {
				description:
					'What is in the picture, in one sentence, for people who cannot see it and for search engines. Write it in both languages. Leave it empty when the picture only decorates.'
			}
		},
		{
			name: 'formats',
			type: 'json',
			admin: {
				readOnly: true,
				description: 'Smaller copies of this image, made when it is uploaded or replaced. The site offers them to small screens.'
			}
		},
		{
			name: 'legacyPath',
			type: 'text',
			index: true,
			admin: { readOnly: true, position: 'sidebar', description: 'Path this file had on the V6 site. Old links redirect here.' }
		}
	]
}

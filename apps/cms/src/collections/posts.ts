import type { CollectionConfig } from 'payload'
import { canReadContent, isAdmin } from '../access'
import { day, drafts, slug, text, textarea } from '../fields'
import { requireEnglishTitle } from '../hooks/english-title'
import { revalidateCollectionAfterChange, revalidateCollectionAfterDelete } from '../hooks/revalidate'
import { redirectOldSlug } from '../hooks/slug'
import { previewUrl } from '../preview'
import { richTextWithHtml } from '../rich-text/fields'

const WORDS_PER_MINUTE = 200

interface TextNode {
	text?: string
	fields?: { code?: string }
	children?: TextNode[]
}

function countWords(node: TextNode | undefined): number {
	if (!node) return 0
	const own = `${node.text ?? ''} ${node.fields?.code ?? ''}`.split(/\s+/).filter(Boolean).length
	return own + (node.children ?? []).reduce((sum, child) => sum + countWords(child), 0)
}

export const Posts: CollectionConfig = {
	slug: 'posts',
	admin: {
		group: 'Content',
		useAsTitle: 'title',
		defaultColumns: ['title', 'slug', 'date', '_status'],
		preview: (doc, { locale }) => previewUrl(`/blog/${doc.slug as string}`, locale)
	},
	trash: true,
	versions: { drafts: drafts(), maxPerDoc: 25 },
	access: {
		read: canReadContent,
		create: isAdmin,
		update: isAdmin,
		delete: isAdmin
	},
	defaultSort: '-date',
	hooks: {
		beforeChange: [
			({ data }) => {
				if (data.content?.root) data.readingTime = Math.max(1, Math.round(countWords(data.content.root) / WORDS_PER_MINUTE))
				return data
			},
			requireEnglishTitle,
			redirectOldSlug
		],
		afterChange: [revalidateCollectionAfterChange],
		afterDelete: [revalidateCollectionAfterDelete]
	},
	fields: [
		slug,
		day('date', { required: true, defaultValue: () => new Date().toISOString(), admin: { position: 'sidebar' } }),
		day('updatedOn', { admin: { position: 'sidebar', description: 'Set it when the text really changed. Shown next to the date.' } }),
		{ name: 'author', type: 'text', defaultValue: 'Jan Komínek', admin: { position: 'sidebar' } },
		{
			name: 'readingTime',
			type: 'number',
			localized: true,
			admin: { position: 'sidebar', readOnly: true, description: 'Minutes, counted from the text of this language on every save.' }
		},
		text('title', { required: true }),
		textarea('description'),
		{ name: 'tags', type: 'text', hasMany: true, localized: true },
		{ name: 'thumbnail', type: 'upload', relationTo: 'media' },
		{
			name: 'relatedProject',
			type: 'relationship',
			relationTo: 'projects',
			admin: { description: 'Case study linked at the end of the post. The case study links back.' }
		},
		...richTextWithHtml('content'),
		{
			name: 'legacyMarkdown',
			type: 'textarea',
			admin: { hidden: true }
		}
	]
}

import type { CollectionConfig } from 'payload'
import { canReadContent, isAdmin } from '../access'
import { day, drafts, inForm, PUBLISH_NOTE, rarely, slug, text, textarea, unused, withHint } from '../fields'
import { czech, czechEndpoint } from '../hooks/content/translations'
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
		defaultColumns: ['title', 'czech', 'date', '_status'],
		description: `Blog posts. The words around them are in Blog: shared texts. ${PUBLISH_NOTE}`,
		preview: (doc, { locale }) => previewUrl(`/blog/${doc.slug as string}`, locale)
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
	defaultSort: '-date',
	endpoints: [czechEndpoint],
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
		text('title', { required: true, hint: 'In the list, above the post and on a shared link. Up to about 70 characters.' }),
		inForm(slug),
		day('date', {
			required: true,
			defaultValue: () => new Date().toISOString(),
			admin: { description: 'Beside the title. The newest post is the first in the list.' }
		}),
		{
			name: 'thumbnail',
			type: 'upload',
			relationTo: 'media',
			label: 'Cover',
			admin: {
				description: 'In the list of posts and on a shared link. The post itself does not show it. A wide picture, because the edges are cut off.'
			}
		},
		textarea('description', {
			label: 'Short description',
			hint: 'In the list under the title, and in search results when SEO below is empty. One or two sentences, up to about 180 characters.'
		}),
		...withHint(richTextWithHtml('content', { label: 'Text' }), 'The first paragraph shows larger. Headings of the second level make the contents.'),
		text('tags', { hasMany: true, hint: 'Small labels in the list and above the post. One or two words each. Press Enter after each.' }),
		{
			name: 'relatedProject',
			type: 'relationship',
			relationTo: 'projects',
			label: 'Case study',
			admin: { description: 'Linked at the end of the post. The case study links back.' }
		},
		czech,
		day('updatedOn', { label: 'Changed on', admin: { position: 'sidebar', description: 'Set it when the text really changed. Shown next to the date.' } }),
		{
			name: 'readingTime',
			type: 'number',
			localized: true,
			label: 'Reading time',
			admin: { position: 'sidebar', readOnly: true, description: 'Minutes, counted from the text of this language on every save.' }
		},
		rarely('Author', [text('author', { localized: false, defaultValue: 'Jan Komínek', hint: 'Only for search engines.' })]),
		unused({ name: 'legacyMarkdown', type: 'textarea' })
	]
}

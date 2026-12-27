import { text, textarea } from '../fields'
import { defineGlobal } from './define'

export const Blog = defineGlobal({
	slug: 'blog',
	label: 'Blog page',
	group: 'Pages',
	previewPath: '/blog',
	fields: [
		{
			type: 'tabs',
			tabs: [
				{
					label: 'Index',
					fields: [
						text('label', { required: true }),
						text('heading', { required: true }),
						textarea('lead'),
						text('readLabel', { admin: { description: 'Link label on each post card.' } }),
						{ type: 'row', fields: [text('draftingLabel'), textarea('nextUpText')] },
						text('minutesShort', { admin: { hidden: true } }),
						text('untranslatedNote', {
							admin: {
								description:
									'Shown at a post that has no text in this language yet, in the list and above the post. One short sentence. Empty shows nothing.'
							}
						})
					]
				},
				{
					label: 'Post',
					fields: [
						text('backLabel', { admin: { description: 'Link above the post title that returns to the blog list, e.g. All posts.' } }),
						text('tocLabel', { admin: { description: 'Heading of the contents box beside a post, e.g. On this page.' } }),
						text('minutesLong', { required: true, admin: { description: 'After the reading time on a post, e.g. min read' } }),
						text('shareLabel', { required: true }),
						textarea('shareText', { required: true }),
						text('shareOnXLabel', { required: true }),
						text('shareOnLinkedInLabel'),
						text('rssLabel'),
						text('updatedLabel', { admin: { description: 'Before the date a post was updated, next to its date. One word, e.g. updated.' } }),
						{
							type: 'row',
							fields: [
								text('copyLinkLabel', {
									admin: { description: 'Button that copies the address of the post. Two or three words. Empty hides the button.' }
								}),
								text('copiedLinkLabel', { admin: { description: 'Button text for a moment after copying the address, e.g. Link copied.' } })
							]
						},
						{
							type: 'row',
							fields: [
								text('nextPostLabel', { admin: { description: 'Above the link to another post.' } }),
								text('relatedProjectLabel', { admin: { description: 'Above the link to the case study.' } })
							]
						},
						{
							type: 'row',
							fields: [
								text('copyLabel', { admin: { description: 'Button in the header of each code block, e.g. copy.' } }),
								text('copiedLabel', { admin: { description: 'Button text for a moment after copying, e.g. copied.' } })
							]
						}
					]
				},
				{
					label: 'RSS feed',
					fields: [text('feedTitle', { required: true }), textarea('feedDescription', { required: true })]
				}
			]
		}
	]
})

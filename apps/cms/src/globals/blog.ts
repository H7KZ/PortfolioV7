import { rarely, text, textarea, unused } from '../fields'
import { defineGlobal } from './define'

export const Blog = defineGlobal({
	slug: 'blog',
	label: 'Blog: shared texts',
	group: 'Pages',
	previewPath: '/blog',
	description: 'The page with the list of posts and the words around every post. The posts themselves are in Posts.',
	fields: [
		{
			type: 'tabs',
			tabs: [
				{
					label: 'List of posts',
					fields: [
						textarea('heading', {
							label: 'Heading',
							required: true,
							hint: 'Largest text of the page. One or two words. A full stop at the end gets the accent color.'
						}),
						textarea('lead', { label: 'Text under the heading', hint: 'What you write about. One sentence, up to about 100 characters.' }),
						text('label', { label: 'Small line above the heading', required: true, hint: 'One word, up to about 10 characters.' }),
						text('readLabel', {
							label: 'Text at the bottom of each post',
							hint: 'Up to about 15 characters. The site adds the arrow. Empty hides it.'
						}),
						text('untranslatedNote', {
							label: 'Note on a post without this language',
							hint: 'In the list and above the post. One short sentence, up to about 40 characters. Empty hides it.'
						}),
						rarely('Line about the next post', [
							{
								type: 'row',
								fields: [
									text('draftingLabel', { label: 'Mark', hint: 'Under the list, with a dot. One word, e.g. Drafting.' }),
									textarea('nextUpText', {
										label: 'Text',
										hint: 'Beside the mark: what comes next. One sentence. Leave both empty to hide the line.'
									})
								]
							}
						]),
						unused(text('minutesShort'))
					]
				},
				{
					label: 'Every post',
					fields: [
						{
							type: 'row',
							fields: [
								text('backLabel', { label: 'Link back', hint: 'Above the title, leads to the list. Up to about 20 characters.' }),
								text('minutesLong', {
									label: 'Words after the reading time',
									required: true,
									hint: 'After the number, e.g. min read. Up to about 10 characters.'
								}),
								text('updatedLabel', {
									label: 'Word before the date of a change',
									hint: 'Beside the date of the post. One word, e.g. updated.'
								})
							]
						},
						text('tocLabel', {
							label: 'Heading of the contents',
							hint: 'Beside the text on a computer, after the first paragraph on a phone. Up to about 15 characters. Empty hides the contents.'
						}),
						text('shareLabel', { label: 'Heading of the share box', required: true, hint: 'Under the text. Up to about 20 characters.' }),
						textarea('shareText', { label: 'Text in the share box', required: true, hint: 'One sentence, up to about 40 characters.' }),
						{
							type: 'row',
							fields: [
								text('shareOnLinkedInLabel', { label: 'LinkedIn button', hint: 'Up to about 20 characters. Empty hides it.' }),
								text('shareOnXLabel', { label: 'X button', required: true, hint: 'Up to about 20 characters.' }),
								text('rssLabel', { label: 'RSS button', hint: 'In the share box, opens the feed. One word.' })
							]
						},
						{
							type: 'row',
							fields: [
								text('copyLinkLabel', {
									label: 'Button that copies the address',
									hint: 'In the share box. Up to about 20 characters. Empty hides it.'
								}),
								text('copiedLinkLabel', { label: 'The same button after a click', hint: 'For a moment. Up to about 20 characters.' })
							]
						},
						{
							type: 'row',
							fields: [
								text('relatedProjectLabel', {
									label: 'Line above the case study',
									hint: 'At the end of a post with a case study. Up to about 20 characters. Empty hides the case study.'
								}),
								text('nextPostLabel', {
									label: 'Line above another post',
									hint: 'At the end of a post. Up to about 15 characters. Empty hides the post.'
								})
							]
						},
						{
							type: 'row',
							fields: [
								text('copyLabel', { label: 'Button that copies code', hint: 'Above each piece of code. One word. Empty hides it.' }),
								text('copiedLabel', { label: 'The same button after a click', hint: 'For a moment. One word.' })
							]
						}
					]
				},
				{
					label: 'RSS feed',
					description: 'What people see who read the blog in an RSS reader.',
					fields: [
						text('feedTitle', { label: 'Name of the feed', required: true, hint: 'In the list of a reader. A few words.' }),
						textarea('feedDescription', { label: 'Description', required: true, hint: 'One sentence, up to about 105 characters.' })
					]
				}
			]
		}
	]
})

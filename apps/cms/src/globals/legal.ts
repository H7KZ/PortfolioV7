import type { Field } from 'payload'
import { day, rarely, text, withHint } from '../fields'
import { richTextWithHtml } from '../rich-text/fields'
import { defineGlobal } from './define'

/** A new set for each page, because Payload changes the fields it is given. */
const head = (): Field[] => [
	text('title', {
		label: 'Title',
		required: true,
		hint: 'Largest text of the page. Up to about 25 characters. A full stop at the end gets the accent color.'
	}),
	day('effectiveDate', {
		label: 'Valid from',
		admin: { description: 'The day this version starts to apply, shown under the title. Only you change it. Empty hides the date.' }
	}),
	...withHint(
		richTextWithHtml('content', { required: true, label: 'Text' }),
		'The whole page. Headings of the second level make the contents. A section with nothing but a bullet list becomes the summary box at the top.'
	),
	rarely('Small texts around it', [
		text('label', { label: 'Small line above the title', required: true, hint: 'One or two words, e.g. Legal.' }),
		text('updatedLabel', { label: 'Word before the date', required: true, hint: 'One word, e.g. Updated.' }),
		text('bindingNote', { label: 'Note beside the date', hint: 'Which language counts. One or two sentences, up to about 75 characters. Empty hides it.' }),
		text('tocLabel', {
			label: 'Heading of the contents',
			hint: 'Beside the text on a computer, above it on a phone. Up to about 15 characters. Empty hides the contents.'
		})
	])
]

export const Privacy = defineGlobal({
	slug: 'privacy',
	label: 'Privacy policy',
	group: 'Pages',
	previewPath: '/privacy',
	fields: [
		...head(),
		rarely('Box that switches the visitor statistics off', [
			text('optOutTitle', { label: 'Heading', required: true, hint: 'Small gray heading of the box under the text. A few words.' }),
			text('optOutActive', { label: 'Text while the visitor is counted', required: true, hint: 'One sentence.' }),
			text('optOutInactive', { label: 'Text after switching it off', required: true, hint: 'One sentence, in the same place.' }),
			{
				type: 'row',
				fields: [
					text('optOutButton', { label: 'Button that switches it off', required: true, hint: 'Two or three words.' }),
					text('optInButton', { label: 'Button that switches it on', required: true, hint: 'Two or three words, in the same place.' })
				]
			}
		])
	]
})

export const Terms = defineGlobal({
	slug: 'terms',
	label: 'Terms of use',
	group: 'Pages',
	previewPath: '/terms',
	fields: head()
})

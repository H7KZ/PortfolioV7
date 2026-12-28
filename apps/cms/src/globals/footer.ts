import { group, href, link, LINK_HINT, list, text, textarea, unused } from '../fields'
import { defineGlobal } from './define'

export const Footer = defineGlobal({
	slug: 'footer',
	label: 'Footer',
	group: 'Every page',
	previewPath: '/',
	description: 'The large contact block at the end of pages and the line with small links under it.',
	fields: [
		group(
			'cta',
			[
				textarea('title', {
					label: 'Title',
					hint: 'Large text. Two lines, up to about 35 characters together. A line break shows on the page. Empty hides the whole block.'
				}),
				text('titleAccent', {
					label: 'Words of the title in the accent color',
					hint: 'Copy the last words of the title exactly, with the full stop. Anything else has no effect.'
				}),
				textarea('body', {
					label: 'Text under the title',
					hint: 'Two or three short sentences, up to about 115 characters. Your hours are written here too.'
				}),
				link('primaryCta', 'First button', 'Green button. Two or three words, up to about 15 characters.', false),
				text('secondaryCtaLabel', {
					label: 'Text of the second button',
					hint: 'Opens the Cal.com event from Site settings. Up to about 30 characters. Empty hides the button.'
				}),
				list(
					'terminalRows',
					'Contact lines',
					'line',
					[
						{
							type: 'row',
							fields: [
								text('key', { label: 'What it is', required: true, hint: 'Gray word at the start of the line, e.g. email. One short word.' }),
								text('value', { label: 'Text', required: true, hint: 'The address as people read it. Up to about 25 characters.' }),
								href('href', { hint: `A line without a link does not show. ${LINK_HINT}` }),
								unused({ name: 'live', type: 'checkbox' })
							]
						}
					],
					{ hint: 'Beside the title on a computer, under the buttons on a phone.' }
				),
				unused({ name: 'terminalPrompt', type: 'text' })
			],
			{ label: 'Contact block', admin: { description: 'At the end of every page except Contact, errors and the legal pages.' } }
		),
		list(
			'links',
			'Small links',
			'link',
			[
				{
					type: 'row',
					fields: [
						text('label', {
							label: 'Text',
							required: true,
							hint: 'One to three words, up to about 20 characters. The site adds the arrow to links to other sites.'
						}),
						href('href', { required: true }),
						unused({ name: 'external', type: 'checkbox' }),
						unused({ name: 'arrow', type: 'checkbox', defaultValue: true })
					]
				}
			],
			{ hint: 'On the last line of every page.' }
		),
		text('copyright', {
			label: 'Line beside the small links',
			hint: 'e.g. © 2026 Jan Komínek · Prague, CZ. Up to about 35 characters.'
		}),
		unused(text('label')),
		unused(textarea('headingBefore', { required: true })),
		unused(text('ctaLabel', { required: true })),
		unused({ name: 'ctaHref', type: 'text', required: true, defaultValue: '/contact' }),
		unused(text('headingAfter')),
		unused(text('privacyLabel', { required: true })),
		unused(text('termsLabel', { required: true }))
	]
})

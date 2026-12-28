import { href, list, text } from '../fields'
import { defineGlobal } from './define'

export const Errors = defineGlobal({
	slug: 'errors',
	label: 'Error pages',
	group: 'Pages',
	description: 'What a visitor sees when an address does not exist or something breaks. Every save is public at once.',
	fields: [
		list(
			'messages',
			'Texts for single errors',
			'text',
			[
				{
					type: 'row',
					fields: [
						{ name: 'status', type: 'number', label: 'Number of the error', required: true, admin: { description: 'e.g. 404' } },
						text('title', { label: 'Heading', required: true, hint: 'Large text. Up to about 25 characters.' }),
						text('message', { label: 'Text', required: true, hint: 'Under the heading: what happened and what to do. Up to about 110 characters.' })
					]
				}
			],
			{ hint: '404 is an address that does not exist.' }
		),
		list(
			'suggestions',
			'Links on the 404 page',
			'link',
			[
				{
					type: 'row',
					fields: [
						text('icon', {
							label: 'Two characters in the box',
							localized: false,
							required: true,
							maxLength: 3,
							hint: 'e.g. cv, @ or ~/'
						}),
						text('label', { label: 'Text', required: true, hint: 'One to three words, up to about 20 characters.' }),
						text('sub', { label: 'Small text under it', hint: 'A few words. Leave empty to hide it.' }),
						href('href', { required: true })
					]
				}
			],
			{ hint: 'Where a lost visitor can go.' }
		),
		text('fallbackTitle', { label: 'Heading for all other errors', hint: 'When the number is not in the list above. Up to about 20 characters.' }),
		text('fallbackMessage', {
			label: 'Text for all other errors',
			required: true,
			hint: 'Under that heading. One or two sentences, up to about 70 characters.'
		}),
		{
			type: 'row',
			fields: [
				text('offlineTitle', { label: 'Heading without a connection', hint: 'When the visitor is offline. Up to about 15 characters.' }),
				text('offlineMessage', { label: 'Text without a connection', hint: 'Under that heading. One or two sentences, up to about 75 characters.' })
			]
		},
		{
			type: 'row',
			fields: [
				text('retryLabel', { label: 'Button that tries again', hint: 'When the visitor is offline. Two words. Empty hides the button.' }),
				text('backLabel', {
					label: 'Button to the home page',
					required: true,
					hint: 'On error pages other than 404. Two or three words, up to about 15 characters.'
				})
			]
		},
		text('codeLabel', { label: 'Small line at the end', hint: '{status} becomes the number of the error, e.g. HTTP {status}. Empty hides it.' })
	]
})

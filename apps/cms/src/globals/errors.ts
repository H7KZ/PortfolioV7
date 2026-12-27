import { text } from '../fields'
import { defineGlobal } from './define'

export const Errors = defineGlobal({
	slug: 'errors',
	label: 'Error pages',
	group: 'Pages',
	fields: [
		text('backLabel', { required: true }),
		text('codeLabel', { admin: { description: 'Small status line, {status} becomes the HTTP status code.' } }),
		text('fallbackTitle', {
			admin: { description: 'Heading of an error page whose status is not in the list below. A few words.' }
		}),
		text('fallbackMessage', { required: true, admin: { description: 'One or two sentences under that heading.' } }),
		{
			type: 'row',
			fields: [
				text('offlineTitle', { admin: { description: 'Heading shown when a page cannot load because the visitor has no connection. A few words.' } }),
				text('offlineMessage', { admin: { description: 'One or two sentences under that heading.' } })
			]
		},
		text('retryLabel', { admin: { description: 'Button that loads the page again after an error. Two words. Empty hides the button.' } }),
		{
			name: 'messages',
			type: 'array',
			fields: [
				{
					type: 'row',
					fields: [{ name: 'status', type: 'number', required: true }, text('title', { required: true }), text('message', { required: true })]
				}
			]
		},
		{
			name: 'suggestions',
			type: 'array',
			admin: { description: 'Links on the 404 page.' },
			fields: [
				{
					type: 'row',
					fields: [
						{
							name: 'icon',
							type: 'text',
							label: 'Two characters in the box',
							required: true,
							maxLength: 3,
							admin: { description: 'e.g. cv, @ or ~/' }
						},
						text('label', { required: true }),
						text('sub'),
						{ name: 'href', type: 'text', required: true }
					]
				}
			]
		}
	]
})

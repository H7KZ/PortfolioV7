import { text, textarea, unused } from '../fields'
import { defineGlobal } from './define'

export const Contact = defineGlobal({
	slug: 'contact',
	label: 'Contact page',
	group: 'Pages',
	previewPath: '/contact',
	description: 'Everything on the page except the form itself. The form is in Contact page: form.',
	fields: [
		textarea('heading', {
			label: 'Heading',
			required: true,
			hint: 'Largest text of the page. Two lines, up to about 25 characters together. On a computer a line break shows. A full stop at the end gets the accent color.'
		}),
		textarea('intro', {
			label: 'Text under the heading',
			required: true,
			hint: 'Two or three sentences, up to about 170 characters. Your hours are written here too.'
		}),
		{
			type: 'row',
			fields: [
				text('briefTitle', { label: 'Heading of the form', required: true, hint: 'Up to about 30 characters.' }),
				text('briefStep', { label: 'Small text beside it', hint: 'What to expect, e.g. 3 required fields. Up to about 20 characters.' }),
				text('briefSentLabel', { label: 'The same place after sending', hint: 'One word, e.g. sent.' })
			]
		},
		{
			type: 'row',
			fields: [
				text('emailLabel', { label: 'E-mail row', required: true, hint: 'Beside the form, below it on a phone. Up to about 15 characters.' }),
				text('emailSub', {
					label: 'Small text in the e-mail row',
					hint: 'When empty, the address from Site settings shows. Up to about 25 characters.'
				})
			]
		},
		{
			type: 'row',
			fields: [
				text('linkedinLabel', { label: 'LinkedIn row', required: true, hint: 'Under the e-mail. Up to about 15 characters.' }),
				text('linkedinSub', { label: 'Small text in the LinkedIn row', hint: 'e.g. /in/jan-kominek. Up to about 25 characters. Empty hides it.' })
			]
		},
		{
			type: 'row',
			fields: [
				text('bookCallLabel', {
					label: 'Row for booking a call',
					required: true,
					hint: 'Under LinkedIn, and the button after a message is sent. Up to about 25 characters.'
				}),
				text('bookCallSub', { label: 'Small text in that row', hint: 'Up to about 20 characters. Empty hides it.' })
			]
		},
		unused(text('label', { required: true })),
		unused(text('includeLabel')),
		unused(textarea('includeText')),
		unused(text('skipFormLabel')),
		unused(textarea('skipFormText')),
		unused(text('skipFormCta'))
	]
})

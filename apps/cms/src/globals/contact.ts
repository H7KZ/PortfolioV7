import { text, textarea } from '../fields'
import { defineGlobal } from './define'

export const Contact = defineGlobal({
	slug: 'contact',
	label: 'Contact page',
	group: 'Pages',
	previewPath: '/contact',
	fields: [
		text('label', { required: true }),
		text('heading', { required: true }),
		textarea('intro', { required: true }),
		{
			type: 'row',
			fields: [text('emailLabel', { required: true }), text('emailSub'), text('linkedinLabel', { required: true }), text('linkedinSub')]
		},
		{ type: 'row', fields: [text('bookCallLabel', { required: true }), text('bookCallSub')] },
		text('includeLabel', { admin: { hidden: true } }),
		textarea('includeText', { admin: { hidden: true } }),
		{
			type: 'row',
			fields: [
				text('briefTitle', { required: true }),
				text('briefStep'),
				text('briefSentLabel', { admin: { description: 'Replaces the step label after the brief is sent.' } })
			]
		},
		text('skipFormLabel', { admin: { hidden: true } }),
		textarea('skipFormText', { admin: { hidden: true } }),
		text('skipFormCta', { admin: { hidden: true } })
	]
})

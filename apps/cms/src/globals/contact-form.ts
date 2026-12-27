import type { ArrayField, Field } from 'payload'
import { OPTION_KEY_MAX } from '@portfolio/content/limits'
import { group, text, textarea } from '../fields'
import { defineGlobal } from './define'

function input(name: string, label: string): Field {
	return group(name, [{ type: 'row', fields: [text('label', { required: true }), text('placeholder')] }], { label })
}

function options(required = true): ArrayField {
	return {
		name: 'options',
		type: 'array',
		admin: { description: 'The key is stored with each submission and must stay stable; the label is what visitors see.' },
		fields: [
			{
				type: 'row',
				fields: [{ name: 'key', type: 'text', required, maxLength: required ? OPTION_KEY_MAX : undefined }, text('label', { required })]
			}
		]
	}
}

/**
 * Groups of the longer form that the site no longer offers. The columns stay, because old submissions were made from them. Nothing in a hidden
 * group is required: an empty one would stop every save with an error nobody can see.
 */
function hiddenChoice(name: string, extra: 'emptyOption' | 'placeholder'): Field {
	return group(name, [text('label'), text(extra), options(false)], { admin: { hidden: true } })
}

export const ContactForm = defineGlobal({
	slug: 'contact-form',
	label: 'Contact form',
	group: 'Settings',
	fields: [
		{
			type: 'tabs',
			tabs: [
				{
					label: 'Main fields',
					fields: [
						input('fullName', 'Full name'),
						input('email', 'Email'),
						group(
							'message',
							[
								{ type: 'row', fields: [text('label', { required: true }), text('placeholder')] },
								text('placeholderShort', { admin: { description: 'Placeholder on tablets and phones.' } }),
								textarea('hint', { admin: { description: 'Help under the message field: what is worth including.' } })
							],
							{ label: 'Message' }
						),
						text('topicLine', {
							admin: { description: 'Line above the message when the visitor came from a service card. {topic} becomes the chosen option.' }
						}),
						group(
							'budget',
							[
								{
									type: 'row',
									fields: [
										text('label', { required: true }),
										text('hint', { admin: { description: 'Small text after the label, e.g. optional.' } })
									]
								},
								{
									...options(),
									admin: { description: 'Preset ranges shown as chips. The key is stored with each submission and must stay stable.' }
								},
								{ name: 'currency', type: 'text', defaultValue: '€', admin: { hidden: true } },
								{ name: 'min', type: 'number', defaultValue: 1000, admin: { hidden: true } },
								{ name: 'max', type: 'number', defaultValue: 25000, admin: { hidden: true } },
								{ name: 'step', type: 'number', defaultValue: 250, admin: { hidden: true } },
								{ name: 'default', type: 'number', defaultValue: 2500, admin: { hidden: true } }
							],
							{ label: 'Budget' }
						),
						{
							type: 'row',
							fields: [
								text('advancedLabel', { required: true, admin: { description: 'Title of the collapsible section below.' } }),
								text('advancedHint')
							]
						},
						text('privacyNote', { admin: { description: 'Small line next to the send button.' } })
					]
				},
				{
					label: 'More information',
					fields: [
						input('company', 'Company'),
						group(
							'projectType',
							[{ type: 'row', fields: [text('label', { required: true }), text('emptyOption', { required: true })] }, options()],
							{
								label: 'Services a visitor can come from',
								admin: {
									description:
										'A service card opens the form with one of these chosen. The card names it by its key (Services, field Topic), so keep the keys stable.'
								}
							}
						),
						hiddenChoice('features', 'placeholder'),
						hiddenChoice('technologies', 'placeholder'),
						hiddenChoice('assets', 'placeholder'),
						hiddenChoice('audiences', 'placeholder'),
						hiddenChoice('hosting', 'emptyOption'),
						hiddenChoice('support', 'emptyOption'),
						hiddenChoice('legals', 'placeholder'),
						group('deadline', [text('label', { required: true })], { label: 'Deadline' }),
						hiddenChoice('priority', 'emptyOption')
					]
				},
				{
					label: 'Messages',
					fields: [
						{ type: 'row', fields: [text('sendLabel', { required: true }), text('sendingLabel', { required: true })] },
						text('successMessage', { admin: { hidden: true } }),
						group(
							'success',
							[
								{
									type: 'row',
									fields: [
										text('title', { admin: { description: '{name} becomes the first name.' } }),
										text('titleNoName', { admin: { description: 'Used when the name has no first word.' } })
									]
								},
								textarea('body'),
								text('sendAnotherLabel')
							],
							{ label: 'Sent' }
						),
						text('errorMessage', { required: true }),
						{
							type: 'row',
							fields: [
								text('errorRateLimited', { admin: { description: 'Too many messages in a short time.' } }),
								text('errorForbidden', { admin: { description: 'The server refused the request.' } })
							]
						},
						group(
							'validation',
							[
								{
									type: 'row',
									fields: [
										text('summaryOne', { admin: { description: '{fields} becomes the field name.' } }),
										text('summaryMany', { admin: { description: '{count} and {fields} become the number and the field names.' } })
									]
								},
								text('required', { required: true }),
								text('invalidEmail', { required: true }),
								text('tooShort', { admin: { description: 'Message shorter than 20 characters.' } }),
								text('tooLong', { required: true }),
								text('invalidOption', { required: true }),
								text('invalidDate', { required: true }),
								text('budgetRange', { admin: { hidden: true } })
							],
							{ label: 'Validation messages' }
						)
					]
				}
			]
		}
	]
})

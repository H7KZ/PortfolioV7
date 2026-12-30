import type { ArrayField, Field } from 'payload'
import { OPTION_KEY_MAX } from '@portfolio/content/limits'
import { group, list, outOfForm, text, textarea, unused } from '../fields'
import { needed } from '../hooks/content/checks'
import { defineGlobal } from './define'

const EXAMPLE = 'Gray example inside the empty field. Up to about 15 characters.'
const ERROR = 'Under the field, in red. Up to about 60 characters.'

function input(name: string, label: string, example = true): Field {
	const fields = [
		text('label', { label: 'Text above the field', required: true, hint: 'Up to about 20 characters. End it with * when the field is required.' })
	]
	if (example) fields.push(text('placeholder', { label: 'Example', hint: EXAMPLE }))
	return group(name, [{ type: 'row', fields }], { label })
}

function options(hint: string, required = true): ArrayField {
	return list(
		'options',
		'Choices',
		'choice',
		[
			{
				type: 'row',
				fields: [
					text('label', { label: 'Text', required, hint: 'What the visitor sees. Up to about 25 characters.' }),
					text('key', {
						label: 'Internal name',
						localized: false,
						required,
						maxLength: required ? OPTION_KEY_MAX : undefined,
						hint: 'Stored with each message. Never change it once it is used.'
					})
				]
			}
		],
		{ hint }
	)
}

/**
 * Groups of the longer form that the site no longer offers. The columns stay, because old submissions were made from them. Nothing in a hidden
 * group is required: an empty one would stop every save with an error nobody can see.
 */
function hiddenChoice(name: string, extra: 'emptyOption' | 'placeholder'): Field {
	return group(name, [text('label'), text(extra), options('', false)], { admin: { hidden: true } })
}

export const ContactForm = defineGlobal({
	slug: 'contact-form',
	label: 'Contact page: form',
	group: 'Pages',
	description: 'The form on the page /contact.',
	fields: [
		{
			type: 'tabs',
			tabs: [
				{
					label: 'Fields',
					fields: [
						input('fullName', 'Name'),
						input('email', 'E-mail'),
						group(
							'message',
							[
								text('label', {
									label: 'Text above the field',
									required: true,
									hint: 'Up to about 20 characters. End it with *, because the field is required.'
								}),
								textarea('hint', { label: 'Help', hint: 'With the field: what is worth writing. Up to about 130 characters.' }),
								unused(text('placeholder')),
								unused(text('placeholderShort'))
							],
							{ label: 'Message' }
						),
						group(
							'budget',
							[
								{
									type: 'row',
									fields: [
										text('label', { label: 'Text above the choices', required: true, hint: 'Up to about 25 characters.' }),
										text('hint', { label: 'Small text beside it', hint: 'One word, e.g. optional.' })
									]
								},
								options('Ranges the visitor can pick. Without any the whole question is hidden.'),
								unused({ name: 'currency', type: 'text', defaultValue: '€' }),
								unused({ name: 'min', type: 'number', defaultValue: 1000 }),
								unused({ name: 'max', type: 'number', defaultValue: 25000 }),
								unused({ name: 'step', type: 'number', defaultValue: 250 }),
								unused({ name: 'default', type: 'number', defaultValue: 2500 })
							],
							{ label: 'Budget' }
						),
						{
							type: 'row',
							fields: [
								text('advancedLabel', {
									label: 'Line that opens the rest of the form',
									required: true,
									hint: 'Company and deadline are behind it. Up to about 30 characters.'
								}),
								text('advancedHint', { label: 'Small text beside it', hint: 'Only on a computer. What is inside. Up to about 20 characters.' })
							]
						},
						input('company', 'Company'),
						input('deadline', 'Deadline', false),
						{
							type: 'row',
							fields: [
								text('sendLabel', { label: 'Button that sends the form', required: true, hint: 'Two words, up to about 15 characters.' }),
								text('sendingLabel', { label: 'The same button while it sends', required: true, hint: 'One word, up to about 10 characters.' })
							]
						},
						text('privacyNote', { label: 'Small line beside the button', hint: 'What happens with the message. Up to about 60 characters.' })
					]
				},
				{
					label: 'From a service card',
					description: 'The button on a service card opens the form and says which service it was.',
					fields: [
						text('topicLine', {
							label: 'Line above the message',
							hint: '{topic} becomes the name of the service, e.g. About: {topic}. Empty hides the line.'
						}),
						group(
							'projectType',
							[
								// Names the choice in the message that is stored.
								outOfForm(text('label', { required: true })),
								unused(text('emptyOption', { required: true })),
								options('A card in Services names one of these by its internal name, in the field Service in the contact form.')
							],
							{ label: 'Services' }
						),
						hiddenChoice('features', 'placeholder'),
						hiddenChoice('technologies', 'placeholder'),
						hiddenChoice('assets', 'placeholder'),
						hiddenChoice('audiences', 'placeholder'),
						hiddenChoice('hosting', 'emptyOption'),
						hiddenChoice('support', 'emptyOption'),
						hiddenChoice('legals', 'placeholder'),
						hiddenChoice('priority', 'emptyOption')
					]
				},
				{
					label: 'After sending',
					description: 'Replaces the form once the message is stored.',
					fields: [
						group(
							'success',
							[
								{
									type: 'row',
									fields: [
										text('title', {
											label: 'Heading',
											validate: needed('Write the heading. Without it the thanks start with an empty line.'),
											hint: 'Up to about 30 characters. {name} becomes the first name of the visitor. Cannot be empty.'
										}),
										text('titleNoName', {
											label: 'Heading without a name',
											validate: needed('Write the heading. Without it the thanks start with an empty line.'),
											hint: 'When the page does not know the name. Up to about 30 characters. Cannot be empty.'
										})
									]
								},
								textarea('body', { label: 'Text', hint: 'What happens next. One or two sentences, up to about 115 characters.' }),
								text('sendAnotherLabel', { label: 'Link back to an empty form', hint: 'Up to about 20 characters. Empty hides it.' })
							],
							{ label: false }
						),
						unused(text('successMessage'))
					]
				},
				{
					label: 'Errors',
					fields: [
						textarea('errorMessage', {
							label: 'The message was not sent',
							required: true,
							hint: 'Above the form. What to do now, with your e-mail address. Up to about 105 characters.'
						}),
						textarea('errorRateLimited', {
							label: 'Too many messages in a short time',
							hint: 'In the same place. Up to about 105 characters. When empty, the text above shows.'
						}),
						textarea('errorForbidden', {
							label: 'The server refused the message',
							hint: 'In the same place. Up to about 110 characters. When empty, the first text shows.'
						}),
						group(
							'validation',
							[
								text('summaryOne', {
									label: 'One field is wrong',
									validate: needed('Write the sentence. Without it the visitor sees only an exclamation mark.'),
									hint: 'Above the form. {fields} becomes a link to the field. Up to about 60 characters. Cannot be empty.'
								}),
								text('summaryMany', {
									label: 'More fields are wrong',
									validate: needed('Write the sentence. Without it the visitor sees only an exclamation mark.'),
									hint: 'In the same place. {count} becomes their number, {fields} the links. Up to about 60 characters. Cannot be empty.'
								}),
								text('required', { label: 'Empty field', required: true, hint: ERROR }),
								text('invalidEmail', { label: 'Wrong e-mail address', required: true, hint: ERROR }),
								text('tooShort', { label: 'Message under 20 characters', hint: ERROR }),
								text('tooLong', { label: 'Too long text', required: true, hint: `${ERROR} {max} becomes the limit.` }),
								text('invalidOption', { label: 'Wrong choice', required: true, hint: ERROR }),
								text('invalidDate', { label: 'Wrong date', required: true, hint: ERROR }),
								unused(text('budgetRange'))
							],
							{ label: 'A field is filled in wrong' }
						)
					]
				}
			]
		}
	]
})

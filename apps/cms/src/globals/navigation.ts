import { group, href, link, list, rarely, text, unused } from '../fields'
import { needed } from '../hooks/content/checks'
import { defineGlobal } from './define'

export const Navigation = defineGlobal({
	slug: 'navigation',
	label: 'Header and menu',
	group: 'Every page',
	previewPath: '/',
	fields: [
		list(
			'items',
			'Links in the header',
			'link',
			[
				{
					type: 'row',
					fields: [
						text('label', { label: 'Text', required: true, hint: 'One word, up to about 10 characters, because the header has one line.' }),
						href('href', { required: true }),
						{
							name: 'match',
							type: 'select',
							label: 'When it is marked as current',
							defaultValue: 'exact',
							options: [
								{ label: 'On this exact page', value: 'exact' },
								{ label: 'On this page and the pages below it', value: 'prefix' }
							]
						},
						{ name: 'visible', type: 'checkbox', defaultValue: true, label: 'Show it' }
					]
				}
			],
			{ hint: 'Beside the logo on a computer, in the menu on a phone.' }
		),
		link('hire', 'Contact button', 'In the header of every page, also on a phone. Up to about 10 characters.'),
		group(
			'mobileMenu',
			[
				list(
					'extraItems',
					'More links',
					'link',
					[
						{
							type: 'row',
							fields: [
								text('label', { label: 'Text', required: true, hint: 'One word, up to about 10 characters.' }),
								href('href', { required: true })
							]
						}
					],
					{ hint: 'Only in the menu on a phone, after the links from the header.' }
				),
				link('primaryCta', 'Button at the bottom', 'Green button in the menu. Two or three words, up to about 15 characters.', false),
				text('email', { label: 'E-mail address', localized: false, hint: 'Under the button. Only the address. Empty hides it.' })
			],
			{ label: 'Mobile menu' }
		),
		text('wordmark', {
			label: 'Text logo',
			localized: false,
			validate: needed('Write the text of the logo. Without it the header has an empty link.'),
			hint: 'Top left on every page, e.g. jankominek.com. Cannot be empty. Up to about 15 characters. The last dot gets the accent color.'
		}),
		rarely('Words for the switches and for screen readers', [
			{
				type: 'row',
				fields: [
					text('toggleLanguageLabel', {
						label: 'Language switch in the header',
						required: true,
						hint: 'Short names, English first, with a slash between them: EN / CS'
					}),
					text('languageLabel', { label: 'Name of the language switch', hint: 'Only read by screen readers. One word, e.g. Language.' })
				]
			},
			group(
				'languageNames',
				[
					{
						type: 'row',
						fields: [
							text('en', { label: 'English', hint: 'In the menu on a phone. In its own language: English' }),
							text('cs', { label: 'Czech', hint: 'In the menu on a phone. In its own language: Čeština' })
						]
					}
				],
				{ label: 'Full names of the languages' }
			),
			text('currentLabel', { label: 'Mark of the current page', hint: 'Beside the link of the open page in the menu on a phone. One or two words.' }),
			{
				type: 'row',
				fields: [
					text('toggleMenuLabel', { label: 'Button that opens the menu', required: true, hint: 'Only read by screen readers. Two words.' }),
					text('closeMenuLabel', { label: 'Button that closes the menu', hint: 'Only read by screen readers. Two words.' })
				]
			},
			{
				type: 'row',
				fields: [
					text('lightThemeLabel', { label: 'Theme button on the dark theme', hint: 'Only read by screen readers, e.g. Switch to the light theme.' }),
					text('darkThemeLabel', { label: 'Theme button on the light theme', hint: 'Only read by screen readers, e.g. Switch to the dark theme.' })
				]
			},
			text('navLabel', { label: 'Name of the menu', hint: 'Only read by screen readers. One or two words.' })
		]),
		unused({ name: 'monogram', type: 'text', defaultValue: 'J' }),
		unused(text('homeLabel', { required: true }))
	]
})

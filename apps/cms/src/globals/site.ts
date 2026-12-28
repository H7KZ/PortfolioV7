import { href, list, text, textarea } from '../fields'
import { calEventProblem, checked, webAddressProblem } from '../hooks/content/checks'
import { defineGlobal } from './define'

export const Site = defineGlobal({
	slug: 'site',
	label: 'Site settings',
	group: 'Every page',
	description: 'Your name and contacts, and what search engines and AI assistants read. Every save is public at once.',
	fields: [
		{
			type: 'tabs',
			tabs: [
				{
					label: 'Name and contacts',
					fields: [
						{
							name: 'email',
							type: 'email',
							label: 'E-mail address',
							required: true,
							admin: {
								description:
									'On the contact page, on error pages and in print. Also written in Footer (Contact lines), Header and menu (Mobile menu), Contact page (Small text in the e-mail row), Contact page: form (After sending, Errors), Privacy policy, Terms of use and both CV files.'
							}
						},
						href('linkedinUrl', {
							label: 'LinkedIn profile',
							required: true,
							validate: checked(webAddressProblem),
							hint: 'On the contact page. The whole address, https://... The Footer has its own link.'
						}),
						text('calLink', {
							label: 'Cal.com event',
							localized: false,
							required: true,
							validate: checked(calEventProblem),
							hint: 'Where every button for booking a call leads. Only the part after cal.com/, e.g. jankominek/30min'
						}),
						text('name', {
							label: 'Your name',
							localized: false,
							required: true,
							hint: 'At the end of page titles in the browser and in search results, e.g. Blog · Jan Komínek.'
						}),
						text('alternateName', { label: 'Your name without accents', localized: false, hint: 'Only for search engines.' }),
						href('siteUrl', {
							label: 'Address of this site',
							required: true,
							validate: checked(webAddressProblem),
							hint: 'Only for search engines, without a slash at the end: https://jankominek.com'
						}),
						text('skipToContent', {
							label: 'Link that skips the menu',
							required: true,
							hint: 'Shows only to people who use the keyboard, and screen readers read it. A few words.'
						}),
						text('newTabLabel', {
							label: 'Words after links to other sites',
							hint: 'Only read by screen readers, e.g. (opens in a new tab).'
						})
					]
				},
				{
					label: 'Default SEO',
					description: 'Used by pages that have no SEO texts of their own.',
					fields: [
						text('title', { label: 'Title', required: true, hint: 'In the browser tab, in search results and on a shared link. A few words.' }),
						textarea('description', {
							label: 'Description',
							required: true,
							hint: 'What the site is about. Search results show only the beginning, so the most important goes first. Your hours are written here too.'
						}),
						text('keywords', { label: 'Keywords', localized: false, hint: 'Not visible. Most search engines ignore them.' }),
						{
							name: 'image',
							type: 'upload',
							relationTo: 'media',
							label: 'Picture of a shared link',
							admin: { description: 'Shows when somebody shares a page that has no picture of its own.' }
						},
						text('imageAlt', { label: 'What is in that picture', hint: 'One short sentence, read by screen readers.' }),
						text('twitterHandle', {
							label: 'Name on X',
							localized: false,
							hint: 'Goes into the text when a visitor shares a post on X, e.g. @jankominek'
						})
					]
				},
				{
					label: 'Search engines',
					description: 'Facts about you as data. Visitors do not see them.',
					fields: [
						text('jobTitle', { label: 'Job title', required: true, hint: 'Two or three words, e.g. Fullstack Engineer.' }),
						textarea('personDescription', {
							label: 'Who you are',
							required: true,
							hint: 'A few sentences of facts. Your hours are written here too.'
						}),
						textarea('profileDescription', { label: 'What this site is', hint: 'One or two sentences.' }),
						{ name: 'portrait', type: 'upload', relationTo: 'media', label: 'Photo of you' },
						{
							type: 'row',
							fields: [
								text('locality', { label: 'City', hint: 'Written in this language: Prague, Praha.' }),
								text('country', { label: 'Country', localized: false, hint: 'Two letters, e.g. CZ.' })
							]
						},
						text('sameAs', {
							label: 'Your other profiles',
							localized: false,
							hasMany: true,
							hint: 'Whole addresses: LinkedIn, GitHub. Press Enter after each.'
						}),
						text('knowsAbout', {
							label: 'What you know',
							localized: false,
							hasMany: true,
							hint: 'One technology or topic each. Press Enter after each.'
						}),
						text('occupationSkills', { label: 'Skills', localized: false, hint: 'The most important ones on one line, with commas between them.' }),
						list('alumniOf', 'Schools', 'school', [
							{
								type: 'row',
								fields: [
									text('name', { label: 'Name of the school', localized: false, required: true, hint: 'The full name.' }),
									text('alternateName', { label: 'Short name', localized: false, hint: 'e.g. VŠE' })
								]
							}
						]),
						text('offerCatalogName', { label: 'Name of your offer', hint: 'e.g. Freelance Engineering Services.' }),
						list('services', 'Services', 'service', [
							text('name', { label: 'Service', required: true, hint: 'One line. The cards that visitors see are in Services.' })
						])
					]
				},
				{
					label: 'Text files',
					description: 'Short files that robots and curious people open. Written by hand, so they do not follow changes on the site.',
					fields: [
						textarea('humansTxt', { label: 'humans.txt', localized: false, hint: 'Who made the site. Opens at /humans.txt' }),
						textarea('llmsTxt', {
							label: 'llms.txt',
							localized: false,
							hint: 'Short facts about you for AI assistants. Opens at /llms.txt. Your hours are written here too.'
						}),
						textarea('llmsFullTxt', {
							label: 'llms-full.txt',
							localized: false,
							hint: 'The longer version for AI assistants. Opens at /llms-full.txt. Your hours are written here too.'
						})
					]
				}
			]
		}
	]
})

import { group, href, link, LINK_HINT, list, rarely, sectionHeader, sectionHeading, sectionText, text, textarea, unused } from '../fields'
import { checked, needed, webAddressProblem } from '../hooks/content/checks'
import { defineGlobal } from './define'

export const Home = defineGlobal({
	slug: 'home',
	label: 'Home page',
	group: 'Pages',
	previewPath: '/',
	fields: [
		{
			type: 'tabs',
			tabs: [
				{
					label: 'Top of the page',
					fields: [
						textarea('headline', {
							label: 'Headline',
							validate: needed('Write the headline. Without it the page starts with an empty space.'),
							hint: 'The largest text of the page. Cannot be empty. Two lines, up to about 35 characters together. A line break shows on the page. The last word gets the accent color when there are two lines.'
						}),
						textarea('valueProp', {
							label: 'Text under the headline',
							required: true,
							hint: 'What you do, for whom and why they can believe it. Two or three sentences, up to about 235 characters.'
						}),
						group(
							'availability',
							[
								unused(text('status', { required: true })),
								text('detail', {
									label: 'Sentence about your hours',
									hint: 'Under "Right now", below the headline. One sentence, up to about 100 characters. The hours are also written in: Footer (Text under the title), Resume page (Numbers, the tile about your status), Contact page (Text under the heading, SEO description), Site settings (Default SEO, Search engines, Text files), Pages: vyvoj-aplikaci (Questions) and both CV files. Change all of them, in both languages.'
								})
							],
							{ label: 'Availability' }
						),
						link('primaryCta', 'First button', 'Green button under the headline. Two or three words, up to about 20 characters.'),
						link('secondaryCta', 'Second button', 'Outlined button beside the first one. Two or three words, up to about 20 characters.'),
						{
							name: 'portrait',
							type: 'upload',
							relationTo: 'media',
							label: 'Photo',
							admin: { description: 'Beside the headline, below it on a phone. An upright photo, because the sides are cut off.' }
						},
						rarely('Small command lines', [
							text('eyebrowCommand', {
								label: 'Line above the headline',
								hint: 'Small line that looks like a terminal command. Up to about 70 characters. The site draws the $ in front of it.'
							}),
							text('eyebrowCommandShort', {
								label: 'The same line on a phone',
								hint: 'Up to about 30 characters, e.g. whoami  # Jan Komínek · Prague. Two spaces before the #. When empty, a phone shows the long line.'
							}),
							group(
								'portraitCaption',
								[
									{
										type: 'row',
										fields: [
											text('user', {
												label: 'Name',
												hint: 'One word, up to about 10 characters, e.g. jan@prague. Empty hides the whole caption.'
											}),
											text('path', { label: 'Path', hint: 'Only on a computer. A few characters, e.g. ~' }),
											text('note', { label: 'Note', hint: 'After a dot. Two or three words, or empty.' })
										]
									}
								],
								{ label: 'Caption in the corner of the photo' }
							)
						]),
						unused(list('taglines', 'Taglines', 'tagline', [unused(text('text', { required: true }))])),
						unused(text('firstName', { required: true })),
						unused(text('lastName', { required: true })),
						unused(list('stats', 'Numbers', 'number', [unused(text('value', { required: true })), unused(text('label', { required: true }))])),
						unused(textarea('geoSummary'))
					]
				},
				{
					label: 'Right now',
					fields: [
						group(
							'now',
							[
								text('label', {
									label: 'Heading',
									required: true,
									hint: 'Heading of the block under the headline and on the page /now. Two words, up to about 10 characters.'
								}),
								list(
									'items',
									'Rows',
									'row',
									[
										{
											type: 'row',
											fields: [
												text('key', {
													label: 'What it is',
													required: true,
													hint: 'Gray word at the start of the row, e.g. Building. One or two words.'
												}),
												text('value', { label: 'Text', required: true, hint: 'The row itself. Up to about 40 characters.' }),
												href('href', { hint: `Optional. ${LINK_HINT}` })
											]
										},
										textarea('detail', {
											label: 'More about it',
											hint: 'Only on the page /now. One or two sentences, up to about 115 characters.'
										}),
										{
											name: 'onHome',
											type: 'checkbox',
											defaultValue: true,
											label: 'Also show this row on the home page',
											admin: { description: 'The page /now always shows every row.' }
										}
									],
									{ hint: 'What you work on, most important first.' }
								),
								text('moreLabel', {
									label: 'Link to the page /now',
									hint: 'On the home page, under the sentence about your hours. Two to four words, up to about 15 characters. Empty hides it.'
								}),
								text('updated', {
									label: 'When you last changed it',
									hint: 'Only on the page /now, e.g. Updated December 2026. Up to about 30 characters.'
								}),
								unused(text('title')),
								unused(textarea('description')),
								unused(text('date')),
								unused(text('meta'))
							],
							{ label: false }
						)
					]
				},
				{
					label: 'Sections below',
					fields: [
						sectionHeader('work', 'Selected work'),
						text('readCaseStudyLabel', {
							label: 'Text at the bottom of each project card',
							required: true,
							hint: 'Two or three words, up to about 25 characters. The site adds the arrow.'
						}),
						unused(text('viewProjectLabel', { required: true })),
						sectionHeader('services', 'Services', {
							extra: [
								{
									type: 'row',
									fields: [
										text('moreLabel', {
											label: 'Link under the service cards',
											hint: 'One sentence, up to about 50 characters. Empty in a language hides it there.'
										}),
										href('moreHref', {
											localized: true,
											hint: 'Page of this site, without /cs: /vyvoj-aplikaci. Each language has its own.'
										})
									]
								}
							]
						}),
						sectionHeader('testimonials', 'Recommendations'),
						{
							type: 'row',
							fields: [
								text('allRecommendationsLabel', {
									label: 'Link under the recommendations',
									hint: 'Leads to LinkedIn. Up to about 50 characters. {count} becomes the number of recommendations, e.g. See all {count} recommendations on LinkedIn. Empty hides it.'
								}),
								href('allRecommendationsUrl', {
									label: 'Address on LinkedIn',
									validate: checked(webAddressProblem),
									hint: 'The whole address, https://... When empty, the link leads to your profile from Site settings.'
								})
							]
						},
						unused(text('readMoreLabel')),
						unused({ name: 'quoteLimit', type: 'number', defaultValue: 450 }),
						group(
							'more',
							[
								sectionHeading,
								sectionText,
								{
									type: 'row',
									fields: [
										text('clientLabel', { label: 'Heading above client work', hint: 'Small green heading. Up to about 25 characters.' }),
										text('openLabel', {
											label: 'Heading above open source and study',
											hint: 'Small green heading. Up to about 25 characters.'
										})
									]
								},
								list(
									'items',
									'Projects in the list',
									'project',
									[
										{
											type: 'row',
											fields: [
												text('title', { label: 'Name', required: true, hint: 'Up to about 15 characters.' }),
												text('meta', {
													label: 'For whom and when',
													required: true,
													hint: 'Small gray line, e.g. Client website · 2026. Up to about 30 characters.'
												})
											]
										},
										textarea('description', {
											label: 'Description',
											hint: 'Under the name. One or two sentences, up to about 130 characters.'
										}),
										{
											type: 'row',
											fields: [
												{
													name: 'kind',
													type: 'select',
													label: 'Which half of the list',
													defaultValue: 'client',
													options: [
														{ label: 'Client work', value: 'client' },
														{ label: 'Open source and study', value: 'open' }
													]
												},
												text('linkLabel', {
													label: 'Text of the link',
													hint: 'At the end of the row, always on one line. Up to about 25 characters.'
												}),
												href('href', { hint: `A row without a link is plain text. ${LINK_HINT}` }),
												{
													name: 'external',
													type: 'checkbox',
													label: 'Leads to another site',
													admin: { description: 'Opens in a new tab.' }
												}
											]
										}
									],
									{ hint: 'Rows under the project cards, in this order.' }
								)
							],
							{ label: 'More work' }
						)
					]
				}
			]
		}
	]
})

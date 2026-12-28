import type { CollectionConfig, TextFieldSingleValidation } from 'payload'
import { text as validateText } from 'payload/shared'
import { canReadContent, isAdmin } from '../access'
import { accent, chips, day, drafts, group, href, inForm, list, order, PUBLISH_NOTE, rarely, slug, text, textarea, unused, withHint } from '../fields'
import { czech, czechEndpoint } from '../hooks/content/translations'
import { requireEnglishTitle } from '../hooks/english-title'
import { revalidateCollectionAfterChange, revalidateCollectionAfterDelete } from '../hooks/revalidate'
import { redirectOldSlug } from '../hooks/slug'
import { previewUrl } from '../preview'
import { richTextWithHtml } from '../rich-text/fields'

const WINDOW_PATH = 'Small gray text in the bar above the picture, e.g. ~/projects/ohlidame. Up to about 40 characters. Empty hides it.'

const boxesOf = (data: unknown) => (data as { architecture?: { nodes?: { key?: string | null }[] | null } }).architecture?.nodes ?? []

/** Two boxes with one key get the same place and are drawn over each other. */
const ownKey: TextFieldSingleValidation = (value, options) => {
	const valid = validateText(value, options)
	if (valid !== true) return valid
	return boxesOf(options.data).filter(node => node.key === value).length < 2 || `Another box also has the internal name "${value}". Give each box its own.`
}

/** An edge to a key that no node has would leave the line out of the drawing without a word. */
const nodeKey: TextFieldSingleValidation = (value, options) => {
	const valid = validateText(value, options)
	if (valid !== true) return valid
	return boxesOf(options.data).some(node => node.key === value) || `No box in this diagram has the internal name "${value}".`
}

export const Projects: CollectionConfig = {
	slug: 'projects',
	admin: {
		group: 'Content',
		useAsTitle: 'title',
		defaultColumns: ['title', 'czech', 'order', 'date', '_status'],
		description: `Case studies and their cards on the home page. Shared headings are in Case study pages: shared texts. ${PUBLISH_NOTE}`,
		preview: (doc, { locale }) => previewUrl(`/projects/${doc.slug as string}`, locale)
	},
	trash: true,
	versions: { drafts: drafts(), maxPerDoc: 25 },
	access: {
		read: canReadContent,
		create: isAdmin,
		update: isAdmin,
		delete: isAdmin
	},
	defaultSort: 'order',
	endpoints: [czechEndpoint],
	hooks: {
		beforeChange: [requireEnglishTitle, redirectOldSlug],
		afterChange: [revalidateCollectionAfterChange],
		afterDelete: [revalidateCollectionAfterDelete]
	},
	fields: [
		text('title', {
			required: true,
			hint: 'Name of the project: on the card, above the case study and on a shared link. Up to about 15 characters. A full stop at the end gets the accent color.'
		}),
		inForm(slug),
		{
			type: 'tabs',
			tabs: [
				{
					label: 'Case study',
					fields: [
						text('kicker', {
							label: 'Small line above the title',
							hint: 'For whom and when, e.g. CORAC Engineering · 2025–2026. Up to about 30 characters. When empty, no other case study leads here and search engines are not told about the page.'
						}),
						textarea('lede', {
							label: 'Intro under the title',
							hint: 'What it is and what you did. Two or three sentences, up to about 235 characters. Also in search results when SEO below is empty.'
						}),
						{
							name: 'thumbnail',
							type: 'upload',
							relationTo: 'media',
							label: 'Main picture',
							admin: { description: 'Large under the intro, and on the card on the home page.' }
						},
						{
							type: 'row',
							fields: [
								text('role', { label: 'Your role', hint: 'Beside the title. Up to about 35 characters. Empty hides it.' }),
								text('timeline', {
									label: 'When',
									hint: 'Beside the title, e.g. Aug 2023 – Sep 2024. Up to about 30 characters. Empty hides it.'
								}),
								text('sector', {
									label: 'Field',
									hint: 'Beside the title, e.g. Compliance · Czech e-commerce. Up to about 35 characters. Empty hides it.'
								})
							]
						},
						list(
							'links',
							'Buttons under the intro',
							'button',
							[
								{
									type: 'row',
									fields: [
										text('label', { label: 'Text on the button', required: true, hint: 'Up to about 25 characters.' }),
										href('href', { required: true })
									]
								}
							],
							{ hint: 'The first one is the main button. Each opens in a new tab.' }
						),
						list(
							'impact',
							'Results in numbers',
							'result',
							[
								text('value', { label: 'Number', required: true, hint: 'Large text, e.g. 61 days. Up to about 20 characters.' }),
								text('label', { label: 'Small line above it', required: true, hint: 'What the number says. Up to about 20 characters.' }),
								text('sub', { label: 'Small text under it', hint: 'Up to about 45 characters. Empty hides it.' }),
								rarely('Number that updates itself', [
									{
										name: 'live',
										type: 'select',
										label: 'Where it comes from',
										defaultValue: 'none',
										options: [
											{ label: 'No, show the number above', value: 'none' },
											{ label: 'Plugin downloads (Modrinth and SpigotMC)', value: 'pluginDownloads' },
											{ label: 'Visitors from Umami (share link)', value: 'umamiVisitors' }
										],
										admin: { description: 'Read about once a day. The number above shows while the source does not answer.' }
									},
									text('liveSource', {
										label: 'Address of the source',
										localized: false,
										hint: 'Downloads: modrinth:disenchantment,spigot:110741. Umami: the letters at the end of the share link.'
									}),
									text('liveSub', {
										label: 'Small text while it updates itself',
										hint: 'Instead of the small text above, e.g. Updated daily. Up to about 45 characters.'
									})
								])
							],
							{ hint: 'Under the main picture. Three fit on one line.' }
						),
						...withHint(
							richTextWithHtml('content', { label: 'The challenge' }),
							'What the problem was. A few paragraphs. The heading above it is in Case study pages: shared texts.'
						),
						list(
							'contributions',
							'What you did',
							'part',
							[
								text('title', { label: 'Heading', required: true, hint: 'Up to about 40 characters.' }),
								textarea('body', { label: 'Text', hint: 'Under the heading. Two to four sentences, up to about 405 characters.' }),
								{
									name: 'image',
									type: 'upload',
									relationTo: 'media',
									label: 'Picture',
									admin: { description: 'Proves the point, beside the text. Parts without a picture stand together below the others.' }
								},
								rarely('More about the picture', [
									{
										name: 'imageLocal',
										type: 'upload',
										relationTo: 'media',
										localized: true,
										label: 'Another picture in this language',
										admin: { description: 'Set it in Czech to show another picture there.' }
									},
									text('path', { label: 'Text above the picture', localized: false, hint: WINDOW_PATH })
								]),
								unused(text('num', { localized: false }))
							],
							{ hint: 'The main part of the case study.' }
						),
						textarea('learned', {
							label: 'What you would do differently',
							hint: 'Under its own heading. A few sentences, up to about 335 characters. Empty hides it.'
						}),
						text('stack', {
							label: 'Technologies',
							localized: false,
							hasMany: true,
							hint: 'Small labels under the text, the same in both languages. Press Enter after each.'
						}),
						list(
							'screens',
							'Gallery',
							'picture',
							[
								{
									name: 'image',
									type: 'upload',
									relationTo: 'media',
									label: 'Picture',
									admin: { description: 'A row without a picture does not show.' }
								},
								text('caption', { label: 'Text under the picture', hint: 'What to look at. One sentence, up to about 70 characters.' }),
								rarely('More about the picture', [
									{
										name: 'imageLocal',
										type: 'upload',
										relationTo: 'media',
										localized: true,
										label: 'Another picture in this language',
										admin: { description: 'Set it in Czech to show another picture there.' }
									},
									text('path', { label: 'Text above the picture', localized: false, hint: WINDOW_PATH }),
									{
										name: 'crop',
										type: 'select',
										label: 'Shape',
										defaultValue: 'default',
										options: [
											{ label: 'The whole picture', value: 'default' },
											{ label: 'Wide strip, cut to fill it', value: 'strip' }
										],
										admin: { description: 'The strip suits wide, low pictures.' }
									}
								]),
								unused(text('placeholderLabel')),
								unused(text('placeholderSpec'))
							],
							{ hint: 'Pictures at the end, two beside each other on a computer. With an odd number the first is large.' }
						),
						rarely('Video and Czech version of the main picture', [
							{
								name: 'video',
								type: 'upload',
								relationTo: 'media',
								label: 'Video',
								filterOptions: { mimeType: { contains: 'video' } },
								admin: { description: 'Short silent MP4 that plays in place of the main picture when the visitor starts it.' }
							},
							text('videoLabel', { label: 'What the video shows', hint: 'Only read by screen readers. One sentence.' }),
							{
								name: 'thumbnailLocal',
								type: 'upload',
								relationTo: 'media',
								localized: true,
								label: 'Another main picture in this language',
								admin: { description: 'Set it in Czech to show another picture there, e.g. a screenshot of the Czech interface.' }
							},
							text('heroPath', { label: 'Text above the main picture', localized: false, hint: WINDOW_PATH })
						]),
						unused({
							name: 'layout',
							type: 'select',
							required: true,
							defaultValue: 'caseStudy',
							options: [
								{ label: 'Case study', value: 'caseStudy' },
								{ label: 'Simple', value: 'simple' }
							]
						}),
						unused(text('tags', { hasMany: true })),
						unused(text('client')),
						unused(text('team')),
						unused(text('heroPlaceholderLabel')),
						unused(text('heroPlaceholderSpec')),
						unused({ name: 'gallery', type: 'upload', relationTo: 'media', hasMany: true })
					]
				},
				{
					label: 'Card on the home page',
					fields: [
						group(
							'card',
							[
								{ name: 'show', type: 'checkbox', defaultValue: false, label: 'Show on the home page' },
								textarea('description', {
									label: 'Text on the card',
									hint: 'Under the name. One or two sentences, up to about 180 characters.'
								}),
								{
									type: 'row',
									fields: [
										text('meta', {
											label: 'Small line above the name',
											hint: 'For whom and as what, e.g. IONT tech / Fullstack. Up to about 35 characters.'
										}),
										text('year', { label: 'Years', localized: false, hint: 'After that line, e.g. 2023–2024.' }),
										text('badge', { label: 'Green mark', hint: 'Beside the name, with a green dot, e.g. Live. One word. Empty hides it.' })
									]
								},
								chips,
								{
									name: 'size',
									type: 'select',
									label: 'Size of the card',
									defaultValue: 'default',
									options: [
										{ label: 'Large, at the top', value: 'featured' },
										{ label: 'Wide (same as normal)', value: 'wide' },
										{ label: 'Narrow (same as normal)', value: 'narrow' },
										{ label: 'Normal', value: 'default' }
									],
									admin: { description: 'Only one card is large: the first by order that has it set. Without any it is the first card.' }
								},
								unused(text('company')),
								unused(text('role')),
								unused({
									name: 'cta',
									type: 'select',
									defaultValue: 'viewProject',
									options: [
										{ label: 'View project', value: 'viewProject' },
										{ label: 'Read case study', value: 'readCaseStudy' }
									]
								})
							],
							{ label: false }
						)
					]
				},
				{
					label: 'Diagram',
					description: 'Optional drawing of the system on the case study. Without boxes it does not show.',
					fields: [
						group(
							'architecture',
							[
								list('nodes', 'Boxes', 'box', [
									{
										type: 'row',
										fields: [
											text('name', { label: 'Name', required: true, hint: 'First line in the box. Up to about 20 characters.' }),
											text('tech', { label: 'Technology', hint: 'Small second line. Up to about 45 characters.' }),
											text('key', {
												label: 'Internal name',
												localized: false,
												required: true,
												validate: ownKey,
												hint: 'One short word, different for each box, e.g. api. Lines below point to it.'
											})
										]
									},
									{
										type: 'row',
										fields: [
											{
												name: 'row',
												type: 'number',
												min: 1,
												max: 8,
												label: 'Row',
												admin: { step: 1, description: '1 to 8 from the top. Leave empty and the site picks a free place.' }
											},
											{
												name: 'column',
												type: 'select',
												label: 'Side',
												options: [
													{ label: 'Left', value: 'left' },
													{ label: 'Right', value: 'right' },
													{ label: 'Full width', value: 'full' }
												],
												admin: { description: 'Side of that row. Leave empty and the site picks a free place.' }
											},
											{
												name: 'external',
												type: 'checkbox',
												label: 'Not part of the system',
												admin: { description: 'Drawn with a dashed border.' }
											}
										]
									}
								]),
								list(
									'edges',
									'Lines',
									'line',
									[
										{
											type: 'row',
											fields: [
												text('from', {
													label: 'From',
													localized: false,
													required: true,
													validate: nodeKey,
													hint: 'Internal name of a box above.'
												}),
												text('to', {
													label: 'To',
													localized: false,
													required: true,
													validate: nodeKey,
													hint: 'Internal name of a box above.'
												}),
												{
													name: 'kind',
													type: 'select',
													required: true,
													label: 'Look',
													defaultValue: 'sync',
													options: [
														{ label: 'Green (request)', value: 'request' },
														{ label: 'Gray (direct call)', value: 'sync' },
														{ label: 'Dashed (later, in the background)', value: 'async' }
													]
												},
												{ name: 'bidirectional', type: 'checkbox', label: 'Arrows on both ends' }
											]
										},
										{
											type: 'row',
											fields: [
												text('label', { label: 'Text beside the line', hint: 'Up to about 20 characters, or empty.' }),
												text('labelShort', {
													label: 'The same on a phone',
													hint: 'Up to about 10 characters. When empty, the longer text shows.'
												})
											]
										}
									],
									{ hint: 'Arrows between the boxes.' }
								),
								group(
									'legend',
									[
										{
											type: 'row',
											fields: [
												text('request', { label: 'Green line', hint: 'Under the drawing. Up to about 35 characters. Empty hides it.' }),
												text('sync', { label: 'Gray line', hint: 'In the same place. Up to about 35 characters. Empty hides it.' }),
												text('async', { label: 'Dashed line', hint: 'In the same place. Up to about 35 characters. Empty hides it.' })
											]
										}
									],
									{ label: 'What the lines mean' }
								),
								textarea('observability', {
									label: 'Small line under the drawing',
									hint: 'How you watch the system. Up to about 145 characters. Empty hides it.'
								}),
								textarea('caption', {
									label: 'Text under the diagram',
									hint: 'Why it is built like this. Two or three sentences, up to about 300 characters.'
								}),
								textarea('textAlternative', {
									label: 'The diagram in sentences',
									hint: 'Read by screen readers instead of the drawing. Two to four sentences, up to about 330 characters.'
								})
							],
							{ label: false }
						)
					]
				}
			]
		},
		czech,
		order,
		day('date', {
			required: true,
			label: 'Date',
			admin: { position: 'sidebar', description: 'When the project was made. Only for search engines.' }
		}),
		accent
	]
}

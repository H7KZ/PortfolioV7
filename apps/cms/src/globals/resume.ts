import { group, href, list, sectionHeader, text, textarea, unused } from '../fields'
import { defineGlobal } from './define'

const ONLY_PDF = { mimeType: { equals: 'application/pdf' } }

export const Resume = defineGlobal({
	slug: 'resume',
	label: 'Resume page',
	group: 'Pages',
	previewPath: '/resume',
	description: 'The page /resume without the jobs and schools. Those are in Experience.',
	fields: [
		{
			type: 'tabs',
			tabs: [
				{
					label: 'Top of the page',
					fields: [
						text('label', {
							label: 'Small line above the name',
							required: true,
							hint: 'When you last changed the page. Up to about 30 characters.'
						}),
						text('name', { label: 'Your name', required: true, hint: 'Largest text of the page. A full stop at the end gets the accent color.' }),
						text('subtitle', { label: 'Line under the name', required: true, hint: 'What you do and where. Up to about 45 characters.' }),
						textarea('bio', { label: 'About you', required: true, hint: 'Under that line. Three or four sentences, up to about 295 characters.' }),
						{
							name: 'portrait',
							type: 'upload',
							relationTo: 'media',
							label: 'Photo',
							admin: { description: 'Beside the name, cut to a square. Empty hides it.' }
						},
						{
							name: 'cv',
							type: 'upload',
							relationTo: 'media',
							label: 'CV (PDF)',
							filterOptions: ONLY_PDF,
							admin: { description: 'Opens at /cv.pdf. The Czech page has its own file in the field below, so replace both.' }
						},
						{
							name: 'cvLocal',
							type: 'upload',
							relationTo: 'media',
							label: 'CV in this language',
							localized: true,
							filterOptions: ONLY_PDF,
							admin: { description: 'Set it in Czech, opens at /cs/cv.pdf. When empty, the file above is used.' }
						},
						text('downloadLabel', {
							label: 'Button that downloads the PDF',
							required: true,
							hint: 'Green button under the text. Up to about 20 characters.'
						}),
						unused(group('hireCta', [unused(text('label', { required: true })), unused(href('href', { required: true }))]))
					]
				},
				{
					label: 'Numbers',
					fields: [
						list(
							'impact',
							'Tiles',
							'tile',
							[
								text('value', { label: 'Number or words', required: true, hint: 'Large text of the tile. Up to about 15 characters.' }),
								text('label', { label: 'Small line above it', required: true, hint: 'What the number says. Up to about 20 characters.' }),
								text('sub', {
									label: 'Small text under it',
									hint: 'Up to about 25 characters. Empty hides it. One of the tiles says your hours.'
								}),
								{
									name: 'style',
									type: 'select',
									label: 'Look',
									defaultValue: 'number',
									options: [
										{ label: 'Large, for a number', value: 'number' },
										{ label: 'Smaller, for words', value: 'text' },
										{ label: 'Smaller, in the accent color', value: 'accent' }
									]
								}
							],
							{ maxRows: 4, hint: 'Under the name and the buttons. Four at most.' }
						)
					]
				},
				{
					label: 'Skills',
					fields: [
						list(
							'skillGroups',
							'Groups of skills',
							'group',
							[
								text('title', { label: 'Name of the group', required: true, hint: 'Small gray heading. Up to about 35 characters.' }),
								list('skills', 'Skills', 'skill', [
									{
										type: 'row',
										fields: [
											text('name', { label: 'Skill', required: true, hint: 'One to three words, up to about 35 characters.' }),
											{ name: 'primary', type: 'checkbox', label: 'I use it daily', admin: { description: 'Adds the green dot.' } }
										]
									}
								])
							],
							{ hint: 'Columns at the end of the page.' }
						),
						text('primarySkillLabel', { label: 'Words for the green dot', hint: 'Only read by screen readers, after the skill, e.g. (daily).' })
					]
				},
				{
					label: 'Headings of the sections',
					fields: [
						sectionHeader('experience', 'Experience'),
						sectionHeader('ownProduct', 'Own products'),
						sectionHeader('leadership', 'Leadership and teaching'),
						sectionHeader('education', 'Education', { sub: false }),
						sectionHeader('skills', 'Skills'),
						{
							type: 'row',
							fields: [
								text('showMoreLabel', {
									label: 'Button that opens an older job',
									hint: 'Only on a phone. Up to about 20 characters. When empty, everything is open.'
								}),
								text('showLessLabel', { label: 'Button that closes it', hint: 'In the same place. Up to about 20 characters.' })
							]
						}
					]
				}
			]
		}
	]
})

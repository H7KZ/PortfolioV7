import { rarely, text, textarea, unused } from '../fields'
import { needed } from '../hooks/content/checks'
import { defineGlobal } from './define'

const SECTION = 'On every case study that has this part. Up to about 30 characters.'
const FACT = 'Small gray word beside the title. One word.'

export const ProjectPage = defineGlobal({
	slug: 'project-page',
	label: 'Case study pages: shared texts',
	group: 'Pages',
	description: 'Headings and buttons that all case studies share. The case studies themselves are in Projects.',
	fields: [
		textarea('aboutLine', { label: 'Who you are', hint: 'Under the intro of every case study. One sentence, up to about 60 characters.' }),
		text('aboutCtaLabel', {
			label: 'Link to the contact form',
			hint: 'Right after that sentence. Up to about 40 characters. Empty hides the link.'
		}),
		{
			type: 'row',
			fields: [
				text('challengeLabel', { label: 'Heading: the challenge', required: true, hint: SECTION }),
				text('contributionsLabel', { label: 'Heading: your work', required: true, hint: SECTION }),
				text('quoteLabel', { label: 'Heading: words of the client', hint: SECTION })
			]
		},
		{
			type: 'row',
			fields: [
				text('architectureLabel', {
					label: 'Heading: the diagram',
					validate: needed('Write the heading. Without it every case study with a diagram has an empty heading.'),
					hint: `${SECTION} Cannot be empty.`
				}),
				text('learnedLabel', { label: 'Heading: what you would do differently', hint: `${SECTION} Empty hides this part everywhere.` }),
				text('stackLabel', { label: 'Heading: technologies', required: true, hint: SECTION })
			]
		},
		{
			type: 'row',
			fields: [
				text('roleLabel', { label: 'Word for your role', required: true, hint: FACT }),
				text('timelineLabel', { label: 'Word for the time', required: true, hint: FACT }),
				text('sectorLabel', { label: 'Word for the field', required: true, hint: FACT })
			]
		},
		{
			type: 'row',
			fields: [
				text('backLabel', {
					label: 'Link back',
					required: true,
					hint: 'Above the title, leads to the projects on the home page. Up to about 20 characters.'
				}),
				text('nextLabel', { label: 'Line above the next case study', hint: 'At the end of the page. Up to about 25 characters.' }),
				text('relatedPostLabel', {
					label: 'Line above a post about the project',
					hint: 'At the end of the page. Up to about 15 characters. Empty hides the post.'
				})
			]
		},
		rarely('Buttons of pictures, video and diagram', [
			{
				type: 'row',
				fields: [
					text('playLabel', { label: 'Button that starts the video', hint: 'Above the picture. Up to about 15 characters. Empty hides the video.' }),
					text('pauseLabel', { label: 'Button that stops the video', hint: 'In the same place. One word. Empty hides the video.' }),
					text('videoErrorLabel', { label: 'When the video does not load', hint: 'In the same place. Up to about 20 characters.' })
				]
			},
			{
				type: 'row',
				fields: [
					text('zoomLabel', {
						label: 'Button that enlarges a picture',
						hint: 'Only read by screen readers, e.g. Open full size. When empty, pictures cannot be enlarged.'
					}),
					text('closeLabel', {
						label: 'Button that closes the picture',
						validate: needed('Write the word for closing the picture. Without it the button has no name for screen readers.'),
						hint: 'Only read by screen readers. One word. Cannot be empty.'
					})
				]
			},
			text('diagramLabel', {
				label: 'Button that opens the diagram',
				hint: 'Only on a phone. Up to about 20 characters. When empty, the diagram is always open.'
			})
		]),
		unused(text('caseStudyLabel', { required: true })),
		unused(text('teamLabel', { required: true })),
		unused(text('placeholderLabel')),
		unused(text('placeholderSuffix')),
		unused(text('metaSuffix'))
	]
})

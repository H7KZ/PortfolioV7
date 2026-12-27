import { text, textarea } from '../fields'
import { defineGlobal } from './define'

export const ProjectPage = defineGlobal({
	slug: 'project-page',
	label: 'Project page labels',
	group: 'Pages',
	description: 'Labels shared by every project page.',
	fields: [
		text('backLabel', { required: true }),
		text('caseStudyLabel', { required: true }),
		{
			type: 'row',
			fields: [
				text('roleLabel', { required: true }),
				text('teamLabel', { required: true }),
				text('timelineLabel', { required: true }),
				text('sectorLabel', { required: true })
			]
		},
		{
			type: 'row',
			fields: [text('challengeLabel', { required: true }), text('contributionsLabel', { required: true }), text('stackLabel', { required: true })]
		},
		{
			type: 'row',
			fields: [text('architectureLabel'), text('nextLabel'), text('placeholderLabel'), text('placeholderSuffix')]
		},
		{
			type: 'row',
			fields: [
				text('learnedLabel', { admin: { description: 'Heading above "What I would do differently".' } }),
				text('quoteLabel', { admin: { description: 'Heading above the client quote.' } }),
				text('relatedPostLabel', { admin: { description: 'Above the link to a post about this project.' } })
			]
		},
		{
			type: 'row',
			fields: [
				text('zoomLabel', { admin: { description: 'Accessible name of the button that opens a screenshot, e.g. Open full size.' } }),
				text('closeLabel'),
				text('playLabel', { admin: { description: 'Button that starts the product video.' } }),
				text('pauseLabel'),
				text('videoErrorLabel', { admin: { description: 'Shown in the hero window when the video cannot load. A few words.' } })
			]
		},
		text('diagramLabel', { admin: { description: 'Button that opens the architecture diagram on phones. A few words, e.g. Show the diagram.' } }),
		textarea('aboutLine', {
			admin: { description: 'One or two sentences under the intro of every case study: who you are. Shown with the button below.' }
		}),
		text('aboutCtaLabel', { admin: { description: 'Link to the contact form next to that text. Up to about 45 characters. Empty hides the link.' } }),
		text('metaSuffix', { admin: { description: 'Appended to meta descriptions, e.g. "A project by Jan Komínek, Fullstack Engineer."' } })
	]
})

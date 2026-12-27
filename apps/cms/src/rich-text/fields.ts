import { BlocksFeature, CodeBlock, FixedToolbarFeature, lexicalEditor, LinkFeature } from '@payloadcms/richtext-lexical'
import type { Block, Field } from 'payload'
import { CODE_LANGUAGES, renderedHtmlHook } from './render'

const code = CodeBlock({ defaultLanguage: 'typescript', languages: { ...CODE_LANGUAGES } })

/** The window label above the code; the language is shown when it is empty. */
const codeWithFilename: Block = {
	...code,
	fields: [
		...code.fields,
		{
			name: 'filename',
			type: 'text',
			label: 'File name',
			admin: { description: 'Shown in the code header, e.g. ~/traefik/.env. Leave empty to show the language.' }
		}
	]
}

export const editor = lexicalEditor({
	// The stored HTML has no address for a link to a document and no picture of one, so the editor only offers what the site can show.
	features: ({ defaultFeatures }) => [
		...defaultFeatures.filter(({ key }) => key !== 'relationship' && key !== 'link'),
		LinkFeature({ enabledCollections: [] }),
		FixedToolbarFeature(),
		BlocksFeature({ blocks: [codeWithFilename] })
	]
})

export function richTextWithHtml(name: string, options: { required?: boolean; label?: string } = {}): Field[] {
	return [
		{
			name,
			type: 'richText',
			localized: true,
			editor,
			required: options.required,
			label: options.label
		},
		{
			name: `${name}Html`,
			type: 'textarea',
			localized: true,
			// Markup is several times longer than its text, and nobody could shorten a field they cannot see.
			maxLength: 2_000_000,
			admin: { hidden: true },
			hooks: { beforeChange: [renderedHtmlHook(name)] }
		}
	]
}

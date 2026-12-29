import fs from 'node:fs'
import { expect, it } from 'vitest'

interface TextNode {
	text?: string
	children?: TextNode[]
}
interface Copy {
	globals: { privacy: { corrections: { to: string }[] } }
}
type Globals = Record<'privacy', Record<string, { content: { root: TextNode } }>>

// Read, not imported: the image is built and type-checked without docs/.
const read = (file: string): unknown => JSON.parse(fs.readFileSync(new URL(`../../../../docs/redesign/content/${file}`, import.meta.url), 'utf8'))
const textOf = ({ text = '', children = [] }: TextNode): string => text + children.map(textOf).join('')
const flat = (value: string) => value.replace(/\s+/g, ' ').trim()

it.each(['en', 'cs'])('starts an empty database with the privacy text the seed expects: %s', locale => {
	const stored = flat(textOf((read('base/globals.json') as Globals).privacy[locale]!.content.root))
	const { corrections } = (read(`copy.${locale}.json`) as Copy).globals.privacy
	const wanted = corrections
		.flatMap(({ to }) => to.split('\n'))
		.map(line => flat(line.replace(/^(?:- |## )/, '').replace(/\*\*|`|\[([^\]]+)\]\([^)]+\)/g, '$1')))
	expect(wanted.length).toBeGreaterThan(4)
	expect(wanted.filter(line => !stored.includes(line))).toEqual([])
})

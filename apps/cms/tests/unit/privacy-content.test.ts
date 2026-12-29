import { expect, it } from 'vitest'
import globals from '../../../../docs/redesign/content/base/globals.json'
import cs from '../../../../docs/redesign/content/copy.cs.json'
import en from '../../../../docs/redesign/content/copy.en.json'

const textOf = (node: unknown): string => {
	const { text = '', children = [] } = node as { text?: string; children?: unknown[] }
	return text + children.map(textOf).join('')
}
const flat = (value: string) => value.replace(/\s+/g, ' ').trim()

it.each([
	['en', en, globals.privacy.en],
	['cs', cs, globals.privacy.cs]
] as const)('starts an empty database with the privacy text the seed expects: %s', (_, copy, base) => {
	const stored = flat(textOf(base.content.root))
	const wanted = copy.globals.privacy.corrections
		.flatMap(({ to }) => to.split('\n'))
		.map(line => flat(line.replace(/^(?:- |## )/, '').replace(/\*\*|`|\[([^\]]+)\]\([^)]+\)/g, '$1')))
	expect(wanted.filter(line => !stored.includes(line))).toEqual([])
})

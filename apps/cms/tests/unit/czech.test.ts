import type { Field } from 'payload'
import { describe, expect, it } from 'vitest'
import { czechStatus, missingCzech } from '../../src/hooks/content/czech'

const text = (name: string, label: string): Field => ({ name, type: 'text', label, localized: true })
const paragraph = (...children: object[]) => ({ root: { type: 'root', children: [{ type: 'paragraph', children }] } })
const words = paragraph({ type: 'text', text: 'Words' })

const fields: Field[] = [
	text('title', 'Title'),
	{ type: 'row', fields: [text('lede', 'Intro')] },
	{ type: 'tabs', tabs: [{ label: 'Text', fields: [{ name: 'content', type: 'richText', label: 'Content', localized: true }] }] },
	{ name: 'tags', type: 'text', label: 'Tags', hasMany: true, localized: true },
	{ name: 'faq', type: 'array', label: 'Questions', fields: [text('question', 'Question'), text('answer', 'Answer')] },
	{ name: 'card', type: 'group', label: false, fields: [text('description', 'Text on the card')] },
	{ name: 'meta', type: 'group', label: 'SEO', fields: [text('title', 'Title'), text('description', 'Description')] },
	{ name: 'author', type: 'text', label: 'Author' },
	{ name: 'old', type: 'text', label: 'Old', localized: true, admin: { hidden: true } },
	{ name: 'czech', type: 'ui', admin: {} }
]

describe('missing Czech', () => {
	it('names the texts that only English has', () => {
		const doc = { title: { en: 'Title' }, lede: { en: 'Intro', cs: 'Úvod' }, content: { en: words, cs: paragraph() }, tags: { en: ['one'], cs: [] } }
		expect(missingCzech(fields, doc)).toEqual(['Title', 'Content', 'Tags'])
	})

	it('asks for nothing that English does not have either', () => {
		expect(missingCzech(fields, { title: { cs: 'Název' }, lede: {}, content: null, tags: { en: [] } })).toEqual([])
	})

	it('takes a text of spaces for an empty one', () => {
		expect(missingCzech(fields, { title: { en: 'Title', cs: ' ' }, lede: { en: '\n' } })).toEqual(['Title'])
	})

	it('names a list or a group once, however much is missing inside', () => {
		const doc = {
			faq: [
				{ question: { en: 'Q', cs: 'O' }, answer: { en: 'A' } },
				{ question: { en: 'Q' }, answer: { en: 'A' } }
			],
			meta: { title: { en: 'T' }, description: { en: 'D' } }
		}
		expect(missingCzech(fields, doc)).toEqual(['Questions', 'SEO'])
	})

	it('names the field itself in a group without a name', () => {
		expect(missingCzech(fields, { card: { description: { en: 'Card' } } })).toEqual(['Text on the card'])
	})

	it('leaves out what is the same in both languages and what the form hides', () => {
		expect(missingCzech(fields, { author: 'Jan', old: { en: 'Old' } })).toEqual([])
	})

	it('counts a picture or a code block as content', () => {
		const picture = { root: { type: 'root', children: [{ type: 'upload', value: 1 }] } }
		expect(missingCzech(fields, { content: { en: words, cs: picture } })).toEqual([])
		expect(missingCzech(fields, { content: { en: picture } })).toEqual(['Content'])
		expect(missingCzech(fields, { content: { en: words, cs: paragraph({ type: 'linebreak' }) } })).toEqual(['Content'])
	})

	it('asks for nothing on a page that is only in English', () => {
		expect(missingCzech(fields, { language: 'en', title: { en: 'Title' } })).toEqual([])
		expect(missingCzech(fields, { language: 'both', title: { en: 'Title' } })).toEqual(['Title'])
	})
})

it('says it in one line', () => {
	expect(czechStatus({ missing: [], isWaiting: false })).toBe('complete')
	expect(czechStatus({ missing: [], isWaiting: true })).toBe('complete, not published')
	expect(czechStatus({ missing: ['Title', 'Text on the card', 'SEO'], isWaiting: false })).toBe('missing title, text on the card, SEO')
})

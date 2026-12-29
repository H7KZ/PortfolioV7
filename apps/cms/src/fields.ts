import type { ArrayField, CollapsibleField, DateField, Field, GroupField, TextareaField, TextField } from 'payload'
import { isAdminField } from './access'
import { checked, linkProblem, trimmed } from './hooks/content/checks'
import { validateSlug } from './hooks/slug'

export const LINK_HINT = 'Page of this site: /contact (without /cs). Place on a page: /#work. Other site: https://... E-mail: mailto:...'

/** Ends the description of a list, right above its status column. */
export const PUBLISH_NOTE =
	'After you publish one language, the status says "Draft (has published version)". That language is on the site. The dashboard shows what still waits.'

interface Hint {
	/** Where the text shows on the site and how long it may be. */
	hint?: string
}

function described<T extends { admin?: object }>({ hint, ...options }: T & Hint) {
	return hint ? { ...options, admin: { ...options.admin, description: hint } } : options
}

export function text(name: string, options: Partial<TextField> & Hint = {}): TextField {
	return { name, type: 'text', localized: true, ...described(options) } as TextField
}

export function textarea(name: string, options: Partial<TextareaField> & Hint = {}): TextareaField {
	return { name, type: 'textarea', localized: true, ...described(options) } as TextareaField
}

/** Where a link leads. The site adds the language, so one value serves both. */
export function href(name = 'href', options: Partial<TextField> & Hint = {}): TextField {
	return text(name, {
		localized: false,
		label: 'Where it leads',
		hint: LINK_HINT,
		validate: checked(linkProblem),
		hooks: { beforeValidate: [trimmed] },
		...options
	} as Partial<TextField>)
}

export function group(name: string, fields: Field[], options: Partial<GroupField> = {}): GroupField {
	return { name, type: 'group', fields, ...options } as GroupField
}

/** `row` names one entry, as in the button "Add link". */
export function list(name: string, label: string, row: string, fields: Field[], options: Partial<ArrayField> & Hint = {}): ArrayField {
	return { name, type: 'array', label, labels: { singular: row, plural: label }, fields, ...described(options) } as ArrayField
}

/** A day without a time, shown the way the rest of the admin writes dates. */
export function day(name: string, options: Partial<DateField> = {}): DateField {
	return { name, type: 'date', ...options, admin: { date: { pickerAppearance: 'dayOnly', displayFormat: 'd. M. yyyy' }, ...options.admin } }
}

/** Drafts that save themselves while someone types, so a language switch or an expired session loses nothing. */
export function drafts() {
	// Whoever switches the language within this time after the last letter still loses it, so it is short.
	return { autosave: { interval: 800 } }
}

/** Rarely changed fields behind one line that opens on a click. */
export function rarely(label: string, fields: Field[]): CollapsibleField {
	return { type: 'collapsible', label, fields, admin: { initCollapsed: true } }
}

/** Leaves the form. Nothing about the field may stop a save, because the message would point at a field nobody can see. */
export function outOfForm<T extends Field>(field: T): T {
	return { ...field, validate: () => true, admin: { ...field.admin, hidden: true } } as T
}

/**
 * A field the site does not show. It keeps its column until the clean-up migration. Until then only an admin can read it: everything the site
 * gets can end up in the data of a public page, and nobody could empty a field that is not in the form.
 */
export function unused<T extends Field>(field: T): T {
	return { ...outOfForm(field), access: { read: isAdminField } } as T
}

/** On a phone the sidebar comes after the whole form, so what every new entry needs stands in the form itself. */
export function inForm<T extends Field>(field: T): T {
	return { ...field, admin: { ...field.admin, position: undefined } } as T
}

/** Rich text comes with its hidden HTML copy, and only the editor itself gets the hint. */
export function withHint([editor, ...rest]: Field[], hint: string): Field[] {
	return [{ ...editor, admin: { ...editor!.admin, description: hint } } as Field, ...rest]
}

/** One input line would drop the line break that some headings have. */
export const sectionHeading = textarea('heading', {
	label: 'Heading',
	required: true,
	hint: 'Large heading of the section. Up to about 45 characters. A line break shows on the page.'
})

export const sectionText = textarea('sub', {
	label: 'Text under the heading',
	hint: 'One or two sentences, up to about 115 characters. Empty hides it.'
})

export function sectionHeader(name: string, label: string, { sub = true, extra = [] }: { sub?: boolean; extra?: Field[] } = {}): GroupField {
	return group(name, [unused(text('label', { required: true })), sectionHeading, ...(sub ? [sectionText] : []), ...extra], { label })
}

export function link(name: string, label: string, hint: string, required = true): GroupField {
	return group(name, [{ type: 'row', fields: [text('label', { label: 'Text on the button', required, hint }), href('href', { required })] }], { label })
}

/** Accepts only #rrggbb, because the value goes into a style attribute. */
export const accent: Field = {
	name: 'accent',
	type: 'text',
	validate: (value: unknown) => !value || /^#[0-9a-f]{6}$/i.test(String(value)) || 'Use a six-digit hex color, e.g. #5be38f',
	label: 'Color',
	admin: {
		position: 'sidebar',
		description: 'Color of the buttons and small lines in this case study, e.g. #ffc94d. Must be readable on the dark background. Empty keeps the green.'
	}
}

export const chips: Field = {
	name: 'chips',
	type: 'text',
	label: 'Tags on the card',
	hasMany: true,
	admin: { description: 'Small labels at the bottom of the card, the same in both languages. Three or four, one or two words each.' }
}

export const order: Field = {
	name: 'order',
	type: 'number',
	defaultValue: 99,
	admin: { position: 'sidebar', description: 'Place in the list on the site. Lower numbers come first.' }
}

export const slug: Field = {
	name: 'slug',
	type: 'text',
	required: true,
	unique: true,
	index: true,
	validate: validateSlug,
	admin: {
		position: 'sidebar',
		description: 'Last part of the address: small letters, digits, "-" and "_". When it changes on a published document, the old address redirects here.'
	}
}

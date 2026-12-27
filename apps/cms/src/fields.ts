import type { DateField, Field, GroupField, TextareaField, TextField } from 'payload'
import { validateSlug } from './hooks/slug'

export function text(name: string, options: Partial<TextField> = {}): TextField {
	return { name, type: 'text', localized: true, ...options } as TextField
}

export function textarea(name: string, options: Partial<TextareaField> = {}): TextareaField {
	return { name, type: 'textarea', localized: true, ...options } as TextareaField
}

export function group(name: string, fields: Field[], options: Partial<GroupField> = {}): GroupField {
	return { name, type: 'group', fields, ...options } as GroupField
}

/** A day without a time, shown the way the rest of the admin writes dates. */
export function day(name: string, options: Partial<DateField> = {}): DateField {
	return { name, type: 'date', ...options, admin: { date: { pickerAppearance: 'dayOnly', displayFormat: 'd. M. yyyy' }, ...options.admin } }
}

/** Drafts that save themselves while someone types, so a language switch or an expired session loses nothing. */
export function drafts() {
	return { autosave: { interval: 2000 } }
}

export function sectionHeader(name: string, label?: string, withSub = true, extra: Field[] = []): GroupField {
	return group(name, [text('label', { required: true }), text('heading', { required: true }), ...(withSub ? [textarea('sub')] : []), ...extra], { label })
}

export function link(name: string, label?: string, required = true): GroupField {
	return group(name, [text('label', { required }), text('href', { required, localized: false })], { label })
}

/** Accepts only #rrggbb, because the value goes into a style attribute. */
export const accent: Field = {
	name: 'accent',
	type: 'text',
	validate: (value: unknown) => !value || /^#[0-9a-f]{6}$/i.test(String(value)) || 'Use a six-digit hex color, e.g. #5be38f',
	admin: { position: 'sidebar', description: 'Color of this case study, e.g. #ffc94d. Must be readable on the dark background. Empty keeps the green.' }
}

export const chips: Field = {
	name: 'chips',
	type: 'text',
	hasMany: true
}

export const order: Field = {
	name: 'order',
	type: 'number',
	defaultValue: 99,
	admin: { position: 'sidebar', description: 'Lower numbers come first.' }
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

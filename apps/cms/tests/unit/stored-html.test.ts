import type { FlattenedField } from 'payload'
import { expect, it } from 'vitest'
import config from '../../src/payload.config'
import { WITH_STORED_HTML } from '../../src/rich-text/stored-html'

/** Every rich text field with a stored HTML sibling, at any depth, as `<collection or global>.<path>`. */
function storedHtml(fields: FlattenedField[], prefix: string): string[] {
	return fields.flatMap(field => {
		const path = `${prefix}.${field.name}`
		if (field.type === 'richText') return fields.some(({ name }) => name === `${field.name}Html`) ? [path] : []
		if (field.type === 'blocks') return field.blocks.flatMap(block => storedHtml(block.flattenedFields, `${path}.${block.slug}`))
		return 'flattenedFields' in field ? storedHtml(field.flattenedFields, path) : []
	})
}

it('every rich text field with stored HTML is rendered again when the renderer or a picture changes', async () => {
	const { collections, globals } = await config
	const entities = [...collections, ...globals]
	expect(entities.flatMap(({ slug, flattenedFields }) => storedHtml(flattenedFields, slug)).sort()).toEqual(
		WITH_STORED_HTML.map(slug => `${slug}.content`).sort()
	)
	// The renderer also reads the table of versions, which only exists when versions are on.
	for (const { slug, versions } of entities.filter(({ slug }) => WITH_STORED_HTML.includes(slug))) expect(Boolean(versions), slug).toBe(true)
})

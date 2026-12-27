import { flattenAllFields, type Field } from 'payload'
import { describe, expect, it } from 'vitest'
import { sharedConflicts } from '../../scripts/shared-fields'
import { Experience } from '../../src/collections/experience'
import { Projects } from '../../src/collections/projects'
import { Services } from '../../src/collections/services'

type Json = Record<string, unknown>
const conflicts = (fields: Field[], en: Json, cs: Json) => sharedConflicts(flattenAllFields({ fields }), en, cs)

describe('the two copy files', () => {
	it('may differ in every localized field', () => {
		expect(conflicts(Services.fields, { title: 'New product', chips: ['Vue'] }, { title: 'Nový produkt', chips: ['Vue'] })).toEqual([])
		expect(conflicts(Projects.fields, { tags: ['Infrastructure'] }, { tags: ['Infrastruktura'] })).toEqual([])
	})

	it('need the same chips and stack, in the same order', () => {
		expect(conflicts(Services.fields, { chips: ['Vue', 'Node'] }, { chips: ['Vue', 'Uzel'] })).toEqual([
			'chips: ["Vue","Node"] in English, ["Vue","Uzel"] in Czech'
		])
		expect(conflicts(Projects.fields, { stack: ['Vue', 'Node'] }, { stack: ['Node', 'Vue'] })).toHaveLength(1)
	})

	it('are compared inside groups, tabs and rows', () => {
		const card = (size: string, description: string) => ({ card: { size, description } })
		expect(conflicts(Projects.fields, card('wide', 'One'), card('narrow', 'Jedna'))).toEqual(['card.size: "wide" in English, "narrow" in Czech'])
		const chips = (label: string) => ({ chips: [{ label: 'Vue' }, { label }] })
		expect(conflicts(Experience.fields, chips('Team'), chips('Tým'))).toEqual(['chips[1].label: "Team" in English, "Tým" in Czech'])
	})

	it('need as many rows in a list both languages share', () => {
		expect(conflicts(Projects.fields, { impact: [{ label: 'Users' }, { label: 'Uptime' }] }, { impact: [{ label: 'Uživatelé' }] })).toEqual([
			'impact: 2 rows in English, 1 in Czech'
		])
	})

	it('conflict when one empties a field the other fills, but not when it does not mention it', () => {
		expect(conflicts(Services.fields, { topic: 'web' }, { topic: null })).toHaveLength(1)
		expect(conflicts(Services.fields, { topic: 'web' }, {})).toEqual([])
		expect(conflicts(Services.fields, { topic: '' }, { topic: null })).toEqual([])
	})

	it('are quoted in full, also when they differ only at the end', () => {
		const stack = Array.from({ length: 20 }, (_, index) => `Tool ${index}`)
		const [message] = conflicts(Projects.fields, { stack: [...stack, 'Vue'] }, { stack: [...stack, 'React'] })
		expect(message).toMatch(/"Vue"\] in English.*"React"\] in Czech/)
	})

	it('show a non-breaking space, which looks like a normal one', () => {
		expect(conflicts(Services.fields, { chips: ['30 min'] }, { chips: ['30\u00a0min'] })).toEqual([
			'chips: ["30 min"] in English, ["30\\u00a0min"] in Czech'
		])
	})
})

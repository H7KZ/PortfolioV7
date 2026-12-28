import { describe, expect, it } from 'vitest'
import { needsOuterLane, OUTER_LANE, placeNodes, routeEdges, type Box } from '../../app/utils/diagram'

type Nodes = Parameters<typeof placeNodes>[0]

const HEIGHT = 80
const ROW_GAP = 56
const COLUMN_GAP = 24

/** The boxes a browser would measure for these nodes. */
function draw(nodes: Nodes, edges: { from: string; to: string; label?: string }[], width = 303) {
	const cells = placeNodes(nodes)
	const start = needsOuterLane(edges, cells) ? OUTER_LANE : 0
	const half = (width - start - COLUMN_GAP) / 2
	const boxes: Record<string, Box> = Object.fromEntries(
		Object.entries(cells).map(([key, { row, column }]) => [
			key,
			{
				left: column === 'right' ? start + half + COLUMN_GAP : start,
				top: (row - 1) * (HEIGHT + ROW_GAP),
				width: column === 'full' ? width - start : half,
				height: HEIGHT
			}
		])
	)
	return { cells, boxes, drawn: routeEdges(edges, cells, boxes, width) }
}

/** Names of the boxes whose inside a line runs through. */
function crossed(points: [number, number][], boxes: Record<string, Box>): string[] {
	return Object.keys(boxes).filter(key => {
		const { left, top, width, height } = boxes[key]!
		return points.slice(1).some(([x2, y2], index) => {
			const [x1, y1] = points[index]!
			return Math.max(x1, x2) > left && Math.min(x1, x2) < left + width && Math.max(y1, y2) > top && Math.min(y1, y2) < top + height
		})
	})
}

function touches([x, y]: [number, number], { left, top, width, height }: Box): boolean {
	const inside = x >= left && x <= left + width && y >= top && y <= top + height
	return inside && (x === left || x === left + width || y === top || y === top + height)
}

describe('placeNodes', () => {
	it('keeps the known names in their places, whatever the order of the list', () => {
		expect(placeNodes([{ key: 'mcp' }, { key: 'traefik' }, { key: 'web' }, { key: 'api' }, { key: 'ai' }])).toEqual({
			web: { row: 1, column: 'left' },
			ai: { row: 1, column: 'right' },
			traefik: { row: 2, column: 'full' },
			api: { row: 3, column: 'left' },
			mcp: { row: 3, column: 'right' }
		})
	})

	it('fills the free cells with unknown names in the order of the list', () => {
		expect(placeNodes([{ key: 'browser' }, { key: 'assistant' }, { key: 'traefik' }, { key: 'source' }, { key: 'server' }])).toEqual({
			browser: { row: 1, column: 'left' },
			assistant: { row: 1, column: 'right' },
			traefik: { row: 2, column: 'full' },
			source: { row: 3, column: 'left' },
			server: { row: 3, column: 'right' }
		})
	})

	it('puts the place set in the CMS before a known name', () => {
		const cells = placeNodes([{ key: 'web' }, { key: 'shop', row: 1, column: 'left' }, { key: 'bank', row: 2, column: 'full' }])
		expect(cells.shop).toEqual({ row: 1, column: 'left' })
		expect(cells.bank).toEqual({ row: 2, column: 'full' })
		expect(cells.web).toEqual({ row: 1, column: 'right' })
	})

	it('takes a row or a column alone', () => {
		const cells = placeNodes([{ key: 'a' }, { key: 'b', row: 1 }, { key: 'c', column: 'right' }])
		expect(cells).toEqual({ b: { row: 1, column: 'left' }, c: { row: 1, column: 'right' }, a: { row: 2, column: 'left' } })
	})

	it('never puts two nodes in one cell and leaves no empty row', () => {
		const cells = placeNodes([
			{ key: 'a', row: 2, column: 'left' },
			{ key: 'b', row: 2, column: 'left' },
			{ key: 'c', row: 2, column: 'full' },
			{ key: 'd', row: 7, column: 'full' }
		])
		expect(Object.keys(cells)).toHaveLength(4)
		expect(new Set(Object.values(cells).map(({ row, column }) => `${row} ${column}`)).size).toBe(4)
		expect([...new Set(Object.values(cells).map(cell => cell.row))].sort()).toEqual([1, 2, 3])
	})
})

describe('routeEdges', () => {
	const NODES: Nodes = [
		{ key: 'a', row: 1, column: 'left' },
		{ key: 'b', row: 1, column: 'right' },
		{ key: 'c', row: 2, column: 'left' },
		{ key: 'd', row: 2, column: 'right' },
		{ key: 'wide', row: 3, column: 'full' },
		{ key: 'e', row: 4, column: 'left' },
		{ key: 'f', row: 4, column: 'right' },
		{ key: 'g', row: 5, column: 'left' },
		{ key: 'h', row: 5, column: 'right' },
		{ key: 'last', row: 6, column: 'full' }
	]
	const keys = NODES.map(node => node.key)
	const pairs = keys.flatMap(from => keys.filter(to => to !== from).map(to => ({ from, to })))

	it.each(pairs)('draws $from to $to from box to box and around all others', edge => {
		for (const width of [248, 303, 792]) {
			const { boxes, drawn } = draw(NODES, [edge], width)
			const points = drawn[0]!.points
			expect(crossed(points, boxes)).toEqual([])
			expect(touches(points[0]!, boxes[edge.from]!)).toBe(true)
			expect(touches(points.at(-1)!, boxes[edge.to]!)).toBe(true)
			expect(points.every(([x]) => x >= 0 && x <= width)).toBe(true)
		}
	})

	it('goes straight past an empty cell', () => {
		const nodes: Nodes = [
			{ key: 'a', row: 1, column: 'left' },
			{ key: 'b', row: 2, column: 'right' },
			{ key: 'c', row: 3, column: 'left' }
		]
		expect(draw(nodes, [{ from: 'a', to: 'c' }]).drawn[0]!.points).toHaveLength(2)
	})

	it('leaves out a line to a node that does not exist', () => {
		const { drawn } = draw(NODES, [
			{ from: 'a', to: 'typo' },
			{ from: 'a', to: 'c' }
		])
		expect(drawn.map(({ edge }) => edge.to)).toEqual(['c'])
	})

	it('keeps the longest word of every label inside a drawing on a small phone', () => {
		const width = 248
		const edges = pairs.map(edge => ({ ...edge, label: 'read-only do fronty' }))
		for (const { label } of draw(NODES, edges, width).drawn) {
			const word = 'fronty'.length * 7.2
			const left = label!.left ?? width - label!.right! - word
			expect(left).toBeGreaterThanOrEqual(0)
			expect(left + word).toBeLessThanOrEqual(width)
			expect(label!.top).toBeGreaterThan(0)
		}
	})

	it('moves a label to the other side of its line when it does not fit', () => {
		const { drawn } = draw(NODES, [{ from: 'b', to: 'd', label: 'authenticates' }], 248)
		expect(drawn[0]!.label).toMatchObject({ right: expect.any(Number) })
	})
})

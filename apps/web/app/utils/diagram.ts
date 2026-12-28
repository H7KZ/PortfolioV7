type Column = 'left' | 'right' | 'full'

interface DiagramNode {
	key: string
	row?: number | null
	column?: Column | null
}

interface DiagramEdge {
	from: string
	to: string
	label?: string | null
}

interface Cell {
	row: number
	column: Column
}

export interface Box {
	left: number
	top: number
	width: number
	height: number
}

type Point = [x: number, y: number]

interface Anchor {
	x: number
	/** Middle of the label. */
	y: number
	side: 'left' | 'right' | 'over'
}

export interface DrawnEdge<E> {
	edge: E
	points: Point[]
	/** `left` or `right` is the distance from that edge of the drawing, `top` the middle of the text. */
	label: { text: string; top: number; left?: number; right?: number } | null
}

/** Room left of the boxes for lines that pass a box of full width. */
export const OUTER_LANE = 20

/** Cells of the nodes that most diagrams share. */
const KNOWN: Record<string, Cell> = {
	web: { row: 1, column: 'left' },
	ai: { row: 1, column: 'right' },
	traefik: { row: 2, column: 'full' },
	api: { row: 3, column: 'left' },
	mcp: { row: 3, column: 'right' },
	redis: { row: 4, column: 'left' },
	mysql: { row: 4, column: 'right' },
	scraper: { row: 5, column: 'left' },
	insis: { row: 5, column: 'right' }
}

/** Lines that would share an end or a label place with a neighbour. Fractions are parts of the box width. */
const ANCHORS: Record<string, { from: number; to: number; side: 'left' | 'right' }> = {
	'api>redis': { from: 0.5, to: 0.5, side: 'left' },
	'api>mysql': { from: 0.82, to: 0.22, side: 'right' }
}

/** Width of one character of a label: 0.6 em of the 12 px mono font. */
const CHARACTER = 7.2
/** How far a line runs out of a box before it turns to the outer lane. */
const STUB = 14
/** Keeps lines in the same lane apart. */
const LANE_SHIFTS = [0, 6, -6]

/** A cell for every node: the one set in the CMS, else the one its name is known for, else the next free one. */
export function placeNodes(nodes: DiagramNode[]): Record<string, Cell> {
	const cells: Record<string, Cell> = {}
	const taken = new Set<string>()
	const slots = ({ row, column }: Cell) => (column === 'full' ? ['left', 'right'] : [column]).map(side => `${row} ${side}`)

	function put(key: string, cell: Cell): void {
		if (cells[key] || slots(cell).some(slot => taken.has(slot))) return
		cells[key] = cell
		for (const slot of slots(cell)) taken.add(slot)
	}
	function putFirstFree({ key, row, column }: DiagramNode): void {
		for (let next = row ?? 1; !cells[key] && (!row || next === row); next++) {
			for (const side of column ? [column] : (['left', 'right'] as const)) put(key, { row: next, column: side })
		}
	}

	for (const node of nodes) if (node.row && node.column) put(node.key, { row: node.row, column: node.column })
	for (const node of nodes) if (node.row || node.column) putFirstFree(node)
	for (const { key } of nodes) if (KNOWN[key]) put(key, KNOWN[key])
	for (const { key } of nodes) putFirstFree({ key })

	const rows = [...new Set(Object.values(cells).map(cell => cell.row))].sort((a, b) => a - b)
	return Object.fromEntries(Object.entries(cells).map(([key, cell]) => [key, { ...cell, row: rows.indexOf(cell.row) + 1 }]))
}

function cellsBetween(a: Cell, b: Cell, cells: Record<string, Cell>): Cell[] {
	return Object.values(cells).filter(({ row }) => row > Math.min(a.row, b.row) && row < Math.max(a.row, b.row))
}

/** True when a line has to go around a box of full width, so the drawing needs the outer lane. */
export function needsOuterLane(edges: DiagramEdge[], cells: Record<string, Cell>): boolean {
	return edges.some(({ from, to }) => {
		const a = cells[from]
		const b = cells[to]
		return Boolean(a && b) && cellsBetween(a!, b!, cells).some(cell => cell.column === 'full')
	})
}

/** Keeps a label inside the drawing. It moves closer to the line to stay on one line; if that is not enough it wraps, and only its longest word has to fit. */
function placeLabel(text: string, { x, y, side }: Anchor, width: number): NonNullable<DrawnEdge<unknown>['label']> {
	if (side === 'over') {
		const length = text.length * CHARACTER
		return { text, top: y, left: Math.max(0, Math.min(x - length / 2, width - length - 1)) }
	}
	const word = Math.max(...text.split(/\s|(?<=-)/).map(part => part.length)) * CHARACTER
	const spare = { left: x - word, right: width - x - word }
	const other = side === 'left' ? 'right' : 'left'
	const chosen = spare[side] < 2 && spare[other] >= 2 ? other : side
	const whole = (chosen === 'left' ? x : width - x) - text.length * CHARACTER - 1
	const gap = Math.min(8, Math.max(2, whole >= 2 ? whole : spare[chosen]))
	return chosen === 'left' ? { text, top: y, right: width - x + gap } : { text, top: y, left: x + gap }
}

/** Draws every line around the boxes, from the side of one box to the side of the other. A line without both boxes is left out. */
export function routeEdges<E extends DiagramEdge>(edges: E[], cells: Record<string, Cell>, boxes: Record<string, Box>, width: number): DrawnEdge<E>[] {
	const gridLeft = needsOuterLane(edges, cells) ? OUTER_LANE : 0
	let lanes = 0

	const bottom = (box: Box) => box.top + box.height
	const right = (box: Box) => box.left + box.width
	/** All boxes of a row have the same height. */
	const rowBox = (row: number) => boxes[Object.keys(cells).find(key => cells[key]!.row === row && boxes[key]) ?? '']

	function toLane(box: Box, column: Column, down: boolean, lane: number, outer: boolean): Point[] {
		const edge = down ? bottom(box) : box.top
		// Off the middle of the side, where lines to the neighbour start.
		const y = box.top + box.height * (down ? 0.75 : 0.25)
		if (!outer && column === 'full') return [[lane, edge]]
		if (outer && column === 'right') {
			const x = box.left + box.width / 2
			const turn = edge + (down ? STUB : -STUB)
			return [
				[x, edge],
				[x, turn],
				[lane, turn]
			]
		}
		return [
			[!outer && column === 'left' ? right(box) : box.left, y],
			[lane, y]
		]
	}

	function route(edge: E, a: Cell, b: Cell, from: Box, to: Box): { points: Point[]; anchor: Anchor } {
		if (a.row === b.row) {
			const forward = a.column === 'left'
			const x1 = forward ? right(from) : from.left
			const x2 = forward ? to.left : right(to)
			const y = from.top + from.height / 2
			// Between the boxes there is no room for words, so the label sits in the gap below them, or above the last row.
			const labelY = rowBox(a.row + 1) ? bottom(from) + 12 : a.row > 1 ? from.top - 12 : y
			return {
				points: [
					[x1, y],
					[x2, y]
				],
				anchor: { x: (x1 + x2) / 2, y: labelY, side: 'over' }
			}
		}

		const down = a.row < b.row
		const exit = down ? bottom(from) : from.top
		const entry = down ? to.top : bottom(to)
		const next = rowBox(a.row + (down ? 1 : -1)) ?? to
		const gap = (exit + (down ? next.top : bottom(next))) / 2
		const between = cellsBetween(a, b, cells)
		const column = a.column === 'full' ? b.column : a.column
		const aligned = a.column === b.column || a.column === 'full' || b.column === 'full'

		if (!between.length || (aligned && !between.some(cell => cell.column === 'full' || cell.column === column))) {
			const { from: start, to: end, side } = ANCHORS[`${edge.from}>${edge.to}`] ?? { from: 0.5, to: 0.5, side: 'right' as const }
			// A box of full width is met where the other box sits.
			const fromX = a.column === 'full' ? to.left + to.width * end : from.left + from.width * start
			const toX = b.column === 'full' ? fromX : to.left + to.width * end
			if (Math.abs(fromX - toX) < 1) {
				return {
					points: [
						[fromX, exit],
						[toX, entry]
					],
					anchor: { x: fromX, y: gap, side }
				}
			}
			return {
				points: [
					[fromX, exit],
					[fromX, gap],
					[toX, gap],
					[toX, entry]
				],
				anchor: { x: (fromX + toX) / 2, y: gap - 14, side: 'over' }
			}
		}

		const outer = between.some(cell => cell.column === 'full')
		const lane = (outer ? OUTER_LANE - 12 : (gridLeft + width) / 2) + LANE_SHIFTS[lanes++ % LANE_SHIFTS.length]!
		return {
			points: [...toLane(from, a.column, down, lane, outer), ...toLane(to, b.column, !down, lane, outer).reverse()],
			anchor: { x: lane, y: gap, side: 'right' }
		}
	}

	return edges.flatMap(edge => {
		const [a, b] = [cells[edge.from], cells[edge.to]]
		const [from, to] = [boxes[edge.from], boxes[edge.to]]
		if (!a || !b || !from || !to || a === b) return []
		const { points, anchor } = route(edge, a, b, from, to)
		return [{ edge, points, label: edge.label ? placeLabel(edge.label, anchor, width) : null }]
	})
}

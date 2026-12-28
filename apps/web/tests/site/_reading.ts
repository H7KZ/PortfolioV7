import type { Page } from '@playwright/test'

/**
 * Text a visitor cannot read inside `root`: past the edge of the page, cut by a frame that does not scroll, or printed over other text.
 * Not seen: placeholders, typed values and text from CSS, a word broken in two, and text past the side of a frame that scrolls in either
 * direction, because CSS lets such a frame scroll sideways too. Compare its scrollWidth as well.
 * Not counted: text only for screen readers, text that scrolling brings into view, text shortened with an ellipsis, closed details, and the
 * name beside the logo, which leaves as a whole when the header has no room for it.
 */
export const unreadable = (page: Page, root = 'body'): Promise<string[]> =>
	page.evaluate(selector => {
		interface Line {
			node: Node
			text: string
			left: number
			right: number
			top: number
			bottom: number
		}
		const edge = document.documentElement.clientWidth
		const faults = new Set<string>()
		const lines: Line[] = []
		const walker = document.createTreeWalker(document.querySelector(selector)!, NodeFilter.SHOW_TEXT)

		while (walker.nextNode()) {
			const node = walker.currentNode
			const parent = node.parentElement!
			const text = node.textContent!.trim().slice(0, 40)
			if (!text || parent.closest('.sr-only, script, style, noscript') || !parent.checkVisibility({ visibilityProperty: true })) continue

			// A frame of one pixel is how text only for screen readers is hidden, with or without the class.
			let hidden = false
			const frames: { box: DOMRect; x: string; y: string; ellipsis: boolean; logo: boolean }[] = []
			for (let up: HTMLElement | null = parent; up && up !== document.body; up = up.parentElement) {
				const style = getComputedStyle(up)
				if (style.overflowX === 'visible' && style.overflowY === 'visible') continue
				const box = up.getBoundingClientRect()
				if (box.width <= 1 && box.height <= 1) hidden = true
				frames.push({
					box,
					x: style.overflowX,
					y: style.overflowY,
					ellipsis: style.textOverflow === 'ellipsis' || style.webkitLineClamp !== 'none',
					logo: up.matches('header a > span')
				})
			}

			if (hidden) continue

			const range = document.createRange()
			range.selectNodeContents(node)
			for (const rect of range.getClientRects()) {
				if (rect.width < 2) continue
				const line = { node, text, left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom }
				let seen = true
				let scrollsX = false
				let scrollsY = false
				for (const { box, x, y, ellipsis, logo } of frames) {
					scrollsX ||= x === 'auto' || x === 'scroll'
					scrollsY ||= y === 'auto' || y === 'scroll'
					const wide = !scrollsX && (line.right > box.right + 2 || line.left < box.left - 2)
					const high = !scrollsY && (line.bottom > box.bottom + 2 || line.top < box.top - 2)
					const gone = line.top >= box.bottom - 2 || line.bottom <= box.top + 2 || line.left >= box.right - 2 || line.right <= box.left + 2
					if ((wide || high) && !ellipsis && !(logo && gone)) faults.add(`cut: ${text}`)
					if (gone) seen = false
					line.left = Math.max(line.left, box.left)
					line.right = Math.min(line.right, box.right)
					line.top = Math.max(line.top, box.top)
					line.bottom = Math.min(line.bottom, box.bottom)
				}
				if (!seen) continue
				if (!scrollsX && (line.right > edge + 1 || line.left < -1)) faults.add(`past the edge: ${text}`)
				lines.push(line)
			}
		}

		// Line boxes of tight headings touch each other, so only a deep overlap makes text unreadable.
		lines.sort((a, b) => a.top - b.top)
		lines.forEach((a, index) => {
			for (let next = index + 1; next < lines.length && lines[next]!.top < a.bottom; next++) {
				const b = lines[next]!
				if (a.node === b.node) continue
				const width = Math.min(a.right, b.right) - Math.max(a.left, b.left)
				const height = Math.min(a.bottom, b.bottom) - b.top
				if (width > 4 && height > 0.45 * Math.min(a.bottom - a.top, b.bottom - b.top)) faults.add(`over each other: ${a.text} / ${b.text}`)
			}
		})
		return [...faults]
	}, root)

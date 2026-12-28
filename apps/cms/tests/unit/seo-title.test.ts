import { expect, it } from 'vitest'
import { seoTitle } from '../../src/seo-title'

it('makes the title of a page without the full stop at its end', () => {
	expect(seoTitle('Ohlídáme.')).toBe('Ohlídáme · Jan Komínek')
	expect(seoTitle('Node.js in 2026')).toBe('Node.js in 2026 · Jan Komínek')
	expect(seoTitle(undefined)).toBe('Jan Komínek')
})

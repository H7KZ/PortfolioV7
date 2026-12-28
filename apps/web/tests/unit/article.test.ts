import { describe, expect, it } from 'vitest'
import { articleHtml, formatDay, postFacts } from '../../app/utils/article'

const picture = (width: number, height: number) =>
	`<div class="flex justify-center items-center mb-16"><img src="/media/a.webp" width="${width}" height="${height}" alt="A form" class="w-3/4 object-cover" /></div>`

const codeBlock = (file: string) =>
	`<div class="code-block"><div class="code-bar"><span class="code-file">${file}</span>` +
	`<button type="button" class="code-copy" data-copied="copied">copy</button></div><pre><code>x</code></pre></div>`

describe('articleHtml', () => {
	it('scales a tall picture down and keeps its ratio', () => {
		expect(articleHtml(picture(1120, 1120))).toContain('width="560" height="560"')
	})

	it('keeps the size of a picture that fits', () => {
		expect(articleHtml(picture(900, 400))).toContain('width="900" height="400"')
	})

	it('loads pictures late and drops the stored classes that crop them', () => {
		const html = articleHtml(picture(900, 400))
		expect(html).toContain('<img loading="lazy"')
		expect(html).not.toContain('object-cover')
		expect(html).toContain('alt="A form"')
	})

	it('leaves a picture without a size as it is', () => {
		expect(articleHtml('<img src="/media/a.svg" alt="" />')).toBe('<img loading="lazy" decoding="async" src="/media/a.svg" alt="" />')
	})

	it('names every copy button after its file', () => {
		const html = articleHtml(codeBlock('.env') + codeBlock('a &quot;b&quot;.yml'))
		expect(html).toContain('aria-label="copy .env" data-copied="copied">copy</button>')
		expect(html).toContain('aria-label="copy a &quot;b&quot;.yml"')
	})

	it('has nothing to show for an empty field', () => {
		expect(articleHtml(null)).toBe('')
	})
})

describe('dates of a post', () => {
	const post = { updatedOn: '2026-12-24T00:00:00.000Z', readingTime: 8 }

	it('writes the update as a month in both languages', () => {
		expect(postFacts(post, { updatedLabel: 'updated', minutesLong: 'min read' }, 'en')).toEqual(['updated Dec\u00a02026', '8\u00a0min read'])
		expect(postFacts(post, { updatedLabel: 'aktualizováno', minutesLong: 'min čtení' }, 'cs')).toEqual(['aktualizováno 12/2026', '8\u00a0min čtení'])
	})

	it('leaves out what the CMS does not have', () => {
		expect(postFacts(post, { updatedLabel: null, minutesLong: 'min read' }, 'en')).toEqual(['8\u00a0min read'])
		expect(postFacts({ updatedOn: null, readingTime: null }, { updatedLabel: 'updated', minutesLong: 'min read' }, 'en')).toEqual([])
	})

	it('writes a full date', () => {
		expect(formatDay('2025-02-21T00:00:00.000Z', 'en')).toBe('21\u00a0Feb\u00a02025')
		expect(formatDay('2026-11-01T00:00:00.000Z', 'cs')).toBe('1.\u00a011.\u00a02026')
	})
})

describe('pictures that open in full size', () => {
	it('link to their file and say what they open', () => {
		const html = articleHtml(picture(1120, 1120), 'Open full size')
		expect(html).toMatch(/<a href="\/media\/a\.webp" aria-label="Open full size: A form"><img [^>]*alt="A form"[^>]*><\/a><\/div>$/)
	})

	it('are named by the label alone without an alt text, and the label cannot break out of the attribute', () => {
		expect(articleHtml('<img src="/media/a.webp" alt="" />', 'Open "full" & wide')).toContain('aria-label="Open &quot;full&quot; &amp; wide"><img')
	})

	it('stay plain pictures without a label', () => {
		expect(articleHtml(picture(900, 400), null)).not.toContain('<a ')
		expect(articleHtml(picture(900, 400), '')).not.toContain('<a ')
	})
})

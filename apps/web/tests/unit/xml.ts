const TOKEN = /<\?xml [^<>]*\?>|<(\/?)([a-zA-Z][\w:-]*)((?:\s+[\w:-]+="[^"<]*")*)\s*(\/?)>|([^<]+)/y
const ENTITY = /&(?:amp|lt|gt|quot|apos);/g
const NOT_ALLOWED = /[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/u

const decode = (text: string) => text.replace(ENTITY, entity => ({ '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'" })[entity]!)

/** Reads XML as strictly as a feed reader does: throws on the first thing that is not well formed. Returns the text of every element by its name. */
export function parseXml(xml: string): Record<string, string[]> {
	const bad = NOT_ALLOWED.exec(xml)
	if (bad) throw new Error(`character U+${bad[0].codePointAt(0)!.toString(16)} at ${bad.index}`)

	const texts: Record<string, string[]> = {}
	const open: { name: string; text: string }[] = []
	let roots = 0
	TOKEN.lastIndex = 0
	while (TOKEN.lastIndex < xml.length) {
		const at = TOKEN.lastIndex
		const token = TOKEN.exec(xml)
		if (!token) throw new Error(`not well formed at ${at}: ${xml.slice(at, at + 40)}`)
		const [, closing, name, attributes = '', empty, text] = token
		if ((text ?? attributes).replace(ENTITY, '').includes('&')) throw new Error(`bare & in ${token[0]}`)
		if (text !== undefined) {
			if (open.length > 0) open.at(-1)!.text += text
			else if (text.trim()) throw new Error(`text outside the root: ${text}`)
		} else if (closing) {
			const element = open.pop()
			if (element?.name !== name) throw new Error(`</${name}> closes <${element?.name}>`)
			;(texts[name!] ??= []).push(decode(element!.text))
		} else if (name && !empty) {
			if (open.length === 0) roots++
			open.push({ name, text: '' })
		}
	}
	if (open.length > 0 || roots !== 1) throw new Error('not one closed root')
	return texts
}

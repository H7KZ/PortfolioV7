import { createHash } from 'node:crypto'

/** Styles stay inline: accent colours and image ratios are style attributes with values from the CMS. */
export function csp(scripts: string[] = []): string {
	return [
		"default-src 'self'",
		["script-src 'self'", ...scripts].join(' '),
		"style-src 'self' 'unsafe-inline'",
		"img-src 'self'",
		"frame-src 'none'",
		"object-src 'none'",
		"base-uri 'none'",
		"form-action 'self'",
		"frame-ancestors 'none'"
	].join('; ')
}

/**
 * Reads tag by tag, as a browser does. Text from the CMS also reaches the head, as a title, an attribute or JSON,
 * and a script tag inside such text is not a script.
 */
const TAG = /<!--[\s\S]*?-->|<(script|style|title)\b((?:"[^"]*"|'[^']*'|[^'">])*)>([\s\S]*?)<\/\1\s*>|<[a-z/!](?:"[^"]*"|'[^']*'|[^'">])*>/gi

export function inlineScriptHashes(html: string): string[] {
	return [...html.matchAll(TAG)]
		.filter(([, tag, attributes = '']) => tag?.toLowerCase() === 'script' && !/\ssrc=|\stype="application\/(ld\+)?json"/i.test(attributes))
		.map(([, , , code = '']) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`)
}

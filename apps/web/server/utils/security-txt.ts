import type { H3Event } from 'h3'

const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000

export async function securityTxt(event: H3Event): Promise<string> {
	const { email } = await content().site()
	const { builtAt, public: config } = useRuntimeConfig()
	// A release is the moment somebody last looked after the site, so a site nobody releases any more stops vouching for this contact.
	const expires = new Date(Date.parse(builtAt) + ONE_YEAR_MS)
	return sendText(
		event,
		[
			`Contact: mailto:${email}`,
			`Expires: ${expires.toISOString()}`,
			'Preferred-Languages: en, cs',
			`Canonical: ${config.siteUrl}/.well-known/security.txt`,
			''
		].join('\n')
	)
}

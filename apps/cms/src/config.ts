export const isProduction = process.env.NODE_ENV === 'production'

function list(value: string | undefined): string[] {
	return (value ?? '')
		.split(',')
		.map(item => item.trim())
		.filter(Boolean)
}

function urls(name: string, fallback: string): string[] {
	const values = list(process.env[name] ?? fallback)
	const wrong = values.filter(value => !/^https?:\/\//.test(value) || !URL.canParse(value))
	if (wrong.length > 0) throw new Error(`${name} needs full addresses with http:// or https://, not: ${wrong.join(', ')}`)
	return values
}

function required(name: string, fallback: string): string {
	const value = process.env[name]
	if (value) return value
	if (isProduction) missing.push(name)
	return fallback
}

const missing: string[] = []

export const config = {
	databaseUri: required('DATABASE_URI', 'postgres://portfolio:portfolio@127.0.0.1:45432/portfolio'),
	payloadSecret: required('PAYLOAD_SECRET', 'local-development-secret'),
	cmsUrl: required('CMS_URL', 'http://localhost:43000'),
	siteUrl: required('SITE_URL', 'http://localhost:45173'),
	previewSecret: required('PREVIEW_SECRET', 'local-preview-secret'),
	revalidateSecret: required('REVALIDATE_SECRET', 'local-revalidate-secret'),
	revalidateUrls: urls('REVALIDATE_URLS', isProduction ? '' : 'http://localhost:45173/_internal/revalidate'),
	/** Not required: without them messages are still stored, and the missing ping raises the alarm. */
	discordWebhookUrl: process.env.DISCORD_WEBHOOK_URL ?? '',
	contactPingUrl: process.env.CONTACT_PING_URL ?? '',
	/** The keys the web signs in with. Set on the two website accounts at every start. */
	readApiKey: process.env.CMS_READ_API_KEY ?? '',
	contactApiKey: process.env.CMS_CONTACT_API_KEY ?? '',
	mediaDir: process.env.MEDIA_DIR ?? ''
}

if (missing.length > 0 && process.env.PAYLOAD_SKIP_ENV_CHECK !== '1') {
	throw new Error(`Missing required environment variables: ${missing.join(', ')}`)
}

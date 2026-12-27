/**
 * Turns an empty local database into the full site: tables, sign-ins, starting content, then the V7 copy and images.
 *
 *   pnpm setup:local
 *
 * Reads DATABASE_URI and MEDIA_DIR like the CMS does. Safe to run again: it then only applies new migrations and
 * new copy. Production is reached through a tunnel on 127.0.0.1 too, so a local address alone proves nothing. The
 * script therefore only touches a database it created itself (it leaves a comment on it) or one without any tables.
 */
import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { getPayload, type Payload } from 'payload'
import { config as env } from '../src/config'
import config from '../src/payload.config'

type Locale = 'en' | 'cs'
type Json = Record<string, unknown>
type GlobalSlug = Parameters<Payload['updateGlobal']>[0]['slug']

const MARK = 'portfolio local setup'
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]']
const LOCALES: Locale[] = ['en', 'cs']
/** Globals with drafts; without a status they stay unpublished. */
const DRAFTED = new Set<GlobalSlug>(['home', 'resume', 'blog', 'contact', 'privacy', 'terms', 'navigation', 'footer'])
const dirname = path.dirname(fileURLToPath(import.meta.url))
const REDESIGN = path.resolve(dirname, '../../../docs/redesign')
const BASE_CONTENT = path.join(REDESIGN, 'content/base')
const BASE_ASSETS = path.join(REDESIGN, 'assets/base')

function stop(reason: string): never {
	console.error(`setup-local: ${reason}`)
	process.exit(1)
}

function log(message: string): void {
	console.log(`setup-local: ${message}`)
}

if (process.env.NODE_ENV === 'production') stop('NODE_ENV is production, this script is for a local database only.')
const database = new URL(env.databaseUri)
if (!LOCAL_HOSTS.includes(database.hostname)) stop(`${database.hostname} is not a local database.`)

process.env.PAYLOAD_DISABLE_JOBS = '1'
// Hundreds of writes would each call every site. They are told once, at the end.
const sites = env.revalidateUrls.splice(0)
const payload = await getPayload({ config })
const pool = (payload.db as unknown as { pool: { query(sql: string): Promise<{ rows: Json[] }> } }).pool

const { rows } = await pool.query(
	`select shobj_description(oid, 'pg_database') as mark, current_database() as name,
	 (select count(*)::int from information_schema.tables where table_schema = 'public') as tables
	 from pg_database where datname = current_database()`
)
const { mark, name, tables } = rows[0] as { mark: string | null; name: string; tables: number }
if (mark !== MARK) {
	if (tables > 0) stop(`${name} on port ${database.port} has ${tables} tables and was not made by this script. Use an empty database.`)
	// Payload renames a file whose name is taken, and pages would then ask for a file that is not in the database.
	const mediaDir = env.mediaDir || path.resolve(dirname, '../media')
	const files = await fs.readdir(mediaDir).catch(() => [])
	if (files.length > 0) stop(`${mediaDir} already holds ${files.length} files. Point MEDIA_DIR at an empty folder.`)
	await pool.query(`comment on database "${name.replaceAll('"', '""')}" is '${MARK}'`)
}

await payload.db.migrate()

const users = [
	{ email: 'admin@admin.com', role: 'admin', password: 'admin' },
	{ email: 'reader@portfolio.internal', role: 'reader', apiKey: process.env.CMS_READ_API_KEY ?? 'local-reader-key-0000000000000000' },
	{ email: 'contact@portfolio.internal', role: 'contact', apiKey: process.env.CMS_CONTACT_API_KEY ?? 'local-contact-key-000000000000000' }
] as const
for (const user of users) {
	const found = await payload.find({ collection: 'users', where: { email: { equals: user.email } }, limit: 1, depth: 0 })
	if (found.docs[0]) continue
	const access = 'apiKey' in user ? { enableAPIKey: true, apiKey: user.apiKey, password: randomBytes(32).toString('base64url') } : { password: user.password }
	await payload.create({ collection: 'users', data: { email: user.email, role: user.role, ...access } })
	log(`user ${user.email} (${user.role})`)
}

const { docs: posts } = await payload.find({ collection: 'posts', where: { slug: { like: 'traefik' } }, limit: 1, depth: 0 })
if (!posts[0]) await importBase()

async function importBase(): Promise<void> {
	const media = new Map<string, number>()
	for (const filename of await fs.readdir(BASE_ASSETS)) {
		const data = await fs.readFile(path.join(BASE_ASSETS, filename))
		const doc = await payload.create({ collection: 'media', data: {}, file: { data, mimetype: 'image/webp', name: filename, size: data.length } })
		media.set(filename, Number(doc.id))
	}

	/** The files name an upload as `{ "$media": "<filename>" }`, because ids differ in every database. */
	const withMedia = (value: unknown): unknown => {
		if (Array.isArray(value)) return value.map(withMedia)
		if (typeof value !== 'object' || value === null) return value
		const record = value as Json
		if (typeof record.$media === 'string') return media.get(record.$media) ?? stop(`${record.$media} is not in ${BASE_ASSETS}`)
		return Object.fromEntries(Object.entries(record).map(([key, nested]) => [key, withMedia(nested)]))
	}
	const read = async (file: string) => withMedia(JSON.parse(await fs.readFile(path.join(BASE_CONTENT, file), 'utf8'))) as Json

	const globals = (await read('globals.json')) as Record<GlobalSlug, Record<Locale, Json>>
	for (const [slug, copy] of Object.entries(globals) as [GlobalSlug, Record<Locale, Json>][]) {
		let english: unknown = null
		for (const locale of LOCALES) {
			const data = { ...(withRowIds(english, copy[locale]) as Json), ...(DRAFTED.has(slug) ? { _status: 'published' } : {}) }
			const saved = await payload.updateGlobal({ slug, locale, data: data as never, depth: 0 })
			if (locale === 'en') english = saved
		}
		log(`global ${slug}`)
	}

	const post = await read('post-traefik.en.json')
	await payload.create({ collection: 'posts', locale: 'en', data: { ...post, _status: 'published' } as never, depth: 0 })
	log(`post ${String(post.slug)}`)
}

/** Array rows of the two languages belong together through their id, which only exists once the English rows are saved. */
function withRowIds(stored: unknown, next: unknown): unknown {
	if (Array.isArray(next) && Array.isArray(stored)) {
		return next.map((row, index) => {
			const match = stored[index] as Json | undefined
			return typeof row === 'object' && row !== null && match?.id ? { ...(withRowIds(match, row) as Json), id: match.id } : row
		})
	}
	if (typeof next !== 'object' || next === null || typeof stored !== 'object' || stored === null || 'root' in next) return next
	return Object.fromEntries(Object.entries(next).map(([key, value]) => [key, withRowIds((stored as Json)[key], value)]))
}

log('writing the V7 copy and images')
const seed = spawnSync('pnpm', ['run', 'seed:v7'], {
	cwd: path.resolve(dirname, '..'),
	stdio: 'inherit',
	shell: process.platform === 'win32',
	env: { ...process.env, DATABASE_URI: env.databaseUri, SEED_V7_ALLOW_REMOTE: '1', REVALIDATE_URLS: '' }
})
if (seed.status !== 0) stop('the V7 seed failed, see above.')
// A site that is not running has nothing cached.
await Promise.allSettled(sites.map(url => fetch(url, { method: 'POST', headers: { 'x-revalidate-secret': env.revalidateSecret } })))
log(`done, sign in at ${env.cmsUrl}/admin with ${users[0].email} / ${users[0].password}`)
process.exit(0)

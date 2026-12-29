import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { sql, type PostgresAdapter } from '@payloadcms/db-postgres'
import { createLocalReq, handleEndpoints, type CollectionSlug, type GlobalSlug, type Payload } from 'payload'
import sharp from 'sharp'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

/** Content, files and roles on a real Postgres. Uses only the database `portfolio_content_test` of TEST_DATABASE_SERVER and empties it first. */
const KEYS = { admin: 'admin-key-of-the-test', reader: 'reader-key-of-the-test', contact: 'contact-key-of-the-test' }
const WEB = 'http://127.0.0.1:1/_internal/revalidate'

type Doc = Record<string, unknown> & { id: number }
type Who = keyof typeof KEYS | 'nobody'

let payload: Payload
let mediaDir: string
let renderStoredHtml: typeof import('../../src/rich-text/stored-html').renderStoredHtml
let refreshStoredHtml: typeof import('../../src/rich-text/refresh').refreshStoredHtml
let findUses: typeof import('../../src/media/usage').findUses
let told: string[] = []

beforeAll(async () => {
	mediaDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cms-media-'))
	Object.assign(process.env, {
		DATABASE_URI: new URL('/portfolio_content_test', process.env.TEST_DATABASE_SERVER).href,
		MEDIA_DIR: mediaDir,
		REVALIDATE_URLS: WEB,
		PAYLOAD_DISABLE_JOBS: '1',
		PAYLOAD_DROP_DATABASE: 'true'
	})
	vi.stubGlobal('fetch', async (url: string) => {
		told.push(url)
		return new Response('OK')
	})
	const [{ getPayload }, { default: config }, { migrations }] = await Promise.all([
		import('payload'),
		import('../../src/payload.config'),
		import('../../src/migrations')
	])
	;({ renderStoredHtml } = await import('../../src/rich-text/stored-html'))
	;({ refreshStoredHtml } = await import('../../src/rich-text/refresh'))
	;({ findUses } = await import('../../src/media/usage'))
	payload = await getPayload({ config })
	await payload.db.migrate({ migrations: migrations as never })
	for (const [role, apiKey] of Object.entries(KEYS)) {
		const data = { email: `${role}@test.internal`, password: crypto.randomUUID(), role: role as 'admin', enableAPIKey: true, apiKey }
		await payload.create({ collection: 'users', data })
	}
}, 120_000)
afterAll(async () => {
	await payload?.destroy()
	await fs.rm(mediaDir, { recursive: true, force: true })
})
beforeEach(() => void (told = []))

async function call(method: string, address: string, body?: object, who: Who = 'admin', file?: { data: Buffer; name: string; type?: string }) {
	const headers: Record<string, string> = who === 'nobody' ? {} : { authorization: `users API-Key ${KEYS[who]}` }
	let sent: BodyInit | undefined
	if (file) {
		sent = new FormData()
		sent.append('file', new Blob([new Uint8Array(file.data)], { type: file.type ?? 'image/jpeg' }), file.name)
		sent.append('_payload', JSON.stringify(body ?? {}))
	} else if (body) {
		headers['content-type'] = 'application/json'
		sent = JSON.stringify(body)
	}
	const response = await handleEndpoints({
		config: payload.config,
		request: new Request(`http://localhost:43000/api${address}`, { method, headers, body: sent })
	})
	const answer = (await response.json()) as { doc?: Doc; message?: string; errors?: { message: string }[] }
	return { status: response.status, doc: answer.doc as Doc, error: answer.errors?.[0]?.message ?? '', answer: answer as Record<string, unknown> }
}

const text = (...children: object[]) => ({ root: { type: 'root', version: 1, direction: null, format: '', indent: 0, children } })
const words = (value: string) => ({ type: 'text', version: 1, text: value, format: 0, detail: 0, mode: 'normal', style: '' })
const paragraph = (...children: object[]) => ({ type: 'paragraph', version: 1, direction: null, format: '', indent: 0, textFormat: 0, children })
const showing = (id: number) => ({ type: 'upload', version: 3, format: '', id: '0123456789abcdef01234567', fields: null, relationTo: 'media', value: id })
const linking = (url: string) => ({
	type: 'link',
	version: 3,
	direction: null,
	format: '',
	indent: 0,
	id: '0123456789abcdef01234568',
	fields: { linkType: 'custom', newTab: false, url },
	children: [words('here')]
})

let next = 0
const DATE = '2026-12-01T00:00:00.000Z'
const REQUIRED = {
	posts: () => ({ title: 'A post', slug: `post-${++next}`, date: DATE }),
	projects: () => ({ title: 'A project', slug: `project-${++next}`, date: DATE }),
	pages: () => ({ title: 'A page', slug: `page-${++next}`, label: 'Page', language: 'both' })
}
type Addressed = keyof typeof REQUIRED
const PREFIX = { posts: '/blog/', projects: '/projects/', pages: '/' }
const ADDRESSED = Object.keys(REQUIRED) as Addressed[]

async function publish(collection: Addressed, data: object = {}): Promise<Doc> {
	const { status, doc, error } = await call('POST', `/${collection}?locale=en`, { ...REQUIRED[collection](), ...data, _status: 'published' })
	expect(error).toBe('')
	expect(status).toBe(201)
	return doc
}
const jpeg = (background: string, width = 900) =>
	sharp({ create: { width, height: 60, channels: 3, background } })
		.jpeg()
		.toBuffer()
async function upload(data: Buffer, name = 'photo.jpg', type?: string): Promise<Doc> {
	const { status, doc, error } = await call('POST', '/media', {}, 'admin', { data, name, type })
	expect(error).toBe('')
	expect(status).toBe(201)
	return doc
}
const visible = async (collection: Addressed, id: number) => (await payload.findByID({ collection, id, depth: 0, draft: false, trash: true })) as unknown as Doc
const redirects = async () => {
	const { docs } = await payload.find({ collection: 'redirects', pagination: false, sort: 'id' })
	return docs.map(({ from, to }) => `${from} > ${to}`)
}
const versionsOf = async (collection: Addressed, id: number) =>
	(await payload.findVersions({ collection, where: { parent: { equals: id } }, sort: 'createdAt', pagination: false })).docs as unknown as {
		id: number
		version: Doc
	}[]

describe.each(ADDRESSED)('%s', collection => {
	const address = (slug: unknown) => `${PREFIX[collection]}${slug as string}`

	it('redirect their old address, and not when an old version only becomes a draft', async () => {
		const doc = await publish(collection)
		const [first, second] = [doc.slug as string, `${doc.slug as string}-new`]
		await call('PATCH', `/${collection}/${doc.id}?locale=en`, { slug: second, _status: 'published' })
		expect(await redirects()).toContain(`${address(first)} > ${address(second)}`)

		const old = (await versionsOf(collection, doc.id)).find(({ version }) => version.slug === first)!
		const before = await redirects()
		expect((await call('POST', `/${collection}/versions/${old.id}?draft=true`)).status).toBe(200)
		expect(await redirects()).toEqual(before)
		expect(await visible(collection, doc.id)).toMatchObject({ slug: second, _status: 'published' })

		expect((await call('POST', `/${collection}/versions/${old.id}`)).status).toBe(200)
		expect((await visible(collection, doc.id)).slug).toBe(first)
		expect(await redirects()).toContain(`${address(second)} > ${address(first)}`)
		expect((await redirects()).some(row => row.startsWith(`${address(first)} >`))).toBe(false)
	})

	it('come back from the bin at their address, whatever it was sent to meanwhile', async () => {
		const doc = await publish(collection)
		expect((await call('PATCH', `/${collection}/${doc.id}`, { deletedAt: new Date().toISOString() })).status).toBe(200)
		await payload.create({ collection: 'redirects', data: { from: address(doc.slug), to: '/resume' } })
		const back = await call('PATCH', `/${collection}/${doc.id}?trash=true`, { deletedAt: null, _status: 'published' })
		expect(back.status).toBe(200)
		expect(await visible(collection, doc.id)).toMatchObject({ slug: doc.slug, _status: 'published', deletedAt: null })
		expect((await redirects()).some(row => row.startsWith(`${address(doc.slug)} >`))).toBe(false)
	})

	it('need an English title to be published', async () => {
		const answer = await call('POST', `/${collection}?locale=cs`, { ...REQUIRED[collection](), title: 'Jen česky', _status: 'published' })
		expect(answer).toMatchObject({ status: 400, error: expect.stringMatching(/English title is missing/) })
	})
})

it('a draft that saves itself does not call the web, one that is saved by hand does', async () => {
	const post = await publish('posts')
	await vi.waitFor(() => expect(told).toHaveLength(1))
	await call('PATCH', `/posts/${post.id}?locale=en&draft=true&autosave=true`, { title: 'Typing', _status: 'draft' })
	await new Promise(resolve => setTimeout(resolve, 100))
	expect(told).toHaveLength(1)
	await call('PATCH', `/posts/${post.id}?locale=en&draft=true`, { title: 'Typed', _status: 'draft' })
	await vi.waitFor(() => expect(told).toHaveLength(2))
})

describe('a file', () => {
	it('gets another name with another content, also after the first one is gone', async () => {
		const first = await upload(await jpeg('#111'))
		const replaced = await call('PATCH', `/media/${first.id}`, {}, 'admin', { data: await jpeg('#222'), name: 'photo.jpg' })
		const twice = await call('PATCH', `/media/${first.id}`, {}, 'admin', { data: await jpeg('#333'), name: 'photo.jpg' })
		await call('DELETE', `/media/${first.id}`)
		const again = await upload(await jpeg('#444'))
		const names = [first, replaced.doc, twice.doc, again].map(({ filename }) => filename as string)
		expect(new Set(names).size).toBe(4)
		for (const name of names) expect(name).toMatch(/^photo-[0-9a-f]{8}\.jpg$/)
		const kept = (await fs.readdir(mediaDir)).filter(name => name.startsWith('photo-'))
		expect(kept.sort()).toEqual([again.filename, (again.formats as Record<string, string>).webp800].sort())
	})

	it('can be uploaded twice, and each copy lives on without the other', async () => {
		const data = await jpeg('#555')
		const [one, two] = [await upload(data, 'twice.jpg'), await upload(data, 'twice.jpg')]
		expect(two.filename).not.toBe(one.filename)
		await call('DELETE', `/media/${one.id}`)
		const files = await fs.readdir(mediaDir)
		expect(files).toContain(two.filename)
		expect(files).toContain((two.formats as Record<string, string>).webp800)
		expect(files).not.toContain(one.filename)
	})

	it('is named after what it is', async () => {
		expect(await upload(await jpeg('#666'), 'camera.jfif')).toMatchObject({ filename: expect.stringMatching(/^camera-.{8}\.jpg$/), mimeType: 'image/jpeg' })
		expect(await upload(await jpeg('#667'), 'nothing', '')).toMatchObject({ filename: expect.stringMatching(/\.jpg$/), mimeType: 'image/jpeg' })
		const film = await fs.readFile(path.resolve(import.meta.dirname, '../../../../docs/redesign/assets/ohlidame-tour.mp4'))
		expect(await upload(film, 'film.png', 'image/png')).toMatchObject({ filename: expect.stringMatching(/^film-.{8}\.mp4$/), mimeType: 'video/mp4' })
	})

	it('is found everywhere it is used, and then neither deleted nor replaced under a link', async () => {
		const file = await upload(await jpeg('#777'), 'used.jpg')
		const url = `/media/${file.filename as string}`
		const live = await publish('posts', { title: 'Live', content: text(showing(file.id)) })
		await call('PATCH', `/posts/${live.id}?locale=en&draft=true`, {
			title: 'Live',
			content: text(paragraph(words('Gone from the draft'))),
			_status: 'draft'
		})
		const draft = await publish('projects', { title: 'Later' })
		await call('PATCH', `/projects/${draft.id}?locale=en&draft=true`, { thumbnail: file.id, _status: 'draft' })
		const binned = await publish('pages', { title: 'Old', content: text(paragraph(linking(url))) })
		await call('PATCH', `/pages/${binned.id}`, { deletedAt: new Date().toISOString() })

		const req = await createLocalReq({}, payload)
		const uses = await findUses(req, { id: file.id, filename: file.filename as string })
		expect(uses).toHaveLength(3)
		expect(uses.join('\n')).toMatch(/^Post "Live", \S.*\nPage "Old", .* \(in the bin\)$|Project "Later", Main picture \(draft\)/m)
		expect(uses.join('\n')).toContain('Project "Later", Main picture (draft)')
		expect(uses.join('\n')).toContain('(in the bin)')

		expect(await call('DELETE', `/media/${file.id}`)).toMatchObject({
			status: 400,
			error: expect.stringMatching(/was not deleted, because it is still used in .*"Later".*"Live".*"Old"/)
		})
		const replacing = await call('PATCH', `/media/${file.id}`, {}, 'admin', { data: await jpeg('#778'), name: 'used.jpg' })
		expect(replacing).toMatchObject({ status: 400, error: expect.stringMatching(/is linked by its address.* Linked in Page "Old"/) })
		expect(replacing.error).not.toContain('Live')
		expect(await fs.readdir(mediaDir)).toContain(file.filename)
	})

	it('that is replaced or described anew changes in the articles that show it', async () => {
		const file = await upload(await jpeg('#888'), 'shown.jpg')
		const post = await publish('posts', { content: text(showing(file.id)) })
		const html = async () => (await visible('posts', post.id)).contentHtml as string
		expect(await html()).toContain(`/media/${file.filename as string}`)
		await call('PATCH', `/media/${file.id}?locale=en`, { alt: 'A grey picture' })
		expect(await html()).toContain('alt="A grey picture"')
		const { doc } = await call('PATCH', `/media/${file.id}?locale=en`, {}, 'admin', { data: await jpeg('#889'), name: 'shown.jpg' })
		expect(doc.filename).not.toBe(file.filename)
		expect(await html()).toContain(`/media/${doc.filename as string}`)
		expect(await html()).not.toContain(file.filename)
	})
})

describe('the stored HTML of articles', () => {
	const run = (query: ReturnType<typeof sql>) => (payload.db as unknown as PostgresAdapter).drizzle.execute(query)
	const stored = async (id: number) =>
		(
			await run(
				sql`select p.updated_at, l.content_html as html from posts p join posts_locales l on l._parent_id = p.id where p.id = ${id} and l._locale = 'en'`
			)
		).rows[0] as { updated_at: string; html: string }
	const versionHtml = async (id: number) =>
		(
			await run(
				sql`select l.version_content_html as html from _posts_v v join _posts_v_locales l on l._parent_id = v.id where v.parent_id = ${id} and l._locale = 'en'`
			)
		).rows as { html: string }[]

	it('is rendered again in documents and versions where it differs, and nowhere else', async () => {
		const [post, other] = [
			await publish('posts', { content: text(paragraph(words('Text'))) }),
			await publish('posts', { content: text(paragraph(words('Other'))) })
		]
		const req = await createLocalReq({}, payload)
		expect(await renderStoredHtml(req)).toEqual([])
		const [good, untouched, count] = [await stored(post.id), await stored(other.id), (await versionsOf('posts', post.id)).length]
		await run(sql`update posts_locales set content_html = '<p>old</p>' where _parent_id = ${post.id}`)
		await run(
			sql`update _posts_v_locales set version_content_html = '<p>old</p>' where _parent_id in (select id from _posts_v where parent_id = ${post.id})`
		)

		expect(await renderStoredHtml(req, { dryRun: true })).toHaveLength(1 + count)
		expect((await stored(post.id)).html).toBe('<p>old</p>')
		expect(await renderStoredHtml(req)).toHaveLength(1 + count)
		expect(await stored(post.id)).toEqual(good)
		expect(await versionHtml(post.id)).toEqual(Array.from({ length: count }, () => ({ html: good.html })))
		expect(await stored(other.id)).toEqual(untouched)
		expect(await versionsOf('posts', post.id)).toHaveLength(count)
	})

	it('is brought up to date after a start, in one run at a time, and then the web is told', async () => {
		const post = await publish('posts', { content: text(paragraph(words('Start'))) })
		const { html } = await stored(post.id)
		await vi.waitFor(() => expect(told).toHaveLength(1))
		told = []
		await refreshStoredHtml(payload)
		expect(told).toEqual([])

		await run(sql`update posts_locales set content_html = '<p>old</p>' where _parent_id = ${post.id}`)
		const first = refreshStoredHtml(payload)
		expect(refreshStoredHtml(payload)).toBe(first)
		await first
		expect((await stored(post.id)).html).toBe(html)
		expect(told).toEqual([WEB])
	})

	it('never takes the place of what somebody saves during the run', async () => {
		const post = await publish('posts', { content: text(paragraph(words('Before'))) })
		await run(sql`update posts_locales set content_html = '<p>old</p>' where _parent_id = ${post.id}`)
		const { renderRichText } = await import('../../src/rich-text/render')
		const newer = text(paragraph(words('Saved meanwhile')))
		const newerHtml = await renderRichText(newer as never, await createLocalReq({}, payload))
		const db = (payload.db as unknown as PostgresAdapter).drizzle
		const execute = db.execute.bind(db)
		let isSaved = false
		const spy = vi.spyOn(db, 'execute').mockImplementation((async (query: never) => {
			const result = await execute(query)
			const rows = (result as unknown as { rows: { html?: string }[] }).rows
			if (!isSaved && rows.some(row => row.html === '<p>old</p>')) {
				isSaved = true
				await execute(
					sql`update posts_locales set content = ${JSON.stringify(newer)}::jsonb, content_html = ${newerHtml} where _parent_id = ${post.id}`
				)
			}
			return result
		}) as never)
		await refreshStoredHtml(payload)
		spy.mockRestore()
		expect(isSaved).toBe(true)
		expect((await stored(post.id)).html).toBe(newerHtml)
	})
})

describe('only an admin changes content', () => {
	it('in every collection', async () => {
		const created: Partial<Record<CollectionSlug, object>> = {
			services: { title: 'A service', description: 'Text' },
			testimonials: { name: 'Jana', initials: 'JN', role: 'Boss', quote: 'Good' },
			experience: { kind: 'work', role: 'Engineer', organization: 'Firm', dates: '2026' },
			redirects: { from: '/a-very-old-page', to: '/resume' }
		}
		for (const [collection, data] of Object.entries(created)) await payload.create({ collection: collection as 'services', data: data as never })
		for (const collection of ADDRESSED) await publish(collection)
		await upload(await jpeg('#999'))

		const collections = payload.config.collections
			.filter(({ slug }) => slug !== 'contact-submissions' && !slug.startsWith('payload-'))
			.map(({ slug }) => slug)
		expect(collections).toEqual(
			expect.arrayContaining(['posts', 'projects', 'pages', 'services', 'testimonials', 'experience', 'redirects', 'media', 'users'])
		)
		for (const collection of collections) {
			const { docs } = await payload.find({ collection, limit: 1, depth: 0 })
			const id = docs[0]!.id
			for (const who of ['reader', 'contact', 'nobody'] as const) {
				const answers = [
					await call('POST', `/${collection}`, {}, who),
					await call('PATCH', `/${collection}/${id}`, {}, who),
					await call('PATCH', `/${collection}?where[id][equals]=${id}`, {}, who),
					await call('DELETE', `/${collection}/${id}`, undefined, who),
					await call('DELETE', `/${collection}?where[id][equals]=${id}`, undefined, who)
				]
				expect(
					answers.map(({ status }) => status),
					`${who} in ${collection}`
				).toEqual([403, 403, 403, 403, 403])
			}
			expect((await payload.count({ collection, where: { id: { equals: id } } })).totalDocs, collection).toBe(1)
		}
	})

	it('and gets no field that the form does not show, but every one that it does', async () => {
		const data = {
			title: 'Shown.',
			slug: 'hidden-fields',
			date: '2026-01-01T00:00:00.000Z',
			kicker: 'x',
			client: 'Somebody',
			card: { show: true, company: 'Somebody' },
			_status: 'published'
		}
		const { id } = await payload.create({ collection: 'projects', data: data as never })
		const read = async (who: Who) => (await call('GET', `/projects/${id}?depth=0`, undefined, who)).answer as { title: string; card: object }
		const [site, admin] = [await read('reader'), await read('admin')]
		expect(site.title).toBe('Shown.')
		expect(site.card).toMatchObject({ show: true })
		expect(JSON.stringify(site)).not.toContain('Somebody')
		expect(admin).toMatchObject({ client: 'Somebody', card: { company: 'Somebody' } })
	})

	it('and in every global, versions included', async () => {
		const post = await publish('posts')
		const [version] = await versionsOf('posts', post.id)
		for (const who of ['reader', 'contact', 'nobody'] as const) {
			for (const { slug } of payload.config.globals)
				expect((await call('POST', `/globals/${slug as GlobalSlug}`, {}, who)).status, `${who} in ${slug}`).toBe(403)
			expect((await call('POST', `/posts/versions/${version!.id}`, {}, who)).status, who).toBe(403)
		}
	})
})

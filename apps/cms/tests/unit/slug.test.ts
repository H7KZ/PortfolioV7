import type { PayloadRequest } from 'payload'
import { beforeEach, describe, expect, it } from 'vitest'
import { redirectOldSlug, validateSlug } from '../../src/hooks/slug'

interface Row {
	id: number
	from: string
	to: string
	permanent: boolean
}

/** Only what visitors see: the document itself and the redirects. */
function site(slug: string | null) {
	let rows: Row[] = []
	let next = 1
	const doc = { id: 7, slug: slug ?? 'draft', _status: slug === null ? 'draft' : 'published', deletedAt: null as string | null }
	const payload = {
		findByID: async () => ({ ...doc }),
		find: async ({ where }: { where: { from: { equals: string } } }) => ({ docs: rows.filter(row => row.from === where.from.equals) }),
		delete: async ({ where }: { where: { from: { in: string[] } } }) => void (rows = rows.filter(row => !where.from.in.includes(row.from))),
		create: async ({ data }: { data: Omit<Row, 'id'> }) => void rows.push({ id: next++, ...data }),
		update: async ({ id, data }: { id: number; data: Omit<Row, 'id'> }) => void (rows = rows.map(row => (row.id === id ? { id, ...data } : row)))
	}
	const req = { payload, locale: 'en', context: {} } as unknown as PayloadRequest
	const save = async (value: string, data: object = { _status: 'published' }, collection = 'posts') => {
		const args = { collection: { slug: collection }, data: { slug: value, ...data }, originalDoc: { id: 7, slug: value }, req }
		await redirectOldSlug(args as never)
		if ((args.data as { _status?: string })._status === 'published') Object.assign(doc, { slug: value, _status: 'published' })
	}
	/** Where a visitor ends, or null in a loop. */
	const follow = (address: string) => {
		for (let hops = 0; hops < 10; hops++) {
			const row = rows.find(entry => entry.from === address)
			if (!row) return address
			address = row.to
		}
		return null
	}
	return { doc, save, follow, req, rows: () => rows, add: (row: Omit<Row, 'id'>) => rows.push({ id: next++, ...row }) }
}

describe('the slug of a published document changes', () => {
	let post: ReturnType<typeof site>
	beforeEach(() => void (post = site('first')))

	it('redirects the old address, not permanently', async () => {
		await post.save('second')
		expect(post.rows()).toEqual([{ id: 1, from: '/blog/first', to: '/blog/second', permanent: false }])
	})

	it('is changed back: the old address works and the other one leads to it', async () => {
		await post.save('second')
		await post.save('first')
		expect(post.follow('/blog/first')).toBe('/blog/first')
		expect(post.follow('/blog/second')).toBe('/blog/first')
	})

	it('never makes a loop, whatever the order of names', async () => {
		for (const name of ['b', 'c', 'first', 'b', 'c', 'b', 'first', 'c']) {
			await post.save(name)
			for (const old of ['first', 'b', 'c'])
				if (post.rows().some(row => row.from === `/blog/${old}`)) expect(post.follow(`/blog/${old}`)).toBe(`/blog/${name}`)
			expect(post.rows().some(row => row.from === `/blog/${name}`)).toBe(false)
		}
	})

	it('removes a row that would hide the document at its new address, in Czech too', async () => {
		post.add({ from: '/blog/second', to: '/blog', permanent: true })
		post.add({ from: '/cs/blog/second', to: '/cs/blog', permanent: true })
		await post.save('second')
		expect(post.rows().map(row => row.from)).toEqual(['/blog/first'])
	})

	it('keeps a row that somebody made for a document whose slug stays', async () => {
		post.add({ from: '/blog/first', to: '/blog/other', permanent: true })
		await post.save('first')
		expect(post.rows()).toHaveLength(1)
	})

	it('changes nothing for a draft, an autosave or the bin', async () => {
		await post.save('second', { _status: 'draft' })
		await post.save('third', { _status: 'published', deletedAt: '2026-12-27' })
		expect(post.rows()).toEqual([])
	})

	it('changes nothing when an old version is restored as a draft', async () => {
		await post.save('second')
		const before = structuredClone(post.rows())
		Object.assign(post.req, { context: { isRestoringVersion: true }, query: { draft: 'true' } })
		await post.save('first', { _status: 'published' })
		expect(post.rows()).toEqual(before)
	})

	it('is changed back when an old version is restored for visitors', async () => {
		await post.save('second')
		Object.assign(post.req, { context: { isRestoringVersion: true }, query: {} })
		await post.save('first')
		expect(post.follow('/blog/second')).toBe('/blog/first')
		expect(post.follow('/blog/first')).toBe('/blog/first')
	})

	it('comes back from the bin although its address was sent elsewhere meanwhile', async () => {
		post.doc.deletedAt = '2026-12-27'
		post.add({ from: '/blog/first', to: '/blog', permanent: true })
		post.add({ from: '/cs/blog/first', to: '/cs/blog', permanent: true })
		await post.save('first', { _status: 'published', deletedAt: null })
		expect(post.rows()).toEqual([])
	})

	it('needs no redirect while nobody could have seen the old address', async () => {
		const draft = site(null)
		await draft.save('second')
		expect(draft.rows()).toEqual([])
	})

	it('uses the address of its own collection and stores it in the form the web compares', async () => {
		const page = site('about')
		await page.save('me', undefined, 'pages')
		expect(page.rows()[0]).toMatchObject({ from: '/about', to: '/me' })
		const project = site('MyProject')
		await project.save('project', undefined, 'projects')
		expect(project.rows()[0]).toMatchObject({ from: '/projects/myproject', to: '/projects/project' })
	})
})

describe('an odd slug', () => {
	const check = (value: string, published: string | null, id?: number) =>
		validateSlug(value, { req: Object.assign(site(published).req, { t: (key: string) => key }), id, collectionSlug: 'posts', required: true } as never)

	it('is refused in a new document and after a change', async () => {
		expect(await check('My Post', null)).toMatch(/small letters/)
		expect(await check('My Post', 'MyPost', 7)).toMatch(/small letters/)
		expect(await check('My Post', null, 7)).toMatch(/small letters/)
	})

	it('stays valid in a published document that already has it', async () => {
		expect(await check('MyPost', 'MyPost', 7)).toBe(true)
	})

	it('stays valid in one that comes back from the bin', async () => {
		const binned = site('MyPost')
		binned.doc.deletedAt = '2026-12-27'
		const options = { req: Object.assign(binned.req, { t: (key: string) => key }), id: 7, collectionSlug: 'posts', required: true }
		expect(await validateSlug('MyPost', options as never)).toBe(true)
	})

	it('is still required', async () => {
		expect(await check('', 'MyPost', 7)).toBe('validation:required')
	})
})

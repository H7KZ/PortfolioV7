import type { Field } from 'payload'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Media } from '../../src/collections/media'
import { Pages } from '../../src/collections/pages'
import { Posts } from '../../src/collections/posts'
import { Projects } from '../../src/collections/projects'
import { Redirects } from '../../src/collections/redirects'
import { Users } from '../../src/collections/users'
import { ContactForm } from '../../src/globals/contact-form'
import { Resume } from '../../src/globals/resume'
import { requireEnglishTitle } from '../../src/hooks/english-title'
import { redirectOldSlug } from '../../src/hooks/slug'
import { deleteVariants, prepareUpload, refreshUses, refuseWhenUsed, saveVariants } from '../../src/media/hooks'
import config from '../../src/payload.config'
import { richTextWithHtml } from '../../src/rich-text/fields'

const field = (fields: Field[], name: string) => (fields as { name?: string; defaultValue?: unknown }[]).find(other => other.name === name)!
const as = (role: string) => ({ req: { user: { id: 1, role } } }) as never

describe('users', () => {
	afterEach(() => vi.resetModules())

	it('are changed only by an admin, also their own account', () => {
		expect(Users.access!.update!(as('admin'))).toBe(true)
		expect(Users.access!.update!(as('reader'))).toBe(false)
		expect(Users.access!.update!(as('contact'))).toBe(false)
	})

	it('get a role that changes nothing unless somebody picks another one', () => {
		const role = field(Users.fields, 'role').defaultValue as string
		expect(role).toBe('reader')
		expect(Users.access!.admin!(as(role))).toBe(false)
	})

	it('start with an admin on an empty site, and only there', () => {
		const create = (req: object, operation = 'create') =>
			(Users.hooks!.beforeChange![0]!({ data: { role: 'reader' }, operation, req } as never) as unknown as { role: string }).role
		expect(create({ payloadAPI: 'REST', user: null })).toBe('admin')
		expect(create({ payloadAPI: 'REST', user: { role: 'admin' } })).toBe('reader')
		expect(create({ payloadAPI: 'local', user: null })).toBe('reader')
		expect(create({ payloadAPI: 'REST', user: null }, 'update')).toBe('reader')
	})

	it('sign in with a cookie that production only sends over https', async () => {
		const isSecure = async (environment: string) => {
			vi.resetModules()
			vi.stubEnv('NODE_ENV', environment)
			vi.stubEnv('PAYLOAD_SKIP_ENV_CHECK', '1')
			const { Users: users } = await import('../../src/collections/users')
			return (users.auth as { cookies?: { secure?: boolean } }).cookies?.secure
		}
		expect(await isSecure('production')).toBe(true)
		expect(await isSecure('development')).toBe(false)
	})
})

describe('a field that nobody sees in the form', () => {
	/** The times Payload adds, the rendered text, the names in a message somebody sent, and the choices old messages were made from. */
	const STILL_READ = [
		/\.(updatedAt|createdAt|deletedAt)$/,
		/Html$/,
		/^contact-form\.(projectType\.label|(features|technologies|assets|audiences|hosting|support|legals|priority)(\..*)?)$/
	]

	it('does not leave the CMS with what the site reads', async () => {
		const { collections, globals } = await config
		const hidden: { path: string; read?: (args: never) => unknown }[] = []
		const collect = (fields: Field[], place: string, inHidden = false) => {
			for (const one of fields) {
				const path = 'name' in one ? `${place}.${one.name}` : place
				const isHidden = inHidden || Boolean(one.admin && 'hidden' in one.admin && one.admin.hidden)
				const read = 'access' in one ? (one.access as { read?: (args: never) => unknown } | undefined)?.read : undefined
				if (isHidden && 'name' in one && one.name !== 'id') hidden.push({ path, read })
				// Whoever may not read a group reads nothing inside it.
				if (isHidden && read) continue
				if ('fields' in one) collect(one.fields, path, isHidden)
				if ('tabs' in one) for (const tab of one.tabs) collect(tab.fields, 'name' in tab ? `${path}.${tab.name}` : path, isHidden)
			}
		}
		for (const { slug, fields } of [...collections, ...globals])
			if (!slug.startsWith('payload-') && slug !== 'users' && slug !== 'media') collect(fields, slug)
		const open = hidden.filter(({ path, read }) => !STILL_READ.some(pattern => pattern.test(path)) && read?.(as('reader')) !== false)
		expect(open.map(({ path }) => path)).toEqual([])

		const client = hidden.find(({ path }) => path === 'projects.client')
		expect(client?.read?.(as('admin'))).toBe(true)
		expect(hidden.map(({ path }) => path)).toEqual(
			expect.arrayContaining(['posts.legacyMarkdown', 'projects.gallery', 'projects.card.company', 'home.stats'])
		)
	})
})

it('a redirect is temporary by default, because browsers never forget a permanent one', () => {
	expect(field(Redirects.fields, 'permanent').defaultValue).toBe(false)
})

describe('media', () => {
	it('takes only what browsers show', () => {
		const { mimeTypes } = Media.upload as { mimeTypes: string[] }
		expect(mimeTypes).toEqual(['image/png', 'image/jpeg', 'image/webp', 'image/avif', 'image/gif', 'application/pdf', 'video/mp4'])
	})

	it('says how large a file may be when one is too large', async () => {
		const { upload } = await config
		const limit = upload.limits!.fileSize!
		expect(limit).toBe(20 * 1024 * 1024)
		expect(upload.responseOnLimit).toContain(`${limit / 1024 / 1024} MB`)
	})

	it('says that a file is public at once', () => expect(Media.admin!.description).toMatch(/public .* as soon as it is uploaded/))
})

describe('the CV', () => {
	it('can only be a PDF, in both languages', () => {
		const header = (Resume.fields[0] as { tabs: { fields: Field[] }[] }).tabs[0]!.fields as { name: string; filterOptions?: unknown }[]
		for (const name of ['cv', 'cvLocal']) {
			expect(header.find(field => field.name === name)!.filterOptions, name).toEqual({ mimeType: { equals: 'application/pdf' } })
		}
	})
})

describe('the contact form', () => {
	/** Every field called `key`, with whether an editor can see it. */
	function keys(fields: Field[], isHidden = false): { isHidden: boolean; maxLength?: number }[] {
		return fields.flatMap(field => {
			const hidden = isHidden || Boolean(field.admin && 'hidden' in field.admin && field.admin.hidden)
			if (field.type === 'tabs') return field.tabs.flatMap(tab => keys(tab.fields, hidden))
			if ('fields' in field) return keys(field.fields, hidden)
			return 'name' in field && field.name === 'key' ? [{ isHidden: hidden, maxLength: (field as { maxLength?: number }).maxLength }] : []
		})
	}

	it('offers no choice whose key the site would refuse, and no hidden error', () => {
		const found = keys(ContactForm.fields)
		expect(found.filter(key => !key.isHidden).map(key => key.maxLength)).toEqual([50, 50])
		expect(found.filter(key => key.isHidden).every(key => key.maxLength === undefined)).toBe(true)
	})
})

describe('live numbers of a case study', () => {
	it('come only from the source the site can read', () => {
		const text = JSON.stringify(Projects.fields)
		expect(text).toContain('"value":"pluginDownloads"')
		expect(text).not.toMatch(/umami/i)
	})
})

describe('stored article HTML', () => {
	it('has room for a long article with much code', () => {
		expect((richTextWithHtml('content')[1] as { maxLength?: number }).maxLength).toBe(2_000_000)
	})
})

describe('the rules', () => {
	// tests/database/content.test.ts shows what they do. It needs a database, so this is what notices a lost one everywhere.
	it.each([Posts, Projects, Pages])('of an address and a title hold in $slug', ({ hooks }) => {
		expect(hooks!.beforeChange).toEqual(expect.arrayContaining([requireEnglishTitle, redirectOldSlug]))
	})

	it('of files hold in the media library', () => {
		expect(Media.hooks).toMatchObject({
			beforeOperation: [prepareUpload],
			beforeChange: [saveVariants],
			afterChange: expect.arrayContaining([refreshUses]),
			beforeDelete: [refuseWhenUsed],
			afterDelete: expect.arrayContaining([deleteVariants])
		})
	})

	it('of roles hold in every collection and global', async () => {
		const { collections, globals } = await config
		const content = [...collections, ...globals].filter(({ slug }) => slug !== 'contact-submissions' && !slug.startsWith('payload-'))
		expect(content).toHaveLength(9 + 12)
		for (const { slug, access } of content) {
			const { create, update, delete: remove } = access as unknown as Record<string, ((args: never) => unknown) | undefined>
			for (const change of [create, update, remove].filter(rule => rule !== undefined)) {
				for (const role of ['reader', 'contact']) expect(change(as(role)), `${role} in ${slug}`).toBe(false)
				expect(change({ req: { user: null } } as never), `nobody in ${slug}`).toBe(false)
				expect(change(as('admin')), `admin in ${slug}`).toBe(true)
			}
			expect(update, slug).toBeDefined()
		}
	})
})

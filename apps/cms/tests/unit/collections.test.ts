import type { Field } from 'payload'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Media } from '../../src/collections/media'
import { Users } from '../../src/collections/users'
import { Resume } from '../../src/globals/resume'
import { richTextWithHtml } from '../../src/rich-text/fields'

const as = (role: string) => ({ req: { user: { id: 1, role } } }) as never

describe('users', () => {
	afterEach(() => vi.resetModules())

	it('are changed only by an admin, also their own account', () => {
		expect(Users.access!.update!(as('admin'))).toBe(true)
		expect(Users.access!.update!(as('reader'))).toBe(false)
		expect(Users.access!.update!(as('contact'))).toBe(false)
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

describe('media', () => {
	it('takes only what browsers show', () => {
		const { mimeTypes } = Media.upload as { mimeTypes: string[] }
		expect(mimeTypes).toEqual(['image/png', 'image/jpeg', 'image/webp', 'image/avif', 'image/gif', 'application/pdf', 'video/mp4'])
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

describe('stored article HTML', () => {
	it('has room for a long article with much code', () => {
		expect((richTextWithHtml('content')[1] as { maxLength?: number }).maxLength).toBe(2_000_000)
	})
})

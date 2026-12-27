import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { config } from '../../src/config'
import { releaseStuckJobs, setApiKeys } from '../../src/startup'

const logger = { info: vi.fn(), error: vi.fn(), warn: vi.fn() }
let users: { id: number; role: string; enableAPIKey?: boolean; apiKey?: string }[] = []
const update = vi.fn(async ({ id, data }) =>
	Object.assign(
		users.find(user => user.id === id)!,
		data
	)
)
const updateMany = vi.fn(async () => null)
const payload = {
	logger,
	update,
	db: { updateMany },
	find: async ({ where }: { where: { role: { equals: string } } }) => ({ docs: users.filter(user => user.role === where.role.equals) })
}

beforeEach(() => {
	Object.assign(config, { readApiKey: 'new-read', contactApiKey: 'new-contact' })
	for (const mock of [update, updateMany, ...Object.values(logger)]) mock.mockClear()
})
afterEach(() => void Object.assign(config, { readApiKey: '', contactApiKey: '' }))

it('gives the two website accounts the keys of the environment and changes nothing when they have them', async () => {
	users = [
		{ id: 1, role: 'admin' },
		{ id: 2, role: 'reader', enableAPIKey: true, apiKey: 'old' },
		{ id: 3, role: 'contact', enableAPIKey: false, apiKey: 'new-contact' }
	]
	await setApiKeys(payload as never)
	expect(users).toEqual([
		{ id: 1, role: 'admin' },
		{ id: 2, role: 'reader', enableAPIKey: true, apiKey: 'new-read' },
		{ id: 3, role: 'contact', enableAPIKey: true, apiKey: 'new-contact' }
	])
	update.mockClear()
	await setApiKeys(payload as never)
	expect(update).not.toHaveBeenCalled()
	expect(JSON.stringify(logger.info.mock.calls)).not.toContain('new-')
})

it('changes one account of a role and names the others, whose keys keep working', async () => {
	users = [
		{ id: 2, role: 'contact', enableAPIKey: true, apiKey: 'old' },
		{ id: 3, role: 'contact', enableAPIKey: true, apiKey: 'older' }
	]
	config.readApiKey = ''
	await setApiKeys(payload as never)
	expect(users.map(user => user.apiKey)).toEqual(['new-contact', 'older'])
	expect(logger.warn).toHaveBeenCalledWith('api_key.more_accounts role=contact ids=3')
})

it('starts without the accounts and says which one is missing', async () => {
	users = []
	await setApiKeys(payload as never)
	expect(logger.error.mock.calls.map(call => call[0])).toEqual(['api_key.no_user role=reader', 'api_key.no_user role=contact'])
})

it('frees the jobs a stopped process left behind', async () => {
	await releaseStuckJobs(payload as never)
	expect(updateMany).toHaveBeenCalledWith(
		expect.objectContaining({ collection: 'payload-jobs', where: { processing: { equals: true } }, data: { processing: false } })
	)
	await releaseStuckJobs(payload as never, 'contact')
	expect(updateMany).toHaveBeenLastCalledWith(
		expect.objectContaining({ where: { and: [{ processing: { equals: true } }, { queue: { equals: 'contact' } }] } })
	)
})

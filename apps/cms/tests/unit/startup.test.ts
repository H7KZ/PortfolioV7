import { createHmac } from 'node:crypto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { config } from '../../src/config'
import { releaseStuckJobs, setApiKeys } from '../../src/startup'

const SECRET = 'payload-secret'
const indexOf = (key: string) => createHmac('sha256', SECRET).update(key).digest('hex')
const logger = { info: vi.fn(), error: vi.fn(), warn: vi.fn() }
let users: { id: number; role: string; enableAPIKey?: boolean; apiKeyIndex?: string | null }[] = []
/** Payload never gives a key back, only the index it stores. */
const update = vi.fn(async ({ id, data: { apiKey, ...data } }) =>
	Object.assign(
		users.find(user => user.id === id)!,
		data,
		{ apiKeyIndex: apiKey ? indexOf(apiKey) : null }
	)
)
const updateMany = vi.fn(async () => null)
const find = async ({ where }: { where: { role: { equals: string } } }) => ({ docs: users.filter(user => user.role === where.role.equals) })
const payload = { secret: SECRET, logger, update, db: { find, updateMany } }
const account = (id: number, role: string, key: string) => ({ id, role, enableAPIKey: true, apiKeyIndex: indexOf(key) })

beforeEach(() => {
	Object.assign(config, { readApiKey: 'new-read', contactApiKey: 'new-contact' })
	for (const mock of [update, updateMany, ...Object.values(logger)]) mock.mockClear()
})
afterEach(() => void Object.assign(config, { readApiKey: '', contactApiKey: '' }))

it('gives the two website accounts the keys of the environment and changes nothing when they have them', async () => {
	users = [{ id: 1, role: 'admin' }, account(2, 'reader', 'old'), account(3, 'contact', 'new-contact')]
	await setApiKeys(payload as never)
	expect(users).toEqual([{ id: 1, role: 'admin' }, account(2, 'reader', 'new-read'), account(3, 'contact', 'new-contact')])
	expect(logger.info.mock.calls).toEqual([['api_key.set role=reader id=2']])
	update.mockClear()
	await setApiKeys(payload as never)
	expect(update).not.toHaveBeenCalled()
})

it('ends every other key of the role, also when the right account already has the new one', async () => {
	users = [account(2, 'contact', 'old'), account(3, 'contact', 'new-contact'), account(4, 'contact', 'older'), account(5, 'reader', 'kept')]
	config.readApiKey = ''
	await setApiKeys(payload as never)
	expect(users).toEqual([
		{ id: 2, role: 'contact', enableAPIKey: false, apiKeyIndex: null },
		account(3, 'contact', 'new-contact'),
		{ id: 4, role: 'contact', enableAPIKey: false, apiKeyIndex: null },
		account(5, 'reader', 'kept')
	])
	expect(logger.warn.mock.calls).toEqual([['api_key.disabled role=contact id=2'], ['api_key.disabled role=contact id=4']])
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

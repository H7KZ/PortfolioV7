import { afterEach, expect, it, vi } from 'vitest'
import { purgeContactSubmissions } from '../../src/jobs/purge-contact-submissions'

const logger = { info: vi.fn(), error: vi.fn() }
const remove = vi.fn()
const run = () => (purgeContactSubmissions.handler as (args: object) => Promise<{ output: object }>)({ req: { payload: { logger, delete: remove } } })

afterEach(() => void vi.useRealTimers())

it('deletes what is older than twelve months and logs a quiet night too', async () => {
	vi.useFakeTimers({ now: new Date('2027-03-15T03:00:00Z') })
	remove.mockResolvedValueOnce({ docs: [], errors: [] })
	expect(await run()).toEqual({ output: { deleted: 0 } })
	expect(remove.mock.lastCall![0].where).toEqual({ createdAt: { less_than: '2026-03-15T03:00:00.000Z' } })
	expect(logger.info).toHaveBeenCalledWith('contact.retention_purged deleted=0 failed=0')
})

it('fails when a message could not be deleted', async () => {
	remove.mockResolvedValueOnce({ docs: [{}], errors: [{ id: 1, message: 'no' }] })
	await expect(run()).rejects.toThrow('1 of 2')
	expect(logger.info).toHaveBeenLastCalledWith('contact.retention_purged deleted=1 failed=1')
})

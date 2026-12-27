import { expect, it, vi } from 'vitest'
import { healthEndpoint } from '../../src/health'

it('is unhealthy without the database, and says why in the log', async () => {
	const logger = { error: vi.fn() }
	const find = vi.fn().mockRejectedValue(new Error('connection lost'))
	const response = await healthEndpoint.handler({ payload: { find, logger } } as never)
	expect(response.status).toBe(503)
	expect(logger.error).toHaveBeenCalledOnce()
})

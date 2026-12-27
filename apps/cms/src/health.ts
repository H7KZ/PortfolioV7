import type { Endpoint } from 'payload'

/** The container is healthy only while it can read a message from the database. */
export const healthEndpoint: Endpoint = {
	path: '/health',
	method: 'get',
	handler: async ({ payload }) => {
		try {
			await payload.find({ collection: 'contact-submissions', limit: 1, depth: 0, pagination: false, select: { notifiedAt: true } })
			return Response.json({ ok: true })
		} catch (err) {
			payload.logger.error({ err, msg: 'health.database_failed' })
			return Response.json({ ok: false }, { status: 503 })
		}
	}
}

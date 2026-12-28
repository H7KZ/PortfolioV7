import type { TaskConfig } from 'payload'
import { CONTACT_RETENTION_MONTHS } from '../collections/contact-submissions'
import { releaseStuckJobs } from '../startup'

const QUEUE = 'nightly'

/** Messages from before this moment have to go. */
export function retentionCutoff(): Date {
	const cutoff = new Date()
	cutoff.setMonth(cutoff.getMonth() - CONTACT_RETENTION_MONTHS)
	return cutoff
}

export const purgeContactSubmissions: TaskConfig<{ input: object; output: { deleted: number } }> = {
	slug: 'purgeContactSubmissions',
	schedule: [
		{
			cron: '0 3 * * *',
			queue: QUEUE,
			hooks: {
				beforeSchedule: async args => {
					// The queue is looked at every half hour and a run takes seconds, so a job still marked as running was cut off.
					await releaseStuckJobs(args.req.payload, QUEUE)
					return args.defaultBeforeSchedule(args)
				}
			}
		}
	],
	handler: async ({ req }) => {
		const result = await req.payload.delete({
			collection: 'contact-submissions',
			where: { createdAt: { less_than: retentionCutoff().toISOString() } },
			overrideAccess: true,
			req
		})

		const deleted = result.docs.length
		const failed = result.errors.length
		req.payload.logger.info(`contact.retention_purged deleted=${deleted} failed=${failed}`)
		if (failed > 0) throw new Error(`${failed} of ${deleted + failed} expired messages could not be deleted`)
		return { output: { deleted } }
	}
}

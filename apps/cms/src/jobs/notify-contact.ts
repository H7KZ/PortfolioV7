import type { Payload, TaskConfig } from 'payload'
import { config } from '../config'
import { releaseStuckJobs } from '../startup'
import { webProblems } from '../webs'
import { retentionCutoff } from './purge-contact-submissions'

const QUEUE = 'contact'
const BATCH = 10
/** A short failure of Discord and a deploy are over by then. */
const LATE_MS = 15 * 60 * 1000
/** The purge runs every night, so an expired message that is still there after three days means that it keeps failing. */
const PURGE_GRACE_MS = 3 * 24 * 60 * 60 * 1000

/** Tells Discord about one message. The notice holds nothing the visitor wrote. Returns what went wrong. */
async function sendNotice(id: number | string, possibleSpam: boolean): Promise<string | undefined> {
	if (!config.discordWebhookUrl) return 'no_webhook'
	const url = `${config.cmsUrl}/admin/collections/contact-submissions/${id}`
	try {
		const response = await fetch(config.discordWebhookUrl, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({
				content: `New message from the contact form${possibleSpam ? ' (possible spam)' : ''}: ${url}`,
				allowed_mentions: { parse: [] }
			}),
			// A redirect turns the POST into a GET, and its 200 would count as delivered.
			redirect: 'error',
			signal: AbortSignal.timeout(10_000)
		})
		await response.body?.cancel()
		return response.ok ? undefined : `status_${response.status}`
	} catch {
		return 'unreachable'
	}
}

/** Healthchecks raises the alarm when this stops, whatever the reason: Discord, a job, the CMS, a web or the server. A deploy is over long before that. */
async function reportAllWell(payload: Payload): Promise<void> {
	if (!config.contactPingUrl || !config.discordWebhookUrl) return
	const { totalDocs: expired } = await payload.count({
		collection: 'contact-submissions',
		where: { createdAt: { less_than: new Date(retentionCutoff().getTime() - PURGE_GRACE_MS).toISOString() } }
	})
	if (expired > 0) return payload.logger.error(`contact.retention_late waiting=${expired}`)
	const problems = await webProblems()
	if (problems.length > 0) return payload.logger.error(`site.not_well ${problems.join('; ')}`)
	try {
		const response = await fetch(config.contactPingUrl, { signal: AbortSignal.timeout(10_000) })
		await response.body?.cancel()
		if (!response.ok) payload.logger.warn(`contact.ping_failed status=${response.status}`)
	} catch {
		payload.logger.warn('contact.ping_failed status=unreachable')
	}
}

/**
 * The row is the queue: a message without `notifiedAt` waits, and the next minute is the retry. When the process dies
 * between the notice and the note about it, the notice comes twice, which is better than never.
 */
export const notifyContact: TaskConfig<{ input: object; output: { sent: number; late: number } }> = {
	slug: 'notifyContact',
	schedule: [
		{
			cron: '* * * * *',
			queue: QUEUE,
			hooks: {
				beforeSchedule: async args => {
					// One run ends before the next begins, so a job still marked as running was cut off, by a lost database for example.
					await releaseStuckJobs(args.req.payload, QUEUE)
					// Without a time to wait for, the job runs in this minute and not in the next.
					return { ...(await args.defaultBeforeSchedule(args)), waitUntil: undefined }
				}
			}
		}
	],
	handler: async ({ req: { payload } }) => {
		const { docs } = await payload.find({
			collection: 'contact-submissions',
			where: { notifiedAt: { exists: false } },
			sort: 'createdAt',
			limit: BATCH,
			pagination: false,
			depth: 0,
			select: { possibleSpam: true }
		})

		let sent = 0
		for (const { id, possibleSpam } of docs) {
			const problem = await sendNotice(id, Boolean(possibleSpam))
			if (problem) {
				payload.logger.error(`contact.notice_failed id=${id} reason=${problem}`)
				break
			}
			// Past the validation of the collection: an old message that no longer passes it would be announced every minute.
			await payload.db.updateOne({ collection: 'contact-submissions', id, data: { notifiedAt: new Date().toISOString() }, returning: false })
			sent++
		}

		const { totalDocs: late } = await payload.count({
			collection: 'contact-submissions',
			where: { and: [{ notifiedAt: { exists: false } }, { createdAt: { less_than: new Date(Date.now() - LATE_MS).toISOString() } }] }
		})
		if (late === 0) await reportAllWell(payload)
		else payload.logger.error(`contact.notice_late waiting=${late}`)
		return { output: { sent, late } }
	}
}

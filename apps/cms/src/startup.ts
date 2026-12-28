import { createHmac } from 'node:crypto'
import type { Payload } from 'payload'
import { config, isProduction } from './config'
import { refreshStoredHtml } from './rich-text/refresh'

/** A process that died left its jobs marked as running, and Payload would never start them again. */
export async function releaseStuckJobs(payload: Payload, queue?: string): Promise<void> {
	const processing = { processing: { equals: true } }
	await payload.db.updateMany({
		collection: 'payload-jobs',
		where: queue ? { and: [processing, { queue: { equals: queue } }] } : processing,
		data: { processing: false },
		returning: false
	})
}

/**
 * Gives the website accounts the keys the web has, so changing a key is one secret and one deploy. A role has one key:
 * any other one ends here, or a rotated key would live on in a second account.
 */
export async function setApiKeys(payload: Payload): Promise<void> {
	const keys = { reader: config.readApiKey, contact: config.contactApiKey }
	for (const [role, apiKey] of Object.entries(keys)) {
		if (!apiKey) continue
		// Payload never gives a key back. Its sign-in compares this index, and only the database adapter returns it.
		const index = createHmac('sha256', payload.secret).update(apiKey).digest('hex')
		const { docs } = await payload.db.find<{ id: number; apiKeyIndex?: string | null }>({
			collection: 'users',
			where: { role: { equals: role } },
			sort: 'id',
			pagination: false
		})
		const user = docs.find(doc => doc.apiKeyIndex === index) ?? docs[0]
		if (!user) {
			payload.logger.error(`api_key.no_user role=${role}`)
			continue
		}
		if (user.apiKeyIndex !== index) {
			await payload.update({ collection: 'users', id: user.id, data: { enableAPIKey: true, apiKey }, depth: 0 })
			payload.logger.info(`api_key.set role=${role} id=${user.id}`)
		}
		for (const other of docs) {
			if (other.id === user.id || !other.apiKeyIndex || other.apiKeyIndex === index) continue
			await payload.update({ collection: 'users', id: other.id, data: { enableAPIKey: false, apiKey: null }, depth: 0 })
			payload.logger.warn(`api_key.disabled role=${role} id=${other.id}`)
		}
	}
}

export async function onInit(payload: Payload): Promise<void> {
	// Scripts load the same config next to a running CMS, or before the first migration.
	if (process.env.PAYLOAD_DISABLE_JOBS === '1') return
	// Kept connections all break at once when the database restarts. The pool replaces them; unheard, the error would end the process.
	;(payload.db as unknown as { pool: NodeJS.EventEmitter }).pool.on('error', (err: Error) =>
		payload.logger.warn(`database.connection_lost error=${err.message}`)
	)

	await releaseStuckJobs(payload)
	await setApiKeys(payload)
	// Not awaited: the CMS answers while it runs.
	void refreshStoredHtml(payload)
	if (!isProduction) return
	if (!config.discordWebhookUrl) payload.logger.error('contact.no_webhook DISCORD_WEBHOOK_URL is not set, nobody is told about new messages')
	if (!config.contactPingUrl) payload.logger.error('contact.no_ping CONTACT_PING_URL is not set, nobody is told when notices stop')
}

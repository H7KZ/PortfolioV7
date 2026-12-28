import { lookup } from 'node:dns/promises'
import { config } from './config'

/** The web reads its content every five minutes, so older content means that at least two reads in a row failed. */
const MAX_AGE_SECONDS = 15 * 60
/** A healthy web answers from memory. The job that asks runs every minute. */
const TIMEOUT_MS = 3000

/**
 * The revalidate address of every web. Replicas share one network alias, and each keeps its own copy of the content, so each one counts.
 * A name that does not resolve keeps its URL as it is.
 */
export async function webAddresses(): Promise<string[]> {
	const found = config.revalidateUrls.map(async url => {
		try {
			const addresses = await lookup(new URL(url).hostname, { all: true })
			return addresses.map(({ address, family }) => {
				const target = new URL(url)
				target.hostname = family === 6 ? `[${address}]` : address
				return target.href
			})
		} catch {
			return [url]
		}
	})
	return (await Promise.all(found)).flat()
}

/** Rejects when the time is up, also for work that knows no signal. */
function within<T>(signal: AbortSignal, work: Promise<T>): Promise<T> {
	return Promise.race([work, new Promise<never>((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)))])
}

interface Health {
	media: boolean
	missing: string[]
	ageSeconds: number | null
	/** Whether its last try to keep the content in a file worked. Null before the first one. */
	written?: boolean | null
}

async function problemOf(address: string): Promise<string | undefined> {
	const signal = AbortSignal.timeout(TIMEOUT_MS)
	let status = 0
	try {
		const response = await within(signal, fetch(new URL('/_internal/health', address).href, { signal }))
		status = response.status
		const { media, missing, ageSeconds, written } = (await within(signal, response.json())) as Health
		const problems = []
		if (missing.length > 0) problems.push(`missing=${missing.length}`)
		if (!media) problems.push('no_uploads')
		if (ageSeconds === null) problems.push('age=unknown')
		else if (!(ageSeconds < MAX_AGE_SECONDS)) problems.push(`age=${ageSeconds}s`)
		if (written === false) problems.push('content_file_not_written')
		if (problems.length === 0 && !response.ok) problems.push(`status=${status}`)
		return problems.join(',') || undefined
	} catch {
		return status ? `unreadable_status=${status}` : 'no_answer'
	}
}

/** What keeps the webs from showing the whole site as it is in the CMS. Empty when nothing does. Never takes longer than two timeouts. */
export async function webProblems(): Promise<string[]> {
	if (config.revalidateUrls.length === 0) return ['no_web_configured']
	const addresses = await within(AbortSignal.timeout(TIMEOUT_MS), webAddresses()).catch(() => config.revalidateUrls)
	const checked = addresses.map(async address => ({ address, problem: await problemOf(address) }))
	return (await Promise.all(checked)).flatMap(({ address, problem }) => (problem ? [`web=${new URL(address).host} ${problem}`] : []))
}

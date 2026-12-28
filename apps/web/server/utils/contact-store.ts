/** Three attempts fit into the time a visitor waits. */
const ATTEMPT_MS = 5000
const PAUSE_MS = 500

export interface StoreResult {
	/** `unknown`: no attempt was confirmed, but one that got no answer may have been stored. */
	outcome: 'stored' | 'duplicate' | 'refused' | 'unavailable' | 'unknown'
	/** What the log says about it; never holds what the visitor wrote. */
	reason: string
}

/** The request never left, so nothing can be stored. */
const NOT_SENT = ['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'EHOSTUNREACH']

const sleep = (ms: number) => new Promise<undefined>(resolve => setTimeout(resolve, ms, undefined))

/** Repeats an attempt until it gives a value. No attempt lasts longer than five seconds or past the deadline. */
export async function untilDeadline<T>(deadline: number, attempt: (signal: AbortSignal) => Promise<T | undefined>): Promise<T | undefined> {
	for (let left = deadline - Date.now(); left > 0; left = deadline - Date.now()) {
		const limit = Math.min(left, ATTEMPT_MS)
		const value = await Promise.race([attempt(AbortSignal.timeout(limit)), sleep(limit)])
		if (value !== undefined) return value
		await sleep(Math.min(PAUSE_MS, Math.max(deadline - Date.now(), 0)))
	}
	return undefined
}

/** The fields a Payload validation error names. */
async function refusedFields(response: Response): Promise<string[]> {
	const body = (await response.json().catch(() => null)) as { errors?: { data?: { errors?: { path?: string }[] } }[] } | null
	return (body?.errors?.[0]?.data?.errors ?? []).map(error => String(error.path))
}

/**
 * Stores a message exactly once. The CMS has a unique `submissionId`, so an attempt whose answer was lost can be
 * repeated: if it was stored after all, the CMS says that the id is taken.
 */
export async function storeSubmission(submission: { submissionId: string } & Record<string, unknown>, deadline: number): Promise<StoreResult> {
	const { cmsInternalUrl, cmsContactApiKey } = useRuntimeConfig()
	let reason = 'timeout'
	let unanswered = 0

	const result = await untilDeadline<StoreResult>(deadline, async signal => {
		unanswered++
		try {
			const response = await fetch(`${cmsInternalUrl}/api/contact-submissions`, {
				method: 'POST',
				headers: { 'content-type': 'application/json', authorization: `users API-Key ${cmsContactApiKey}` },
				body: JSON.stringify(submission),
				signal
			})
			unanswered--
			if (response.ok) return { outcome: 'stored', reason: 'stored' }
			if (response.status === 400) {
				const fields = await refusedFields(response)
				if (fields.includes('submissionId')) return { outcome: 'duplicate', reason: 'duplicate' }
				return { outcome: 'refused', reason: `cms_refused fields=${fields.join(',')}` }
			}
			// Also 403: without its database the CMS cannot look up the API key and answers as if it were wrong.
			reason = `cms_status_${response.status}`
			await response.body?.cancel()
		} catch (error) {
			reason = (error as Error).name === 'TimeoutError' ? 'timeout' : 'cms_unreachable'
			const { code } = ((error as Error).cause ?? {}) as { code?: string }
			if (code && NOT_SENT.includes(code)) unanswered--
		}
		return undefined
	})
	return result ?? { outcome: unanswered > 0 ? 'unknown' : 'unavailable', reason }
}

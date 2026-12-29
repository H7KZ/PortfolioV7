import { createHash } from 'node:crypto'
import type { H3Event } from 'h3'
import { localizePath } from '@portfolio/content/addresses'
import {
	buildContactSchema,
	contactFieldErrors,
	describeSelections,
	initialContactValues,
	type ContactFormConfig,
	type ContactFormErrors,
	type ContactFormValues
} from '@portfolio/content/contact-form'
import { storeSubmission, untilDeadline } from '../utils/contact-store'
import { clientKey, createLimit } from '../utils/rate-limit'

/** 5000 characters take up to 45 kB in a form post, where each byte outside ASCII is written as three. */
const MAX_BODY_BYTES = 64 * 1024
const FORM = 'application/x-www-form-urlencoded'
/** Long enough for a restart of the CMS or its database, short enough for somebody who watches the button. */
const PATIENCE_MS = 15_000
/** What storing still gets when the CMS came back late. */
const MIN_STORE_MS = 5000

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

/** More messages than anybody needs to send in ten minutes. */
const stored = createLimit(5)
/** Also counts what was refused, so that mistakes in the form do not use up the five messages. */
const tries = createLimit(30)

type Code = 'invalid' | 'too_long' | 'rate_limited' | 'unavailable' | 'too_large' | 'forbidden'
type Fields = Record<string, unknown>

/** Content-Length can be absent (chunked), so the cap is enforced while reading. */
async function readBody(event: H3Event): Promise<string | undefined> {
	const chunks: Buffer[] = []
	let size = 0
	for await (const chunk of event.node.req) {
		// Always to the end, what is too much is thrown away: the connection serves the next request after this one.
		size += (chunk as Buffer).length
		if (size <= MAX_BODY_BYTES) chunks.push(chunk as Buffer)
	}
	return size > MAX_BODY_BYTES ? undefined : Buffer.concat(chunks).toString('utf8')
}

function parseJson(text: string): Fields | null {
	try {
		const body = JSON.parse(text) as Fields | null
		if (typeof body !== 'object' || body === null) return null
		return { ...body, ...(typeof body.values === 'object' ? body.values : {}) }
	} catch {
		return null
	}
}

function parseForm(text: string): Fields {
	const params = new URLSearchParams(text)
	const fields: Fields = Object.fromEntries(params)
	for (const [name, initial] of Object.entries(initialContactValues())) if (Array.isArray(initial)) fields[name] = params.getAll(name).filter(Boolean)
	return fields
}

/** Scripts and old pages may send no Origin with JSON, which another site cannot send. A plain form can come from anywhere. */
function isForeign(event: H3Event, isForm: boolean): boolean {
	if (import.meta.dev) return false
	const source = getHeader(event, 'origin') ?? (isForm ? getHeader(event, 'referer') : undefined)
	if (source === undefined) return isForm
	return !URL.canParse(source) || new URL(source).origin !== new URL(useRuntimeConfig().public.siteUrl).origin
}

/**
 * The page can come out of a cache or the Back button with an id that was already used. Only the same id with the same
 * content is a repeat; anything else is a message of its own.
 */
function repeatKey(id: unknown, values: ContactFormValues): string {
	const known = typeof id === 'string' && UUID.test(id) ? id.toLowerCase() : crypto.randomUUID()
	return createHash('sha256')
		.update(JSON.stringify([known, values]))
		.digest('hex')
}

export default defineEventHandler(async event => {
	const type = getHeader(event, 'content-type')?.split(';')[0]?.trim().toLowerCase()
	const isForm = type === FORM
	let locale: 'cs' | 'en' = /^https?:\/\/[^/]+\/cs(?:[/?#]|$)/.test(getHeader(event, 'referer') ?? '') ? 'cs' : 'en'

	const backToPage = (query: string) => sendRedirect(event, localizePath(`/contact?${query}`, locale), 303)
	const refuse = (status: number, code: Code, reason: string, errors?: ContactFormErrors) => {
		console.warn(`contact.refused status=${status} reason=${reason}`)
		// The page can only say which field is wrong when the address names it. The names are those of the form, never something the visitor sent.
		const field = Object.keys(errors ?? {})[0]
		if (isForm) return backToPage(field ? `error=${code}&field=${field}#brief` : `error=${code}`)
		setResponseStatus(event, status)
		return errors ? { ok: false, errors } : { ok: false, code }
	}

	if (!isForm && type !== 'application/json') return refuse(415, 'invalid', 'media_type')
	if (isForeign(event, isForm)) return refuse(403, 'forbidden', 'foreign_origin')
	const visitor = clientKey(event)
	if (!tries.take(visitor)) return refuse(429, 'rate_limited', 'too_many_tries')

	const text = Number(getHeader(event, 'content-length') ?? 0) > MAX_BODY_BYTES ? undefined : await readBody(event)
	if (text === undefined) return refuse(413, 'too_large', 'body_too_large')
	const fields = isForm ? parseForm(text) : parseJson(text)
	if (!fields) return refuse(400, 'invalid', 'unreadable_body', {})
	if (fields.locale === 'cs' || fields.locale === 'en') locale = fields.locale

	const deadline = Date.now() + PATIENCE_MS
	const config = await untilDeadline(deadline, () =>
		content()
			.contact(locale, false)
			.then(
				({ form }) => form as unknown as ContactFormConfig,
				() => undefined
			)
	)
	if (!config) return refuse(503, 'unavailable', 'no_form_config')

	const given = Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== null))
	const parsed = buildContactSchema(config).safeParse(given)
	if (!parsed.success) {
		const errors = contactFieldErrors(parsed.error)
		const code = parsed.error.issues.some(issue => issue.code === 'too_big') ? 'too_long' : 'invalid'
		return refuse(400, code, `invalid_fields fields=${Object.keys(errors).join(',')}`, errors)
	}

	const giveBack = stored.take(visitor)
	if (!giveBack) return refuse(429, 'rate_limited', 'too_many_messages')

	const values = parsed.data
	const { outcome, reason } = await storeSubmission(
		{
			submissionId: repeatKey(fields.submissionId, values),
			// People cannot see this field. A message is still never dropped over it: a browser may fill it in for somebody.
			possibleSpam: Boolean(fields.website),
			fullName: values.fullName,
			email: values.email,
			company: values.company || null,
			message: values.message,
			budgetRange: values.budget || null,
			details: describeSelections(values, config),
			deadline: values.deadline ? new Date(values.deadline).toISOString() : null,
			locale
		},
		Math.max(deadline, Date.now() + MIN_STORE_MS)
	)
	if (outcome !== 'stored' && outcome !== 'unknown') giveBack()
	if (outcome !== 'stored' && outcome !== 'duplicate') return refuse(503, 'unavailable', reason)

	return isForm ? backToPage('sent=1') : { ok: true }
})

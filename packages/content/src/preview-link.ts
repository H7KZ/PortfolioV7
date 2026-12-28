import { createHmac } from 'node:crypto'

/** Long enough to check a draft, short enough for a link that somebody passes on. */
export const PREVIEW_MS = 60 * 60 * 1000

/** The CMS signs the path it opens and the web checks it, so both have to sign the same text. */
export function signPreview(secret: string, subject: string, expires: number | string): string {
	return createHmac('sha256', secret).update(`${subject}|${expires}`).digest('base64url')
}

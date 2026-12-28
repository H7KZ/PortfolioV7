import { localizePath } from '@portfolio/content/addresses'
import { PREVIEW_MS, signPreview } from '@portfolio/content/preview-link'
import { config } from './config'

export function previewUrl(path: string, locale: string | undefined): string {
	const target = localizePath(path, locale)
	const expires = Date.now() + PREVIEW_MS
	const params = new URLSearchParams({ path: target, expires: String(expires), token: signPreview(config.previewSecret, target, expires) })
	return `${config.siteUrl}/_preview?${params.toString()}`
}

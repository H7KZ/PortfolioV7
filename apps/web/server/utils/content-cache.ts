import type { H3Event } from 'h3'
import { loaders } from './content'
import { isPreview } from './preview'

type Loaders = typeof loaders

const CACHE_OPTIONS = { base: 'content', maxAge: 60 * 60 * 24, swr: true, staleMaxAge: -1 }

const cachedLoaders = Object.fromEntries(
	Object.entries(loaders).map(([name, loader]) => [
		name,
		defineCachedFunction(loader as (...args: unknown[]) => Promise<unknown>, {
			...CACHE_OPTIONS,
			name,
			getKey: (...args: unknown[]) => args.map(String).join(':') || 'default'
		})
	])
) as unknown as Loaders

/** Published content through the cache; drafts (preview) always bypass it. */
export function content(event?: H3Event): Loaders {
	return event && isPreview(event) ? loaders : cachedLoaders
}

export function isDraft(event: H3Event): boolean {
	return isPreview(event)
}

export async function clearContentCache(): Promise<void> {
	await useStorage('content').clear()
}

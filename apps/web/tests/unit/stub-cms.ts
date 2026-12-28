import { vi } from 'vitest'

export type Doc = Record<string, unknown>

/** A CMS that answers `fetch` from plain objects. `answer` can take over any request, to break it or to delay it. */
export class StubCms {
	requests: URL[] = []
	globals: Record<string, Doc> = {}
	lists: Record<string, (query: URLSearchParams) => Doc[]> = {}
	/** Numbers of the outside sources, by host name. */
	outside: Record<string, () => Response | Promise<Response>> = {}
	answer: (url: URL, signal?: AbortSignal | null) => Response | Promise<Response> | undefined = () => undefined

	constructor() {
		vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
			const url = new URL(input)
			this.requests.push(url)
			if (url.hostname !== 'cms.test') return (this.outside[url.hostname] ?? (() => new Response('', { status: 500 })))()
			return (await this.answer(url, init?.signal)) ?? Response.json(this.read(url))
		})
	}

	/** Name of the global or collection, without the rest of the address. */
	static nameOf(url: URL): string {
		return url.pathname.split('/').at(-1)!
	}

	read(url: URL): Doc {
		const name = StubCms.nameOf(url)
		if (url.pathname.startsWith('/api/globals/')) return { updatedAt: '2026-01-01T00:00:00.000Z', ...this.globals[name] }
		const docs = this.lists[name]?.(url.searchParams) ?? []
		return { docs, totalDocs: docs.length }
	}

	ofCms(): URL[] {
		return this.requests.filter(url => url.hostname === 'cms.test')
	}

	ofOutside(): URL[] {
		return this.requests.filter(url => url.hostname !== 'cms.test')
	}

	die(): void {
		this.answer = () => Promise.reject(new TypeError('fetch failed'))
	}
}

/** The CMS gives a new object with every answer, so a list has to be written as a function. */
export const published = (docs: Doc[]) => () => docs.map(doc => ({ _status: 'published', ...doc }))

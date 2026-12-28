import { isIP } from 'node:net'
import type { H3Event } from 'h3'

const WINDOW_MS = 10 * 60 * 1000
/** Keeps the memory of the process small, whoever comes. */
const MAX_KEYS = 10_000

/** One IPv6 customer owns a whole /64 network, so that is what counts as one address. */
export function addressKey(address: string): string | undefined {
	const version = isIP(address)
	if (version === 4) return address
	if (version === 0) return undefined

	const ipv4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address)?.[1]
	if (ipv4) return ipv4
	const [head = '', tail] = address.toLowerCase().split('::')
	const groups = head ? head.split(':') : []
	const missing = tail === undefined ? 0 : 8 - groups.length - (tail ? tail.split(':').length : 0)
	return [...groups, ...Array<string>(missing).fill('0'), ...(tail?.split(':') ?? [])].slice(0, 4).join(':')
}

export function clientKey(event: H3Event): string {
	const sources = [getHeader(event, 'cf-connecting-ip'), getHeader(event, 'x-forwarded-for')?.split(',')[0]?.trim(), event.node.req.socket.remoteAddress]
	for (const source of sources) {
		const key = source && addressKey(source)
		if (key) return key
	}
	return 'unknown'
}

/** At most `max` places per key in ten minutes, in the memory of this process. */
export function createLimit(max: number) {
	const taken = new Map<string, number[]>()

	return {
		/** Takes a place and returns the function that gives it back, or null when none is left. A refusal is not counted. */
		take(key: string): (() => void) | null {
			const now = Date.now()
			const times = (taken.get(key) ?? []).filter(time => now - time < WINDOW_MS)
			if (times.length >= max) return null

			times.push(now)
			// Set again at the end, so the first key is always the one seen longest ago.
			taken.delete(key)
			taken.set(key, times)
			if (taken.size > MAX_KEYS) taken.delete(taken.keys().next().value!)

			return () => {
				const current = taken.get(key)
				const index = current?.indexOf(now) ?? -1
				if (index !== -1) current!.splice(index, 1)
			}
		},
		size: () => taken.size
	}
}

import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { vi } from 'vitest'
import { runtimeConfig } from './setup'

export const newFolder = () => mkdtempSync(path.join(tmpdir(), 'web-'))

/** A web that has just started: nothing in memory, only what the folder holds. */
export async function startWeb(contentDir = newFolder()) {
	runtimeConfig.contentDir = contentDir
	vi.resetModules()
	const store = await import('../../server/utils/store')
	const { loaders } = await import('../../server/utils/content')
	store.loadStore()
	return { ...store, loaders }
}

export type Web = Awaited<ReturnType<typeof startWeb>>

/** Fake timers stop the clock but not the disk, so work behind a timer needs real turns of the event loop. */
export async function until(done: () => boolean): Promise<void> {
	for (let turn = 0; turn < 20_000 && !done(); turn++) await new Promise(resolve => setImmediate(resolve))
	if (!done()) throw new Error('never happened')
}

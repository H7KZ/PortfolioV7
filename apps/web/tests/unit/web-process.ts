import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, vi } from 'vitest'
import { runtimeConfig } from './setup'

const folders: string[] = []

/** A folder that is gone after the test file. */
export function newFolder(): string {
	const folder = mkdtempSync(path.join(tmpdir(), 'portfolio-web-'))
	folders.push(folder)
	return folder
}

afterAll(() => folders.forEach(folder => rmSync(folder, { recursive: true, force: true, maxRetries: 5 })))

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

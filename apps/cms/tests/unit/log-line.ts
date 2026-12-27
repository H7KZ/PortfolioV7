import { createRequire } from 'node:module'
import { loggerOptions } from '../../src/log-errors'

type Pino = (
	options: object,
	stream: { write: (line: string) => void }
) => Record<'error' | 'warn' | 'info', (...args: unknown[]) => void> & { child: (bindings: object) => ReturnType<Pino> }

/** The whole line the CMS logger writes: the pino that Payload uses, with the options of the CMS. */
export function logLine(write: (logger: ReturnType<Pino>) => void): string {
	const require = createRequire(import.meta.resolve('payload'))
	const pino = require('pino') as Pino
	const lines: string[] = []
	write(pino(loggerOptions, { write: line => void lines.push(line) }))
	return lines.join('')
}

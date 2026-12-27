import { expect, it } from 'vitest'
import { logLine } from './log-line'

const answerOfPostgres = () =>
	Object.assign(new Error('invalid input syntax for type date: "jana@example.com"'), {
		code: '22007',
		detail: 'Failing row contains (Jana Nová).',
		where: "unnamed portal parameter $1 = 'Jana Nová'",
		table: 'contact_submissions'
	})

/** What Drizzle throws for a failed insert, with the answer of Postgres as its cause. */
function failedInsert() {
	const params = 'Jana Nová,jana@example.com,Hello\n    at my shop,\nparams: again'
	const query = 'insert into "contact_submissions" values ($1, $2, $3)'
	return Object.assign(new Error(`Failed query: ${query}\nparams: ${params}`, { cause: answerOfPostgres() }), {
		name: 'DrizzleQueryError',
		query,
		params: params.split(',')
	})
}
const wrapped = () => new Error('Could not create', { cause: failedInsert() })

it.each([
	['as err', { err: failedInsert() }],
	['as error', { error: failedInsert() }],
	['as err with a text', { err: failedInsert(), msg: 'Error running task' }],
	['alone', failedInsert()],
	['inside another error', { err: wrapped() }],
	['inside another error, alone', wrapped()]
])('writes a failed insert %s without anything the visitor sent', (_name, logged) => {
	for (const line of [logLine(logger => logger.error(logged)), logLine(logger => logger.child({ part: 'x' }).error(logged))]) {
		for (const secret of ['Jana', 'jana@', 'my shop', 'again']) expect(line).not.toContain(secret)
		expect(line).toContain('insert into')
		expect(line).toContain('22007')
		expect(line).toContain('log-errors.test.ts')
	}
})

it.each([
	['alone', answerOfPostgres()],
	['as err', { err: answerOfPostgres() }],
	['as err of the class for constraints', { err: Object.assign(new Error('value Jana'), { code: '23514' }) }]
])('leaves out the answer of Postgres that quotes a value, %s', (_name, logged) => {
	const line = logLine(logger => logger.error(logged))
	expect(line).not.toMatch(/jana/i)
	expect(line).toMatch(/22007|23514/)
})

it('cleans a failed query that somebody put into a text', () => {
	const line = logLine(logger => logger.error(`Saving failed. ${failedInsert().message}`))
	expect(line).toContain('Saving failed. Failed query: insert into')
	expect(line).not.toMatch(/jana/i)
})

it('keeps every other line as it was', () => {
	const refused = Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' })
	const line = JSON.parse(logLine(logger => logger.error({ err: new Error('cannot connect', { cause: refused }), queue: 'contact' })))
	expect(line).toMatchObject({
		msg: 'cannot connect',
		queue: 'contact',
		err: { message: 'cannot connect', cause: { message: 'connect ECONNREFUSED', code: 'ECONNREFUSED' } }
	})
	expect(line.err.stack).toContain('log-errors.test.ts')
	expect(JSON.parse(logLine(logger => logger.info('contact.retention_purged deleted=%d', 2)))).toMatchObject({ msg: 'contact.retention_purged deleted=2' })
	expect(JSON.parse(logLine(logger => logger.info({ msg: 'Running', new: 1 })))).toMatchObject({ msg: 'Running', new: 1 })
})

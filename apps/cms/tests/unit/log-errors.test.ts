import { expect, it } from 'vitest'
import { describeError } from '../../src/log-errors'

/** What Drizzle throws for a failed insert, with the answer of Postgres as its cause. */
function failedInsert() {
	const params = 'Jana Nová,jana@example.com,Hello\n    at my shop,\nparams: again'
	const cause = Object.assign(new Error('invalid byte sequence for "jana@example.com"'), {
		code: '22021',
		detail: 'Failing row contains (Jana Nová).',
		table: 'contact_submissions'
	})
	const query = 'insert into "contact_submissions" values ($1, $2, $3)'
	return Object.assign(new Error(`Failed query: ${query}\nparams: ${params}`, { cause }), { name: 'DrizzleQueryError', query, params: params.split(',') })
}

it.each([
	['a failed query', failedInsert()],
	['an error around it', new Error('Could not create', { cause: failedInsert() })]
])('logs %s without the values the visitor sent', (_name, error) => {
	const logged = JSON.stringify(describeError(error))
	for (const secret of ['Jana', 'jana@', 'my shop', 'again']) expect(logged).not.toContain(secret)
	expect(logged).toContain('insert into')
	expect(logged).toContain('22021')
	expect(logged).toContain('log-errors.test.ts')
})

it('keeps any other error readable', () => {
	const error = new Error('cannot connect', { cause: Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' }) })
	expect(describeError(error)).toMatchObject({ type: 'Error', message: 'cannot connect', cause: { message: 'connect ECONNREFUSED', code: 'ECONNREFUSED' } })
	expect(describeError('text')).toBe('text')
})

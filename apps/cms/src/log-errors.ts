/** Postgres errors of these classes quote the value they refused. */
const QUOTES_DATA = /^2[23]/

interface ErrorDetails {
	code?: string
	table?: string
	column?: string
	constraint?: string
}

/** A failed query names its values after "params:", and those can be a whole message of a visitor. */
function withoutValues(message: string, code?: string): string {
	if (code && QUOTES_DATA.test(code)) return 'message left out, it quotes the refused value'
	const query = message.indexOf('Failed query:')
	const params = message.indexOf('\nparams:', query)
	return query === -1 || params === -1 ? message : `${message.slice(0, params)}\nparams: left out`
}

/** What the log says about an error: where and why it happened, without the data that was being saved. */
function describeError(error: unknown): unknown {
	if (!(error instanceof Error)) return error
	const { code, table, column, constraint } = error as Error & ErrorDetails
	const message = withoutValues(error.message, code)
	const stack = message === error.message ? error.stack : error.stack?.includes(error.message) ? error.stack.replace(error.message, () => message) : undefined
	return {
		type: error.name,
		message,
		stack: stack ?? message,
		...Object.fromEntries(Object.entries({ code, table, column, constraint }).filter(([, value]) => value !== undefined)),
		...(error.cause === undefined ? {} : { cause: describeError(error.cause) })
	}
}

function withoutErrorValues(logged: unknown): unknown {
	if (typeof logged === 'string') return withoutValues(logged)
	if (logged instanceof Error) return { err: describeError(logged) }
	if (typeof logged !== 'object' || logged === null) return logged
	return Object.fromEntries(Object.entries(logged).map(([key, value]) => [key, describeError(value)]))
}

/** A hook and not a serializer: pino copies the message of an error into the line before any serializer sees it. */
export const loggerOptions = {
	// The hook already described it; the one of pino would drop the code of the cause.
	serializers: { err: (described: unknown) => described },
	hooks: {
		logMethod(args: unknown[], method: (...args: never[]) => void) {
			method.apply(this, args.map(withoutErrorValues) as never[])
		}
	}
}

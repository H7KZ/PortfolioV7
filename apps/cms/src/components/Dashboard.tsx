import type { ServerProps } from 'payload'
import { formatAdminURL } from 'payload/shared'
import { readWaiting, type Count } from '../hooks/content/waiting'

const LIST = { display: 'flex', flexWrap: 'wrap', gap: '0 24px', margin: 0, padding: 0, listStyle: 'none' } as const
const LINK = { display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 44 } as const

/** Above the cards of the dashboard: what is new, what is unfinished, what has no Czech. */
export async function Dashboard({ payload, user }: ServerProps) {
	const { messages, drafts, czech } = await readWaiting(payload, user)
	const { admin } = payload.config.routes

	const row = (title: string, counts: Count[], nothing: string) => (
		<div>
			<h3 style={{ margin: '0 0 4px' }}>{title}</h3>
			{counts.length ? (
				<ul style={LIST}>
					{counts.map(({ label, count, path }) => (
						<li key={path}>
							<a href={formatAdminURL({ adminRoute: admin, path })} style={LINK}>
								<strong>{count}</strong> {label}
							</a>
						</li>
					))}
				</ul>
			) : (
				<p style={{ margin: 0 }}>{nothing}</p>
			)}
		</div>
	)

	return (
		<section aria-label="What is waiting" style={{ display: 'grid', gap: 24, margin: '24px 0 40px', padding: '0 6px' }}>
			{row('Inbox', messages, '')}
			{row('Not published', drafts, 'Everything is published.')}
			{row('Projects, posts and pages without complete Czech', czech, 'Every project, post and page is in Czech.')}
		</section>
	)
}

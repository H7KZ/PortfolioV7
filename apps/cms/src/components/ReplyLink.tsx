'use client'

import { useFormFields } from '@payloadcms/ui'

/** Opens a new mail to the visitor. */
export function ReplyLink() {
	const email = useFormFields(([fields]) => fields.email?.value)
	if (typeof email !== 'string' || !email) return null
	return (
		<p>
			<a href={`mailto:${encodeURIComponent(email).replace('%40', '@')}`} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44 }}>
				Reply by e-mail
			</a>
		</p>
	)
}

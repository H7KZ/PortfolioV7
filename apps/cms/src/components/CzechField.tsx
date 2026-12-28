'use client'

import { useConfig, useDocumentInfo } from '@payloadcms/ui'
import { formatAdminURL } from 'payload/shared'
import { useEffect, useState } from 'react'
import { czechStatus, type Czech } from '../hooks/content/czech'

/** Sidebar line of a post, project or page: "Czech: complete" or "Czech: missing title, content". */
export function CzechField() {
	const { collectionSlug, id, lastUpdateTime } = useDocumentInfo()
	const { config } = useConfig()
	const [czech, setCzech] = useState<Czech | null>(null)
	const url = id && formatAdminURL({ apiRoute: config.routes.api, path: `/${collectionSlug}/${id}/czech` })

	useEffect(() => {
		if (!url) return
		const controller = new AbortController()
		fetch(url, { credentials: 'include', signal: controller.signal })
			.then(response => (response.ok ? response.json() : null))
			.then(setCzech)
			.catch(() => {})
		return () => controller.abort()
	}, [url, lastUpdateTime])

	return czech && <p style={{ margin: '0 0 24px' }}>Czech: {czechStatus(czech)}</p>
}

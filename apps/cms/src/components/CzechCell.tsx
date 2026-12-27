import type { DefaultServerCellComponentProps } from 'payload'
import { cache } from 'react'
import { czechStatus } from '../hooks/content/czech'
import { readMissingCzech, type TranslatedCollection } from '../hooks/content/translations'

/** One query for the whole list instead of one for each row. */
const readOnce = cache(readMissingCzech)

export async function CzechCell({ payload, collectionSlug, rowData }: DefaultServerCellComponentProps) {
	const missing = (await readOnce(payload, collectionSlug as TranslatedCollection)).get(rowData.id as number)
	return missing && <span>{czechStatus(missing)}</span>
}

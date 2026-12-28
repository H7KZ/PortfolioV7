import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import {
	APIError,
	type CollectionAfterChangeHook,
	type CollectionAfterDeleteHook,
	type CollectionBeforeChangeHook,
	type CollectionBeforeDeleteHook,
	type CollectionBeforeOperationHook,
	type PayloadRequest
} from 'payload'
import { isAdmin } from '../access'
import { renderStoredHtml } from '../rich-text/stored-html'
import { fileKind, FileProblem, preparePicture, type FileKind, type Variant } from './picture'
import { findUses, otherFiles } from './usage'

/** Request context of the scripts that bring files with ready-made copies. */
export const KEEP_FILE = { keepFile: true }

const SPARE_BYTES = 100_000_000
const NAMED_USES = 5
const KIND_NAMES: Record<FileKind, string> = { picture: 'picture', pdf: 'PDF', video: 'video' }

const refuse = (message: string) => new APIError(message, 400, null, true)

export function kindOfType(mimeType: string | null | undefined): FileKind | null {
	if (mimeType?.startsWith('image/')) return 'picture'
	if (mimeType === 'application/pdf') return 'pdf'
	return mimeType?.startsWith('video/') ? 'video' : null
}

/** `photo.jpg` becomes `photo-800-1f3a09bc.webp`; the hash keeps it apart from the copy of `photo.png`. */
export function variantName(filename: string, { width, data }: Variant): string {
	return `${path.parse(filename).name}-${width}-${createHash('sha256').update(data).digest('hex').slice(0, 8)}.webp`
}

export function inUseMessage(filename: string, uses: string[]): string {
	const rest = uses.length - NAMED_USES
	const places = `${uses.slice(0, NAMED_USES).join('; ')}${rest > 0 ? `; and ${rest} more` : ''}`
	return `${filename} was not deleted, because it is still used in ${places}. Take it out there first.`
}

function mediaDir(req: PayloadRequest): string {
	return (req.payload.collections.media.config.upload as { staticDir: string }).staticDir
}

async function orRefuse<T>(work: Promise<T>): Promise<T> {
	try {
		return await work
	} catch (error) {
		throw error instanceof FileProblem ? refuse(error.message) : error
	}
}

/**
 * Checks and cleans an uploaded file. Payload deletes the old file of a replaced one before it validates anything, so every reason to
 * refuse has to be found here, before that.
 */
export const prepareUpload: CollectionBeforeOperationHook = async ({ args, operation, overrideAccess, req }) => {
	const { file } = req
	if ((operation !== 'create' && operation !== 'update') || !file?.data || req.context.keepFile) return
	// Access is checked after this hook, and nobody else should make the server decode pictures.
	if (!overrideAccess && !(await isAdmin({ req }))) return

	const id = (args as { id?: number | string }).id
	if (operation === 'update' && id === undefined) throw refuse('Replace one file at a time.')

	const kind = await orRefuse(fileKind(file.data))
	if (id !== undefined) {
		const old = await req.payload.db.findOne<{ id: number; mimeType?: string }>({ collection: 'media', where: { id: { equals: id } }, req })
		const oldKind = kindOfType(old?.mimeType)
		if (oldKind && oldKind !== kind) {
			throw refuse(`This file is a ${KIND_NAMES[oldKind]}, so only another ${KIND_NAMES[oldKind]} can replace it. Upload anything else as a new file.`)
		}
	}

	const picture = kind === 'picture' ? await orRefuse(preparePicture(file.data)) : null
	const data = picture?.data ?? file.data
	const variants = picture?.variants ?? []

	const directory = mediaDir(req)
	await fs.mkdir(directory, { recursive: true })
	const { bavail, bsize } = await fs.statfs(directory)
	const needed = [data, ...variants.map(variant => variant.data)].reduce((sum, { length }) => sum + length, 0)
	if (bavail * bsize < needed + SPARE_BYTES)
		throw refuse('The disk of the server is almost full, so the file was not saved. Delete files you no longer use, then upload it again.')

	// The site does not serve a name with two dots in a row.
	req.file = { ...file, name: file.name.replace(/\.{2,}/g, '.'), data, size: data.length }
	req.context.variants = variants
}

/** Writes the copies next to the file, whose final name is only known now. A new file never keeps the copies of the old one. */
export const saveVariants: CollectionBeforeChangeHook = async ({ data, req }) => {
	const variants = req.context.variants as Variant[] | undefined
	if (!variants) return data
	delete req.context.variants
	const names: Record<string, string> = {}
	for (const variant of variants) {
		const name = variantName(data.filename as string, variant)
		await fs.writeFile(path.join(mediaDir(req), name), variant.data)
		names[`webp${variant.width}`] = name
	}
	return { ...data, formats: variants.length > 0 ? names : null }
}

/** Deletes the copies a picture had, except those that are a file of their own in the library or that another picture shows too. */
async function removeVariants(req: PayloadRequest, id: number, formats: unknown): Promise<void> {
	const names = Object.values((formats ?? {}) as Record<string, unknown>).filter(
		(name): name is string => typeof name === 'string' && name !== '' && path.basename(name) === name
	)
	if (names.length === 0) return
	const kept = new Set((await otherFiles(req, id)).flatMap(other => [other.filename, ...Object.values(other.formats)]))
	for (const name of names) if (!kept.has(name)) await fs.rm(path.join(mediaDir(req), name), { force: true })
}

const SHOWN = ['filename', 'alt', 'width', 'height', 'mimeType', 'formats'] as const

/** Articles store ready HTML, so a new file, size or description has to be written into it. */
export const refreshUses: CollectionAfterChangeHook = async ({ doc, previousDoc, operation, req }) => {
	if (operation !== 'update' || SHOWN.every(key => JSON.stringify(doc[key] ?? null) === JSON.stringify(previousDoc[key] ?? null))) return doc
	await renderStoredHtml(req, { mediaId: doc.id as number })
	if (doc.filename !== previousDoc.filename) await removeVariants(req, doc.id as number, previousDoc.formats)
	return doc
}

export const refuseWhenUsed: CollectionBeforeDeleteHook = async ({ id, req }) => {
	const file = await req.payload.db.findOne<{ id: number; filename?: string }>({ collection: 'media', where: { id: { equals: id } }, req })
	if (!file?.filename) return
	const uses = await findUses(req, { id: file.id, filename: file.filename })
	if (uses.length > 0) throw refuse(inUseMessage(file.filename, uses))
}

export const deleteVariants: CollectionAfterDeleteHook = async ({ doc, req }) => {
	await removeVariants(req, doc.id as number, doc.formats)
	return doc
}

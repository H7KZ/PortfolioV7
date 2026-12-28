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
import { fileFormat, FileProblem, preparePicture, type FileFormat, type Variant } from './picture'
import { findUses, otherFiles } from './usage'
import { cleanVideo } from './video'

/** Request context of the scripts that bring files with ready-made copies. */
export const KEEP_FILE = { keepFile: true }
/** Request context of a script whose texts name the file. It is checked and cleaned like any other. */
export const KEEP_NAME = { keepName: true }

const SPARE_BYTES = 100_000_000
const NAMED_USES = 5

type FileKind = 'picture' | 'PDF' | 'video'

const TYPES: Record<FileFormat, { extension: string; mimetype: string }> = {
	jpeg: { extension: 'jpg', mimetype: 'image/jpeg' },
	png: { extension: 'png', mimetype: 'image/png' },
	webp: { extension: 'webp', mimetype: 'image/webp' },
	avif: { extension: 'avif', mimetype: 'image/avif' },
	gif: { extension: 'gif', mimetype: 'image/gif' },
	pdf: { extension: 'pdf', mimetype: 'application/pdf' },
	mp4: { extension: 'mp4', mimetype: 'video/mp4' }
}

const refuse = (message: string) => new APIError(message, 400, null, true)

export function kindOfType(mimeType: string | null | undefined): FileKind | null {
	if (mimeType?.startsWith('image/')) return 'picture'
	if (mimeType === 'application/pdf') return 'PDF'
	return mimeType?.startsWith('video/') ? 'video' : null
}

const hashOf = (data: Buffer) => createHash('sha256').update(data).digest('hex').slice(0, 8)

/**
 * `photo.jfif` becomes `photo-1f3a09bc.jpg`. Browsers keep a file for a month, so another content needs another name, and the site knows
 * what a file is only by its ending. The length leaves room for the names of the copies.
 */
export function storedName(filename: string, format: FileFormat, data: Buffer): string {
	// The site serves no name with two dots in a row or one at the start.
	const { name } = path.parse(filename.replace(/\.{2,}/g, '.').replace(/^\./, ''))
	return `${[...name].slice(0, 50).join('')}-${hashOf(data)}.${TYPES[format].extension}`
}

/** `photo.jpg` becomes `photo-800-1f3a09bc.webp`; the hash keeps it apart from the copy of `photo.png`. */
export function variantName(filename: string, { width, data }: Variant): string {
	return `${path.parse(filename).name}-${width}-${hashOf(data)}.webp`
}

function listed(uses: string[]): string {
	const rest = uses.length - NAMED_USES
	return `${uses.slice(0, NAMED_USES).join('; ')}${rest > 0 ? `; and ${rest} more` : ''}`
}

export function inUseMessage(filename: string, uses: string[]): string {
	return `${filename} was not deleted, because it is still used in ${listed(uses)}. Take it out there first.`
}

function linkedMessage(filename: string, uses: string[]): string {
	return `${filename} is linked by its address, and a new file gets a new one. Upload the new file as another one, link to that instead, then delete this one. Linked in ${listed(uses)}.`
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

	const format = await orRefuse(fileFormat(file.data))
	const { mimetype } = TYPES[format]
	const kind = kindOfType(mimetype)
	if (id !== undefined) {
		const old = await req.payload.db.findOne<{ id: number; filename?: string; mimeType?: string }>({
			collection: 'media',
			where: { id: { equals: id } },
			req
		})
		const oldKind = kindOfType(old?.mimeType)
		if (oldKind && oldKind !== kind) {
			throw refuse(`This file is a ${oldKind}, so only another ${oldKind} can replace it. Upload anything else as a new file.`)
		}
		const links = old?.filename ? await findUses(req, { id: old.id, filename: old.filename, byAddress: true }) : []
		if (links.length > 0) throw refuse(linkedMessage(old!.filename!, links))
	}

	const picture = kind === 'picture' ? await orRefuse(preparePicture(file.data)) : null
	const film = format === 'mp4' ? await orRefuse(Promise.resolve().then(() => cleanVideo(file.data))) : null
	const data = picture?.data ?? film ?? file.data
	const variants = picture?.variants ?? []

	const directory = mediaDir(req)
	await fs.mkdir(directory, { recursive: true })
	const { bavail, bsize } = await fs.statfs(directory)
	const needed = [data, ...variants.map(variant => variant.data)].reduce((sum, { length }) => sum + length, 0)
	if (bavail * bsize < needed + SPARE_BYTES)
		throw refuse('The disk of the server is almost full, so the file was not saved. Delete files you no longer use, then upload it again.')

	req.file = { ...file, name: req.context.keepName ? file.name : storedName(file.name, format, data), mimetype, data, size: data.length }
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

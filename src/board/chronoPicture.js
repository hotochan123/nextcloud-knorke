/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Factory job 530) The picture of a picture card of a chronology: a PNG or
 * JPEG file (dropped, uploaded, or picked in Nextcloud Files) becomes a copy
 * in the board (data.img, as the pictures of job 203: a data URI of at most
 * IMAGE_MAX characters) and its shape (data.imgR, height per width in
 * thousandths, CH_IMGR_MIN–CH_IMGR_MAX).
 * - a file over FILE_MAX bytes, of another type, or a picture over
 *   PIXELS_MAX pixels: no picture ('type' or 'read')
 * - a file whose data URI fits IMAGE_MAX stays as it is
 * - else drawn again as a JPEG (JPEG_QUALITY, on white) with its long side
 *   from LONG_START down, × SHRINK_STEP per try, at most TRIES tries, until it
 *   fits
 * The drawing needs a browser (openBlob); tests pass their own opener.
 * "From Files" (pickFromFiles): the Nextcloud file picker of the page
 * (OC.dialogs.filepicker; accounts only, the caller checks) and the file
 * read through WebDAV with the request token, every path segment encoded.
 */
import { generateRemoteUrl } from '@nextcloud/router'
import { IMAGE_MAX, isImageUri } from '../model/shapeImage.js'
import { CH_IMGR_MAX, CH_IMGR_MIN } from '../model/chrono.js'
import { getRequestToken } from '../util/csrf.js'

/** The types taken. */
export const PICTURE_TYPES = Object.freeze(['image/png', 'image/jpeg'])
/** The largest file (bytes) and picture (pixels). */
export const FILE_MAX = 20 * 1024 * 1024
export const PIXELS_MAX = 25000000
/** Drawing again: the first long side, the factor per try, the tries, the JPEG quality. */
export const LONG_START = 1024
export const SHRINK_STEP = 0.7
export const TRIES = 6
export const JPEG_QUALITY = 0.82

/**
 * @param {unknown} f a File or Blob
 * @return {boolean} a PNG or JPEG
 */
export function isPictureFile(f) {
	return !!f && typeof f === 'object' && PICTURE_TYPES.includes(String(f.type ?? '').toLowerCase())
}

/**
 * @param {Blob} blob the file
 * @return {Promise<string|null>} its data URI
 */
function dataUri(blob) {
	if (typeof FileReader !== 'function') {
		return blob.arrayBuffer().then((b) => 'data:' + blob.type + ';base64,' + Buffer.from(b).toString('base64')).catch(() => null)
	}
	return new Promise((resolve) => {
		const r = new FileReader()
		r.onload = () => resolve(typeof r.result === 'string' ? r.result : null)
		r.onerror = () => resolve(null)
		r.readAsDataURL(blob)
	})
}

/**
 * Default opener: the picture (a PNG or JPEG data URI) decoded as an image in
 * the browser, drawn onto a canvas of its own per try.
 *
 * @param {string} uri the file as a data URI
 * @return {Promise<{w: number, h: number, encode: (w: number, h: number) => string|null}|null>}
 */
export async function openBlob(uri) {
	if (typeof Image !== 'function' || typeof document === 'undefined') return null
	{
		const img = new Image()
		const ok = await new Promise((resolve) => {
			img.onload = () => resolve(true)
			img.onerror = () => resolve(false)
			img.src = uri
		})
		const w = img.naturalWidth
		const h = img.naturalHeight
		if (!ok || !(w > 0 && h > 0)) return null
		return {
			w,
			h,
			encode(cw, chh) {
				const canvas = document.createElement('canvas')
				try {
					canvas.width = cw
					canvas.height = chh
					const ctx = canvas.getContext('2d')
					if (!ctx) return null
					ctx.fillStyle = '#ffffff'
					ctx.fillRect(0, 0, cw, chh)
					ctx.imageSmoothingEnabled = true
					ctx.imageSmoothingQuality = 'high'
					ctx.drawImage(img, 0, 0, cw, chh)
					return canvas.toDataURL('image/jpeg', JPEG_QUALITY)
				} catch (e) {
					return null
				} finally {
					// Safari keeps a canvas' memory until its size is 0
					canvas.width = 0
					canvas.height = 0
				}
			},
		}
	}
}

/**
 * @param {number} w width
 * @param {number} h height
 * @return {number} data.imgR: height per width in thousandths, within CH_IMGR_MIN–CH_IMGR_MAX
 */
export function ratioOf(w, h) {
	return Math.max(CH_IMGR_MIN, Math.min(CH_IMGR_MAX, Math.round(1000 * h / w)))
}

/**
 * @param {Blob|File} blob a dropped, uploaded or picked file
 * @param {(uri: string) => Promise<object|null>} [open] picture opener (openBlob)
 * @param {(blob: Blob) => Promise<string|null>} [read] data URI of a file (tests)
 * @return {Promise<{uri: string, imgR: number}|{error: 'type'|'read'}>}
 */
export async function readPicture(blob, open = openBlob, read = dataUri) {
	if (!isPictureFile(blob)) return { error: 'type' }
	if (!(blob.size > 0) || blob.size > FILE_MAX) return { error: 'read' }
	const src = await read(blob)
	if (typeof src !== 'string' || !/^data:image\/(png|jpeg);base64,/.test(src)) return { error: 'read' }
	const pic = await open(src)
	if (!pic || !(pic.w > 0 && pic.h > 0) || pic.w * pic.h > PIXELS_MAX) return { error: 'read' }
	const imgR = ratioOf(pic.w, pic.h)
	// a small file stays as it is
	if (isImageUri(src)) return { uri: src, imgR }
	const long = Math.max(pic.w, pic.h)
	let side = Math.min(LONG_START, long)
	for (let i = 0; i < TRIES && side >= 1; i++) {
		const k = side / long
		const uri = pic.encode(Math.max(1, Math.round(pic.w * k)), Math.max(1, Math.round(pic.h * k)))
		if (typeof uri === 'string' && isImageUri(uri)) return { uri, imgR }
		side = Math.floor(side * SHRINK_STEP)
	}
	return { error: 'read' }
}

/**
 * @return {string} the user id of the signed-in page ('' without one)
 */
function pageUser() {
	try {
		return globalThis.document?.head?.dataset?.user ?? ''
	} catch (e) {
		return ''
	}
}

/**
 * @param {object} [o] the page's OC (tests)
 * @return {boolean} the page has the Nextcloud file picker
 */
export function canPickFiles(o = globalThis.OC) {
	return typeof o?.dialogs?.filepicker === 'function'
}

/**
 * @param {string} path a path in the person's Files ("/Photos/a b.jpg")
 * @param {string} user the user id
 * @param {string} [root] the person's WebDAV root (tests; else from the page)
 * @return {string} its WebDAV URL, every segment encoded
 */
export function davUrl(path, user, root) {
	const segs = String(path).split('/').filter((p) => p !== '' && p !== '.' && p !== '..')
	return (root ?? generateRemoteUrl('dav/files/' + encodeURIComponent(user))).replace(/\/+$/, '') + '/' + segs.map(encodeURIComponent).join('/')
}

/**
 * "From Files": the file picker of the page, then the picked file through WebDAV.
 *
 * @param {string} title the picker's title
 * @param {{oc?: object, user?: string, token?: string, fetch?: Function, root?: string}} [o] the page's OC, user id, request token, fetch, WebDAV root (tests)
 * @return {Promise<Blob|null>} the file (its type from the answer), null when nothing was picked;
 *   (job 774) rejects when the picked file could not be loaded
 */
export async function pickFromFiles(title, { oc = globalThis.OC, user = pageUser(), token = getRequestToken(), fetch = globalThis.fetch, root } = {}) {
	if (!canPickFiles(oc) || typeof fetch !== 'function' || typeof user !== 'string' || user === '') return null
	const path = await new Promise((resolve, reject) => {
		try {
			oc.dialogs.filepicker(title, (p) => resolve(Array.isArray(p) ? p[0] : p), false, [...PICTURE_TYPES], true)
		} catch (e) {
			reject(e)
		}
	})
	if (typeof path !== 'string' || path === '') return null
	const r = await fetch(davUrl(path, user, root), { headers: { requesttoken: token ?? '', 'X-Requested-With': 'XMLHttpRequest' }, credentials: 'same-origin' })
	if (!r.ok) throw new Error('HTTP ' + r.status)
	const b = await r.blob()
	const type = (r.headers?.get?.('content-type') ?? b.type ?? '').split(';')[0].trim().toLowerCase()
	return type === b.type ? b : new Blob([b], { type })
}

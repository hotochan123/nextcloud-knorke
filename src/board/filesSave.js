/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * "Save in Files" of the process text (factory job 361), in the part
 * processText: a Markdown file in the folder FOLDER of the person's Files,
 * through WebDAV in the browser (no route of Knorke): MKCOL the folder (201
 * made, 405 there), then PUT with If-None-Match: * under the name of
 * exportFileName (board title, local day, md); taken (412) → " (2)", " (3)"
 * … before ".md", at most NAME_TRIES names. The title is cleaned by
 * titledFileName (no "/", "\", ":" …) and every segment URL-encoded, so a
 * file never lands outside the folder. Only for accounts (the caller).
 */
import { generateRemoteUrl } from '@nextcloud/router'
import { getRequestToken } from '../util/csrf.js'
import { exportFileName } from '../scene/exportImage.js'

/** The folder in the root of Files. */
export const FOLDER = 'Knorke'
/** Most names tried on a clash. */
export const NAME_TRIES = 99

/**
 * @param {string} name file name ending with .md
 * @param {number} k the try (1: the name itself)
 * @return {string} the name of try k
 */
export function nthName(name, k) {
	return k <= 1 ? name : name.replace(/\.md$/, '') + ' (' + k + ').md'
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
 * Saves the text (file comment).
 *
 * @param {string} text the Markdown text
 * @param {{title?: string, date?: Date, user?: string, root?: string, token?: string, fetch?: Function}} [o] board title, day,
 *   user id, the WebDAV root of the user's files, the request token, fetch (tests)
 * @return {Promise<{ok: true, path: string}|{ok: false}>} path: FOLDER/<name>
 */
export async function saveInFiles(text, { title = '', date = new Date(), user = pageUser(), root = null, token = getRequestToken(), fetch = globalThis.fetch } = {}) {
	if (typeof text !== 'string' || typeof fetch !== 'function' || typeof user !== 'string' || user === '') return { ok: false }
	const base = (root ?? generateRemoteUrl('dav/files/' + encodeURIComponent(user))).replace(/\/+$/, '') + '/' + encodeURIComponent(FOLDER)
	const headers = { requesttoken: token ?? '', 'X-Requested-With': 'XMLHttpRequest' }
	try {
		const mk = await fetch(base, { method: 'MKCOL', headers, credentials: 'same-origin' })
		if (mk.status !== 201 && mk.status !== 405) return { ok: false }
		const name = exportFileName(title, date, 'md')
		for (let k = 1; k <= NAME_TRIES; k++) {
			const n = nthName(name, k)
			const r = await fetch(base + '/' + encodeURIComponent(n), {
				method: 'PUT',
				headers: { ...headers, 'If-None-Match': '*', 'Content-Type': 'text/markdown; charset=utf-8' },
				body: text,
				credentials: 'same-origin',
			})
			if (r.status === 412) continue
			return r.ok ? { ok: true, path: FOLDER + '/' + n } : { ok: false }
		}
	} catch (e) {
		// network: not saved
	}
	return { ok: false }
}

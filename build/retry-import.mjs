/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 774: a lazy chunk whose request failed once can be loaded
 * again without reloading the page. Chrome remembers a failed import() of an
 * address for the life of the page and never asks again, so every dynamic
 * import of a chunk gets a second try under another address (?r=<number>).
 * The number is the same for ten seconds: a part that imports its chunk
 * several times (util/parts.js vector) gets one copy of it.
 */

/** A dynamic import of a chunk beside this one, as the build writes it. */
const CHUNK = /\bimport\("(\.\/[\w.-]+\.chunk\.mjs)"\)/g

/**
 * @param {string} code a built file
 * @return {string} with the second try behind each dynamic import of a chunk
 */
export function withRetry(code) {
	return code.replace(CHUNK, (m, url) => `${m}.catch(()=>import("${url}?r="+(Date.now()/1e4|0)))`)
}

/** @return {object} vite plugin; last, so nothing after it looks for the plain import() */
export function retryImports() {
	return {
		name: 'knorke-retry-import',
		enforce: 'post',
		generateBundle: {
			order: 'post',
			handler(_, bundle) {
				for (const file of Object.values(bundle)) {
					if (file.type === 'chunk') file.code = withRetry(file.code)
				}
			},
		},
	}
}

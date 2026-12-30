/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * The unfinished text of the window "Process text" (job 774): closed with
 * Esc, "Close" or a click beside it, it is there again the next time the
 * window opens for the same diagram (or for a new one). Only the last one,
 * only in this page; applied or put back to the original it is gone.
 */

/** @type {{key: string, text: string}|null} */
let draft = null

/** @param {string[]|null} ids the diagram of the window, null: a new one @return {string} */
const keyOf = (ids) => (ids === null ? 'new' : [...ids].sort().join(' '))

/**
 * @param {string[]|null} ids the diagram of the window
 * @param {string|null} text its text as it was left; null: nothing to keep
 */
export function keepDraft(ids, text) {
	if (text !== null) draft = { key: keyOf(ids), text }
	else if (draft?.key === keyOf(ids)) draft = null
}

/**
 * @param {string[]|null} ids the diagram of the window
 * @return {string|null} the text it was left with, null: none
 */
export function draftOf(ids) {
	return draft?.key === keyOf(ids) ? draft.text : null
}

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Flat notes (factory job 293). A note that is made on a timeline (job 291)
 * or dropped onto one becomes flat: NOTE_FLAT_W × NOTE_FLAT_H around the
 * centre it had, text size NOTE_SIZE_S, style.flat 'on'. It stays flat off
 * the timeline. Its text never shrinks below NOTE_SIZE_S (model/text.js
 * noteTextLayout) and its corners resize freely (scene/TransformController).
 */
import { NOTE_FLAT_H, NOTE_FLAT_W, NOTE_SIZE_S } from './tokens.js'

/**
 * @param {object} item WireItem
 * @return {boolean} a note with style.flat 'on'
 */
export function isFlatNote(item) {
	return item?.t === 'sticky' && item.style?.flat === 'on'
}

/**
 * @param {{x: number, y: number, w: number, h: number}} box a box (any frame of reference)
 * @return {{x: number, y: number, w: number, h: number}} the flat box with the same centre
 */
export function flatBox(box) {
	return {
		x: box.x + box.w / 2 - NOTE_FLAT_W / 2,
		y: box.y + box.h / 2 - NOTE_FLAT_H / 2,
		w: NOTE_FLAT_W,
		h: NOTE_FLAT_H,
	}
}

/** The style fields a note gets when it becomes flat. */
export const FLAT_STYLE = Object.freeze({ fontSize: NOTE_SIZE_S, flat: 'on' })

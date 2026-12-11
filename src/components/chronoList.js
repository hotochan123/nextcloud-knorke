/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Factory job 552, design round 6b step 10) The list of a chronology's dense spot (ChronoList.vue), pure: its size,
 * its place at the sign or the pointer, and its keys.
 */

/** The list: width, head, row and bottom (screen px, runde6b.md "Überfahren eines Schildes"). */
export const LIST_W = 300
export const LIST_HEAD = 44
export const LIST_ROW = 30
export const LIST_FOOT = 8
/** Its distance to the window's edges, below a sign and below the pointer (px). */
export const LIST_EDGE = 8
const BELOW_SIGN = 6
const BELOW_POINTER = 12

/**
 * @param {number} n rows
 * @param {number} bh the board's height (px)
 * @return {number} the list's height: head, rows, bottom; at most the board less LIST_EDGE above and below (then it
 *   scrolls)
 */
export function listHeight(n, bh) {
	const full = LIST_HEAD + Math.max(0, n) * LIST_ROW + LIST_FOOT
	return Number.isFinite(bh) && bh > 0 ? Math.max(LIST_HEAD + LIST_FOOT, Math.min(full, bh - 2 * LIST_EDGE)) : full
}

/**
 * The list's place: centred under the sign (6 below it) or, at a magnifier, under the pointer (12 below it); above it
 * when it does not fit below; always LIST_EDGE inside the board.
 *
 * @param {{kind: string, rect: {x: number, y: number, w: number, h: number}, at?: {x: number, y: number}}} spot the
 *   target (board px)
 * @param {number} h the list's height
 * @param {{w: number, h: number}|null} board the board's size (px)
 * @return {{x: number, y: number}} its upper left corner (board px)
 */
export function listPlace(spot, h, board) {
	const r = spot?.rect ?? { x: 0, y: 0, w: 0, h: 0 }
	const lens = spot?.kind === 'lens' && spot.at
	const cx = lens ? spot.at.x : r.x + r.w / 2
	const below = lens ? spot.at.y + BELOW_POINTER : r.y + r.h + BELOW_SIGN
	const above = (lens ? spot.at.y - BELOW_POINTER : r.y - BELOW_SIGN) - h
	const bw = board?.w > 0 ? board.w : Infinity
	const bh = board?.h > 0 ? board.h : Infinity
	const x = Math.max(LIST_EDGE, Math.min(bw - LIST_EDGE - LIST_W, cx - LIST_W / 2))
	let y = below
	if (below + h > bh - LIST_EDGE) y = above >= LIST_EDGE ? above : Math.max(LIST_EDGE, bh - LIST_EDGE - h)
	return { x, y }
}

/**
 * A key while the list is open.
 *
 * @param {number} hi the row lit (-1: none)
 * @param {string} key KeyboardEvent.key
 * @param {number} n rows
 * @return {{hi?: number, pick?: number, close?: true}|null} the row to light, the row picked, or close; null: not the
 *   list's key
 */
export function listKey(hi, key, n) {
	if (key === 'Escape') return { close: true }
	if (n <= 0) return null
	if (key === 'ArrowDown') return { hi: hi < 0 ? 0 : Math.min(n - 1, hi + 1) }
	if (key === 'ArrowUp') return { hi: hi < 0 ? 0 : Math.max(0, hi - 1) }
	if (key === 'Enter') return { pick: hi >= 0 && hi < n ? hi : 0 }
	return null
}

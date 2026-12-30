/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Factory job 636, round 1) Where the hint of a whole text stands: never over
 * its item (its handles, the pointer resting on it), when the board leaves room.
 * Below, above, right or left of the item, the first side where the whole hint
 * fits; else below or above, where there is more room, its height limited to
 * that room (it scrolls). Only when neither has WHOLE_MIN_ROOM px (the item
 * fills the board's height) it lies over the item (popoverPlace).
 */
import { REACT_POP_GAP as G, REACT_POP_MARGIN as M, popoverPlace } from './reactions.js'

/** The least height a hint keeps beside its item: two lines. */
export const WHOLE_MIN_ROOM = 48

/**
 * @param {{x:number, y:number, w:number, h:number}|null} rect the item, board px
 * @param {{w:number, h:number}|null} size the hint's own size (its height not limited by maxH)
 * @param {{w:number, h:number}|null} board the board, px
 * @return {{x:number, y:number, maxH:number|null}} its place; maxH: its height limited to that
 */
export function wholePlace(rect, size, board) {
	if (!rect || !size || !board) return { ...popoverPlace(rect, size, board), maxH: null }
	const { w, h } = size
	const cx = Math.min(Math.max(rect.x, M), Math.max(M, board.w - w - M))
	const cy = Math.min(Math.max(rect.y, M), Math.max(M, board.h - h - M))
	const down = board.h - M - (rect.y + rect.h + G)
	const up = rect.y - G - M
	const at = (side, hh) => side === 0 ? { x: cx, y: rect.y + rect.h + G } : { x: cx, y: rect.y - G - hh }
	if (down >= h) return { ...at(0, h), maxH: null }
	if (up >= h) return { ...at(1, h), maxH: null }
	if (h <= board.h - 2 * M) {
		if (board.w - M - (rect.x + rect.w + G) >= w) return { x: rect.x + rect.w + G, y: cy, maxH: null }
		if (rect.x - G - M >= w) return { x: rect.x - G - w, y: cy, maxH: null }
	}
	const side = down >= up ? 0 : 1
	const room = Math.floor(Math.max(down, up))
	if (room < WHOLE_MIN_ROOM) return { ...popoverPlace(rect, size, board), maxH: null }
	return { ...at(side, room), maxH: room }
}

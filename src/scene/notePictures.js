/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Job 292) Notes as pictures: the rules of the renderer's note pictures,
 * free of Konva. A note on the static layer at LOD 0 with shadows is drawn
 * once with its shadows into a cached bitmap (Konva Node.cache) and then
 * only placed; without a graphics chip the soft shadows (nodes/shade.js)
 * cost most of a pan at 100 %.
 *
 * - sharpness: k = camera scale · device pixel ratio. A new picture takes the
 *   ratio pictureRatio(k), the smallest step at or above k (never enlarged,
 *   so never blurred). The steps are 2^m and 1.5 · 2^m (… 0.375, 0.5, 0.75,
 *   1, 1.5, 2, 3 …, at least PICTURE_MIN_RATIO), so a picture is shrunk by
 *   at most 1.5, and a step times a multiple of 8 is a whole number of
 *   device pixels (Konva's cache rounds its size up to whole world units and
 *   a canvas size down to whole pixels: a step like √2 would stretch the
 *   bitmap). A picture stays valid while stepBelow(r) < k ≤ r, so a zoom
 *   from 100 % to 30 % renews it at most four times
 * - frame: the note's box in its own frame grown by PICTURE_PAD on each side
 *   (the far shadow reaches SHADE_REACH beyond the note), width and height
 *   rounded up to a multiple of 8 world units
 * - limits: no picture when a side would exceed PICTURE_MAX_SIDE device px or
 *   all pictures together PICTURE_BUDGET_PX device px (≈ 96 MB); that note
 *   draws live, as without pictures
 * - pace (round 3, device measurement on the Galaxy Tab): one draw makes new
 *   pictures for at most PICTURE_FRAME_MS (at least one); the notes left
 *   draw live and get theirs in the next frames, made without a draw of
 *   the layer (drawn live they look the same). A zoom that passes a step
 *   renews every note in view: made at once, that blocked the tablet for
 *   about 80 ms per step
 */
import { SHADE_REACH } from './nodes/shade.js'

/** Margin of a picture around the note (world units): its shadows, edge and the flap's shadow. */
export const PICTURE_PAD = Math.ceil(SHADE_REACH) + 2
/** Largest side of one picture (device px). */
export const PICTURE_MAX_SIDE = 4096
/** Device pixels of all pictures together. */
export const PICTURE_BUDGET_PX = 24000000
/** While the camera moves a picture holds until it is shrunk by more than this (never enlarged). */
export const PICTURE_MOVING_SHRINK = 3
/** Zooming in, a new picture takes the step at or above this times the sharpness (room before it is enlarged). */
export const PICTURE_ZOOM_ROOM = 1.5
/** Time one draw spends on new pictures (ms); the first one is always made. */
export const PICTURE_FRAME_MS = 4
/** The smallest step (LOD 0 starts at scale 0.3, so k ≥ 0.3). */
export const PICTURE_MIN_RATIO = 0.375

/**
 * @param {number} k sharpness (camera scale · pixel ratio), > 0
 * @return {number} the picture ratio: the smallest step 2^m or 1.5 · 2^m at or above k
 *   (PICTURE_MIN_RATIO at least; 1 for an invalid k)
 */
export function pictureRatio(k) {
	if (!(k > 0) || !Number.isFinite(k)) return 1
	if (k <= PICTURE_MIN_RATIO) return PICTURE_MIN_RATIO
	const p = Math.pow(2, Math.floor(Math.log2(k)))
	if (k <= p) return p
	if (k <= 1.5 * p) return 1.5 * p
	return 2 * p
}

/**
 * @param {number} r a step
 * @return {number} the step below it (0 at PICTURE_MIN_RATIO)
 */
export function stepBelow(r) {
	if (r <= PICTURE_MIN_RATIO) return 0
	const p = Math.pow(2, Math.floor(Math.log2(r)))
	return r === p ? 0.75 * r : p
}

/**
 * @param {number} r ratio of a picture (a step)
 * @param {number} k sharpness now
 * @return {boolean} the picture is sharp enough and not too large: stepBelow(r) < k ≤ r
 */
export function ratioValid(r, k) {
	return k > 0 && k <= r && k > stepBelow(r)
}

/**
 * @param {number} w note width (world units)
 * @param {number} h note height (world units)
 * @param {number} r picture ratio (a step)
 * @return {{x:number, y:number, width:number, height:number, px:number}|null} the cache frame in
 *   the note's own frame and its device pixels (whole, so their sum stays exact); null when a side exceeds PICTURE_MAX_SIDE or the note is empty
 */
export function pictureFrame(w, h, r) {
	if (!(w > 0) || !(h > 0) || !(r > 0)) return null
	const width = Math.ceil((w + 2 * PICTURE_PAD) / 8) * 8
	const height = Math.ceil((h + 2 * PICTURE_PAD) / 8) * 8
	const dw = Math.ceil(width * r)
	const dh = Math.ceil(height * r)
	if (dw > PICTURE_MAX_SIDE || dh > PICTURE_MAX_SIDE) return null
	return { x: -PICTURE_PAD, y: -PICTURE_PAD, width, height, px: dw * dh }
}

/**
 * @param {number} used device px of the pictures kept
 * @param {number} px device px of a new one
 * @param {number} [budget] PICTURE_BUDGET_PX
 * @return {boolean} the new picture fits
 */
export function fitsBudget(used, px, budget = PICTURE_BUDGET_PX) {
	return used + px <= budget
}

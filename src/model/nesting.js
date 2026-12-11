/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Frames in frames (factory job 290), the pure rules of nesting: how deep
 * an item lies, how many levels lie below it, and whether a frame may lie
 * in a container. The server's counterpart is SyncService::resolveParent
 * (no frame in a frame with lanes, a cycle or more than MAX_ANCESTORS is
 * `bad`).
 */
import { canBeChildOf, typeInfo } from './registry.js'

/**
 * (Job 290) Frames lie in frames: at most this many container ancestors
 * per item (the server's SyncService MAX_ANCESTORS, SceneModel MAX_DEPTH).
 */
export const DEPTH_MAX = 8

/**
 * @param {object} model SceneModel
 * @param {string|null} id item id or null (the board)
 * @return {number} its container ancestors the model holds (0 at the root, -1 for the board)
 */
export function depthOf(model, id) {
	if (id === null || id === undefined || !model.has(id)) {
		return -1
	}
	let n = 0
	const seen = new Set([id])
	for (let p = model.get(id).parent ?? null; p !== null && model.has(p) && !seen.has(p) && n <= DEPTH_MAX; n++) {
		seen.add(p)
		p = model.get(p).parent ?? null
	}
	return n
}

/**
 * @param {object} model SceneModel
 * @param {string|null} id item id or null (a new item)
 * @return {number} levels of items below id (0 without children)
 */
export function heightOf(model, id) {
	if (id === null || id === undefined || !model.has(id)) {
		return 0
	}
	let h = 0
	let level = [id]
	const seen = new Set(level)
	while (level.length > 0 && h <= DEPTH_MAX) {
		const next = []
		for (const p of level) {
			for (const k of model.childrenOf(p) ?? []) {
				if (!seen.has(k)) {
					seen.add(k)
					next.push(k)
				}
			}
		}
		if (next.length === 0) break
		h++
		level = next
	}
	return h
}

/**
 * (Job 290) May a frame (id, or null for a new one) with `height` levels
 * below it lie in container p? A frame without lanes (no lane, no column:
 * the server's rule), never the frame itself or one inside it, and every
 * item of the frame keeps at most DEPTH_MAX ancestors.
 *
 * @param {object} model SceneModel
 * @param {string|null} id the frame (null: a new one)
 * @param {string} p the intended parent
 * @param {number} [height] levels below the frame (default heightOf)
 * @return {boolean}
 */
export function frameMayLieIn(model, id, p, height = heightOf(model, id)) {
	if (!model.has(p) || p === id) {
		return false
	}
	const it = model.get(p)
	// (job 544) never in a frame with lanes (a project plan too), nor in a chronology (data.ch)
	if (!canBeChildOf('frame', it.t) || (it.data?.lanes !== undefined && it.data?.lanes !== null) || (it.data?.ch !== undefined && it.data?.ch !== null)) {
		return false
	}
	const seen = new Set([p])
	for (let up = it.parent ?? null; up !== null && model.has(up) && !seen.has(up); up = model.get(up).parent ?? null) {
		if (up === id) return false
		seen.add(up)
	}
	// the frame gets depthOf(p) + 1 ancestors, its deepest item `height` more; (round 1) an
	// empty frame keeps room for one child, so no item ever gets more than DEPTH_MAX
	return depthOf(model, p) + 1 + Math.max(1, height) <= DEPTH_MAX
}

/**
 * @param {{x: number, y: number, w: number, h: number}} a outer box
 * @param {{x: number, y: number, w: number, h: number}} b inner box
 * @return {boolean} b lies completely in a (0.01 of slack for rounded positions)
 */
export function holds(a, b) {
	const e = 0.01
	return b.x >= a.x - e && b.y >= a.y - e && b.x + b.w <= a.x + a.w + e && b.y + b.h <= a.y + a.h + e
}

/**
 * (Job 290) The parent of a frame whose new absolute box is `box`: the
 * topmost frame (stacking order) whose box holds it completely and that
 * frameMayLieIn accepts, else null (the board).
 *
 * @param {object} model SceneModel
 * @param {{x: number, y: number, w: number, h: number}} box absolute box of the frame
 * @param {string|null} id the frame (null: a new one)
 * @param {Set<string>} [exclude] ids that cannot be the parent (the dragged items and what lies in them)
 * @param {number} [height] levels below the frame (default heightOf)
 * @return {string|null}
 */
export function frameParentFor(model, box, id, exclude = new Set(), height = heightOf(model, id)) {
	let best = null
	for (const c of model.queryRect(box, 'intersect') ?? []) {
		if (c === id || exclude.has(c) || !model.has(c) || !typeInfo(model.get(c).t).container) continue
		const a = model.abs(c)
		if (!a || !holds(a, box)) continue
		if (best !== null && model.compareOrder(c, best) < 0) continue
		if (frameMayLieIn(model, id, c, height)) best = c
	}
	return best
}

/**
 * (Job 290) Does item id lie in one of the containers of `set`, at any
 * depth (frames lie in frames)? A selection's top level is every selected
 * item for which this is false (scene/Selection.js topLevel).
 *
 * @param {object} model SceneModel
 * @param {string} id item id
 * @param {Set<string>} set container ids
 * @return {boolean}
 */
export function liesInAny(model, id, set) {
	const seen = new Set([id])
	for (let p = model.get(id)?.parent ?? null, n = 0; p !== null && !seen.has(p) && n <= DEPTH_MAX; n++) {
		if (set.has(p)) return true
		seen.add(p)
		p = model.has(p) ? model.get(p).parent ?? null : null
	}
	return false
}

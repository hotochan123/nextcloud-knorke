/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Job 365) Where the label of a symbol, BPMN event or gateway stands
 * (data.labelSide, shapes.js LABEL_SIDES and labelPlace). The editing client
 * picks it in BoardSession.commit and stores it, so every client and every
 * export draws the same; nothing here writes. (Job 367) A place is a side
 * and a slide along it (data.labelShift, shapes.js labelShifts).
 *
 * A place collides when
 *  a) one of the shape's own connectors docks on that side (the end point of
 *     its routed geometry nearest to a side of the box); a slid place only
 *     when the dock lies within the label's span along that side,
 *  b) it overlaps the index box of another item (no connectors, nothing of
 *     the back layer: frames and lanes are no obstacle; another symbol's box
 *     holds its label),
 *  c) a segment of a connector (also an own one) crosses it, or
 *  d) it overlaps a connector's label.
 * Touching (distance 0) is no collision. A rotated shape is checked with the
 * axis-parallel hull of its turned label.
 *
 * The choice keeps a free current place (hysteresis); a taken one gives way
 * to the first free of: every side unslid in LABEL_SIDES order, then the
 * slides step by step (each step: every side, +d then −d); none free: the
 * current place stays. A shape with data.labelPin 'on' (side chosen by hand)
 * keeps its side and only slides.
 */

import { shapeLabelOf } from './SceneModel.js'
import { toLocal } from './geometry.js'
import { fieldValue, typeInfo } from './registry.js'
import { LABEL_SIDES, labelShiftOf, labelShifts } from './shapes.js'
import { SYMBOL_LABEL_GAP } from './tokens.js'

/**
 * @param {object|undefined} it WireItem
 * @return {string} its stored side, below when missing or unknown (job 367: an old belowRight is below)
 */
export function sideOf(it) {
	const s = fieldValue(it, 'data.labelSide')
	return LABEL_SIDES.includes(s) ? s : 'below'
}

/**
 * @param {object|undefined} it WireItem
 * @return {boolean} the side was chosen by hand ("Label" in the context bar)
 */
export function isPinned(it) {
	return fieldValue(it, 'data.labelPin') === 'on'
}

/**
 * @param {object} it WireItem
 * @param {{x:number, y:number, w:number, h:number, r?:number}} a its absolute box
 * @param {string} side a side (a stored belowRight too)
 * @param {number|null} [shift] (job 367) the slide along it (null: none; an old belowRight: its own)
 * @return {[number, number, number, number]|null} [x0, y0, x1, y1] of its label on that place in
 *   world units (the hull when turned), null without a label
 */
export function labelHull(it, a, side, shift = null) {
	const l = shapeLabelOf({ ...it, data: { ...(it.data ?? {}), labelSide: side, labelShift: shift } }, a)
	if (!l) return null
	const r = (a.r || 0) * Math.PI / 180
	const cos = Math.cos(r)
	const sin = Math.sin(r)
	const cx = a.x + a.w / 2
	const cy = a.y + a.h / 2
	let x0 = Infinity
	let y0 = Infinity
	let x1 = -Infinity
	let y1 = -Infinity
	for (const [lx, ly] of [[l.x, l.y], [l.x + l.w, l.y], [l.x, l.y + l.h], [l.x + l.w, l.y + l.h]]) {
		const dx = lx - a.w / 2
		const dy = ly - a.h / 2
		const wx = cx + dx * cos - dy * sin
		const wy = cy + dx * sin + dy * cos
		x0 = Math.min(x0, wx)
		y0 = Math.min(y0, wy)
		x1 = Math.max(x1, wx)
		y1 = Math.max(y1, wy)
	}
	return [x0, y0, x1, y1]
}

/** @return {boolean} two rectangles overlap with area (touching is no overlap) */
function overlaps(a, b) {
	return a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]
}

/**
 * @param {number} x0 segment start x
 * @param {number} y0 segment start y
 * @param {number} x1 segment end x
 * @param {number} y1 segment end y
 * @param {number[]} r [rx0, ry0, rx1, ry1]
 * @return {boolean} the segment runs through the inside of r (Liang–Barsky clip, open box)
 */
export function segmentInRect(x0, y0, x1, y1, r) {
	let t0 = 0
	let t1 = 1
	const dx = x1 - x0
	const dy = y1 - y0
	for (const [p, q] of [[-dx, x0 - r[0]], [dx, r[2] - x0], [-dy, y0 - r[1]], [dy, r[3] - y0]]) {
		if (p === 0) {
			if (q <= 0) return false
			continue
		}
		const t = q / p
		if (p < 0) {
			if (t > t1) return false
			if (t > t0) t0 = t
		} else {
			if (t < t0) return false
			if (t < t1) t1 = t
		}
	}
	if (t1 - t0 <= 1e-9) return false
	// the clipped piece must leave the border: a segment along an edge only touches
	const mx = x0 + dx * (t0 + t1) / 2
	const my = y0 + dy * (t0 + t1) / 2
	return mx > r[0] && mx < r[2] && my > r[1] && my < r[3]
}

/**
 * @param {object} model SceneModel
 * @param {string} id the shape
 * @return {Array<{side: string, lx: number, ly: number}>} where its own connectors dock: the side of
 *   its box ('top', 'right', 'bottom', 'left') and the point in the shape's own coordinates
 */
export function dockPoints(model, id) {
	const a = model.abs(id)
	const out = []
	if (!a) return out
	for (const cid of model.connectorsOf([id])) {
		const c = model.get(cid)
		const g = model.geometryOf(cid)
		const pts = g?.points
		if (!c || !Array.isArray(pts) || pts.length < 4) continue
		const ends = []
		if (fieldValue(c, 'data.start')?.item === id) ends.push([pts[0], pts[1]])
		if (fieldValue(c, 'data.end')?.item === id) ends.push([pts[pts.length - 2], pts[pts.length - 1]])
		for (const [px, py] of ends) {
			const [lx, ly] = toLocal(px, py, a.x, a.y, a.w, a.h, a.r || 0)
			const d = { top: Math.abs(ly), bottom: Math.abs(a.h - ly), left: Math.abs(lx), right: Math.abs(a.w - lx) }
			let best = 'bottom'
			for (const s of ['top', 'right', 'left']) {
				if (d[s] < d[best]) best = s
			}
			out.push({ side: best, lx, ly })
		}
	}
	return out
}

/**
 * @param {object} model SceneModel
 * @param {string} id the shape
 * @return {Set<string>} the sides of its box where one of its own connectors docks
 *   ('top', 'right', 'bottom', 'left')
 */
export function dockSides(model, id) {
	return new Set(dockPoints(model, id).map((d) => d.side))
}

/** The dock side that takes each side's place (rule a). */
const DOCK_OF = Object.freeze({ below: 'bottom', belowRight: 'bottom', above: 'top', right: 'right', left: 'left' })

/**
 * @param {object} model SceneModel
 * @param {string} id a shape with a label
 * @param {string} side a side (a stored belowRight too)
 * @param {number|null} [shift] (job 367) the slide along it (null: none; an old belowRight: its own)
 * @param {Array<{side: string, lx: number, ly: number}>} [docks] dockPoints(model, id), when known
 * @return {boolean} that place collides (rules a–d of the header); false without a label
 */
export function labelCollides(model, id, side, shift = null, docks = dockPoints(model, id)) {
	const it = model.get(id)
	const a = model.abs(id)
	if (!it || !a) return false
	const l = shapeLabelOf({ ...it, data: { ...(it.data ?? {}), labelSide: side, labelShift: shift } }, a)
	if (!l) return false
	const hull = labelHull(it, a, side, shift)
	const along = side === 'left' || side === 'right'
	const slid = labelShiftOf(side, shift, l.w) !== 0
	const dockSide = DOCK_OF[side] ?? 'bottom'
	for (const d of docks) {
		if (d.side !== dockSide) continue
		if (!slid) return true
		const v = along ? d.ly : d.lx
		const lo = along ? l.y : l.x
		const hi = lo + (along ? l.h : l.w)
		if (v > lo && v < hi) return true
	}
	for (const e of model.query(hull[0], hull[1], hull[2], hull[3])) {
		if (e.id === id || e.t === 'watch') continue
		if (e.t === 'connector') {
			const g = model.geometryOf(e.id)
			const p = g?.hitPts ?? g?.points
			if (Array.isArray(p)) {
				for (let i = 0; i + 3 < p.length; i += 2) {
					if (segmentInRect(p[i], p[i + 1], p[i + 2], p[i + 3], hull)) return true
				}
			}
			const lb = model.routeOf(e.id)?.label
			if (lb && overlaps(hull, [lb.x, lb.y, lb.x + lb.w, lb.y + lb.h])) return true
			continue
		}
		if (typeInfo(e.t).layer === 'back') continue
		if (overlaps(hull, [e.minX, e.minY, e.maxX, e.maxY])) return true
	}
	return false
}

/**
 * @param {object} model SceneModel
 * @param {string} id a shape with a label
 * @return {{side: string, shift: number}|null} (job 367) its place after the choice (shift 0: unslid),
 *   null when the current place stays (free, or nothing else free)
 */
export function pickLabelPlace(model, id) {
	const it = model.get(id)
	const a = model.abs(id)
	const l = it && a ? shapeLabelOf(it, a) : null
	if (!l) return null
	const docks = dockPoints(model, id)
	const rawSide = fieldValue(it, 'data.labelSide')
	const rawShift = fieldValue(it, 'data.labelShift')
	if (!labelCollides(model, id, rawSide, rawShift ?? null, docks)) return null
	const pinned = isPinned(it)
	const sides = pinned ? [sideOf(it)] : LABEL_SIDES
	const free = (side, shift) => !labelCollides(model, id, side, shift === 0 ? null : shift, docks)
	for (const side of sides) {
		if (free(side, 0)) return { side, shift: 0 }
	}
	const lists = new Map(sides.map((side) => [side, labelShifts(side, l.w, l.h)]))
	const steps = Math.max(0, ...[...lists.values()].map((v) => v.length))
	for (let i = 0; i < steps; i += 2) {
		for (const side of sides) {
			for (const shift of lists.get(side).slice(i, i + 2)) {
				if (free(side, shift)) return { side, shift }
			}
		}
	}
	return null
}

/**
 * @param {object} model SceneModel
 * @param {string} id a shape with a label
 * @return {string} its side after the choice (job 365; job 367: pickLabelPlace without the slide)
 */
export function pickLabelSide(model, id) {
	return pickLabelPlace(model, id)?.side ?? sideOf(model.get(id))
}

/**
 * @param {object} model SceneModel
 * @param {string} id item id
 * @return {boolean} a shape with a label (job 367: also one whose side was chosen by hand, it slides)
 */
export function isAutoLabelled(model, id) {
	const it = model.get(id)
	return it?.t === 'shape' && shapeLabelOf(it, model.abs(id)) !== null
}

/**
 * The shapes an edit may have given a new collision: the edited labelled
 * shapes, the ends of edited connectors, and every labelled shape whose
 * current label meets a box an edited item had before or has now (also the
 * connectors attached to the edited items, they are routed anew).
 *
 * @param {object} model SceneModel (after the edit)
 * @param {Iterable<string>} ids the edited items
 * @param {Array<[number, number, number, number]>} [before] index boxes of the edited items before the edit
 * @return {string[]} the ids to check, sorted
 */
export function labelCandidates(model, ids, before = []) {
	const out = new Set()
	const edited = new Set([...ids].filter((id) => model.has(id)))
	const boxes = [...before]
	for (const id of [...edited, ...model.connectorsOf(edited)]) {
		const it = model.get(id)
		if (!it) continue
		if (it.t === 'connector') {
			for (const k of ['data.start', 'data.end']) {
				const t = fieldValue(it, k)?.item
				if (typeof t === 'string') out.add(t)
			}
		} else {
			out.add(id)
		}
		const b = model.bboxOf(id)
		if (b) boxes.push([b.minX, b.minY, b.maxX, b.maxY])
	}
	for (const r of boxes) {
		for (const e of model.query(r[0] - SYMBOL_LABEL_GAP, r[1] - SYMBOL_LABEL_GAP, r[2] + SYMBOL_LABEL_GAP, r[3] + SYMBOL_LABEL_GAP)) {
			if (e.t !== 'shape' || out.has(e.id)) continue
			const it = model.get(e.id)
			const hull = it ? labelHull(it, model.abs(e.id), fieldValue(it, 'data.labelSide'), fieldValue(it, 'data.labelShift') ?? null) : null
			if (hull && overlaps(hull, r)) out.add(e.id)
		}
	}
	return [...out].filter((id) => isAutoLabelled(model, id)).sort()
}

/**
 * @param {object} model SceneModel (after the edit)
 * @param {Iterable<string>} ids the shapes to check (labelCandidates)
 * @return {{ops: object[], inverse: object[]}} the patches of data.labelSide (below: the field removed)
 *   and data.labelShift (0: removed) for each shape whose place changes, and their inverse
 */
export function labelSideFixes(model, ids) {
	const ops = []
	const inverse = []
	for (const id of ids) {
		if (!isAutoLabelled(model, id)) continue
		const next = pickLabelPlace(model, id)
		if (!next) continue
		const it = model.get(id)
		const want = { 'data.labelSide': next.side === 'below' ? null : next.side, 'data.labelShift': next.shift === 0 ? null : next.shift }
		const p = {}
		const inv = {}
		for (const [k, v] of Object.entries(want)) {
			const was = fieldValue(it, k) ?? null
			if (was === v) continue
			p[k] = v
			inv[k] = was
		}
		if (Object.keys(p).length === 0) continue
		ops.push({ o: 'patch', id, p })
		inverse.push({ o: 'patch', id, p: inv })
	}
	return { ops, inverse }
}

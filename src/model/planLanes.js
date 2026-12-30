/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Job 541, design round 6b step 3) Lanes on overlap in a project plan, pure.
 *
 * The bars of a row (tlBar, direct children, laneMembers) take lanes: in the
 * order x, y, id each takes the lowest lane whose last bar ends at or before
 * its x (an overlap of 0.01 or less counts as none), so a row has as many
 * lanes as bars run at the same time. Milestones take none.
 *
 * Height of a row: a row on the lane grid (the plan's standard row, 80 in Z1,
 * plus whole LANE_PITCHes) is std + LANE_PITCH · (n − 1) high, so it grows
 * with a second lane (136, 192, …) and shrinks back when the lanes are free;
 * a row of its own height grows to at least that and never shrinks by
 * itself. In a row with two or more lanes (or one that shrinks), bar k of
 * lane j lies at pad + j · LANE_PITCH below the row's top, pad centring the
 * lanes. Every other row keeps its bars' free y and only moves with the rows
 * above it.
 *
 * Nothing new is stored: the lane is the bar's y, the row's height its
 * data.lanes entry, as before (UEBERGABE-implementierung-6b §3 "the lane is
 * computed": here when an edit is committed, BoardSession.laneFixes, and for
 * the preview while a bar is dragged).
 */
import { isChrono } from './chronoFrame.js'
import { FRAME_MAX, LANE_MAX_H, isTimeline, laneBands, laneMembers } from './lanes.js'
import { isLocked } from './locks.js'
import { TL_BAR_H, TL_ROW_H, TL_Z1_ROW_H, isTlShape, isZ1 } from './timeline.js'

/** The distance of two lanes: a bar (48) and a gap of 8. */
export const LANE_PITCH = 56

const EPS = 0.01
const q2 = (v) => Math.round(v * 100) / 100

/**
 * @param {Array<{id: string, x: number, w: number, y: number}>} bars the bars of one row (absolute boxes)
 * @return {{n: number, lane: Map<string, number>}} the number of lanes (0 without bars) and each bar's lane (0 first)
 */
export function barLanes(bars) {
	const sorted = [...bars].sort((p, q) => p.x - q.x || p.y - q.y || (p.id < q.id ? -1 : p.id > q.id ? 1 : 0))
	const ends = []
	const lane = new Map()
	for (const b of sorted) {
		let k = ends.findIndex((e) => e <= b.x + EPS)
		if (k < 0) {
			k = ends.length
			ends.push(0)
		}
		ends[k] = b.x + b.w
		lane.set(b.id, k)
	}
	return { n: ends.length, lane }
}

/**
 * @param {object} tl data.tl
 * @return {number} the height of a standard row of the plan (Z1 80, before TL_ROW_H)
 */
export function stdRowH(tl) {
	return isZ1(tl) ? TL_Z1_ROW_H : TL_ROW_H
}

/**
 * @param {number} h a row's height
 * @param {number} std the standard row
 * @return {boolean} it lies on the lane grid: std + a whole number of LANE_PITCHes
 */
function onGrid(h, std) {
	if (h < std - EPS) return false
	const k = Math.round((h - std) / LANE_PITCH)
	return Math.abs(std + k * LANE_PITCH - h) <= EPS
}

/**
 * The layout of a plan's rows by their lanes, for the model as it is now (a
 * dragged bar where the drag put it locally).
 *
 * (Job 635) ext (an export with uncut texts, planView.js planViews with uncut): each bar's and milestone's right
 * end with its text; bars and milestones then take lanes by these spans (a milestone centred in its lane), so no
 * text meets another object of its row.
 *
 * @param {object} model SceneModel (get, has, abs, childrenOf)
 * @param {string} id a project plan
 * @param {Map<string, number>|null} [ext] (job 635) right ends by id
 * @param {Map<string, number>|null} [least] (job 774) the height a row has at least, by key (an export with whole row names)
 * @return {{id: string, frameH: number, rows: Array<{key: string, title: string, n: number, h: number, nh: number,
 *   lane: Map<string, number>}>, heights: Map<string, number>, moves: Map<string, number>}|null} frameH the plan's
 *   new height, heights the rows whose height changes, moves child id → dy (absolute, non-zero only); null for no
 *   project plan, a rotated one or one without rows
 */
export function planLaneLayout(model, id, ext = null, least = null) {
	const it = typeof id === 'string' && model?.has?.(id) ? model.get(id) : null
	if (!isTimeline(it) || isChrono(it)) return null
	const a = model.abs(id)
	if (!a || a.r) return null
	const bands = laneBands(it, a.h)
	if (bands.length === 0) return null
	const members = laneMembers(model, id, bands)
	const std = stdRowH(it.data.tl)
	const rows = []
	const heights = new Map()
	const moves = new Map()
	let y = bands[0].y
	let frameH = a.h
	for (const band of bands) {
		const kids = (members.get(band.key) ?? []).filter((k) => model.has(k))
		const bars = []
		for (const k of kids) {
			const c = model.get(k)
			const ca = model.abs(k)
			if (!isTlShape(c) || c.parent !== id || !ca) continue
			if (ext !== null && ext.has(k)) {
				bars.push({ id: k, x: ca.x, w: Math.max(ca.w, ext.get(k) - ca.x), y: ca.y })
				continue
			}
			if (c.data.kind !== 'tlBar') continue
			bars.push({ id: k, x: ca.x, w: ca.w, y: ca.y })
		}
		const { n: count, lane } = barLanes(bars)
		const n = Math.max(1, count)
		const h = band.h
		const grid = onGrid(h, std)
		let nh = h
		if (n >= 2) nh = grid ? std + LANE_PITCH * (n - 1) : Math.max(h, std + LANE_PITCH * (n - 1))
		else if (grid && h > std + EPS) nh = std
		nh = q2(Math.max(nh, least?.get(band.key) ?? 0))
		if (Math.abs(nh - h) > EPS) heights.set(band.key, nh)
		const laid = n >= 2 || Math.abs(nh - h) > EPS
		const pad = (nh - (TL_BAR_H + LANE_PITCH * (n - 1))) / 2
		const shift = y - band.y
		for (const k of kids) {
			const ca = model.abs(k)
			if (!ca) continue
			// (job 635) a milestone with a lane: its middle on the middle of its lane
			const mid = model.get(k)?.data?.kind === 'tlMilestone' ? (TL_BAR_H - ca.h) / 2 : 0
			const dy = laid && lane.has(k) ? a.y + y + pad + mid + lane.get(k) * LANE_PITCH - ca.y : shift
			if (Math.abs(dy) > EPS / 2) moves.set(k, q2(dy))
		}
		rows.push({ key: band.key, title: band.title, n, h, nh, lane })
		frameH += nh - h
		y += nh
	}
	return { id, frameH: q2(frameH), rows, heights, moves }
}

/**
 * The patches that lay a plan's rows out by their lanes (planLaneLayout), as
 * one undo step to amend to the edit that made them needed.
 *
 * @param {object} model SceneModel
 * @param {string} id a project plan
 * @return {{ops: object[], inverse: object[]}|null} null: nothing to do, no plan, or a locked item would move, a row
 *   would grow past LANE_MAX_H or the plan past FRAME_MAX
 */
export function laneFixOps(model, id) {
	const L = planLaneLayout(model, id)
	if (L === null || (L.heights.size === 0 && L.moves.size === 0)) return null
	const it = model.get(id)
	if (isLocked(it) || L.frameH > FRAME_MAX) return null
	const ops = []
	const inverse = []
	if (L.heights.size > 0) {
		const p = {}
		const inv = {}
		// every row whose stored height differs from the one drawn now is written along (a race of two edits)
		for (const r of L.rows) {
			if (r.nh > LANE_MAX_H) return null
			const stored = it.data.lanes[r.key].h
			if (Math.abs(stored - r.nh) > EPS) {
				p['data.lanes.' + r.key + '.h'] = r.nh
				inv['data.lanes.' + r.key + '.h'] = stored
			}
		}
		if (Math.abs(L.frameH - it.h) > EPS) {
			p.h = L.frameH
			inv.h = it.h
		}
		if (Object.keys(p).length > 0) {
			ops.push({ o: 'patch', id, p })
			inverse.push({ o: 'patch', id, p: inv })
		}
	}
	for (const [k, dy] of L.moves) {
		const c = model.get(k)
		if (isLocked(c)) return null
		ops.push({ o: 'patch', id: k, p: { x: c.x, y: q2(c.y + dy), parent: id } })
		inverse.push({ o: 'patch', id: k, p: { x: c.x, y: c.y, parent: id } })
	}
	return ops.length > 0 ? { ops, inverse } : null
}

/**
 * @param {object} model SceneModel
 * @param {string} id a project plan
 * @param {string} bar one of its bars
 * @return {{lane: number, n: number, title: string}|null} (the badge) the bar's lane (1 first), the lanes of its row
 *   and the row's name; null when it lies in no row of the plan
 */
export function laneOf(model, id, bar) {
	const L = planLaneLayout(model, id)
	const r = L?.rows.find((x) => x.lane.has(bar)) ?? null
	return r === null ? null : { lane: r.lane.get(bar) + 1, n: r.n, title: r.title }
}

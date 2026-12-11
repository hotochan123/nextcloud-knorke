/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Job 540, design round 6b step 2, R3) The zones at the edge of a project
 * plan, pure: while one bar or milestone of a plan is dragged against an edge
 * (planEdit.js clampToPlan) a dashed zone shows there: right of the frame
 * "Add 1 week" (side 'end'), over the head column "Before" ('start'), below
 * the last row "New row: drop here" ('row'). Only a release on a zone grows
 * the plan: 'end' by as many units as the bar needs (at least one, F20),
 * 'start' one unit earlier (every other bar keeps its dates), 'row' a new row
 * "New row" at the end. Sizes of the zones are screen px (ZONE_*_PX), their
 * boxes world units for the camera scale; every zone is at least
 * ZONE_MIN_PX in both directions (the pen). The zones are no items: nothing
 * of them is stored or exported.
 *
 * (Job 556) A date typed beyond the axis (the section "Dates", the plan's
 * table) grows the plan the same way, by as many whole units as the date
 * needs (typedGrowOps).
 *
 * (Job 565) So does a duration typed in whole units that reaches past the
 * plan's end (durationGrowOps): the bar keeps its start.
 */
import { FRAME_MAX, LANES_MAX, addLane } from './lanes.js'
import { isLocked } from './locks.js'
import { formatDay } from './timeFormat.js'
import { TL_UNIT_W, checkTimeline, dayAt, dayOf, isZ1, isoOf, unitLastDate, unitStartDay, TL_ROW_H, TL_Z1_ROW_H } from './timeline.js'
import { retimeOps } from './timelineFrame.js'
import { BAR_W_MAX, barFromDays, dayX, milestoneX, planEditTexts, unitCount } from './planEdit.js'

const q2 = (v) => Math.round(v * 100) / 100
/** The right zone: its width and its gap to the frame (screen px). */
export const ZONE_END_W_PX = 64
export const ZONE_GAP_PX = 12
/** The zone below the last row: its height and its gap to the frame (screen px). */
export const ZONE_ROW_H_PX = 72
export const ZONE_ROW_GAP_PX = 4
/** The least size of a zone in both directions (screen px). */
export const ZONE_MIN_PX = 44
/** The sides of a plan that may get a zone. */
export const ZONE_SIDES = Object.freeze(['end', 'start', 'row'])

const scaleOf = (s) => (Number.isFinite(s) && s > 0 ? s : 1)

/**
 * @param {object} g planGeo
 * @return {number} the whole units of its axis (a cut last unit does not count)
 */
function wholeUnits(g) {
	return Math.floor(g.units + 1e-6)
}

/**
 * Which sides of the plan may get a zone at all: the plan is not locked, the
 * frame stays within FRAME_MAX, (start) no locked child would move and the
 * start stays a valid date, (row) fewer than LANES_MAX rows.
 *
 * @param {object} model SceneModel
 * @param {object} g planGeo
 * @return {{end: boolean, start: boolean, row: boolean}}
 */
export function zonesPossible(model, g) {
	const it = g.it
	if (isLocked(it)) return { end: false, start: false, row: false }
	const head = g.x0 - g.a.x
	const end = head + (wholeUnits(g) + 1) * TL_UNIT_W <= FRAME_MAX
	let start = it.w + TL_UNIT_W <= FRAME_MAX
	if (start) {
		const next = { ...g.tl, start: isoOf(unitStartDay(g.tl, -1)) }
		// a locked child would move (the dragged one is never locked: it is dragged)
		start = checkTimeline(next) && retimeOps(model, it.id, next).error !== 'locked'
	}
	const rowH = isZ1(g.tl) ? TL_Z1_ROW_H : TL_ROW_H
	const row = g.bands.length < LANES_MAX && it.h + rowH <= FRAME_MAX
	return { end, start, row }
}

/**
 * The sides the dragged box touches now: 'end' when a bar's right edge (a
 * milestone's centre: its last unit) reaches the end, 'start' at x0, 'row'
 * when the box is pushed to the bottom of the rows.
 *
 * @param {object} g planGeo
 * @param {'tlBar'|'tlMilestone'} kind the kind
 * @param {{x: number, y: number, w: number, h: number}} box the kept box (world)
 * @param {('end'|'start'|'lastRow'|null)} edge clampToPlan's edge of the raw box
 * @return {string[]} the touched sides
 */
export function touchedSides(g, kind, box, edge) {
	const eps = 0.01
	const out = []
	const ms = kind === 'tlMilestone'
	if (edge === 'end' || (ms ? box.x + box.w / 2 >= g.end - TL_UNIT_W / 2 : box.x + box.w >= g.end - eps)) out.push('end')
	if (edge === 'start' || (ms ? box.x + box.w / 2 <= g.x0 + TL_UNIT_W / 2 : box.x <= g.x0 + eps)) out.push('start')
	const hi = Math.max(g.a.y + g.top, g.a.y + g.a.h - box.h)
	if (edge === 'lastRow' || box.y >= hi - eps) out.push('row')
	return out
}

/**
 * The boxes (world) of the zones of the given sides for the camera scale.
 *
 * @param {object} g planGeo
 * @param {Iterable<string>} sides the sides shown
 * @param {number} scale camera scale
 * @return {Array<{side: string, x: number, y: number, w: number, h: number}>}
 */
export function zoneRects(g, sides, scale) {
	const s = scaleOf(scale)
	const a = g.a
	const top = a.y + g.top
	const rowsH = Math.max(0, a.y + a.h - top)
	const out = []
	const want = new Set(sides)
	if (want.has('end')) {
		out.push({ side: 'end', x: g.end + ZONE_GAP_PX / s, y: top, w: ZONE_END_W_PX / s, h: Math.max(rowsH, ZONE_MIN_PX / s) })
	}
	if (want.has('start')) {
		const w = Math.max(g.x0 - a.x, ZONE_MIN_PX / s)
		out.push({ side: 'start', x: g.x0 - w, y: top, w, h: Math.max(rowsH, ZONE_MIN_PX / s) })
	}
	if (want.has('row')) {
		out.push({ side: 'row', x: a.x, y: a.y + a.h + ZONE_ROW_GAP_PX / s, w: Math.max(a.w, ZONE_MIN_PX / s), h: ZONE_ROW_H_PX / s })
	}
	return out
}

/**
 * @param {Array<{side: string, x: number, y: number, w: number, h: number}>} rects zoneRects
 * @param {{x: number, y: number}|null} p the pointer (world)
 * @return {string|null} the side of the zone under p (its border included), null beside every zone
 */
export function zoneAt(rects, p) {
	if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return null
	for (const r of rects) {
		if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) return r.side
	}
	return null
}

/**
 * (F20) How many whole units the right zone adds for a box: as many as the bar
 * needs (its right edge; a milestone its centre), at least one; a cut last unit
 * is filled first and counts with them. Capped by FRAME_MAX.
 *
 * @param {object} g planGeo
 * @param {'tlBar'|'tlMilestone'} kind the kind
 * @param {{x: number, w: number}} box the box where the pointer would put it (world)
 * @return {number} the units after the last whole unit of the plan (≥ 1), 0 when none fits
 */
export function growUnits(g, kind, box) {
	const whole = wholeUnits(g)
	const need = kind === 'tlMilestone'
		? Math.floor((box.x + box.w / 2 - g.x0) / TL_UNIT_W + 1e-6) + 1
		: Math.ceil((box.x + box.w - g.x0) / TL_UNIT_W - 1e-6)
	const head = g.x0 - g.a.x
	const max = Math.floor((FRAME_MAX - head) / TL_UNIT_W + 1e-6)
	const units = Math.min(max, Math.max(whole + 1, need))
	return Math.max(0, units - whole)
}

/**
 * @param {object} g planGeo
 * @return {string} the first day of the unit before the plan's first one
 */
export function earlierStart(g) {
	return isoOf(unitStartDay(g.tl, -1))
}

/**
 * @param {object} g planGeo
 * @return {string} the label of the right zone: "Add 1 week"
 */
export function addLabel(g) {
	return planEditTexts().addUnit.replace('{count}', unitCount(g.tl.unit, 1))
}

/**
 * The badge of a release on a zone.
 *
 * @param {object} g planGeo
 * @param {string} side the zone
 * @param {{n?: number, range?: string}} o n units (end), the badge's range (row)
 * @return {string} "Release: plan +1 week", "Release: plan starts Dec 28", "Release: new row · Mar 1–19"
 */
export function releaseText(g, side, o = {}) {
	const T = planEditTexts()
	if (side === 'end') return T.releaseGrow.replace('{count}', unitCount(g.tl.unit, Math.max(1, o.n ?? 1)))
	if (side === 'start') return T.releaseStart.replace('{date}', formatDay(earlierStart(g), undefined, false))
	return T.releaseRow.replace('{range}', o.range ?? '')
}

/**
 * The ops of a release on a zone, one undo step: the plan grows and the
 * dragged bar or milestone lies in it (its data untouched, the plan stays its
 * parent).
 *
 * @param {object} model SceneModel
 * @param {object} g planGeo of the plan (now)
 * @param {{id: string, kind: string, box: {x: number, y: number, w: number, h: number}, origin: {x: number, y: number, parent: (string|null)}, days?: boolean}} it
 *   the dragged item: its kind, its box (world: for 'end' where the pointer would put it, else the kept one),
 *   its stored place before the drag, Alt (whole days)
 * @param {string} side 'end', 'start' or 'row'
 * @param {{rowName?: string, rand?: () => number}} [o] the name of a new row, random numbers (lane key)
 * @return {{ops: object[], inverse: object[], n?: number, date?: string, key?: string}|{error: string}}
 *   n units added (end), date the plan's new last (end) or first (start) day, key the new row
 */
export function zoneOps(model, g, it, side, o = {}) {
	const pid = g.it.id
	const ok = zonesPossible(model, g)
	if (!ZONE_SIDES.includes(side) || !ok[side]) return { error: 'refused' }
	const a = g.a
	const head = g.x0 - a.x
	const placeOp = (x, y) => ({
		op: { o: 'patch', id: it.id, p: { x: q2(x - a.x), y: q2(y - a.y), parent: pid } },
		inv: { o: 'patch', id: it.id, p: { x: it.origin.x, y: it.origin.y, parent: it.origin.parent } },
	})
	const ms = it.kind === 'tlMilestone'
	if (side === 'end') {
		const n = growUnits(g, it.kind, it.box)
		const units = wholeUnits(g) + n
		const w = q2(head + units * TL_UNIT_W)
		const end = a.x + w
		let x = Math.max(g.x0, it.box.x)
		if (ms) {
			if (x + it.box.w / 2 > end) x = end - TL_UNIT_W / 2 - it.box.w / 2
		} else if (x + it.box.w > end + 0.01) x = Math.max(g.x0, end - it.box.w)
		const pl = placeOp(x, it.box.y)
		return {
			ops: [{ o: 'patch', id: pid, p: { w } }, pl.op],
			inverse: [{ o: 'patch', id: pid, p: { w: g.it.w } }, pl.inv],
			n,
			date: unitLastDate(g.tl, units - 1),
		}
	}
	if (side === 'start') {
		const start = earlierStart(g)
		const next = { ...g.tl, start }
		const r = retimeOps(model, pid, next)
		if (r.error) return { error: r.error }
		const keep = (op) => op.id !== it.id
		// the axis keeps its x0 (the frame's x stays): the new first unit starts there, the rest moves right
		let x = g.x0
		if (ms) {
			const c = it.days ? dayX(next, dayOf(start) + 0.5, g.x0) : g.x0 + TL_UNIT_W / 2
			x = c - it.box.w / 2
		}
		const pl = placeOp(x, it.box.y)
		return {
			ops: [{ o: 'patch', id: pid, p: { 'data.tl.start': start, w: q2(g.it.w + TL_UNIT_W) } }, ...r.ops.filter(keep), pl.op],
			inverse: [{ o: 'patch', id: pid, p: { 'data.tl.start': g.tl.start, w: g.it.w } }, ...r.inverse.filter(keep), pl.inv],
			date: start,
		}
	}
	const r = addLane(model, pid, { at: null }, o.rand ?? Math.random)
	if (r.error) return { error: r.error }
	const path = 'data.lanes.' + r.key
	const name = typeof o.rowName === 'string' && o.rowName !== '' ? o.rowName : planEditTexts().newRow
	const keep = (op) => op.id !== it.id
	const ops = r.ops.filter(keep).map((op) => (op.id === pid && op.p[path] ? { ...op, p: { ...op.p, [path]: { ...op.p[path], t: name } } } : op))
	const newH = ops.find((op) => op.id === pid)?.p[path]?.h ?? (isZ1(g.tl) ? TL_Z1_ROW_H : TL_ROW_H)
	const y = a.y + a.h + newH / 2 - it.box.h / 2
	const pl = placeOp(it.box.x, y)
	return { ops: [...ops, pl.op], inverse: [...r.inverse.filter(keep), pl.inv], key: r.key }
}

/**
 * @param {object} tl data.tl
 * @param {number} units the units of an axis
 * @return {{first: number, final: number}} its first and last day (planEdit.js axisDays)
 */
function axisSpan(tl, units) {
	const first = Math.round(dayAt(tl, 0))
	return { first, final: Math.max(first, Math.ceil(dayAt(tl, units) - 1e-6) - 1) }
}

/**
 * (Job 556) The ops of a date typed beyond the axis of a plan, one undo step:
 * the plan grows by as many whole units as needed (at the end a cut last unit
 * is filled first; at the start tl.start moves back by whole units, x0 stays
 * and every other bar or milestone keeps its dates) and the bar spans lo..hi
 * (a milestone lies on the middle of day lo).
 *
 * @param {object} model SceneModel
 * @param {object} g planGeo of the plan (now)
 * @param {{c: object, a: {x: number, w: number}}} pc the bar or milestone (stored item, its absolute box)
 * @param {number} lo the first typed day number
 * @param {number} hi the last one (lo for a milestone)
 * @return {null|{error: string}|{ops: object[], inverse: object[], side: ('end'|'start'), date: string}}
 *   null when both days lie on the axis; side: the notice (the end when both grew); date: the plan's new last (end)
 *   or first (start) day
 */
export function typedGrowOps(model, g, pc, lo, hi) {
	const tl = g.tl
	if (!Number.isInteger(lo) || !Number.isInteger(hi) || lo > hi) return { error: 'refused' }
	const now = axisSpan(tl, g.units)
	if (lo >= now.first && hi <= now.final) return null
	const it = g.it
	if (isLocked(it)) return { error: 'refused' }
	const head = g.x0 - g.a.x
	const maxUnits = Math.floor((FRAME_MAX - head) / TL_UNIT_W + 1e-6)
	let next = tl
	let units = g.units
	if (lo < now.first) {
		let k = 1
		while (unitStartDay(tl, -k) > lo) {
			if (++k > maxUnits) return { error: 'refused' }
		}
		next = { ...tl, start: isoOf(unitStartDay(tl, -k)) }
		if (!checkTimeline(next)) return { error: 'refused' }
		units += k
	}
	let side = 'start'
	if (hi > axisSpan(next, units).final) {
		// the units up to and with the one of hi (a cut last unit is filled)
		let n = Math.max(1, Math.floor(units + 1e-6))
		while (unitStartDay(next, n) <= hi) {
			if (++n > maxUnits) return { error: 'refused' }
		}
		units = n
		side = 'end'
	}
	const w = q2(head + units * TL_UNIT_W)
	if (units > maxUnits + 1e-6 || w > FRAME_MAX) return { error: 'refused' }
	const g2 = { ...g, tl: next, units, end: g.a.x + w }
	const c = pc.c
	let b
	if (c.data.kind === 'tlMilestone') {
		const x = milestoneX(g2, lo)
		b = x === null ? null : { x, w: c.w }
	} else {
		b = barFromDays(g2, lo, hi)
	}
	if (b === null) return { error: 'refused' }
	const pid = it.id
	const p = { w }
	const q = { w: it.w }
	let more = { ops: [], inverse: [] }
	if (next !== tl) {
		const r = retimeOps(model, pid, next)
		if (r.error) return { error: r.error }
		p['data.tl.start'] = next.start
		q['data.tl.start'] = tl.start
		const keep = (op) => op.id !== c.id
		more = { ops: r.ops.filter(keep), inverse: r.inverse.filter(keep) }
	}
	const x = q2(c.x + b.x - pc.a.x)
	const wide = b.w !== c.w ? { w: b.w } : {}
	const was = b.w !== c.w ? { w: c.w } : {}
	return {
		ops: [{ o: 'patch', id: pid, p }, ...more.ops, { o: 'patch', id: c.id, p: { x, y: c.y, parent: c.parent, ...wide } }],
		inverse: [{ o: 'patch', id: pid, p: q }, ...more.inverse, { o: 'patch', id: c.id, p: { x: c.x, y: c.y, parent: c.parent, ...was } }],
		side,
		date: side === 'end' ? unitLastDate(next, units - 1) : next.start,
	}
}

/**
 * (Job 565) The ops of a duration typed for a bar of a plan, one undo step:
 * the bar keeps its start and gets the width w; when it then reaches past the
 * axis the plan grows at the end by as many whole units as needed (a cut
 * last unit is filled). No other child moves: tl.start stays.
 *
 * @param {object} g planGeo of the plan (now)
 * @param {{c: object, a: {x: number, w: number}}} pc the bar (stored item, its absolute box)
 * @param {number} w the typed width (units · TL_UNIT_W)
 * @return {null|{error: string}|{ops: object[], inverse: object[], side: 'end', date: string}}
 *   null when the bar stays on the axis; date: the plan's new last day
 */
export function durationGrowOps(g, pc, w) {
	if (!Number.isFinite(w) || w <= 0 || w > BAR_W_MAX) return { error: 'refused' }
	const { c, a } = pc
	if (a.x + w <= g.end + 0.01) return null
	const it = g.it
	if (isLocked(it)) return { error: 'refused' }
	const head = g.x0 - g.a.x
	const units = Math.ceil((a.x + w - g.x0) / TL_UNIT_W - 1e-6)
	const fw = q2(head + units * TL_UNIT_W)
	if (fw > FRAME_MAX) return { error: 'refused' }
	const wide = w !== c.w ? { w } : {}
	const was = w !== c.w ? { w: c.w } : {}
	return {
		ops: [{ o: 'patch', id: it.id, p: { w: fw } }, { o: 'patch', id: c.id, p: { x: c.x, y: c.y, parent: c.parent, ...wide } }],
		inverse: [{ o: 'patch', id: it.id, p: { w: it.w } }, { o: 'patch', id: c.id, p: { x: c.x, y: c.y, parent: c.parent, ...was } }],
		side: 'end',
		date: unitLastDate(g.tl, units - 1),
	}
}

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Job 526, design round 6 step 2, A2/A3) Using a project plan, pure: where
 * a point lies in its rows, the box of a bar drawn there (whole units, with
 * Alt whole days), the box of a milestone on a day, the snap of an edge to a
 * day, a bar's duration in words, the spot the keys B and M add at, the
 * steps of the arrow keys, the boxes of typed dates and the order Tab walks
 * through the bars and milestones. Boxes are absolute (world) and rounded to
 * 0.01 like every stored coordinate; dates are UTC day numbers
 * (model/timeline.js).
 */
import { colTop, isTimeline, laneBands, laneHeadW, laneIndexAt } from './lanes.js'
import {
	TL_BAR_H, TL_MS_SIZE, TL_UNIT_W, barDates, dayAt, dayOf, dayUnits, isTlShape, localToday, milestoneDate, snapX, typedEnd,
	unitStartDay, unitsAt,
} from './timeline.js'

const q2 = (v) => Math.round(v * 100) / 100
/** How close (units) an edge must lie to a unit line to count as on it. */
const ON_LINE = 0.01
/** Smallest and largest width of a shape (registry.js shape size). */
export const BAR_W_MIN = 10
export const BAR_W_MAX = 20000

/**
 * @param {object} model SceneModel (get, abs)
 * @param {string} id a timeline
 * @return {{it: object, a: object, tl: object, x0: number, units: number, end: number, last: number, top: number,
 *   bands: Array<{key: string, y: number, h: number}>}|null} its geometry (absolute): x0 the x of unit 0, end the
 *   right end of its axis, last the index of its last (maybe cut) unit, top the axis height; null for none or rotated
 */
export function planGeo(model, id) {
	const it = typeof id === 'string' && model?.has?.(id) ? model.get(id) : null
	if (!isTimeline(it)) return null
	const a = model.abs(id)
	if (!a || a.r) return null
	const head = laneHeadW(it, a.w)
	const units = Math.max(0, (a.w - head) / TL_UNIT_W)
	return {
		it, a, tl: it.data.tl, x0: a.x + head, units, end: a.x + a.w, last: Math.max(0, Math.ceil(units - 1e-9) - 1),
		top: colTop(it, a.h), bands: laneBands(it, a.h),
	}
}

/**
 * @param {object} tl data.tl
 * @param {number} x world x
 * @param {number} x0 the axis' x0
 * @return {number} the day number of the day under x
 */
export function dayAtX(tl, x, x0) {
	return Math.floor(dayAt(tl, (x - x0) / TL_UNIT_W) + 1e-6)
}

/**
 * @param {object} tl data.tl
 * @param {number} d a day number (a fraction allowed)
 * @param {number} x0 the axis' x0
 * @return {number} the world x of the beginning of d
 */
export function dayX(tl, d, x0) {
	return x0 + TL_UNIT_W * unitsAt(tl, d)
}

/**
 * @param {object} tl data.tl
 * @param {number} x world x
 * @param {number} x0 the axis' x0
 * @return {number} the nearest beginning of a day (world x)
 */
export function dayLineX(tl, x, x0) {
	return dayX(tl, Math.round(dayAt(tl, (x - x0) / TL_UNIT_W)), x0)
}

/**
 * @param {object} g planGeo
 * @return {{first: number, final: number}} the first and the last day on its axis
 */
export function axisDays(g) {
	const first = Math.round(dayAt(g.tl, 0))
	const final = Math.max(first, Math.ceil(dayAt(g.tl, g.units) - 1e-6) - 1)
	return { first, final }
}

/**
 * The place in the rows of a timeline under a world point: inside the frame,
 * below its axis, right of its head column and left of its right edge.
 *
 * @param {object} model SceneModel
 * @param {{x: number, y: number}} w world point
 * @return {{id: string, g: object, band: object, row: number, unit: number, day: number}|null}
 */
export function rowSpotAt(model, w) {
	if (!w || !Number.isFinite(w.x) || !Number.isFinite(w.y)) return null
	const id = model.topContainerAt(w.x, w.y, new Set())
	const g = id !== null ? planGeo(model, id) : null
	if (g === null) return null
	if (w.x < g.x0 || w.x >= g.end || w.y < g.a.y + g.top || w.y >= g.a.y + g.a.h || g.bands.length === 0) return null
	const row = laneIndexAt(g.bands, w.y - g.a.y)
	const unit = Math.max(0, Math.min(g.last, Math.floor((w.x - g.x0) / TL_UNIT_W)))
	const { first, final } = axisDays(g)
	const day = Math.max(first, Math.min(final, dayAtX(g.tl, w.x, g.x0)))
	return { id, g, band: g.bands[row], row, unit, day }
}

/**
 * @param {object} g planGeo
 * @param {object} band a row (laneBands)
 * @param {number} h the height of the box
 * @return {number} the y that centres a box of height h in the row
 */
function rowY(g, band, h) {
	return g.a.y + band.y + band.h / 2 - h / 2
}

/**
 * The bar drawn in a row: from the unit (with days: the day) of `from` to
 * the one of `to`, both included, either way round, on the axis.
 *
 * @param {object} g planGeo
 * @param {object} band the row
 * @param {number} fromX world x of the press
 * @param {number} toX world x of the pointer now
 * @param {boolean} [days] whole days (Alt) instead of units
 * @return {{x: number, y: number, w: number, h: number}}
 */
export function drawnBar(g, band, fromX, toX, days = false) {
	const y = q2(rowY(g, band, TL_BAR_H))
	if (days) {
		const { first, final } = axisDays(g)
		const d1 = Math.max(first, Math.min(final, dayAtX(g.tl, fromX, g.x0)))
		const d2 = Math.max(first, Math.min(final, dayAtX(g.tl, toX, g.x0)))
		const l = dayX(g.tl, Math.min(d1, d2), g.x0)
		const r = dayX(g.tl, Math.max(d1, d2) + 1, g.x0)
		return { x: q2(l), y, w: q2(r - l), h: TL_BAR_H }
	}
	const u = (x) => Math.max(0, Math.min(g.last, Math.floor((x - g.x0) / TL_UNIT_W)))
	const lo = Math.min(u(fromX), u(toX))
	const hi = Math.max(u(fromX), u(toX))
	return { x: q2(g.x0 + lo * TL_UNIT_W), y, w: (hi - lo + 1) * TL_UNIT_W, h: TL_BAR_H }
}

/**
 * @param {object} g planGeo
 * @param {object} band the row
 * @param {number} d the day number
 * @return {{x: number, y: number, w: number, h: number}} a milestone centred on the middle of day d
 */
export function milestoneOn(g, band, d) {
	const c = dayX(g.tl, d + 0.5, g.x0)
	return { x: q2(c - TL_MS_SIZE / 2), y: q2(rowY(g, band, TL_MS_SIZE)), w: TL_MS_SIZE, h: TL_MS_SIZE }
}

/**
 * The live snap of a dragged bar or milestone to whole days (Alt): a bar's
 * left edge on the beginning of a day, a milestone's centre in the middle of one.
 *
 * @param {object} tl data.tl
 * @param {'tlBar'|'tlMilestone'} kind the kind
 * @param {number} x the box's left edge
 * @param {number} w its width
 * @param {number} x0 the axis' x0
 * @return {number} the snapped left edge
 */
export function snapDayX(tl, kind, x, w, x0) {
	if (kind === 'tlMilestone') {
		return dayX(tl, dayAtX(tl, x + w / 2, x0) + 0.5, x0) - w / 2
	}
	return dayLineX(tl, x, x0)
}

/**
 * The edges of a bar resized by a side handle with Alt: on the beginnings of
 * days, at least one day wide.
 *
 * @param {object} tl data.tl
 * @param {{x: number, w: number}} box the resized box
 * @param {{left: boolean, right: boolean}} moving the edges the handle moves
 * @param {number} x0 the axis' x0
 * @return {{x: number, w: number}}
 */
export function snapDayEdges(tl, box, moving, x0) {
	const at = (x) => Math.round(dayAt(tl, (x - x0) / TL_UNIT_W))
	let l = at(box.x)
	let r = at(box.x + box.w)
	if (r - l < 1) {
		if (moving.left && !moving.right) l = r - 1
		else r = l + 1
	}
	const lx = dayX(tl, l, x0)
	return { x: lx, w: dayX(tl, r, x0) - lx }
}

/**
 * @param {object} tl data.tl
 * @param {{x: number, w: number}} box a bar's box
 * @param {number} x0 the axis' x0
 * @return {{units: number, unit: string}} its duration: whole units of the plan when it lies on unit lines, else days
 */
export function barSpan(tl, box, x0) {
	const u0 = (box.x - x0) / TL_UNIT_W
	const u = box.w / TL_UNIT_W
	const k = Math.round(u)
	if (k >= 1 && Math.abs(u - k) < ON_LINE && Math.abs(u0 - Math.round(u0)) < ON_LINE) return { units: k, unit: tl.unit }
	const d = barDates(tl, box, x0)
	return { units: dayOf(d.end) - d.from + 1, unit: 'day' }
}

/**
 * @param {object} tl data.tl
 * @param {{x: number, w: number}} box a bar's box
 * @param {number} x0 the axis' x0
 * @return {string} its duration: whole units of the plan ("3 weeks") when it lies on unit lines, else days
 */
export function durationText(tl, box, x0) {
	const s = barSpan(tl, box, x0)
	return unitCount(s.unit, s.units)
}

/**
 * The translated texts of using a plan (BoardSession sets them; the scene
 * translates no text of its own): the word of "+ Row", the names of the
 * units, the heads of the handle badge and a count of units.
 */
const TEXTS = {
	row: 'Row',
	// (job 532) the ghost row of an empty plan
	empty: 'Drag here to add a bar',
	// (job 533) the pen's offer in an empty row
	barHere: 'Bar here',
	units: { day: 'Day', week: 'Week', month: 'Month', quarter: 'Quarter' },
	from: 'from {date}',
	to: 'to {date}',
	// (job 539) the badge of a bar or milestone stopped at an edge of its plan
	edgeEnd: 'End of plan · {range}',
	edgeStart: 'Start of plan · {range}',
	lastRow: 'Last row · {row}',
	// (job 540) the zones at the edge of a plan, their badges and notices (planZones.js)
	addUnit: 'Add {count}',
	before: 'Before',
	rowHere: 'New row: drop here',
	releaseGrow: 'Release: plan +{count}',
	releaseStart: 'Release: plan starts {date}',
	releaseRow: 'Release: new row · {range}',
	grown: 'Plan extended to {date}',
	earlier: 'Plan now starts on {date}',
	newRow: 'New row',
	// (job 541) the badge of a bar in the second (third, …) lane of its row
	lane: '{row} · lane {n} · {range}',
	count: (unit, k) => k + ' ' + unit + (k === 1 ? '' : 's'),
}

/**
 * @param {{row?: string, empty?: string, units?: object, from?: string, to?: string, edgeEnd?: string,
 *   edgeStart?: string, lastRow?: string, count?: Function}} texts translated texts; (job 540) addUnit, before, rowHere,
 *   releaseGrow, releaseStart, releaseRow, grown, earlier, newRow; (job 541) lane
 */
export function setPlanEditTexts(texts) {
	for (const k of ['row', 'empty', 'barHere', 'from', 'to', 'edgeEnd', 'edgeStart', 'lastRow', 'addUnit', 'before', 'rowHere', 'releaseGrow',
		'releaseStart', 'releaseRow', 'grown', 'earlier', 'newRow', 'lane']) if (typeof texts?.[k] === 'string') TEXTS[k] = texts[k]
	if (texts?.units && typeof texts.units === 'object') {
		for (const u of Object.keys(TEXTS.units)) if (typeof texts.units[u] === 'string') TEXTS.units[u] = texts.units[u]
	}
	if (typeof texts?.count === 'function') TEXTS.count = texts.count
}

/** @return {object} the texts of using a plan */
export function planEditTexts() {
	return TEXTS
}

/**
 * @param {string} unit day, week, month or quarter
 * @param {number} k how many
 * @return {string} "3 weeks", "1 month" (translated)
 */
export function unitCount(unit, k) {
	return TEXTS.count(['day', 'week', 'month', 'quarter'].includes(unit) ? unit : 'day', k)
}

/**
 * The spot the keys B and M add at: with a bar or milestone of the plan as
 * the hint its row from the unit after its end (at the end of the axis its
 * own unit); else the first row at the unit of today when it lies on the
 * axis, else unit 0.
 *
 * @param {object} model SceneModel
 * @param {object} g planGeo
 * @param {string|null} hint the selected bar or milestone, null for the plan
 * @param {string} [today] local today
 * @return {{band: object, unit: number}|null} null for a plan without rows
 */
export function keySpot(model, g, hint, today = localToday()) {
	if (g.bands.length === 0) return null
	const c = hint !== null && model.has(hint) ? model.get(hint) : null
	if (isTlShape(c) && c.parent === g.it.id) {
		const a = model.abs(hint)
		const band = g.bands[laneIndexAt(g.bands, a.y + a.h / 2 - g.a.y)]
		const own = Math.max(0, Math.min(g.last, Math.floor((a.x + (c.data.kind === 'tlMilestone' ? a.w / 2 : 0) - g.x0) / TL_UNIT_W + 1e-6)))
		const after = c.data.kind === 'tlMilestone' ? own + 1 : Math.round((a.x + a.w - g.x0) / TL_UNIT_W)
		return { band, unit: after >= 0 && after <= g.last ? after : own }
	}
	const u = dayUnits(g.tl, today)
	const t = u === null ? -1 : Math.floor(u)
	return { band: g.bands[0], unit: t >= 0 && t <= g.last ? t : 0 }
}

/**
 * @param {object} g planGeo
 * @param {{band: object, unit: number}} spot keySpot
 * @return {{x: number, y: number, w: number, h: number}} a bar of one unit there
 */
export function keyBar(g, spot) {
	return { x: q2(g.x0 + spot.unit * TL_UNIT_W), y: q2(rowY(g, spot.band, TL_BAR_H)), w: TL_UNIT_W, h: TL_BAR_H }
}

/**
 * (Job 582) The bar Alt+arrow and a click on "+" add beside a bar or milestone
 * of a plan: right the bar of the key B (keySpot), left the unit before the
 * one it starts in (at the start of the axis unit 0), below and above the
 * next row at the unit it starts in.
 *
 * @param {object} model SceneModel
 * @param {object} g planGeo
 * @param {string} id the bar or milestone (a child of the plan)
 * @param {'t'|'r'|'b'|'l'} side where
 * @return {{x: number, y: number, w: number, h: number}|null} a bar of one unit; null without a row there
 */
export function besideBar(model, g, id, side) {
	const c = model.has(id) ? model.get(id) : null
	if (!isTlShape(c) || c.parent !== g.it.id || g.bands.length === 0) return null
	const spot = keySpot(model, g, id)
	if (side === 'r') return keyBar(g, spot)
	const a = model.abs(id)
	const own = Math.max(0, Math.min(g.last, Math.floor((a.x + (c.data.kind === 'tlMilestone' ? a.w / 2 : 0) - g.x0) / TL_UNIT_W + 1e-6)))
	const band = side === 'l' ? spot.band : g.bands[g.bands.indexOf(spot.band) + (side === 'b' ? 1 : side === 't' ? -1 : NaN)]
	return band ? keyBar(g, { band, unit: side === 'l' ? Math.max(0, own - 1) : own }) : null
}

/**
 * @param {object} g planGeo
 * @param {{band: object, unit: number}} spot keySpot
 * @return {{x: number, y: number, w: number, h: number}} a milestone on the first day of that unit
 */
export function keyMilestone(g, spot) {
	return milestoneOn(g, spot.band, unitStartDay(g.tl, spot.unit))
}

/**
 * The step of an arrow key on a bar or milestone of a plan: ← → one unit
 * (80); with Shift a bar's end one unit (never narrower than min(80, its
 * width)), a milestone one day. Never beyond the axis.
 *
 * @param {object} g planGeo
 * @param {object} item the bar or milestone (a direct child of the plan)
 * @param {{x: number, y: number, w: number, h: number}} a its absolute box
 * @param {number} dir −1 or 1
 * @param {boolean} shift Shift held
 * @return {{x: number, w: number}|null} its new absolute x and width, null when it does not move
 */
export function arrowStep(g, item, a, dir, shift) {
	const eps = 0.01
	if (item.data.kind === 'tlMilestone') {
		let c
		if (shift) {
			const d = dayAtX(g.tl, a.x + a.w / 2, g.x0)
			c = dayX(g.tl, d + dir + 0.5, g.x0)
		} else {
			c = a.x + a.w / 2 + dir * TL_UNIT_W
		}
		if (c < g.x0 - eps || c > g.end + eps) return null
		return { x: q2(c - a.w / 2), w: a.w }
	}
	if (shift) {
		const min = Math.min(TL_UNIT_W, a.w)
		const w = Math.max(min, a.w + dir * TL_UNIT_W)
		if (Math.abs(w - a.w) < eps || a.x + w > g.end + eps) return null
		return { x: a.x, w: q2(w) }
	}
	const x = a.x + dir * TL_UNIT_W
	if (x < g.x0 - eps || x + a.w > g.end + eps) return null
	return { x: q2(x), w: a.w }
}

/**
 * The box of a bar from two typed days (swapped when they run backwards).
 *
 * @param {object} g planGeo
 * @param {number} d1 a day number
 * @param {number} d2 a day number
 * @return {{x: number, w: number}|null} absolute x and width, null when a day lies off the axis or the width is
 *   out of range
 */
export function barFromDays(g, d1, d2) {
	const { first, final } = axisDays(g)
	const lo = Math.min(d1, d2)
	const hi = Math.max(d1, d2)
	if (lo < first || hi > final) return null
	const l = dayX(g.tl, lo, g.x0)
	const w = dayX(g.tl, hi + 1, g.x0) - l
	if (w < BAR_W_MIN || w > BAR_W_MAX) return null
	return { x: q2(l), w: q2(w) }
}

/**
 * (Job 595) The days a bar gets from a typed start or end. A start typed
 * after its end, or an end typed before its start, moves the bar to that
 * day and keeps its length in days (as a chronology's period does); any
 * other day changes that one end. (Job 593) A typed Friday or Saturday end
 * on a week axis fills its week as the board shows it; a day on the axis
 * whose Sunday lies past the plan's last day (weeks that do not start on
 * Monday, a cut last unit) stays as typed: a day inside the plan never
 * makes the plan grow. A moved bar is filled only when it then shows that
 * Friday (three days or more).
 *
 * @param {object} g planGeo
 * @param {{from: number, to: number}} d the bar's first and last day number (barDays)
 * @param {'start'|'end'} field which one was typed
 * @param {number} typed the typed day number
 * @return {{lo: number, hi: number}} its first and last day number
 */
export function typedBarDays(g, d, field, typed) {
	const len = d.to - d.from
	const final = axisDays(g).final
	const fill = (lo) => {
		const f = typedEnd(g.tl, lo, typed)
		return f > typed && typed <= final && f > final ? typed : f
	}
	if (field === 'start') {
		if (typed > d.to) return { lo: typed, hi: typed + len }
		return { lo: typed, hi: typed === d.to ? fill(typed) : d.to }
	}
	if (typed < d.from) {
		const f = fill(typed - len)
		const hi = len >= 2 ? f : typed
		return { lo: hi - len, hi }
	}
	return { lo: d.from, hi: fill(d.from) }
}

/**
 * @param {object} g planGeo
 * @param {number} d a day number
 * @return {number|null} the absolute x of a milestone (TL_MS_SIZE) on day d, null off the axis
 */
export function milestoneX(g, d) {
	const { first, final } = axisDays(g)
	if (d < first || d > final) return null
	return q2(dayX(g.tl, d + 0.5, g.x0) - TL_MS_SIZE / 2)
}

/**
 * @param {object} g planGeo
 * @param {{x: number, w: number}} a a bar's absolute box
 * @return {{start: string, end: string, from: number, to: number}} its dates (barDates; to: its last day number)
 */
export function barDays(g, a) {
	const d = barDates(g.tl, a, g.x0)
	return { ...d, to: dayOf(d.end) }
}

/**
 * @param {object} g planGeo
 * @param {{x: number, w: number}} a a milestone's absolute box
 * @return {number} its day number
 */
export function milestoneDay(g, a) {
	return milestoneDate(g.tl, a, g.x0).from
}

/**
 * The bars and milestones of a plan in the order Tab walks them: by row,
 * then by x, then by id.
 *
 * @param {object} model SceneModel (childrenOf, get, abs)
 * @param {object} g planGeo
 * @return {string[]}
 */
export function planChildren(model, g) {
	const out = []
	for (const cid of model.childrenOf(g.it.id)) {
		const c = model.get(cid)
		if (!isTlShape(c) || c.parent !== g.it.id) continue
		const a = model.abs(cid)
		out.push({ id: cid, row: laneIndexAt(g.bands, a.y + a.h / 2 - g.a.y), x: a.x })
	}
	out.sort((p, q) => p.row - q.row || p.x - q.x || (p.id < q.id ? -1 : p.id > q.id ? 1 : 0))
	return out.map((e) => e.id)
}

/**
 * (Job 539, design round 6b step 1) The box of a bar or milestone of a plan
 * dragged by the pointer, kept in the plan: a bar between the plan's start
 * (x0) and its end, a milestone's centre there, the box in the rows (below
 * the axis, above the frame's bottom), so its centre always lies in an
 * existing row. The pointer may go further; the box stops.
 *
 * @param {object} g planGeo
 * @param {'tlBar'|'tlMilestone'} kind the kind
 * @param {{x: number, y: number, w: number, h: number}} box the raw box (world)
 * @return {{x: number, y: number, edge: ('end'|'start'|'lastRow'|null)}} the kept left and top edge; edge: where it
 *   stopped (right and left before the bottom; the top stops without one)
 */
export function clampToPlan(g, kind, box) {
	const eps = 0.01
	let x = box.x
	let edge = null
	if (kind === 'tlMilestone') {
		const c = box.x + box.w / 2
		if (c > g.end + eps) {
			x = g.end - box.w / 2
			edge = 'end'
		} else if (c < g.x0 - eps) {
			x = g.x0 - box.w / 2
			edge = 'start'
		}
	} else if (box.x + box.w > g.end + eps) {
		x = Math.max(g.x0, g.end - box.w)
		edge = 'end'
	} else if (box.x < g.x0 - eps) {
		x = g.x0
		edge = 'start'
	}
	const lo = g.a.y + g.top
	const hi = Math.max(lo, g.a.y + g.a.h - box.h)
	let y = box.y
	if (y > hi + eps) {
		y = hi
		if (edge === null) edge = 'lastRow'
	} else if (y < lo - eps) {
		y = lo
	}
	return { x, y, edge }
}

/**
 * @param {object} tl data.tl
 * @param {number} x0 the axis' x0
 * @param {number} x a world x
 * @param {boolean} days whole days instead of units
 * @return {number} (job 539) the last unit line (with days: the last beginning of a day) at or before x
 */
export function lineAtOrBefore(tl, x0, x, days) {
	return days ? dayX(tl, dayAtX(tl, x, x0), x0) : x0 + Math.floor((x - x0) / TL_UNIT_W + 1e-6) * TL_UNIT_W
}

/**
 * (Job 539) The left edge of a bar or milestone snapped in a plan (units, or
 * days with Alt), kept on the axis: a bar that snapped past the end goes back
 * to end on the last line before it, a milestone's centre into the last unit
 * (day) of the plan.
 *
 * @param {object} g planGeo
 * @param {'tlBar'|'tlMilestone'} kind the kind
 * @param {number} x its kept left edge (clampToPlan)
 * @param {number} w its width
 * @param {boolean} days Alt: on whole days
 * @return {number} the snapped left edge
 */
export function snapInPlan(g, kind, x, w, days) {
	const eps = 0.01
	if (kind === 'tlMilestone') {
		let c = (days ? snapDayX(g.tl, kind, x, w, g.x0) : snapX(kind, x, w, g.x0)) + w / 2
		if (c > g.end + eps) {
			if (days) {
				// the last day that begins before the end (dayAt rounds to half days: a step of eps is not enough)
				let dl = dayAtX(g.tl, g.end, g.x0)
				if (dayX(g.tl, dl, g.x0) >= g.end - eps) dl -= 1
				c = dayX(g.tl, dl + 0.5, g.x0)
			} else {
				c = Math.min(g.end, g.x0 + (g.last + 0.5) * TL_UNIT_W)
			}
		}
		if (c < g.x0 - eps) c = days ? dayX(g.tl, dayAtX(g.tl, g.x0, g.x0) + 0.5, g.x0) : g.x0 + TL_UNIT_W / 2
		return c - w / 2
	}
	let sx = days ? snapDayX(g.tl, kind, x, w, g.x0) : snapX(kind, x, w, g.x0)
	if (sx + w > g.end + eps) sx = lineAtOrBefore(g.tl, g.x0, g.end - w, days)
	return Math.max(g.x0, sx)
}

/**
 * (Job 539) The badge of a bar or milestone stopped at an edge of its plan.
 *
 * @param {object} g planGeo
 * @param {'end'|'start'|'lastRow'} edge where it stopped (clampToPlan)
 * @param {string} range the badge's dates (timeBadge.js timeBadgeText)
 * @return {string} "End of plan · Mar 8–26", "Start of plan · …", "Last row · Launch"
 */
export function planEdgeText(g, edge, range) {
	if (edge === 'lastRow') {
		const title = g.bands.at(-1)?.title
		return TEXTS.lastRow.replace('{row}', typeof title === 'string' && title.trim() !== '' ? title : TEXTS.row)
	}
	return (edge === 'end' ? TEXTS.edgeEnd : TEXTS.edgeStart).replace('{range}', range)
}

/**
 * @param {string} title the row's name ('' none)
 * @param {number} lane the bar's lane (1 first)
 * @param {string} range the badge's dates
 * @return {string} (job 541) "Launch · lane 2 · Mar 8–19"
 */
export function planLaneText(title, lane, range) {
	const row = typeof title === 'string' && title.trim() !== '' ? title : TEXTS.row
	return TEXTS.lane.replace('{row}', row).replace('{n}', String(lane)).replace('{range}', range)
}

/**
 * (Job 563) How far one bar or milestone of a plan may move while several
 * items are dragged together: the shifts that keep it in the plan, as job
 * 539 keeps one dragged bar (start, end, the rows). Without Ctrl/⌘ a bar
 * ends at the last line (Alt: day) at or before the end, a milestone's
 * centre stays in the last day that begins before the end. Every bound
 * includes 0: an item already outside only cannot go further out.
 *
 * @param {object} g planGeo
 * @param {'tlBar'|'tlMilestone'} kind the kind
 * @param {{x: number, y: number, w: number, h: number}} box its box at the press (world)
 * @param {boolean} free Ctrl/⌘: up to the end itself
 * @param {boolean} days Alt: whole days
 * @return {{dxMin: number, dxMax: number, dyMin: number, dyMax: number}} the allowed shift
 */
export function planRoom(g, kind, box, free, days) {
	const eps = 0.01
	let lo
	let hi
	if (kind === 'tlMilestone') {
		const c = box.x + box.w / 2
		let end = g.end
		if (!free) {
			let dl = dayAtX(g.tl, g.end, g.x0)
			if (dayX(g.tl, dl, g.x0) >= g.end - eps) dl -= 1
			end = Math.min(g.end, dayX(g.tl, dl + 0.5, g.x0))
		}
		lo = g.x0 - c
		hi = end - c
	} else {
		const end = free ? g.end : lineAtOrBefore(g.tl, g.x0, g.end, days)
		lo = g.x0 - box.x
		hi = end - (box.x + box.w)
	}
	const top = g.a.y + g.top
	const bottom = Math.max(top, g.a.y + g.a.h - box.h)
	return {
		dxMin: Math.min(0, lo),
		dxMax: Math.max(0, hi),
		dyMin: Math.min(0, top - box.y),
		dyMax: Math.max(0, bottom - box.y),
	}
}

/**
 * @param {object} model SceneModel (get, has, abs)
 * @param {string} id an item
 * @return {{it: object, a: object, g: object}|null} (job 578) it as a bar or milestone of a project plan: a direct
 *   child of a plan that is not rotated, not rotated itself; with its absolute box and its plan's geometry
 */
export function planPart(model, id) {
	const it = typeof id === 'string' && model?.has?.(id) ? model.get(id) : null
	const a = isTlShape(it) ? model.abs(id) : null
	if (!a || a.r) return null
	const g = planGeo(model, it.parent ?? null)
	return g === null ? null : { it, a, g }
}

/**
 * (Job 578) An arrow key on a selection with bars or milestones of project
 * plans follows the drag rules (jobs 539, 563): ← → one unit for all, only
 * when every bar and milestone stays on its axis (the limits of arrowStep);
 * ↑ ↓ each bar and milestone into the row above or below its own, keeping
 * its distance to the middle of the row (kept inside the row), only when
 * none of them is in the first (last) row already. No partial step: one
 * that cannot go stops them all.
 *
 * @param {object} model SceneModel
 * @param {string[]} ids the items that move
 * @param {number} ux −1, 0 or 1 (← →)
 * @param {number} uy −1, 0 or 1 (↑ ↓), used when ux is 0
 * @return {{moves: (Map<string, {dx: number, dy: number}>|null)}|null} the shift of each bar and milestone (moves
 *   null: nothing may move); null when ids hold no bar or milestone of a plan
 */
export function planNudge(model, ids, ux, uy) {
	const eps = 0.01
	const moves = new Map()
	let stop = false
	for (const id of ids) {
		const k = planPart(model, id)
		if (k === null) continue
		const { it, a, g } = k
		if (ux !== 0) {
			const dx = ux * TL_UNIT_W
			const room = planRoom(g, it.data.kind, a, true, false)
			if (dx < room.dxMin - eps || dx > room.dxMax + eps) stop = true
			moves.set(id, { dx, dy: 0 })
			continue
		}
		const mid = a.y + a.h / 2 - g.a.y
		const row = laneIndexAt(g.bands, mid)
		const cur = g.bands[row]
		const band = g.bands[row + uy]
		if (!cur || !band) {
			stop = true
			moves.set(id, { dx: 0, dy: 0 })
			continue
		}
		const y = Math.max(band.y, Math.min(band.y + band.h - a.h, band.y + band.h / 2 + (mid - (cur.y + cur.h / 2)) - a.h / 2))
		moves.set(id, { dx: 0, dy: q2(g.a.y + y - a.y) })
	}
	if (moves.size === 0) return null
	return { moves: stop ? null : moves }
}

/** (Job 581) How far below (else above) its original the copy of a bar lies in its row. */
export const PASTE_DY = 20

/**
 * (Job 581) Where a pasted or duplicated bar or milestone lies in a plan. A copy beside its original (exact) keeps
 * the original's x and width, so its days, PASTE_DY lower in its row: the lanes part two bars (planLanes.js), and
 * where they cannot the copy still shows. One pasted at the pointer is kept in the
 * plan (clampToPlan), its x on the units like a dropped one (snapInPlan), centred in the row under its centre like a
 * drawn one. A milestone that would lie on another one of its row (centres 1 apart or less) goes right in whole
 * units to the first free spot on the axis; without one it stays.
 *
 * @param {object} model SceneModel (childrenOf, get, abs)
 * @param {object} g planGeo of the plan
 * @param {'tlBar'|'tlMilestone'} kind the kind
 * @param {{x: number, y: number, w: number, h: number}} box its absolute box
 * @param {object} [o] options
 * @param {boolean} [o.exact] a copy beside its original: the box as it is
 * @param {Array<{x: number, y: number}>} [o.placed] the centres of the milestones the same paste put into this plan
 * @return {{x: number, y: number}} its absolute left and top edge
 */
export function pastedInPlan(model, g, kind, box, { exact = false, placed = [] } = {}) {
	let x = box.x
	let y = box.y
	if (!exact) {
		const c = clampToPlan(g, kind, box)
		x = snapInPlan(g, kind, c.x, box.w, false)
		const band = g.bands[laneIndexAt(g.bands, c.y + box.h / 2 - g.a.y)]
		y = band ? rowY(g, band, box.h) : c.y
	}
	const row = (cy) => laneIndexAt(g.bands, cy - g.a.y)
	if (kind !== 'tlMilestone') {
		// a copy on its original's days: PASTE_DY lower (else higher) in its row, so it shows where the lanes cannot
		// part the two (a locked plan, a locked item that would have to move); where they can, they place it
		if (exact) {
			const mid = y + box.h / 2
			const dy = [PASTE_DY, -PASTE_DY].find((d) => row(mid + d) === row(mid) && y + d >= g.a.y + g.top && y + d + box.h <= g.a.y + g.a.h)
			if (dy !== undefined) y += dy
		}
		return { x: q2(x), y: q2(y) }
	}
	const there = [...placed]
	for (const cid of model.childrenOf(g.it.id) ?? []) {
		const c = model.get(cid)
		const a = c?.data?.kind === 'tlMilestone' && c.parent === g.it.id ? model.abs(cid) : null
		if (a) there.push({ x: a.x + a.w / 2, y: a.y + a.h / 2 })
	}
	const cy = y + box.h / 2
	const taken = (cx) => there.some((m) => Math.abs(m.x - cx) <= 1 && row(m.y) === row(cy))
	let cx = x + box.w / 2
	while (taken(cx) && cx + TL_UNIT_W <= g.end + 0.01) cx += TL_UNIT_W
	if (taken(cx)) cx = x + box.w / 2
	return { x: q2(cx - box.w / 2), y: q2(y) }
}

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Timeline (factory job 291), pure and without Konva: a frame with lanes
 * (model/lanes.js, the rows) and data.tl = {start: "YYYY-MM-DD", unit:
 * "day"|"week"|"month"} (checkTimeline; the server's Lanes::checkTimeline,
 * golden tests/fixtures/timeline-golden.json). The axis lies right of the
 * head column (x0) above the rows; unit i (any integer) spans x0 + i·TL_UNIT_W
 * to x0 + (i+1)·TL_UNIT_W. Its date: day start + i days, week start + 7i days,
 * month the 1st of the month start + i months, (job 524) quarter the 1st of
 * the quarter of start + i quarters. Calendar dates only, counted in UTC (no
 * time zone shift).
 *
 * Job 524 (design round 6, Z1): data.tl may carry v: 2, a project plan of
 * the Z1 grid (head column TL_HEAD_W, axis TL_Z1_AXIS_H, rows TL_Z1_ROW_H;
 * lanes.js). A plan without it keeps the grid of job 291, so no stored bar
 * changes its dates.
 *
 * Bars and milestones are shapes of the kinds tlBar and tlMilestone; they
 * store no date: theirs is read off the axis (csvRows). This module imports
 * nothing of lanes.js (lanes.js imports checkTimeline from here).
 */
import { DAY, localToday, parseChDate } from './chrono.js'

// the one localToday is chrono.js'
export { localToday }

/** Width of one unit of the axis (world units). */
export const TL_UNIT_W = 80
/** Height of the axis (the head row of a timeline, lanes.js colTop). */
export const TL_AXIS_H = 56
/** Height of a row of a new timeline. */
export const TL_ROW_H = 100
/** (Job 524) The Z1 grid (data.tl.v 2): head column, axis and a new row. */
export const TL_HEAD_W = 176
export const TL_Z1_AXIS_H = 64
export const TL_Z1_ROW_H = 80
/** Units of a new timeline made by a click; the least of a drawn one. */
export const TL_UNITS_NEW = 12
export const TL_UNITS_MIN = 4
/** A new bar: its height and its length in units; a milestone's size. */
export const TL_BAR_H = 48
export const TL_BAR_UNITS = 2
export const TL_MS_SIZE = 22
/** The units, in the order of the context bar; (job 524) quarter. */
export const TL_UNITS = Object.freeze(['day', 'week', 'month', 'quarter'])
/** The shape kinds of a bar and a milestone. */
export const TL_KINDS = Object.freeze(['tlBar', 'tlMilestone'])

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

/**
 * @param {unknown} s a date "YYYY-MM-DD"
 * @return {number|null} its UTC day number (days since 1970-01-01), null when it is no real date of 1900–2199
 */
export function dayOf(s) {
	if (typeof s !== 'string') return null
	const m = DATE_RE.exec(s)
	if (!m) return null
	const y = +m[1]
	const mo = +m[2]
	const d = +m[3]
	if (y < 1900 || y > 2199 || mo < 1 || mo > 12 || d < 1) return null
	const t = Date.UTC(y, mo - 1, d)
	const back = new Date(t)
	if (back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return null
	return Math.round(t / DAY)
}

/**
 * (Job 523) The start date typed into a timeline's field: any full date
 * parseChDate reads ("2026-11-30", "30.11.2026", "30. Nov. 2026", "Nov 30,
 * 2026") of the years 1900–2199.
 *
 * @param {unknown} text what was typed
 * @return {string|null} "YYYY-MM-DD", null when it is none
 */
export function parseTlStart(text) {
	const s = parseChDate(text)
	return s !== null && dayOf(s) !== null ? s : null
}

/**
 * @param {number} n UTC day number
 * @return {string} "YYYY-MM-DD"
 */
export function isoOf(n) {
	const d = new Date(n * DAY)
	const y = d.getUTCFullYear()
	return String(y).padStart(4, '0') + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0')
}

/**
 * The verdict of the server (Lanes::checkTimeline) on data.tl.
 *
 * @param {unknown} tl data.tl
 * @return {boolean}
 */
export function checkTimeline(tl) {
	if (!isMap(tl)) return false
	if (Object.keys(tl).some((k) => k !== 'start' && k !== 'unit' && k !== 'v')) return false
	// (job 524) v: only the number 2, the Z1 grid
	if (Object.prototype.hasOwnProperty.call(tl, 'v') && tl.v !== 2) return false
	return dayOf(tl.start) !== null && TL_UNITS.includes(tl.unit)
}

/**
 * @param {unknown} tl data.tl
 * @return {boolean} (job 524) a plan of the Z1 grid (v 2)
 */
export function isZ1(tl) {
	return isMap(tl) && tl.v === 2
}

/**
 * @param {number} n UTC day number
 * @return {number} months since January 1970 of its month
 */
function monthIndex(n) {
	const d = new Date(n * DAY)
	return (d.getUTCFullYear() - 1970) * 12 + d.getUTCMonth()
}

/**
 * @param {number} m months since January 1970
 * @return {number} the day number of its 1st
 */
function monthFirst(m) {
	return Math.round(Date.UTC(1970 + Math.floor(m / 12), ((m % 12) + 12) % 12, 1) / DAY)
}

/**
 * @param {{start: string, unit: string}} tl data.tl (checked)
 * @param {number} i unit index (an integer)
 * @return {number} the day number of the first day of unit i
 */
export function unitStartDay(tl, i) {
	const s = dayOf(tl.start)
	if (tl.unit === 'day') return s + i
	if (tl.unit === 'week') return s + 7 * i
	if (tl.unit === 'quarter') return monthFirst(3 * quarterIndex(s) + 3 * i)
	return monthFirst(monthIndex(s) + i)
}

/**
 * @param {number} n UTC day number
 * @return {number} (job 524) quarters since the first quarter of 1970 of its quarter
 */
function quarterIndex(n) {
	return Math.floor(monthIndex(n) / 3)
}

/**
 * @param {{start: string, unit: string}} tl data.tl (checked)
 * @param {number} i unit index
 * @return {string} the date of unit i ("YYYY-MM-DD")
 */
export function unitDate(tl, i) {
	return isoOf(unitStartDay(tl, i))
}

/**
 * @param {{start: string, unit: string}} tl data.tl (checked)
 * @param {number} i unit index
 * @return {string} the last day of unit i
 */
export function unitLastDate(tl, i) {
	return isoOf(unitStartDay(tl, i + 1) - 1)
}

/**
 * Where a day lies on the axis, in units from x0: the middle of that day.
 *
 * @param {{start: string, unit: string}} tl data.tl (checked)
 * @param {string} day a date "YYYY-MM-DD"
 * @return {number|null} units from x0 (a fraction), null for no date
 */
export function dayUnits(tl, day) {
	const n = dayOf(day)
	if (n === null) return null
	return unitsAt(tl, n + 0.5)
}

/**
 * @param {Date} [now] the moment
 * @return {string} the Monday of the local week of now ("YYYY-MM-DD")
 */
export function localMonday(now = new Date()) {
	const n = dayOf(localToday(now))
	// 1970-01-01 was a Thursday: (n + 3) mod 7 is 0 on a Monday
	return isoOf(n - (((n + 3) % 7) + 7) % 7)
}

/**
 * The labels of the units 0 … count−1 (rounded up) in a language: low under
 * every unit; high (the month with its year, or the year of a month axis)
 * at the first unit and where it changes.
 *
 * @param {{start: string, unit: string}} tl data.tl (checked)
 * @param {number} count units (a partial last one counts)
 * @param {string} [lang] BCP 47 language (default the browser's)
 * @return {Array<{i: number, low: string, high: (string|null)}>}
 */
export function axisLabels(tl, count, lang = undefined) {
	const n = Math.max(0, Math.min(5000, Math.ceil(count)))
	const fmt = (o) => {
		try {
			return new Intl.DateTimeFormat(lang, { ...o, timeZone: 'UTC' })
		} catch (e) {
			return new Intl.DateTimeFormat('en', { ...o, timeZone: 'UTC' })
		}
	}
	const lowF = tl.unit === 'day' ? fmt({ weekday: 'short', day: 'numeric' })
		: tl.unit === 'week' ? fmt({ day: 'numeric', month: 'short' })
			: tl.unit === 'quarter' ? { format: (d) => 'Q' + (Math.floor(d.getUTCMonth() / 3) + 1) } : fmt({ month: 'short' })
	const highF = tl.unit === 'month' || tl.unit === 'quarter' ? fmt({ year: 'numeric' }) : fmt({ month: 'short', year: 'numeric' })
	const out = []
	let last = null
	for (let i = 0; i < n; i++) {
		const d = new Date(unitStartDay(tl, i) * DAY)
		const high = highF.format(d)
		out.push({ i, low: lowF.format(d), high: high !== last ? high : null })
		last = high
	}
	return out
}

/**
 * @param {unknown} item WireItem
 * @return {boolean} a shape of the kind tlBar or tlMilestone
 */
export function isTlShape(item) {
	return item?.t === 'shape' && TL_KINDS.includes(item?.data?.kind)
}

/**
 * (Job 774) No bar and no milestone yet: the board shows the plan's hint (scene/nodes/emptyHints.js).
 *
 * @param {object} model SceneModel (get, childrenOf)
 * @param {string} id a project plan
 * @return {boolean}
 */
export function isEmptyPlan(model, id) {
	for (const cid of model.childrenOf?.(id) ?? []) {
		const c = model.get(cid)
		if (c?.parent === id && isTlShape(c)) return false
	}
	return true
}

/**
 * Live snap of a dragged bar or milestone to the units (x only).
 *
 * @param {'tlBar'|'tlMilestone'} kind the kind
 * @param {number} x left edge of the box (world)
 * @param {number} w its width
 * @param {number} x0 the axis' x0 (world)
 * @return {number} the snapped left edge: a bar's on a unit line, a milestone's centre in the middle of a unit
 */
export function snapX(kind, x, w, x0) {
	if (kind === 'tlMilestone') {
		const c = x + w / 2
		return x0 + (Math.round((c - x0) / TL_UNIT_W - 0.5) + 0.5) * TL_UNIT_W - w / 2
	}
	return x0 + Math.round((x - x0) / TL_UNIT_W) * TL_UNIT_W
}

/**
 * Snap of a bar's moving vertical edges while a handle resizes it.
 *
 * @param {{x: number, w: number}} box the resized box (world)
 * @param {{left: boolean, right: boolean}} moving the edges the handle moves
 * @param {number} x0 the axis' x0 (world)
 * @return {{x: number, w: number}} edges on unit lines, at least one unit wide
 */
export function snapEdges(box, moving, x0) {
	let l = box.x
	let r = box.x + box.w
	const line = (v) => x0 + Math.round((v - x0) / TL_UNIT_W) * TL_UNIT_W
	if (moving.left) l = line(l)
	if (moving.right) r = line(r)
	if (r - l < TL_UNIT_W) {
		if (moving.left && !moving.right) l = r - TL_UNIT_W
		else r = l + TL_UNIT_W
	}
	return { x: l, w: r - l }
}

/**
 * @param {{x: number, w: number}} box a bar's box (world, unrotated)
 * @param {number} x0 the axis' x0
 * @return {{from: number, to: number}} units it covers: from (inclusive), to (exclusive), at least one
 */
export function barUnits(box, x0) {
	const from = Math.round((box.x - x0) / TL_UNIT_W)
	const to = Math.max(from + 1, Math.round((box.x + box.w - x0) / TL_UNIT_W))
	return { from, to }
}

/**
 * @param {{x: number, w: number}} box a milestone's box
 * @param {number} x0 the axis' x0
 * @return {number} the unit of its centre
 */
export function milestoneUnit(box, x0) {
	return Math.floor((box.x + box.w / 2 - x0) / TL_UNIT_W)
}

/*
 * Job 320: bars and milestones keep their dates when the axis changes. A day
 * is a UTC day number, a fraction allowed; unitsAt maps it to units from x0
 * (the beginning of that day), dayAt is its exact inverse (piecewise linear
 * on a month axis). The stored coordinates are rounded to 0.01, so a day read
 * off a box is snapped to the nearest half day when it lies within
 * TL_DAY_EPS of it: switching the unit back and forth gives the same boxes.
 */

/** How far (days) a read-off day may lie from a half day and still snap to it. */
export const TL_DAY_EPS = 0.01

/**
 * @param {{start: string, unit: string}} tl data.tl (checked)
 * @param {number} d a day number (a fraction allowed)
 * @return {number} units from x0 to the beginning of d
 */
export function unitsAt(tl, d) {
	const s = dayOf(tl.start)
	if (tl.unit === 'day') return d - s
	if (tl.unit === 'week') return (d - s) / 7
	if (tl.unit === 'quarter') {
		const k = quarterIndex(Math.floor(d))
		const first = monthFirst(3 * k)
		return k - quarterIndex(s) + (d - first) / (monthFirst(3 * k + 3) - first)
	}
	const m = monthIndex(Math.floor(d))
	const first = monthFirst(m)
	return m - monthIndex(s) + (d - first) / (monthFirst(m + 1) - first)
}

/**
 * @param {{start: string, unit: string}} tl data.tl (checked)
 * @param {number} u units from x0 (a fraction allowed)
 * @return {number} the day number at u, snapped to a half day within TL_DAY_EPS
 */
export function dayAt(tl, u) {
	const s = dayOf(tl.start)
	let d
	if (tl.unit === 'day') d = s + u
	else if (tl.unit === 'week') d = s + 7 * u
	else if (tl.unit === 'quarter') {
		const k = quarterIndex(s) + Math.floor(u)
		const first = monthFirst(3 * k)
		d = first + (u - Math.floor(u)) * (monthFirst(3 * k + 3) - first)
	} else {
		const m = monthIndex(s) + Math.floor(u)
		const first = monthFirst(m)
		d = first + (u - Math.floor(u)) * (monthFirst(m + 1) - first)
	}
	const h = Math.round(d * 2) / 2
	return Math.abs(d - h) < TL_DAY_EPS ? h : d
}

/**
 * The exact dates of a bar: its left edge's day and the day before its right edge.
 *
 * @param {{start: string, unit: string}} tl data.tl (checked)
 * @param {{x: number, w: number}} box the bar's box
 * @param {number} x0 the axis' x0 (same frame of reference as box)
 * @return {{from: number, start: string, end: string}} from: the start's day number
 */
export function barDates(tl, box, x0) {
	const from = Math.round(dayAt(tl, (box.x - x0) / TL_UNIT_W))
	const to = Math.max(from + 1, Math.round(dayAt(tl, (box.x + box.w - x0) / TL_UNIT_W)))
	return { from, start: isoOf(from), end: isoOf(to - 1) }
}

/**
 * @param {{start: string, unit: string}} tl data.tl (checked)
 * @param {{x: number, w: number}} box a milestone's box
 * @param {number} x0 the axis' x0
 * @return {{from: number, date: string}} the day under its centre
 */
export function milestoneDate(tl, box, x0) {
	const from = Math.floor(dayAt(tl, (box.x + box.w / 2 - x0) / TL_UNIT_W) + 1e-6)
	return { from, date: isoOf(from) }
}

/**
 * (Job 524, F4) The end a bar shows: on a week axis a Sunday as the Friday
 * before (a work week fills up to Monday), unless that lies before its start.
 *
 * @param {{start: string, unit: string}} tl data.tl (checked)
 * @param {string} start the bar's first day
 * @param {string} end its last day (barDates)
 * @return {string} the day shown as its end
 */
export function shownEnd(tl, start, end) {
	const e = dayOf(end)
	const s = dayOf(start)
	if (tl?.unit !== 'week' || e === null || s === null) return end
	// 1970-01-01 was a Thursday: (n + 3) mod 7 is 6 on a Sunday
	return (((e + 3) % 7) + 7) % 7 === 6 && e - 2 >= s ? isoOf(e - 2) : end
}

/**
 * (Job 593) The last day a bar gets from a typed end, the inverse of
 * shownEnd: on a week axis a Friday or Saturday fills its week up to the
 * Sunday when the bar then shows that week's Friday (the Friday is not
 * before its start); any other day and any other unit stay.
 *
 * @param {{start: string, unit: string}} tl data.tl (checked)
 * @param {number} start the bar's first day number
 * @param {number} end the typed last day number
 * @return {number} the last day number the bar gets
 */
export function typedEnd(tl, start, end) {
	if (tl?.unit !== 'week' || !Number.isInteger(start) || !Number.isInteger(end)) return end
	// 1970-01-01 was a Thursday: (n + 3) mod 7 is 4 on a Friday, 5 on a Saturday
	const wd = (((end + 3) % 7) + 7) % 7
	if (wd !== 4 && wd !== 5) return end
	const sunday = end + 6 - wd
	return sunday - 2 >= start ? sunday : end
}

const q2 = (v) => Math.round(v * 100) / 100

/**
 * Where a bar or milestone lies on a changed axis so that it keeps its dates.
 *
 * @param {'tlBar'|'tlMilestone'} kind the kind
 * @param {{x: number, w: number}} box its box (x relative to the frame)
 * @param {number} head the frame's head column (x of unit 0, relative)
 * @param {{start: string, unit: string}} from the axis before
 * @param {{start: string, unit: string}} to the axis after
 * @return {{x: number, w: number}} the box on the new axis (rounded to 0.01)
 */
export function remapBox(kind, box, head, from, to) {
	const at = (x) => head + TL_UNIT_W * unitsAt(to, dayAt(from, (x - head) / TL_UNIT_W))
	if (kind === 'tlMilestone') {
		return { x: q2(at(box.x + box.w / 2) - box.w / 2), w: box.w }
	}
	const l = at(box.x)
	return { x: q2(l), w: q2(at(box.x + box.w) - l) }
}

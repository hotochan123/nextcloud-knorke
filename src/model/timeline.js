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
 * month the 1st of the month start + i months. Calendar dates only, counted
 * in UTC (no time zone shift).
 *
 * Bars and milestones are shapes of the kinds tlBar and tlMilestone; they
 * store no date: theirs is read off the axis (csvRows). This module imports
 * nothing of lanes.js (lanes.js imports checkTimeline from here).
 */

/** Width of one unit of the axis (world units). */
export const TL_UNIT_W = 80
/** Height of the axis (the head row of a timeline, lanes.js colTop). */
export const TL_AXIS_H = 56
/** Height of a row of a new timeline. */
export const TL_ROW_H = 100
/** Units of a new timeline made by a click; the least of a drawn one. */
export const TL_UNITS_NEW = 12
export const TL_UNITS_MIN = 4
/** A new bar: its height and its length in units; a milestone's size. */
export const TL_BAR_H = 40
export const TL_BAR_UNITS = 2
export const TL_MS_SIZE = 32
/** The units, in the order of the context bar. */
export const TL_UNITS = Object.freeze(['day', 'week', 'month'])
/** The shape kinds of a bar and a milestone. */
export const TL_KINDS = Object.freeze(['tlBar', 'tlMilestone'])

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const DAY = 86400000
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
	if (Object.keys(tl).some((k) => k !== 'start' && k !== 'unit')) return false
	return dayOf(tl.start) !== null && TL_UNITS.includes(tl.unit)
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
	return monthFirst(monthIndex(s) + i)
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
	const s = dayOf(tl.start)
	if (tl.unit === 'day') return n - s + 0.5
	if (tl.unit === 'week') return (n - s + 0.5) / 7
	const m = monthIndex(n)
	const first = monthFirst(m)
	const len = monthFirst(m + 1) - first
	return m - monthIndex(s) + (n - first + 0.5) / len
}

/**
 * @param {Date} [now] the moment
 * @return {string} the local calendar date of now ("YYYY-MM-DD")
 */
export function localToday(now = new Date()) {
	return String(now.getFullYear()).padStart(4, '0') + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0')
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
		: tl.unit === 'week' ? fmt({ day: 'numeric', month: 'short' }) : fmt({ month: 'short' })
	const highF = tl.unit === 'month' ? fmt({ year: 'numeric' }) : fmt({ month: 'short', year: 'numeric' })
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
	else {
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

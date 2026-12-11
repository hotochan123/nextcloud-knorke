/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Job 532, design round 6 step 5, I3) The start card of a new project plan
 * or chronology, pure: what it shows first (planStart, chronoStart) and what
 * "Done" changes (planSetup, chronoSetup). The session commits the result as
 * one undo step (BoardSession.applyStartCard).
 *
 * - Plan: "Starting" (a date as the context bar takes it, timeline.js
 *   parseTlStart), "Unit" (TL_UNITS), "Length" (whole units,
 *   PLAN_LENGTH_MIN–PLAN_LENGTH_MAX). The start snaps to the start of its unit
 *   (a week to its Monday, ISO; a month to its 1st; a quarter to the 1st of
 *   its first month; a day stays). The width becomes TL_HEAD_W + length ·
 *   TL_UNIT_W, never less than the right end of a bar or milestone that is
 *   there already (another person may have drawn one meanwhile); those keep
 *   their dates (timelineFrame.js retimeOps).
 * - Chronology (even spacing only): "From" and "To" (chrono.js parseChDate),
 *   "Unit" (day, week, month, year; a From before Christ makes it year). A To
 *   before the From is swapped. The line is as many whole units long as
 *   reach To from From (at least CH_UNITS_MIN); its frame CH_W_MAX at most.
 *   The session lays it out with layoutOps (start and unit as ch, the
 *   difference in width as extend.right), so children keep their dates.
 */
import { CH_UNITS_MIN, CH_UNIT_W, checkChrono, padOf, parseChDate, unitsOf, yearValue } from './chrono.js'
import { CH_W_MAX } from './chronoFrame.js'
import { laneHeadW } from './lanes.js'
import { isLocked } from './locks.js'
import { retimeOps } from './timelineFrame.js'
import { TL_HEAD_W, TL_UNITS, TL_UNITS_MIN, TL_UNIT_W, checkTimeline, dayOf, isTlShape, isoOf, parseTlStart } from './timeline.js'

/** The least and the most units the start card gives a plan. */
export const PLAN_LENGTH_MIN = TL_UNITS_MIN
export const PLAN_LENGTH_MAX = 500
/** The units of a chronology the start card offers (logarithmic stays in the context bar). */
export const CH_START_UNITS = Object.freeze(['day', 'week', 'month', 'year'])

/**
 * @param {string} iso "YYYY-MM-DD" (checked)
 * @param {string} unit day, week, month or quarter
 * @return {string} the start of its unit
 */
export function snapPlanStart(iso, unit) {
	const n = dayOf(iso)
	if (n === null) return iso
	if (unit === 'week') {
		// 1970-01-01 was a Thursday: Monday = 0
		const wd = ((n + 3) % 7 + 7) % 7
		return isoOf(n - wd)
	}
	if (unit === 'month' || unit === 'quarter') {
		const [y, m] = iso.split('-').map(Number)
		const m0 = unit === 'quarter' ? Math.floor((m - 1) / 3) * 3 + 1 : m
		return String(y).padStart(4, '0') + '-' + String(m0).padStart(2, '0') + '-01'
	}
	return iso
}

/**
 * @param {object} model SceneModel
 * @param {string} id a plan (isTimeline)
 * @return {{start: string, unit: string, length: number}} what the card shows first
 */
export function planStart(model, id) {
	const it = model.get(id)
	const w = model.abs(id)?.w ?? it.w
	return { start: it.data.tl.start, unit: it.data.tl.unit, length: Math.max(PLAN_LENGTH_MIN, Math.round((w - laneHeadW(it, w)) / TL_UNIT_W)) }
}

/**
 * @param {object} model SceneModel (get, abs, childrenOf)
 * @param {string} id a plan (isTimeline)
 * @param {{start: string, unit: string, length: (number|string)}} v what was typed and picked
 * @return {{ops: object[], inverse: object[], adjusted: number}|{error: 'start'|'unit'|'length'|'locked'}} the
 *   patches (none when nothing changes)
 */
export function planSetup(model, id, v) {
	const it = model.get(id)
	const start0 = parseTlStart(String(v?.start ?? ''))
	if (start0 === null) return { error: 'start' }
	if (!TL_UNITS.includes(v?.unit)) return { error: 'unit' }
	const length = Number(v?.length)
	if (!Number.isInteger(length) || length < PLAN_LENGTH_MIN || length > PLAN_LENGTH_MAX) return { error: 'length' }
	const cur = it.data.tl
	const next = { ...cur, start: snapPlanStart(start0, v.unit), unit: v.unit }
	if (!checkTimeline(next)) return { error: 'start' }
	const ops = []
	const inverse = []
	let adjusted = 0
	const retime = next.start !== cur.start || next.unit !== cur.unit
	const moved = new Map()
	if (retime) {
		const r = retimeOps(model, id, next)
		if (r.error) return { error: 'locked' }
		adjusted = r.adjusted
		ops.push({ o: 'patch', id, p: { 'data.tl.start': next.start, 'data.tl.unit': next.unit } })
		inverse.push({ o: 'patch', id, p: { 'data.tl.start': cur.start, 'data.tl.unit': cur.unit } })
		ops.push(...r.ops)
		inverse.push(...r.inverse)
		for (const op of r.ops) moved.set(op.id, op.p)
	}
	// never narrower than what lies on it (positions after the retime)
	let right = 0
	for (const cid of model.childrenOf(id) ?? []) {
		const c = model.get(cid)
		if (!isTlShape(c) || c.parent !== id) continue
		const p = moved.get(cid) ?? {}
		right = Math.max(right, (p.x ?? c.x) + (p.w ?? c.w))
	}
	const head = TL_HEAD_W
	const need = right > head ? Math.ceil((right - head) / TL_UNIT_W - 1e-9) : 0
	const w = head + Math.max(length, need) * TL_UNIT_W
	if (w !== it.w) {
		if (isLocked(it)) return { error: 'locked' }
		ops.push({ o: 'patch', id, p: { w } })
		inverse.push({ o: 'patch', id, p: { w: it.w } })
	}
	return { ops, inverse, adjusted }
}

/**
 * @param {object} ch data.ch of the chronology
 * @param {string} end the date at its line's right end
 * @return {{from: string, to: string, unit: string}} what the card shows first
 */
export function chronoStart(ch, end) {
	return { from: ch.start, to: end ?? ch.start, unit: ch.unit }
}

/**
 * @param {object} ch data.ch (checked, even)
 * @param {number} W the frame's width now
 * @param {{from: string, to: string, unit: string}} v what was typed and picked
 * @return {{ch: object, extend: {left: number, right: number}}|{error: 'from'|'to'|'unit'|'long'|'scale'}} the new
 *   data.ch and how much wider the frame gets on the right (less: negative)
 */
export function chronoSetup(ch, W, v) {
	if (ch?.scale !== 'even' && ch?.scale !== 'lens') return { error: 'scale' }
	let from = parseChDate(String(v?.from ?? ''))
	if (from === null) return { error: 'from' }
	let to = parseChDate(String(v?.to ?? ''))
	if (to === null) return { error: 'to' }
	if (!CH_START_UNITS.includes(v?.unit)) return { error: 'unit' }
	if (yearValue(to) < yearValue(from)) [from, to] = [to, from]
	// a start before Christ has only whole years (as the context bar)
	const unit = from.startsWith('-') ? 'year' : v.unit
	const next = { ...ch, start: from, unit }
	if (!checkChrono(next)) return { error: 'from' }
	const n = Math.max(CH_UNITS_MIN, Math.ceil(unitsOf(next, to) - 1e-9))
	const w = 2 * padOf(next) + n * CH_UNIT_W
	if (!Number.isFinite(w) || w > CH_W_MAX) return { error: 'long' }
	return { ch: next, extend: { left: 0, right: w - W } }
}

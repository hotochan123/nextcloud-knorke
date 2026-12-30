/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Factory job 550, design round 6b step 8) The end of the line of an even or
 * "lens" chronology while its events and periods are dragged, pure:
 * - lineEndOf: where the line ends (chrono.js lineEnd), its date and its last
 *   day ("End of line · 31 Dec 1989")
 * - dragDates / clampDates: the dates a drag gives one child, stopped at the
 *   last day (a period keeps its length)
 * - the zone "Extend line" right of the frame (as the right zone of a project
 *   plan, planZones.js): its box for the camera scale, a hit, and what a
 *   release there does (zoneDates: the child's dates within one unit more,
 *   n: the units the line grows)
 * A logarithmic line has none of this at its right end (its reference).
 * (Job 627) The same zone left of the frame, on every scale, for a child
 * dragged to the first date (lineStartOf): a release adds one unit before
 * the start, on a logarithmic line one step of "‹ earlier" (startZoneDates).
 */
import { chLabel, checkDate, chronoTexts, contentEnd, dateAt, evenUnitsAt, isChShape, lastDate, lineEnd, localToday, logReach, reachYears, unitDate, unitW, xOf, yearValue, yearsText } from './chrono.js'
import { extendPlan } from './chronoEdit.js'
import { CH_W_MAX, chronoLine, clampDates, clampStart, eventPointDx, firstOn, isChrono, lastOn } from './chronoFrame.js'
import { isLocked } from './locks.js'
import { unitCount } from './planEdit.js'
import { ZONE_END_W_PX, ZONE_GAP_PX, ZONE_MIN_PX } from './planZones.js'

/** The units of a line a release on the zone adds at least. */
export const ZONE_UNITS = 1

/**
 * @param {object} model SceneModel (get, has, abs, childrenOf)
 * @param {string} id a chronology
 * @param {string} [today] the local date of today
 * @return {{a: object, ch: object, x: number, end: string, last: string}|null} its box (world), the line (chronoLine),
 *   x of its end (relative to the frame), the date there and the last date a child may take there; null for a
 *   logarithmic line or no chronology
 */
export function lineEndOf(model, id, today) {
	const it = model?.has?.(id) ? model.get(id) : null
	if (!isChrono(it)) return null
	const a = model.abs(id)
	const ch = chronoLine(model, id)
	if (!a || a.r || ch.scale === 'log') return null
	const x = lineEnd(ch, a.w)
	const end = dateAt(ch, x, a.w, today)
	return { a, ch, x, end, last: lastOn(ch, end) }
}

/**
 * @param {object} model SceneModel
 * @param {string} id a chronology
 * @param {string} today the local date of today
 * @return {{a: object, ch: object, first: string}|null} its box (world), the line (chronoLine) and the first date a child
 *   may take in a drag (firstOn), on every scale; null: no chronology
 */
export function lineStartOf(model, id, today) {
	const it = model?.has?.(id) ? model.get(id) : null
	const a = isChrono(it) ? model.abs(id) : null
	if (!a || a.r) return null
	const ch = chronoLine(model, id)
	return { a, ch, first: firstOn(ch, a.w, today) }
}

export { clampDates, clampStart }

/**
 * @param {string} last the last date (lineEndOf)
 * @return {string} the badge "End of line · 31 Dec 1989"
 */
export function edgeText(last) {
	return chronoTexts().edgeEnd.replace('{date}', chLabel(last))
}

/**
 * @param {string} first the first date (lineStartOf)
 * @return {string} the badge "Start of line · 1 Sep 1989"
 */
export function startText(first) {
	return chronoTexts().edgeStart.replace('{date}', chLabel(first))
}

/**
 * The dates one child of a chronology would take, dragged by dx (world) from where it lay (chronoMove's rule: an
 * event its date at its point, a period from at its left edge and its length in units kept as at its right edge).
 *
 * @param {object} model SceneModel
 * @param {object} c the child
 * @param {{x: number}} o its stored place before the drag (relative to its chronology)
 * @param {number} dx the drag (world)
 * @param {string} today the local date of today
 * @return {{at: string}|{from: string, to: string}|null}
 */
export function dragDates(model, c, o, dx, today) {
	const fid = c?.parent ?? null
	const a = fid !== null ? model.abs(fid) : null
	if (!a || !Number.isFinite(dx) || !Number.isFinite(o?.x)) return null
	const ch = chronoLine(model, fid)
	const x = o.x + dx
	if (c.data.kind === 'chEvent') return { at: dateAt(ch, x + eventPointDx(ch, a.w, { ...c, x: o.x }, today), a.w, today) }
	const from = dateAt(ch, x, a.w, today)
	const to = dateAt(ch, x + c.w, a.w, today)
	return { from, to: yearValue(to) < yearValue(from) ? from : to }
}

/**
 * (Job 627) The line one release on the left zone longer: one unit earlier, a logarithmic one by one step of "‹ earlier".
 *
 * @param {object} model SceneModel
 * @param {string} id a chronology
 * @param {string} today the local date of today
 * @return {{L: object, ch: object, W: number, first: string, ext: {ch: (object|null), extend: object}}|null} L: lineStartOf,
 *   ch, W, first: the longer line, its frame's width and its first date, ext: the layoutOps options; null: it cannot
 *   start earlier (the first date, CH_W_MAX)
 */
function earlierLine(model, id, today) {
	const L = lineStartOf(model, id, today)
	const p = L !== null ? extendPlan(model, id, 'left', 1, today, 1) : null
	if (p === null) return null
	const ch = p.ch ?? L.ch
	const W = L.a.w + p.extend.left
	const first = p.ch !== null ? ch.start : firstOn(ch, W, today)
	return W <= CH_W_MAX && yearValue(first) < yearValue(L.first) ? { L, ch, W, first, ext: { ch: p.ch, extend: p.extend } } : null
}

/**
 * @param {object} model SceneModel
 * @param {string} id a chronology
 * @param {'end'|'start'} [side] (job 627) the zone right or left of the frame
 * @param {string} [today] the local date of today
 * @return {boolean} the zone may show: a chronology that is not locked and stays within CH_W_MAX; at its end an even or
 *   "lens" one only, at its start one that can start earlier
 */
export function zonePossible(model, id, side = 'end', today = localToday()) {
	const it = model?.has?.(id) ? model.get(id) : null
	if (!isChrono(it) || isLocked(it)) return false
	if (side === 'start') return earlierLine(model, id, today) !== null
	if (it.data.ch.scale === 'log') return false
	const a = model.abs(id)
	return !!a && !a.r && a.w + unitW(chronoLine(model, id)) * ZONE_UNITS <= CH_W_MAX
}

/**
 * @param {{x: number, y: number, w: number, h: number}} a the chronology's box (world)
 * @param {number} scale camera scale
 * @param {'end'|'start'} [side] right or (job 627) left of the frame
 * @return {{x: number, y: number, w: number, h: number}} the zone "Extend line" (world): 12 screen px beside the
 *   frame, 64 wide, as high as the frame (at least ZONE_MIN_PX)
 */
export function zoneRect(a, scale, side = 'end') {
	const s = Number.isFinite(scale) && scale > 0 ? scale : 1
	return { x: side === 'start' ? a.x - (ZONE_GAP_PX + ZONE_END_W_PX) / s : a.x + a.w + ZONE_GAP_PX / s, y: a.y, w: ZONE_END_W_PX / s, h: Math.max(a.h, ZONE_MIN_PX / s) }
}

/**
 * @param {{x: number, y: number, w: number, h: number}} r zoneRect
 * @param {{x: number, y: number}|null} p the pointer (world)
 * @return {boolean} p on the zone (its border included)
 */
export function onZone(r, p) {
	return !!p && Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h
}

/**
 * A release on the zone: the child moves into the new unit after the line's end, an event on its first day, a period
 * with its end there and its length kept; the line then ends by its content (layoutOps): one unit later on a month or
 * year line (the END_DAYS after the last date fall into that unit), more on a day or week line.
 *
 * @param {object} model SceneModel
 * @param {object} c the dragged child
 * @param {string} today the local date of today
 * @return {{dates: object, n: number}|null} its dates and the units the line grows; null: no zone here
 */
export function zoneDates(model, c, today) {
	const L = lineEndOf(model, c?.parent ?? null, today)
	if (L === null || !isChShape(c)) return null
	const units = Math.round(evenUnitsAt(L.ch, L.x))
	const target = unitDate(L.ch, units)
	let dates
	if (c.data.kind === 'chEvent') dates = { at: target }
	else {
		const len = checkDate(c.data.from) && checkDate(c.data.to) ? xOf(L.ch, c.data.to, L.a.w, today) - xOf(L.ch, c.data.from, L.a.w, today) : 0
		const from = dateAt(L.ch, xOf(L.ch, target, L.a.w, today) - Math.max(0, len), L.a.w, today)
		dates = { from: yearValue(from) > yearValue(target) ? target : from, to: target }
	}
	// the dates of the line after the release: the others as stored and the child's new ones
	const all = []
	for (const cid of model.childrenOf(c.parent) ?? []) {
		const k = model.get(cid)
		if (!k || cid === c.id || k.parent !== c.parent) continue
		if (k.data?.kind === 'chEvent') all.push(k.data.at)
		else if (k.data?.kind === 'chPeriod') all.push(k.data.from, k.data.to)
	}
	all.push(...Object.values(dates))
	const E = contentEnd(L.ch, lastDate(all))
	return { dates, n: Math.max(ZONE_UNITS, E !== null ? E.n - units : ZONE_UNITS) }
}

/**
 * (Job 627) A release on the left zone: the child moves into the new unit before the line's start, an event on its
 * first day, a period with its start there and its length on the line kept; on a logarithmic line to the first date
 * one step of "‹ earlier" further back. The line starts exactly there (ext).
 *
 * @param {object} model SceneModel
 * @param {object} c the dragged child
 * @param {string} today the local date of today
 * @return {{dates: object, n: number, ext: {ch: (object|null), extend: object}}|null} its dates, what the line grows by
 *   (units; on a logarithmic line years, rounded as reachYears) and the layoutOps options; null: no zone here
 */
export function startZoneDates(model, c, today) {
	const E = isChShape(c) ? earlierLine(model, c.parent ?? null, today) : null
	if (E === null) return null
	const { L, ch, W, first, ext } = E
	const n = ch.scale === 'log' ? reachYears(logReach(ch, W).back - logReach(L.ch, L.a.w).back) : ZONE_UNITS
	if (c.data.kind === 'chEvent') return { dates: { at: first }, n, ext }
	const len = checkDate(c.data.from) && checkDate(c.data.to) ? xOf(L.ch, c.data.to, L.a.w, today) - xOf(L.ch, c.data.from, L.a.w, today) : 0
	const to = dateAt(ch, xOf(ch, first, W, today) + Math.max(0, len), W, today)
	return { dates: { from: first, to: yearValue(to) < yearValue(first) ? first : to }, n, ext }
}

/**
 * @param {{unit: string, scale: string}} ch the line
 * @param {number} n units (a logarithmic line: years)
 * @return {string} "1 month", "2 years"
 */
export function lineUnits(ch, n) {
	const T = chronoTexts()
	if (ch.scale === 'log') return n === 1 ? T.dYear1 : T.dYears.replace('{n}', yearsText(n))
	if (ch.unit === 'year') return n === 1 ? T.dYear1 : T.dYears.replace('{n}', String(n))
	return unitCount(ch.unit, n)
}

/**
 * @param {object} ch the line
 * @param {number} n units the release adds (lineUnits)
 * @return {string} the badge "Release: line +1 month"
 */
export function releaseText(ch, n) {
	return chronoTexts().releaseLine.replace('{count}', lineUnits(ch, n))
}

/** @return {string} the zone's label "Extend line" */
export function zoneLabel() {
	return chronoTexts().extendLine
}

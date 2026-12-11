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
 * A logarithmic line has none of this (its right end is its reference).
 */
import { chLabel, checkDate, chronoTexts, contentEnd, dateAt, evenUnitsAt, isChShape, lastDate, lineEnd, unitDate, unitW, xOf, yearValue } from './chrono.js'
import { CH_W_MAX, chronoLine, clampDates, eventPointDx, isChrono, lastOn } from './chronoFrame.js'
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

export { clampDates }

/**
 * @param {string} last the last date (lineEndOf)
 * @return {string} the badge "End of line · 31 Dec 1989"
 */
export function edgeText(last) {
	return chronoTexts().edgeEnd.replace('{date}', chLabel(last))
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
 * @param {object} model SceneModel
 * @param {string} id a chronology
 * @return {boolean} the zone may show: an even or "lens" chronology that is not locked and stays within CH_W_MAX
 */
export function zonePossible(model, id) {
	const it = model?.has?.(id) ? model.get(id) : null
	if (!isChrono(it) || isLocked(it) || it.data.ch.scale === 'log') return false
	const a = model.abs(id)
	return !!a && !a.r && a.w + unitW(chronoLine(model, id)) * ZONE_UNITS <= CH_W_MAX
}

/**
 * @param {{x: number, y: number, w: number, h: number}} a the chronology's box (world)
 * @param {number} scale camera scale
 * @return {{x: number, y: number, w: number, h: number}} the zone "Extend line" (world): 12 screen px right of the
 *   frame, 64 wide, as high as the frame (at least ZONE_MIN_PX)
 */
export function zoneRect(a, scale) {
	const s = Number.isFinite(scale) && scale > 0 ? scale : 1
	return { x: a.x + a.w + ZONE_GAP_PX / s, y: a.y, w: ZONE_END_W_PX / s, h: Math.max(a.h, ZONE_MIN_PX / s) }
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
 * @param {{unit: string}} ch the line
 * @param {number} n units
 * @return {string} "1 month", "2 years"
 */
export function lineUnits(ch, n) {
	const T = chronoTexts()
	if (ch.unit === 'year') return n === 1 ? T.dYear1 : T.dYears.replace('{n}', String(n))
	return unitCount(ch.unit, n)
}

/**
 * @param {object} ch the line
 * @param {number} n units the release adds
 * @return {string} the badge "Release: line +1 month"
 */
export function releaseText(ch, n) {
	return chronoTexts().releaseLine.replace('{count}', lineUnits(ch, n))
}

/** @return {string} the zone's label "Extend line" */
export function zoneLabel() {
	return chronoTexts().extendLine
}

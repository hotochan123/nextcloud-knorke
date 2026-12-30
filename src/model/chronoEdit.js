/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Factory job 530, design round 6 step 4, A4/A5) Using a chronology, pure:
 * - the line as a create zone (F11): a world point within ZONE_PX screen px
 *   of the line, between its ends, off the points of its events (lineSpot);
 *   the date there snapped for making (chrono.js snapAt)
 * - the spot of the keys E and R (keyDate), the children by date (Tab)
 * - the ends "earlier" and "later" (endPills, extendPlan): whole units of an
 *   even line (job 566: stepUnits of them a step), steps of a logarithmic one (decW, only "earlier";
 *   its right end is the reference); shorter only up to the first and last
 *   child and never below CH_UNITS_MIN units
 * - the next colour of a new category, the symbols and the source of an event
 */
import { CH_CAT_COLORS, CH_CATS_MAX, CH_UNITS_MIN, CH_UNIT_W, unitW, checkDate, contentEnd, dateAt, decW, evenUnitsAt, isChShape, lineEnd, padOf, shiftStart, snapAt, stepDate, unitsSpanned, xOf, yearDate, yearValue } from './chrono.js'
import { chronoAt, chronoLine, isChrono, lineYOf, periodPlaces, storedLast } from './chronoFrame.js'
import { isTimeline } from './lanes.js'
import { isTlShape } from './timeline.js'
import { boldLineWidth } from './text.js'

/** The create zone: screen px above and below the line. */
export const ZONE_PX = 12
/** (job 533) the zone for the pen: half a target of 44 screen px */
export const PEN_ZONE_PX = 22
/** Around an event's point the zone stays free (world units, at least POINT_FREE_PX screen px). */
export const POINT_FREE = 12
export const POINT_FREE_PX = 8
/** The symbols of an event's card (data.icon; missing: the circle). */
export const CH_ICONS = Object.freeze(['circle', 'star', 'flag', 'warning', 'info', 'lightbulb', 'heart', 'users', 'house', 'map-pin', 'calendar-blank', 'check-circle'])
/** The symbol kind (model/shapes.js) that draws each icon on a card. */
export const ICON_KINDS = Object.freeze({
	star: 'iconStar', flag: 'iconFlag', warning: 'iconWarning', info: 'iconInfo', lightbulb: 'iconIdea', heart: 'iconHeart',
	users: 'iconPeople', house: 'iconHome', 'map-pin': 'iconPlace', 'calendar-blank': 'iconCalendar', 'check-circle': 'iconDone',
})
/** The longest source of an event (data.src). */
export const CH_SRC_MAX = 300
/** The ends' pills: screen px. */
export const END_H_PX = 28
export const END_GAP_PX = 8
export const END_FONT_PX = 13
export const END_PAD_PX = 12

/**
 * @param {object} model SceneModel
 * @param {string} id a chronology
 * @return {{a: object, ch: object, pad: number, lineY: number, end: number}|null} its box (world), data.ch (job 549: with
 *   its magnifiers, chronoFrame.js chronoLine), margin, line (world y) and (job 550) x of the line's end (from the frame)
 */
export function lineOf(model, id) {
	const it = model?.has?.(id) ? model.get(id) : null
	if (!isChrono(it)) return null
	const a = model.abs(id)
	if (!a || a.r) return null
	const ch = chronoLine(model, id)
	return { a, ch, pad: padOf(it.data.ch), lineY: a.y + lineYOf(it.data, a.h), end: lineEnd(ch, a.w) }
}

/**
 * @param {object} model SceneModel
 * @param {string} id a chronology
 * @return {Array<object>} its events and periods (direct children with valid dates)
 */
function kidsOf(model, id) {
	const out = []
	for (const cid of model.childrenOf(id) ?? []) {
		const c = model.get(cid)
		if (!isChShape(c) || c.parent !== id) continue
		if (c.data.kind === 'chEvent' ? checkDate(c.data.at) : checkDate(c.data.from) && checkDate(c.data.to)) out.push(c)
	}
	return out
}

/**
 * @param {object} model SceneModel
 * @param {string} id a chronology
 * @return {string[]} its events and periods by their (first) date, then id (Tab)
 */
export function kidsByDate(model, id) {
	return kidsOf(model, id)
		.map((c) => ({ id: c.id, y: yearValue(c.data.kind === 'chEvent' ? c.data.at : c.data.from) }))
		.sort((p, q) => p.y - q.y || (p.id < q.id ? -1 : p.id > q.id ? 1 : 0))
		.map((k) => k.id)
}

/**
 * @param {object} model SceneModel
 * @param {string} id a chronology
 * @param {string} from the dates of a period that is being drawn, in order
 * @param {string} to its end
 * @return {number} (job 626) the level its bracket gets
 */
export function newLevel(model, id, from, to) {
	return periodPlaces([...kidsOf(model, id).filter((c) => c.data.to).map((c) => ({ id: c.id, ...c.data })), { id: '￿', from, to }]).places.get('￿')
}

/**
 * Where the line is a create zone.
 *
 * @param {object} model SceneModel (get, abs, childrenOf, topContainerAt)
 * @param {{x: number, y: number}} w world point
 * @param {number} scale camera scale
 * @param {string} today the local date of today
 * @param {{tall?: boolean, zone?: number}} [o] tall: any height inside the frame (a picture dragged over it); zone: the
 *   half height of the zone in screen px (job 533: PEN_ZONE_PX for a pen; default ZONE_PX)
 * @return {{id: string, x: number, lineY: number}|null} the chronology and the point on its line
 */
export function lineSpot(model, w, scale, today, o = {}) {
	if (!w || !Number.isFinite(w.x) || !Number.isFinite(w.y)) return null
	const id = chronoAt(model, w.x, w.y)
	const L = id !== null ? lineOf(model, id) : null
	if (L === null) return null
	const s = Number.isFinite(scale) && scale > 0 ? scale : 1
	// (job 533) a pen: o.zone (PEN_ZONE_PX)
	if (!o.tall && Math.abs(w.y - L.lineY) > (Number.isFinite(o.zone) ? o.zone : ZONE_PX) / s) return null
	const x = w.x - L.a.x
	if (x < L.pad - 0.5 || x > L.end + 0.5) return null
	if (o.tall) return { id, x: w.x, lineY: L.lineY }
	const free = Math.max(POINT_FREE, POINT_FREE_PX / s)
	for (const c of kidsOf(model, id)) {
		if (c.data.kind !== 'chEvent') continue
		const px = xOf(L.ch, c.data.at, L.a.w, today)
		if (Math.abs(Math.max(0, Math.min(L.a.w, px)) - x) <= free) return null
	}
	return { id, x: w.x, lineY: L.lineY }
}

/**
 * @param {object} model SceneModel
 * @param {string} id a chronology
 * @param {number} wx world x
 * @param {string} today the local date of today
 * @param {boolean} [alt] Alt held
 * @return {{date: string, x: number}|null} the snapped date at wx and its world x
 */
export function snapSpot(model, id, wx, today, alt = false) {
	const L = lineOf(model, id)
	if (L === null) return null
	const x = Math.max(L.pad, Math.min(L.end, wx - L.a.x))
	const date = snapAt(L.ch, x, L.a.w, today, alt)
	return { date, x: L.a.x + xOf(L.ch, date, L.a.w, today) }
}

/**
 * The date of the keys E and R: after the one selected event (its date plus
 * one unit; logarithmic its date), at the end of the one selected period;
 * else today when it lies on the line (an even year line: its year), else
 * the middle of the line.
 *
 * @param {object} model SceneModel
 * @param {string} id the chronology
 * @param {string|null} child its one selected event or period
 * @param {string} today the local date of today
 * @return {string|null} a chdate
 */
export function keyDate(model, id, child, today) {
	const L = lineOf(model, id)
	if (L === null) return null
	const c = typeof child === 'string' && model.has(child) ? model.get(child) : null
	if (isChShape(c) && c.parent === id) {
		if (c.data.kind === 'chPeriod' && checkDate(c.data.to)) return c.data.to
		if (c.data.kind === 'chEvent' && checkDate(c.data.at)) return L.ch.scale === 'log' ? c.data.at : (stepDate(L.ch, c.data.at, 1) ?? c.data.at)
	}
	const tx = xOf(L.ch, today, L.a.w, today)
	// an even year line: the year of today (rounding would give the next one from July)
	if (tx >= L.pad && tx <= L.end) return L.ch.scale !== 'log' && L.ch.unit === 'year' ? yearDate(Number(today.slice(0, 4))) : snapAt(L.ch, tx, L.a.w, today)
	return snapAt(L.ch, L.a.w / 2, L.a.w, today)
}

/**
 * (Job 582) The date of the event Alt+arrow and a click on "+" add beside an
 * event: one unit later or earlier (logarithmic: one step along the line).
 *
 * @param {object} model SceneModel
 * @param {string} id the chronology
 * @param {string} child its event
 * @param {number} dir 1 later, −1 earlier
 * @param {string} today the local date of today
 * @return {string|null} a chdate; null without one there (or for anything but an event of the chronology)
 */
export function besideDate(model, id, child, dir, today) {
	const L = lineOf(model, id)
	const c = model.has(child) ? model.get(child) : null
	if (L === null || !isChShape(c) || c.parent !== id || c.data.kind !== 'chEvent' || !checkDate(c.data.at)) return null
	if (L.ch.scale !== 'log') return stepDate(L.ch, c.data.at, dir)
	const d = dateAt(L.ch, xOf(L.ch, c.data.at, L.a.w, today) + dir * decW(L.ch), L.a.w, today)
	return checkDate(d) && (yearValue(d) - yearValue(c.data.at)) * dir > 0 ? d : null
}

/**
 * @param {{scale: string, unit: string, start: string}} ch data.ch
 * @param {string} from a chdate
 * @param {number} W the line's width
 * @param {string} today the local date of today
 * @return {string} the end of a period of one unit (logarithmic: one step) from there
 */
export function oneUnitAfter(ch, from, W, today) {
	if (ch.scale === 'log') {
		const to = dateAt(ch, xOf(ch, from, W, today) + decW(ch), W, today)
		return yearValue(to) < yearValue(from) ? from : to
	}
	return stepDate(ch, from, 1) ?? from
}

/**
 * @param {Array<{color: string}>} cats data.ch.cats
 * @return {string|null} the first colour of CH_CAT_COLORS no category takes; null when all are taken or the list is full
 */
export function nextCatColor(cats) {
	const list = Array.isArray(cats) ? cats : []
	if (list.length >= CH_CATS_MAX) return null
	const used = new Set(list.map((c) => c.color))
	return CH_CAT_COLORS.find((c) => !used.has(c)) ?? CH_CAT_COLORS[list.length % CH_CAT_COLORS.length]
}

/**
 * @param {Array<{id: string}>} cats data.ch.cats
 * @return {string} a free id ("c1", "c2" …)
 */
export function nextCatId(cats) {
	const used = new Set((Array.isArray(cats) ? cats : []).map((c) => c.id))
	let i = 1
	while (used.has('c' + i)) i++
	return 'c' + i
}

/**
 * @param {unknown} s a source (data.src)
 * @return {string|null} the link it is (http or https, nothing else), else null
 */
export function sourceLink(s) {
	if (typeof s !== 'string') return null
	const v = s.trim()
	if (!/^https?:\/\/\S+$/i.test(v)) return null
	try {
		const u = new URL(v)
		return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null
	} catch (e) {
		return null
	}
}

/**
 * The ends of a chronology: the room for "earlier" and "later".
 *
 * @param {object} model SceneModel
 * @param {string} id the chronology
 * @param {string} today the local date of today
 * @return {{unit: number, left: {min: number}, right: ({min: number}|null)}|null} unit: world units of one step; min: the
 *   least step count (negative: how far an end may come in); right null on a logarithmic line; (job 566) per: units
 *   of an even line in one step
 * @param {number} [per] (job 566) units in one step; absent: stepUnits of the line
 */
export function endRoom(model, id, today, per = undefined) {
	const L = lineOf(model, id)
	if (L === null) return null
	const log = L.ch.scale === 'log'
	const P = log ? 1 : (Number.isInteger(per) && per >= 1 ? per : stepUnits(L.ch))
	const unit = log ? decW(L.ch) : unitW(L.ch) * P
	let lo = Infinity
	let hi = -Infinity
	for (const c of kidsOf(model, id)) {
		const xs = c.data.kind === 'chEvent' ? [xOf(L.ch, c.data.at, L.a.w, today)] : [xOf(L.ch, c.data.from, L.a.w, today), xOf(L.ch, c.data.to, L.a.w, today)]
		for (const x of xs) {
			if (!Number.isFinite(x)) continue
			lo = Math.min(lo, x)
			hi = Math.max(hi, x)
		}
	}
	// (job 550, design round 6b step 8) "later" comes in no further than the end by its content
	const E = log ? null : contentEnd(L.ch, storedLast(model, id))
	if (E !== null) hi = Math.max(hi, xOf(L.ch, E.at, L.a.w, today))
	// (job 549) steps are units of the line without its magnifiers: a stretched span counts once
	const units = log ? (L.a.w - 2 * L.pad) / unit : unitsSpanned(L.ch, L.a.w)
	const at = (x) => (log ? (x - L.pad) / unit : evenUnitsAt(L.ch, x))
	// (job 566) in steps of P units
	const steps = (u) => Math.floor(u / P + 1e-9)
	const spare = steps(Math.max(0, Math.floor(units - CH_UNITS_MIN + 1e-9)))
	const inL = Number.isFinite(lo) ? steps(Math.max(0, Math.floor(at(lo) + 1e-9))) : spare
	const inR = Number.isFinite(hi) ? steps(Math.max(0, Math.floor(units - at(hi) + 1e-9))) : spare
	return { unit, per: P, left: { min: -Math.min(spare, inL) }, right: log ? null : { min: -Math.min(spare, inR) } }
}

/**
 * (Job 566) The units of an even line in one step of its ends "earlier" and "later": as many as come to about
 * CH_UNIT_W (one unit of 80 as before; on a day line of 80 years a step of a few hundred days, not a hair).
 *
 * @param {object} ch the line
 * @return {number} whole units, at least 1
 */
export function stepUnits(ch) {
	return Math.max(1, Math.round(CH_UNIT_W / unitW(ch)))
}

/**
 * The change of the ends: k steps more (k < 0: fewer) on one side, clamped to endRoom.
 *
 * @param {object} model SceneModel
 * @param {string} id the chronology
 * @param {'left'|'right'} side which end
 * @param {number} k steps (whole)
 * @param {string} today the local date of today
 * @param {number} [per] (job 566) units in one step (setChronoTo: 1); absent: stepUnits of the line
 * @return {{ch: (object|null), extend: {left: number, right: number}, k: number}|null} the layoutOps options; null: no change
 */
export function extendPlan(model, id, side, k, today, per = undefined) {
	const L = lineOf(model, id)
	const room = L !== null ? endRoom(model, id, today, per) : null
	if (room === null || !Number.isInteger(k)) return null
	const end = side === 'left' ? room.left : room.right
	if (end === null) return null
	const kk = Math.max(end.min, k)
	if (kk === 0) return null
	if (side === 'right') return { ch: null, extend: { left: 0, right: kk * room.unit }, k: kk }
	if (L.ch.scale === 'log') return { ch: null, extend: { left: kk * room.unit, right: 0 }, k: kk }
	const start = shiftStart(L.ch, kk * room.per)
	if (start === null) return null
	return { ch: { ...L.ch, start }, extend: { left: kk * room.unit, right: 0 }, k: kk }
}

/**
 * @param {object} model SceneModel
 * @param {string} id the chronology
 * @param {'left'|'right'} side which end
 * @param {number} k steps more
 * @param {string} today the local date of today
 * @return {string|null} the date the end would have (its badge)
 */
export function endDate(model, id, side, k, today) {
	const L = lineOf(model, id)
	if (L === null) return null
	const p = extendPlan(model, id, side, k, today)
	const ex = p?.extend ?? { left: 0, right: 0 }
	const ch = p?.ch ?? L.ch
	const W = L.a.w + ex.left + ex.right
	return dateAt(ch, side === 'left' ? padOf(ch) : lineEnd(ch, W), W, today)
}

/**
 * The pills of the ends of one chronology (world boxes, screen size).
 *
 * @param {object} model SceneModel
 * @param {string} id the chronology
 * @param {number} scale camera scale
 * @param {{earlier: string, later: string, shorten?: string}} texts their labels
 * @param {{left: boolean, right: boolean}} [fit] (job 631) the ends with the button "shorten" outside of their pill
 * @return {{left: object, right: (object|null), fitLeft?: object, fitRight?: object}|null} each {x, y, w, h, label, px}
 */
export function endPills(model, id, scale, texts, fit = { left: false, right: false }) {
	const L = lineOf(model, id)
	if (L === null) return null
	const s = Number.isFinite(scale) && scale > 0 ? scale : 1
	const px = 1 / s
	const pill = (label, x0, right) => {
		const w = (boldLineWidth(label, END_FONT_PX) + 2 * END_PAD_PX) * px
		return { x: right ? x0 + END_GAP_PX * px : x0 - END_GAP_PX * px - w, y: L.lineY - END_H_PX / 2 * px, w, h: END_H_PX * px, label, px }
	}
	const left = pill('‹ ' + texts.earlier, L.a.x, false)
	// (job 550) behind the end of the line, not at the frame's edge: the room of the cards (data.ch.fw) lies between
	const right = L.ch.scale === 'log' ? null : pill(texts.later + ' ›', L.a.x + L.end + L.pad, true)
	return {
		left,
		right,
		...(fit.left ? { fitLeft: pill(texts.shorten, left.x, false) } : {}),
		...(fit.right && right ? { fitRight: pill(texts.shorten, right.x + right.w, true) } : {}),
	}
}

/** (Job 534, F8) The width under which a chronology is always shown vertical and a tap opens it so. */
export const NARROW_PX = 600

/**
 * (Job 534, F8) A short tap on the board below NARROW_PX opens the vertical
 * view of the chronology under it: a finger always, any pointer when the
 * board cannot be edited here.
 *
 * @param {{width: number, type: string, editable: boolean}} t the window's width, the pointer type, the board editable
 * @return {boolean}
 */
export function narrowTapOpens(t) {
	return Number.isFinite(t?.width) && t.width < NARROW_PX && (t.type === 'touch' || t.editable !== true)
}

/**
 * @param {object} model SceneModel
 * @param {string|null} id an item hit (or null)
 * @param {{x: number, y: number}|null} w the world point of the tap
 * @return {string|null} (job 534; job 588: a project plan too) the project plan or chronology it belongs to:
 *   itself, the one of a bar, milestone, event or period, else the one whose box holds the point (the
 *   topmost container there)
 */
export function timeOfTap(model, id, w) {
	const it = typeof id === 'string' && model?.has?.(id) ? model.get(id) : null
	if (isTimeline(it) || isChrono(it)) return id
	const p = typeof it?.parent === 'string' ? model.get(it.parent) : null
	if ((isTlShape(it) && isTimeline(p)) || (isChShape(it) && isChrono(p))) return it.parent
	if (!w) return null
	const c = model.topContainerAt(w.x, w.y)
	return c !== null && isTimeline(model.get(c)) ? c : chronoAt(model, w.x, w.y)
}

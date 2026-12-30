/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Chronology on the board (factory job 509): the parts of model/chrono.js
 * that need the frame and its children, pure.
 *
 * - isChrono / checkChronoFrame: a frame with a valid data.ch and neither
 *   lanes, columns, groups nor data.tl (the server's Chrono::checkFrame)
 * - layoutOps: the patches that put every event and period of a chronology
 *   where its dates say (x from the date, y from its side or stack level),
 *   grow the line (even: to the right, logarithmic: to the left, the right
 *   edge fixed) up to CH_W_MAX, with a new data.ch, changed dates, a dragged
 *   item's origin, or one item to add; a logarithmic line gets the future
 *   area its items after the reference need (data.ch.fw, job 513)
 * - chronoAt: the chronology whose box holds a world point
 * - snapDrag / snapEdges: the live position of one dragged event or period
 *   and of a period's moved end
 * - chronoCsv: one CSV line per event and period
 */
import { isLocked } from './locks.js'
import { plainText } from './richText.js'
import { csvField } from './table.js'
import {
	CH_EV_KINDS, CH_FW_MAX, CH_H, CH_IMGR_DEFAULT, CH_IMGR_MAX, CH_IMGR_MIN, CH_UNITS, CH_UNITS_MIN, CH_UNIT_W, DAY_MAX, DAY_MIN, checkCats, checkChrono, checkDate, contentEnd, dateAt, dayValue, decW, evenUnitsAt, isChShape,
	gapUnits, isoDay, lastDate, lastDayBefore, lineEnd, localToday, padOf, refX, scaleUnits, shiftStart, stackLevels, unitDate, unitW, unitsOf, unitsSpanned, xOf, yearDate, yearValue,
} from './chrono.js'
import { joinImage } from './shapeImage.js'

/** The widest chronology (Lanes::MAX_W, the frame size). */
export const CH_W_MAX = 100000
/** A period's narrowest and widest bracket (the shape size). */
const BAND_W_MIN = 10
const BAND_W_MAX = 20000
/** Room left beyond the outermost event when the line grows. */
const GROW_PAD = 8

/**
 * (Job 528, design round 6 C1; job 545, round 6b step 5, from the line) a card above ends EV_ABOVE over it, one
 * below starts EV_BELOW under it, EV_BELOW_ROWS when there are brackets under the years; floors FLOOR_GAP apart,
 * cards EDGE inside the frame.
 */
export const EV_ABOVE = 64
export const EV_BELOW = 60
export const EV_BELOW_ROWS = 108
export const FLOOR_GAP = 12
export const EDGE = 12
/** (Job 528) A point event's box starts POINT_DX left of its point (its ring), its text right of the point. */
export const POINT_DX = 9
/**
 * (Job 528; job 626: every period) A period's bracket: its middle BRACKET_Y under the line, BRACKET_STEP per level,
 * its box BRACKET_H high.
 */
export const BRACKET_Y = 60
export const BRACKET_STEP = 22
export const BRACKET_H = 20
/** (Job 528; job 545: right under the line, the brackets below them) The middle of the labels of the years, half their height. */
export const YEAR_Y = 36
export const YEAR_HALF = 10
/** (Job 528; job 545: 56 with the legend) Room over the topmost card (with and without the legend) and under the lowest card or label. */
export const TOP_LEGEND = 56
export const TOP_PLAIN = 16
export const BOTTOM_PAD = 28
/** (Job 528) The highest chronology (Lanes::MAX_H). */
export const CH_H_MAX = 100000
/**
 * (Job 547, round 6b step 6) A dense spot: DENSE_MIN or more events in a row, each less than DENSE_GAP from the
 * next; a card there is a compact card COMPACT_W × COMPACT_H.
 */
export const DENSE_GAP = 36
export const DENSE_MIN = 4
export const COMPACT_W = 140
export const COMPACT_H = 64
/** (Job 528) The sizes of the kinds of an event: a point, a card, a picture card (its text part), a key event (without, with its text). */
export const POINT_W = 160
export const POINT_H = 38
export const CARD_W = 184
export const CARD_H = 78
export const IMAGE_W = 168
export const IMAGE_FOOT = 58
export const BIG_W = 248
export const BIG_H = 78
export const BIG_H_TEXT = 104

const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const absent = (v) => v === undefined || v === null
const q2 = (v) => Math.round(v * 100) / 100

/**
 * @param {object|null|undefined} data an event's data
 * @return {'point'|'card'|'image'|'big'} (job 528) its kind (absent or unknown: card)
 */
export function evKindOf(data) {
	return CH_EV_KINDS.includes(data?.evKind) ? data.evKind : 'card'
}

/**
 * @param {object|null|undefined} data an event's data
 * @return {{title: string, rest: string}} (job 528) its texts: a key event's title is the first line of its
 *   text and rest the others, any other kind's title its whole text in one line
 */
export function eventTexts(data) {
	const lines = plainText(typeof data?.text === 'string' ? data.text : '').split('\n').map((l) => l.trim()).filter((l) => l !== '')
	if (evKindOf(data) === 'big') return { title: lines[0] ?? '', rest: lines.slice(1).join(' ') }
	return { title: lines.join(' '), rest: '' }
}

/**
 * (Job 528) The size of an event's card by its kind: a point POINT_W ×
 * POINT_H, a card CARD_W × CARD_H, a picture card IMAGE_W wide with its
 * picture over the whole width (data.imgR, height per width in thousandths,
 * missing CH_IMGR_DEFAULT) above IMAGE_FOOT (without a valid picture a card),
 * a key event BIG_W wide, BIG_H (BIG_H_TEXT with a second line) high plus its
 * picture.
 *
 * @param {object|null|undefined} data the event's data
 * @return {{kind: string, w: number, h: number, pic: (string|null), ph: number}} kind: as drawn; pic: the picture, ph its height
 */
export function eventSize(data) {
	const kind = evKindOf(data)
	if (kind === 'point') return { kind, w: POINT_W, h: POINT_H, pic: null, ph: 0 }
	const pic = kind === 'image' || kind === 'big' ? joinImage(data?.img) : null
	const r = (Number.isInteger(data?.imgR) && data.imgR >= CH_IMGR_MIN && data.imgR <= CH_IMGR_MAX ? data.imgR : CH_IMGR_DEFAULT) / 1000
	if (kind === 'image') {
		if (pic === null) return { kind: 'card', w: CARD_W, h: CARD_H, pic: null, ph: 0 }
		const ph = Math.round(IMAGE_W * r)
		return { kind, w: IMAGE_W, h: ph + IMAGE_FOOT, pic, ph }
	}
	if (kind === 'big') {
		const ph = pic !== null ? Math.round(BIG_W * r) : 0
		return { kind, w: BIG_W, h: ph + (eventTexts(data).rest !== '' ? BIG_H_TEXT : BIG_H), pic, ph }
	}
	return { kind, w: CARD_W, h: CARD_H, pic: null, ph: 0 }
}

/**
 * (Job 632) The height of an event's picture on its card as drawn: the picture over the card's width (a card narrower
 * than its kind is wide shows it smaller), never more than the card.
 *
 * @param {{w: number, ph: number}} size its size (eventSize, cardSize)
 * @param {{w: number, h: number}} card its card as drawn (chronoView.js eventGeometry)
 * @return {number} the picture's height on the card (0: none)
 */
export function cardPictureH(size, card) {
	return size.ph > 0 && size.w > 0 ? Math.min(card.h, Math.round(size.ph * card.w / size.w)) : 0
}

/**
 * (Job 528) Where an event's point lies in its box: its box holds its card,
 * stem and point (layoutOps), so the middle of the box is not its date (a
 * point event, a card kept inside the frame at an end). A drag, its preview
 * and its date badge read the date at this x of the moved box.
 *
 * @param {object} ch its chronology's data.ch
 * @param {number} W the chronology's width
 * @param {{x: number, w: number, data: object}} c the event as stored (box relative to the chronology)
 * @param {string} today the local date of today
 * @return {number} x of its point from the box's left edge (a point outside the box: the box's middle)
 */
export function eventPointDx(ch, W, c, today) {
	const x = xOf(ch, c.data?.at, W, today)
	const px = Math.max(0, Math.min(W, Number.isFinite(x) ? x : 0))
	// (job 547) a card moved aside: its box starts or ends at its point, rounded to hundredths
	const d = px - c.x
	return d >= -0.01 && d <= c.w + 0.01 ? Math.max(0, Math.min(c.w, d)) : c.w / 2
}

/**
 * @param {object|null|undefined} ch data.ch
 * @return {Array<{id: string, name: string, color: string}>} (job 528) its categories (none when invalid)
 */
export function catsOf(ch) {
	return Array.isArray(ch?.cats) && checkCats(ch.cats) ? ch.cats : []
}

/**
 * @param {object|null|undefined} ch data.ch
 * @return {boolean} (job 528, F7) the legend shows: two categories or more
 */
export function legendShown(ch) {
	return catsOf(ch).length >= 2
}

/**
 * @param {object} data a frame's data
 * @return {boolean} (the server's verdict) data.ch is absent, or valid without lanes, columns, groups and data.tl
 */
export function checkChronoFrame(data) {
	if (!isMap(data)) return true
	// (job 564) data.chLine only on a chronology
	if (absent(data.ch)) return absent(data.chLine) && absent(data.chUnitW) && absent(data.chEnd)
	return checkChrono(data.ch) && absent(data.lanes) && absent(data.cols) && absent(data.tl) && absent(data.lgroups) && absent(data.cgroups)
		&& (absent(data.chLine) || checkChLine(data.chLine)) && (absent(data.chUnitW) || checkChUnitW(data.chUnitW))
		&& (absent(data.chEnd) || checkDate(data.chEnd))
}

/** (Job 566) The narrowest and widest unit of data.chUnitW. */
export const CH_UW_MIN = 0.0001
export const CH_UW_MAX = 100000

/**
 * (Job 566) data.chUnitW of a chronology: {u, w}, one unit u of its even or "lens" line is w wide (the server's
 * Chrono::checkUnitW).
 *
 * @param {unknown} v data.chUnitW
 * @return {boolean} of that form: exactly u and w, u a unit, w a finite number CH_UW_MIN … CH_UW_MAX
 */
export function checkChUnitW(v) {
	if (!isMap(v)) return false
	const keys = Object.keys(v)
	if (keys.length !== 2 || !keys.includes('u') || !keys.includes('w')) return false
	return CH_UNITS.includes(v.u) && typeof v.w === 'number' && Number.isFinite(v.w) && v.w >= CH_UW_MIN && v.w <= CH_UW_MAX
}

/**
 * (Job 566) The width of one unit of a chronology: data.chUnitW.w while it was set for the unit of data.ch (an older
 * client that changes the unit leaves data.chUnitW: then CH_UNIT_W), else undefined (CH_UNIT_W, the look before).
 *
 * @param {object|null|undefined} data the chronology's data
 * @return {number|undefined} world units per unit
 */
export function unitWOf(data) {
	const v = isMap(data) ? data.chUnitW : null
	return !absent(v) && checkChUnitW(v) && v.u === data.ch?.unit ? v.w : undefined
}

/**
 * (Job 566) The line of a chronology's data as every date↔x of it reads it: data.ch with its unit width (uw, never
 * stored there). The magnifiers of a "lens" line come from chronoLine.
 *
 * @param {object|null|undefined} data the chronology's data
 * @return {object|undefined} the line
 */
export function lineOfData(data) {
	const ch = isMap(data) ? data.ch : undefined
	if (!isMap(ch)) return ch
	const w = unitWOf(data)
	return w === undefined ? ch : { ...ch, uw: w }
}

/**
 * (Job 566) The unit width after a change of the unit: the line keeps its length. Its new end in whole units reaches
 * the date at its end now and at least the end by its content (contentEnd; at least CH_UNITS_MIN); a unit is the
 * length divided by them, six significant digits, CH_UW_MIN … CH_UW_MAX. On a "lens" line the magnifiers stretch
 * the line and their k follows the unit width (lensOf): the width shrinks until the stretched line fits the length
 * (round 1 of job 566; where even CH_UW_MIN does not fit, the line grows as before).
 *
 * @param {object} line the line now (chronoLine)
 * @param {object} next data.ch with the new unit (checked)
 * @param {number} W the frame's width
 * @param {string|null} last the last date of its events and periods (lastDate)
 * @param {string} [today] the local date of today
 * @param {Array<{id: string, at: string, data: object}>} [evs] the events (a "lens" line: its magnifiers)
 * @return {{u: string, w: number}|null} data.chUnitW; null on a logarithmic line or a line of no length
 */
export function unitWidthFor(line, next, W, last, today = localToday(), evs = []) {
	if (!line || !next || next.scale === 'log' || line.scale === 'log') return null
	const pad = padOf(line)
	const len = lineEnd(line, W) - pad
	if (!(len > 0)) return null
	const E = dateAt(line, lineEnd(line, W), W, today)
	const n = Math.max(CH_UNITS_MIN, contentEnd(next, last)?.n ?? 0, Math.ceil(unitsOf(next, E) - 1e-9))
	if (!(n > 0) || !Number.isFinite(n)) return null
	const fit = (v) => Math.max(CH_UW_MIN, Math.min(CH_UW_MAX, Number(v.toPrecision(6))))
	let w = fit(len / n)
	if (next.scale === 'lens') {
		// the stretched length of n units at the width v (the magnifiers lensOf finds at v)
		const end = unitDate(next, n)
		const long = (v) => {
			const l = { ...next, uw: v }
			l.lens = lensOf(l, evs).lens
			return xOf(l, end, W, today) - padOf(l)
		}
		for (let i = 0; i < 24 && w > CH_UW_MIN; i++) {
			const T = long(w)
			if (!(T > len + 0.5)) break
			w = fit(w * Math.min(0.999, len / T))
		}
	}
	return { u: next.unit, w }
}

/**
 * (Job 564) data.chLine of a chronology: {y, h}, its line y below the frame's top, laid for the frame's height h
 * (the server's Chrono::checkLine).
 *
 * @param {unknown} v data.chLine
 * @return {boolean} of that form: exactly y and h, whole numbers, 1 ≤ h ≤ CH_H_MAX, 1 ≤ y ≤ h − 1
 */
export function checkChLine(v) {
	if (!isMap(v)) return false
	const keys = Object.keys(v)
	if (keys.length !== 2 || !keys.includes('y') || !keys.includes('h')) return false
	const { y, h } = v
	return Number.isInteger(h) && Number.isInteger(y) && h >= 1 && h <= CH_H_MAX && y >= 1 && y <= h - 1
}

/**
 * (Job 564) Where the line of a chronology lies: data.chLine.y while it was laid for the frame's height h (an older
 * client that lays the chronology anew sets h and leaves data.chLine: then the middle), else the middle.
 *
 * @param {object|null|undefined} data the chronology's data
 * @param {number} h its height
 * @return {number} the line's y below the frame's top
 */
export function lineYOf(data, h) {
	const l = isMap(data) ? data.chLine : null
	return !absent(l) && checkChLine(l) && l.h === h ? l.y : h / 2
}

/**
 * @param {object|null|undefined} item WireItem
 * @return {boolean} a chronology
 */
export function isChrono(item) {
	return item?.t === 'frame' && isMap(item.data) && !absent(item.data.ch) && checkChronoFrame(item.data)
}

/**
 * @param {object} c a chronology's child (isChShape)
 * @param {Map<string, object>} dates changed dates by id
 * @return {{at?: string, from?: string, to?: string}} its dates (a change on top)
 */
function datesOf(c, dates) {
	const d = { ...(c.kind === 'chEvent' ? { at: c.at } : { from: c.from, to: c.to }), ...(dates.get(c.id) ?? {}) }
	if (c.kind === 'chPeriod' && checkDate(d.from) && checkDate(d.to) && yearValue(d.to) < yearValue(d.from)) {
		return { from: d.to, to: d.from }
	}
	return d
}

/**
 * @param {object} model SceneModel (get, childrenOf)
 * @param {string} id a chronology
 * @return {string|null} (job 550) the last date of its events and periods as stored
 */
export function storedLast(model, id) {
	const dates = []
	for (const cid of model.childrenOf(id) ?? []) {
		const c = model.get(cid)
		if (!c || c.parent !== id || !isChShape(c)) continue
		if (c.data.kind === 'chEvent') dates.push(c.data.at)
		else dates.push(c.data.from, c.data.to)
	}
	return lastDate(dates)
}

/**
 * (Job 570) The end a line "Fit to content" shortens to: its content end (contentEnd), or the first whole unit after
 * it that keeps the other children (a note, a picture) inside the line, never past the line's end now.
 *
 * @param {object} line the line (with its magnifiers)
 * @param {{n: number, at: string}} E its content end (contentEnd)
 * @param {number} W the frame's width the x are laid for
 * @param {number[]} rights the right edges of its other children (frame x)
 * @param {number} endX the x of the line's end now
 * @param {string} today the local date of today
 * @return {{n: number, at: string, x: number}} the end
 */
function fitTo(line, E, W, rights, endX, today) {
	let n = E.n
	const r = Math.min(endX, Math.max(-Infinity, ...rights))
	const xAt = (k) => xOf(line, unitDate(line, k), W, today)
	if (Number.isFinite(r) && xAt(n) < r - 0.5) {
		const u = unitsOf(line, dateAt(line, r, W, today))
		if (Number.isFinite(u)) n = Math.max(n, Math.ceil(u - 1e-9))
		for (let i = 0; i < 1000 && xAt(n) < r - 0.5; i++) n++
	}
	return { n, at: unitDate(line, n), x: xAt(n) }
}

/**
 * @param {object} model SceneModel
 * @param {string} id a chronology
 * @param {number} [shift] how far its left edge moves to the left
 * @return {number[]} (job 570) the right edges of its children that are no events or periods (frame x)
 */
function otherRights(model, id, shift = 0) {
	const out = []
	for (const cid of model.childrenOf(id) ?? []) {
		const c = model.get(cid)
		if (!c || c.parent !== id || isChShape(c)) continue
		if (Number.isFinite(c.x) && Number.isFinite(c.w)) out.push(c.x + shift + c.w)
	}
	return out
}

/**
 * (Job 570) "Fit to content" of a chronology: the end its even or "lens" line would get (fitTo), when that is
 * shorter than the line is now (a line lengthened by hand); null else, on a logarithmic line and without events or
 * periods.
 *
 * @param {object} model SceneModel (get, childrenOf)
 * @param {string} id a chronology
 * @param {string} [today] the local date of today
 * @return {{n: number, at: string, x: number}|null} the end (x: frame x)
 */
export function fitEnd(model, id, today = localToday()) {
	const it = model?.has?.(id) ? model.get(id) : null
	if (!isChrono(it) || it.data.ch.scale === 'log') return null
	const line = chronoLine(model, id)
	const E = contentEnd(line, storedLast(model, id))
	if (E === null) return null
	const endX = lineEnd(line, it.w)
	const f = fitTo(line, E, it.w, otherRights(model, id), endX, today)
	return f.x < endX - 0.5 ? f : null
}

/**
 * (Job 631) "shorten" at the left end of a chronology: the line starts with the whole unit that holds its first date
 * (logarithmic: with the whole power of ten), at least CH_UNITS_MIN units (steps) before its right end, which keeps
 * its date. Another child (a note, a picture) stays inside the line, and so does the first magnifier of a "lens"
 * line: one cut by the start would stretch days before it. An even line keeps as many units before the first date as
 * its first cards need: without room on the left they would need wider units, and the line would get longer instead
 * (not one whose cards do not fit anyway: at EVEN_W_MAX it gets no longer).
 *
 * @param {object} model SceneModel (get, childrenOf)
 * @param {string} id a chronology
 * @param {string} [today] the local date of today
 * @param {number|null} [n] the units the line will have up to its right end (fitEnd); null: as it is
 * @return {{ch: (object|null), extend: {left: number, right: number}}|null} the options of layoutOps; null: the left
 *   end does not reach past its content
 */
export function fitStart(model, id, today = localToday(), n = null) {
	const it = model?.has?.(id) ? model.get(id) : null
	if (!isChrono(it)) return null
	const line = chronoLine(model, id)
	const pad = padOf(line)
	let first = null
	let left = Infinity
	const evs = []
	for (const cid of model.childrenOf(id) ?? []) {
		const c = model.get(cid)
		if (!c || c.parent !== id) continue
		if (!isChShape(c)) {
			if (Number.isFinite(c.x) && Number.isFinite(c.w)) left = Math.min(left, Math.max(pad, c.x))
			continue
		}
		if (c.data.kind === 'chEvent' && checkDate(c.data.at)) evs.push({ id: cid, at: c.data.at, data: c.data, side: c.data.side })
		for (const d of c.data.kind === 'chEvent' ? [c.data.at] : [c.data.from, c.data.to]) {
			if (checkDate(d) && (first === null || yearValue(d) < yearValue(first))) first = d
		}
	}
	if (first === null) return null
	if (line.scale === 'log') {
		const dw = decW(line)
		const rx = refX(line, it.w)
		const steps = (x) => Math.ceil((rx - x) / dw - 1e-6)
		const over = rx - pad - dw * Math.max(CH_UNITS_MIN, steps(xOf(line, first, it.w, today)), Number.isFinite(left) ? steps(left) : 0)
		return over > 0.5 ? { ch: null, extend: { left: -over, right: 0 } } : null
	}
	const len = n ?? unitsSpanned(line, it.w)
	let k = Math.min(unitsOf(line, first), len - CH_UNITS_MIN, scaleUnits(line)[0]?.ua ?? Infinity)
	if (Number.isFinite(left)) k = Math.min(k, evenUnitsAt(line, left))
	// (1e-3: the frame's width is rounded to hundredths)
	k = Math.floor(k + 1e-3)
	if (line.scale === 'even' && k >= 1 && evenStemsFit(line, evs)) {
		// the units the layout gives the line then (layoutOps), up to those that make it as long as now
		const longer = (j) => {
			const l = { ...line, start: shiftStart(line, -j) }
			const max = 2 * pad + (len * unitW(line) + 0.5) / (len - j) * len
			return !evenStemsFit({ ...l, uw: evenUnitW(l, evs, len, max) }, evs)
		}
		if (longer(k)) {
			let lo = 0
			while (k - lo > 1) {
				const mid = Math.floor((lo + k) / 2)
				if (longer(mid)) k = mid
				else lo = mid
			}
			k = lo
		}
	}
	const start = k >= 1 ? shiftStart(line, -k) : null
	return start !== null ? { ch: { ...it.data.ch, start }, extend: { left: -k * unitW(line), right: 0 } } : null
}

/**
 * (Job 631) What shortens a chronology to its content: at one end, or ("Fit to content", an even or "lens" line) at
 * both, the right one first.
 *
 * @param {object} model SceneModel (get, childrenOf)
 * @param {string} id a chronology
 * @param {'left'|'right'|null} side which end; null: both
 * @param {string} [today] the local date of today
 * @return {object|null} the options of layoutOps; null: nothing to shorten there
 */
export function fitPlan(model, id, side, today = localToday()) {
	if (side === 'left') return fitStart(model, id, today)
	const end = fitEnd(model, id, today)
	const right = end !== null ? { fit: true } : null
	if (side === 'right') return right
	const it = model?.has?.(id) ? model.get(id) : null
	if (!isChrono(it) || it.data.ch.scale === 'log') return null
	const left = fitStart(model, id, today, end?.n ?? null)
	return left !== null || right !== null ? { ...left, ...right } : null
}

/**
 * (Job 643) Where the end set by hand (data.chEnd) lies on a line: at the start of the whole unit that holds it (at
 * least CH_UNITS_MIN units), so a line laid to it keeps whole units.
 *
 * @param {object} line the line (with its magnifiers)
 * @param {*} end data.chEnd
 * @param {number} W the frame's width the x are laid for
 * @param {string} today the local date of today
 * @return {number|null} its x (frame x); null: none, or a logarithmic line
 */
export function handEndX(line, end, W, today) {
	if (line?.scale === 'log' || !checkDate(end)) return null
	const u = unitsOf(line, end)
	if (!Number.isFinite(u)) return null
	return xOf(line, unitDate(line, Math.max(CH_UNITS_MIN, Math.ceil(u - 1e-9))), W, today)
}

/**
 * Where everything of a chronology goes.
 *
 * (Job 528, job 626) Periods: brackets below the line (periodPlaces). (Job 547, design
 * round 6b step 6) Events: each gets the size of its kind (cardSize: a card
 * in a dense spot is compact) and its card goes into the one row of its side
 * (data.side; key events and picture cards always above): above with its
 * bottom EV_ABOVE over the line, below with its top at belowStart, as near
 * to its point as its neighbours leave it (placeRows, FLOOR_GAP apart),
 * never left of EDGE; when a row reaches beyond the right end the frame grows
 * wider by whole units (logarithmic: its future area). The box of an event
 * holds its card, the stem and the point on the line. The frame is as high as
 * the rows, the legend, the labels under the line and its other children
 * need (at least CH_H), the same above and below the line, which stays where
 * it is in the world (the other children too); it grows and shrinks to that.
 * A new event (o.add with side 'auto') takes the top row where its card fits,
 * else the bottom one, else the row that moves less (pickSide).
 *
 * @param {object} model SceneModel (get, childrenOf)
 * @param {string} id the chronology (isChrono)
 * @param {object} [o] options
 * @param {object|null} [o.ch] its new data.ch (checked), null: as it is
 * @param {Map<string, object>} [o.dates] changed dates by child id ({at} or {from, to}; an event also {side})
 * @param {Map<string, {x: number, y: number, parent: (string|null)}>} [o.origin] the stored placement of a dragged child (its inverse)
 * @param {object|null} [o.add] one new child {kind, at | from, to, side, w, h, data?}: its box comes back as added ('auto' side: chosen)
 * @param {Set<string>} [o.drop] children that count as gone (job 513: deleted in the same step)
 * @param {string} [o.today] the local date of today
 * @param {{left: number, right: number}|null} [o.extend] (job 530) the ends "earlier" and "later": world units more
 *   (less) on the left and the right of the line; an even line's earlier start comes with o.ch
 * @return {{ops: object[], inverse: object[], added: ({x, y, w, h, side?}|null), w: number, h: number, shift: number}
 *   |{error: 'locked'|'long'}} 'locked': a locked child would have to move; (job 530) 'long': the line would have to
 *   grow beyond CH_W_MAX or before the first date. shift: how far the frame's left edge moved to the left
 * @param {Map<string, object>} [o.data] (job 530) data fields of a child changed in the same step (its kind, picture):
 *   its size follows them (undefined: the field goes)
 * @param {{u: string, w: number}|null} [o.unitW] (job 566) the new data.chUnitW (unitWidthFor); undefined: as it is
 * @param {boolean} [o.fit] (job 570) "Fit to content": an even or "lens" line ends by its content (fitTo) even when
 *   that end did not move
 * @param {'hand'|'clear'} [o.end] (job 643) 'hand': the step sets the line's right end by hand ("To", "later ›",
 *   "Extend line"): data.chEnd becomes the date of the whole unit there; 'clear' ("Fit to content", "shorten" at the
 *   right end): data.chEnd goes; absent: a line whose content end moves ends no earlier than data.chEnd (handEndX)
 * @param {boolean} [o.widen] (job 569) false: an even line is laid as before job 569, its cards fanned instead of the
 *   line widened (the test boards of chronologies laid before it)
 */
export function layoutOps(model, id, o = {}) {
	const r = layOnce(model, id, o)
	// (job 620) a locked child in the way of the squeezed gaps: the line is laid true to scale as before the job
	// (chronoLine reads it as laid without gaps), so a change that leaves the locked child alone still goes
	if (r.error !== 'locked' || o.gaps === false) return r
	const plain = layOnce(model, id, { ...o, gaps: false })
	return plain.error ? r : plain
}

/**
 * layoutOps, laid once. o.gaps false (job 620): without the squeezed gaps of a "lens" line.
 */
function layOnce(model, id, { ch = null, dates = new Map(), origin = new Map(), add = null, drop = new Set(), today = localToday(), extend = null, data = new Map(), unitW: uwSet = undefined, widen = true, fit = false, gaps: withGaps = true, end: endBy = undefined } = {}) {
	const it = model.get(id)
	const cur = it.data.ch
	// the line without its future area (job 513); the layout gives it the area it needs
	const next = { ...(ch ?? cur) }
	delete next.fw
	// (job 566) the unit width: the new one, else the stored one while it fits the unit
	const uw0 = isMap(it.data.chUnitW) && checkChUnitW(it.data.chUnitW) ? it.data.chUnitW : null
	const uwNext = uwSet === undefined ? uw0 : (uwSet !== null && checkChUnitW(uwSet) ? uwSet : null)
	delete next.uw
	if (uwNext !== null && uwNext.u === next.unit) next.uw = uwNext.w
	let UW = unitW(next)
	const pad = padOf(next)
	const W0 = it.w
	const H0 = it.h
	const extL = Number.isFinite(extend?.left) ? extend.left : 0
	const extR = Number.isFinite(extend?.right) ? extend.right : 0
	const fw0 = refX(cur, W0) < W0 - padOf(cur) ? cur.fw : 0
	const kids = []
	const others = []
	for (const cid of model.childrenOf(id) ?? []) {
		const c = model.get(cid)
		if (!c || c.parent !== id || drop.has(cid)) continue
		if (isChShape(c)) {
			const d = data.has(cid) ? Object.fromEntries(Object.entries({ ...c.data, ...data.get(cid) }).filter(([, v]) => v !== undefined)) : c.data
			kids.push({ id: cid, item: c, kind: c.data.kind, data: d, at: c.data.at, from: c.data.from, to: c.data.to, side: c.data.side, w: c.w, h: c.h })
		} else others.push(cid)
	}
	if (add) kids.push({ id: null, item: null, kind: add.kind, data: { ...(add.data ?? {}), kind: add.kind }, at: add.at, from: add.from, to: add.to, side: add.side, w: add.w, h: add.h })
	// a changed side of an event's card (dates: {side})
	const list = kids.map((k) => ({ ...k, side: (k.id !== null && dates.get(k.id)?.side) || k.side, d: datesOf(k, dates) }))
		.filter((k) => (k.kind === 'chEvent' ? checkDate(k.d.at) : checkDate(k.d.from) && checkDate(k.d.to)))
	// (job 549) the magnifiers of a "lens" line, from the dates after this change (never stored: storedCh)
	const lensed = lensOf(next, list.filter((k) => k.kind === 'chEvent').map((k) => ({ id: k.id ?? '￿', at: k.d.at, data: k.data })))
	if (next.scale === 'lens') next.lens = lensed.lens
	else delete next.lens
	// (job 620) its squeezed gaps, from the same dates (never stored either)
	delete next.gaps
	if (next.scale === 'lens' && withGaps) {
		const gaps = gapsOf(next, list.map((k) => (k.kind === 'chEvent' ? { at: k.d.at } : { from: k.d.from, to: k.d.to })))
		if (gaps.length > 0) next.gaps = gaps
	}
	// an event's point and the half of its card right of it (the future area holds the card, EDGE inside the frame)
	const spans = (W, line = next) => list.map((k) => k.kind === 'chEvent'
		? { p: xOf(line, k.d.at, W, today), half: eventSize(k.data).w / 2 + EDGE }
		: { l: xOf(line, k.d.from, W, today), r: xOf(line, k.d.to, W, today) })
	let W = W0 + extL + extR
	let shift = extL
	// (job 530) a changed or new child off the line: the line must reach it, else the change is refused ('long');
	// a stored child the line cannot reach stays at the edge as before
	const changed = list.filter((k) => k.id === null || dates.has(k.id))
	const off = (sp, lo, hi) => sp.some((x, i) => (list[i].id === null || dates.has(list[i].id)) && ((x.p ?? x.l) < lo - 0.5 || (x.p ?? x.r) > hi + 0.5))
	let widened = null
	let handTo = null
	if (next.scale === 'log') {
		// the past part P (the reference at its right end, the left margin in it), grown to the left
		const P0 = W0 + extL - pad - fw0
		const sp = spans(P0 + pad)
		const min = Math.min(pad, ...sp.map((s) => s.p ?? s.l))
		let P = P0
		// (job 627) 1e-6: a date at the left end is no date before it by the float
		if (min < pad - 1e-6) {
			P = Math.ceil(P0 - (min - pad) + GROW_PAD)
			if (P > CH_W_MAX - pad) {
				if (changed.length > 0 && off(sp, pad, Infinity)) return { error: 'long' }
				P = CH_W_MAX - pad
			}
			shift += P - P0
		}
		// the future area: up to the farthest event after the reference, a period's end
		const need = Math.max(0, ...sp.map((s) => (s.p !== undefined ? (s.p > P0 ? s.p + s.half : 0) : (s.r > P0 ? s.r : 0)))) - P0
		// whole units (data.ch.fw is an integer), also when a width drawn by hand cuts it at CH_W_MAX
		const fw = need > 0 ? Math.min(Math.floor(CH_W_MAX - P - pad), Math.ceil(need + GROW_PAD)) : 0
		if (fw >= 1) next.fw = fw
		W = P + (fw >= 1 ? fw : 0) + pad
	} else {
		// (job 550) W is the line with its margins here; the room right of its end (data.ch.fw) comes after the cards
		if (cur.scale !== 'log' && Number.isInteger(cur.fw) && cur.fw > 0) W -= cur.fw
		// (job 620) a step that changes the squeezed gaps keeps the date at the line's end: the line gets shorter
		// (longer) by what is squeezed more (less) than before
		// (job 627) also while the line starts earlier (extend.left), counted from the start before; then its magnifiers
		// count too: a child released left of the line may leave one
		if (cur.scale !== 'log' && next.unit === cur.unit && (next.start === cur.start || extL !== 0) && uwSet === undefined) {
			const line0 = chronoLine(model, id, origin)
			if (unitW(line0) === UW) {
				const n0 = unitsSpanned(line0, W0)
				const spots = extL !== 0 ? scaleUnits : gapUnits
				const d = UW * (squeezed(spots(next), n0 + extL / UW) - squeezed(spots(line0), n0))
				if (Number.isFinite(d) && Math.abs(d) > 0.005) W = q2(Math.max(2 * pad + UW, W + d))
			}
		}
		// (job 569, 617) an even line gets the unit width its cards need to lie near their points, wider or narrower
		// (by itself never below CH_UNIT_W and, job 579, never longer than EVEN_W_MAX): it keeps its units, its left
		// end stays, data.chUnitW holds the width
		if (next.scale === 'even' && widen) {
			const evIn = list.filter((k) => k.kind === 'chEvent').map((k) => ({ id: k.id ?? '￿', at: k.d.at, data: k.data, side: k.side }))
			const n0 = Math.max(0, (W - 2 * pad) / UW)
			const nC = contentEnd(next, lastDate(list.flatMap((k) => (k.kind === 'chEvent' ? [k.d.at] : [k.d.from, k.d.to]))))?.n ?? 0
			const n = Math.max(n0, nC)
			const first = Math.min(0, ...list.map((k) => unitsOf(next, k.kind === 'chEvent' ? k.d.at : k.d.from)).filter(Number.isFinite))
			// (job 579) widened only while the line stays within EVEN_W_MAX; cards that do not fit then fan
			const u = evenUnitW(next, evIn, n + (first < 0 ? Math.ceil(1 - first - 1e-9) : 0) + 1, EVEN_W_MAX)
			if (Math.abs(u - UW) > 1e-9) {
				W = q2(2 * pad + n * u)
				UW = u
				next.uw = u
				widened = { u: next.unit, w: u }
			}
		}
		// (job 530) a date before the line's start: it starts whole units earlier, a unit before that date
		const sp = spans(W)
		const min = Math.min(pad, ...sp.map((s) => s.p ?? s.l))
		const k = min < pad ? Math.ceil((pad + UW - min) / UW - 1e-9) : 0
		const start = k > 0 ? shiftStart(next, k) : next.start
		let W1 = W + k * UW
		let more = k * UW
		if (k > 0 && start !== null && next.scale === 'lens') {
			// (job 774) the new years may lie in a squeezed gap: the line gets longer by what they take on it, not by
			// their full length; its right end stays in the world. Another scale before: the old start stays instead
			const G = scaleUnits({ ...next, start })
			const width = (n) => 2 * pad + UW * (n + squeezed(G, n))
			const same = cur.scale !== 'log' && next.unit === cur.unit && uwSet === undefined && (next.start === cur.start || extL !== 0)
			const wide = W0 - (Number.isInteger(cur.fw) ? cur.fw : 0) + extL + extR
			W1 = q2(width((same ? unitsSpanned(chronoLine(model, id, origin), W0) + (extL + extR) / UW : Math.max(0, (W - 2 * pad) / UW)) + k))
			more = q2(same ? Math.max(0, W1 - wide) : width(k) - 2 * pad)
		}
		const max = start !== null ? Math.max(0, ...spans(W1, { ...next, start }).map((s) => s.p ?? s.r)) : 0
		const grown = max > W1 - pad ? pad + Math.ceil((max - pad + GROW_PAD) / UW) * UW + pad : W1
		// (job 630) a changed date before the line's start makes the line longer: its right end keeps its date (pasted
		// children come with the dates they have: chronoPaste.js)
		const keeps = k > 0 && list.some((c) => c.item !== null && dates.has(c.id) && ['at', 'from', 'to'].some((f) => c.d[f] !== c[f])) && extL === 0 && uwSet === undefined && cur.scale !== 'log' && next.unit === cur.unit && next.start === cur.start
		let kept = false
		if (start !== null && grown <= CH_W_MAX) {
			if (k > 0) {
				next.start = start
				if (ch === null) ch = next
				shift += more
			}
			W = Math.max(W1, grown)
			if (keeps) {
				// the units up to the end before this change and the k new ones, with the magnifiers and gaps of now
				const n = unitsSpanned(chronoLine(model, id, origin), W0) + k
				W = q2(2 * pad + UW * (n + squeezed(scaleUnits(next), n)))
				kept = true
			}
		} else {
			if (changed.length > 0 && off(sp, pad, W - pad)) return { error: 'long' }
			// (job 774) a line that cannot show all its dates with a magnifier does not become one
			if (next.scale === 'lens' && cur.scale !== 'lens') return { error: 'long' }
			// as before job 530: no start earlier, the right end up to CH_W_MAX
			const max0 = Math.max(0, ...sp.map((s) => s.p ?? s.r))
			if (max0 > W - pad) W = Math.max(W, Math.min(CH_W_MAX, pad + Math.ceil((max0 - pad + GROW_PAD) / UW) * UW + pad))
		}
		// (job 550, design round 6b step 8) the line ends by its content (contentEnd) when this change moves that end or
		// the line does not reach it; else it keeps its length (one made longer by hand stays so)
		const endAfter = contentEnd(next, lastDate(list.flatMap((k) => (k.kind === 'chEvent' ? [k.d.at] : [k.d.from, k.d.to]))))
		if (endAfter !== null) {
			// (job 627) a line that starts earlier (later) by its left end: the same start for both, else the least length
			// (CH_UNITS_MIN) alone would move the end
			const endBefore = contentEnd(extL !== 0 ? { ...cur, start: next.start } : cur, storedLast(model, id))
			let xE = xOf(next, endAfter.at, W, today)
			// (job 570) "Fit to content": the line shortens to its content, only as far as its other children allow
			if (fit) xE = Math.max(xE, fitTo(next, endAfter, W, otherRights(model, id, shift), W - pad, today).x)
			// (job 566) a new unit width keeps the line's length (unitWidthFor): it only grows to its content
			// (job 628) a line that starts earlier by its left end gets longer: its right end stays also when the child
			// released on the zone there held the last date, and then counts as set by hand; (job 630) so does one that
			// starts earlier for a changed date (kept)
			const moved = fit || (uwSet === undefined && extL === 0 && !kept && endAfter.at !== endBefore?.at)
			// (job 643) an end set by hand stays: the line follows its content only beyond it
			if (moved && !fit && endBy === undefined) {
				const xH = handEndX(next, it.data.chEnd, W, today)
				if (xH !== null && xH + pad <= CH_W_MAX) xE = Math.max(xE, xH)
			}
			if ((moved || W - pad < xE - 0.5) && xE + pad <= CH_W_MAX) W = q2(xE + pad)
		}
		// (job 643) the end this step set by hand: the whole unit at the line's end
		if (endBy === 'hand') handTo = unitDate(next, Math.round(unitsSpanned(next, W)))
	}
	if (W > CH_W_MAX) return { error: 'long' }
	const clamp = (v) => Math.max(0, Math.min(W, Number.isFinite(v) ? v : 0))
	// the periods: brackets in their levels (job 626)
	const pl = periodPlaces(periodSpans(list.filter((k) => k.kind === 'chPeriod').map((k, i) => ({ id: k.id ?? '￿' + i, from: k.d.from, to: k.d.to, xW: k.data?.xW })), next, W, today))
	const m = chronoMetrics(pl.levels)
	// (job 547, round 6b step 6) the events: one row of cards on each side, compact cards in dense spots
	const evs = list.filter((k) => k.kind === 'chEvent')
		.map((k) => ({ k, key: k.id ?? '￿', y: yearValue(k.d.at), px: clamp(xOf(next, k.d.at, W, today)) }))
		.sort((a, b) => a.y - b.y || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
	// (job 569) an even line wider than CH_UNIT_W per unit finds its dense spots as at CH_UNIT_W (denseScale)
	const dense = next.scale === 'lens' ? lensed.dense : denseIds(evs.map((e) => ({ id: e.key, x: e.px * denseScale(next) })))
	for (const e of evs) {
		e.size = cardSize(e.k.data, dense.has(e.key))
		// key events and picture cards always above
		if (alwaysAbove(e.size.kind)) e.k.side = 'above'
	}
	if (add && add.kind === 'chEvent' && add.side === 'auto') {
		const fresh = evs.find((e) => e.k.id === null)
		if (fresh && fresh.k.side === 'auto') fresh.k.side = pickSide(evs.filter((e) => e !== fresh), fresh)
	}
	let cards = placeRows(evs.map((e) => ({ e, side: e.k.side === 'below' ? 'below' : 'above', px: e.px, w: e.size.w, h: e.size.h, kind: e.size.kind })), m)
	// the frame grows wider (never higher) when a row reaches beyond its right edge; the points stay where they are
	const right = Math.max(0, ...cards.map((c) => c.x + c.w)) + EDGE
	if (next.scale === 'log' && right > W + 0.5) {
		const fw = Number.isInteger(next.fw) ? next.fw : 0
		const grow = Math.max(0, Math.min(Math.ceil(right - W), CH_FW_MAX - fw, Math.floor(CH_W_MAX - W)))
		if (grow > 0) next.fw = fw + grow
		W += grow
		if (right > W + 0.5) cards = placeRows(cards, m, W)
	} else if (next.scale !== 'log') {
		// (job 550) the cards (and the other children) beyond the line's end get room right of it in whole units: data.ch.fw
		let need = right - W
		for (const cid of others) {
			const c = model.get(cid)
			if (Number.isFinite(c?.x) && Number.isFinite(c?.w)) need = Math.max(need, c.x + shift + c.w - W)
		}
		// (job 566) in steps of CH_UNIT_W whatever the unit width (data.ch.fw is an integer; a new unit keeps the room)
		const room = need > 0.5 ? Math.max(0, Math.min(Math.ceil(need / CH_UNIT_W - 1e-9) * CH_UNIT_W, CH_FW_MAX, Math.floor(CH_W_MAX - W))) : 0
		if (room >= 1) next.fw = room
		W += room
		if (right > W + 0.5) cards = placeRows(cards, m, W)
	}
	// (job 626) a locked card below stays as it lies, the brackets' room below it or not (settledBrackets shows it under them)
	for (const c of cards) {
		const k = c.side === 'below' && isLocked(c.e.k.item) ? c.e.k.item : null
		if (k) c.y = Math.max(c.y, k.h - c.h)
	}
	// the height: one row on each side (with the legend's room above), below it the cards or the rows under the line;
	// (job 547) the frame shrinks to it too, but keeps its other children inside
	const row = Math.max(0, ...cards.filter((c) => c.side === 'above').map((c) => -c.y))
	const top = row + (legendShown(next) ? TOP_LEGEND : TOP_PLAIN)
	const bottom = Math.max(m.rowsEnd, ...cards.filter((c) => c.side === 'below').map((c) => c.y + c.h)) + BOTTOM_PAD
	// (job 564) the line may leave the middle: above it the room of the upper row, below it that of the lower one;
	// the other children count from the line where it lies now
	const L0 = lineYOf(it.data, H0)
	let restUp = 0
	let restDown = 0
	for (const cid of others) {
		const c = model.get(cid)
		if (!Number.isFinite(c?.y) || !Number.isFinite(c?.h)) continue
		restUp = Math.max(restUp, L0 - c.y)
		restDown = Math.max(restDown, c.y + c.h - L0)
	}
	const up = Math.ceil(Math.max(top, restUp))
	const down = Math.ceil(Math.max(bottom, restDown))
	// (job 626) a locked child would move with the line: it stays where it is while the upper row fits over it (without
	// its margin)
	const held = row + (legendShown(next) ? TOP_LEGEND : 0) <= L0 && Number.isInteger(L0) && [...kids.map((k) => k.item), ...others.map((cid) => model.get(cid))].some((c) => isLocked(c))
	const H = Math.min(CH_H_MAX, Math.max(CH_H, (held ? L0 : up) + down))
	// a frame of the least height keeps its line in the middle while both sides fit there
	const lineY = held ? L0 : Math.min(H - 1, Math.max(up, Math.min(H / 2, H - down)))
	// the line stays where it is in the world
	const dy = lineY - L0
	const chLine = lineY === H / 2 ? null : { y: lineY, h: H }
	const ops = []
	const inverse = []
	let added = null
	const boxes = []
	for (const c of cards) {
		const left = Math.min(c.x, c.px)
		const right = Math.max(c.x + c.w, c.px)
		const box = c.side === 'above'
			? { x: q2(left), y: q2(lineY + c.y), w: q2(right - left), h: q2(-c.y) }
			: { x: q2(left), y: q2(lineY), w: q2(right - left), h: q2(c.y + c.h) }
		boxes.push({ k: c.e.k, box, side: c.side })
	}
	let pi = 0
	for (const k of list) {
		if (k.kind !== 'chPeriod') continue
		const l = clamp(xOf(next, k.d.from, W, today))
		const r = clamp(xOf(next, k.d.to, W, today))
		const level = pl.places.get(k.id ?? '￿' + pi) ?? 0
		pi++
		const w = q2(Math.min(BAND_W_MAX, Math.max(BAND_W_MIN, r - l)))
		boxes.push({ k, box: { x: q2(l), y: q2(lineY + bracketTop(level)), w, h: BRACKET_H } })
	}
	for (const { k, box, side } of boxes) {
		if (k.id === null) {
			added = { ...box, ...(side ? { side } : {}) }
			continue
		}
		const c = k.item
		// (job 626) a locked child stays as it is stored and where it is in the world: settledBrackets shows it at the
		// line, a period at its level, a card below under the brackets; only its date, its width or its card's size move it
		if (isLocked(c) && !dates.has(k.id) && !origin.has(k.id) && c.parent === id && box.x === c.x && box.w === c.w
			&& (k.kind === 'chPeriod' || (side === c.data.side && (side === 'below' || box.h === c.h)))) continue
		// what is stored (SceneModel.stored): brackets shown elsewhere than stored are saved as shown
		const s = model.stored?.(k.id) ?? c
		const o = origin.get(k.id)
		const changed = dates.get(k.id) ?? {}
		const p = {}
		const inv = {}
		const ox = o ? o.x : c.x
		const oy = o ? o.y : c.y
		const op = o ? o.parent : c.parent
		if (o || box.x !== c.x || box.y !== s.y || c.parent !== id) {
			Object.assign(p, { x: box.x, y: box.y, parent: id })
			Object.assign(inv, { x: ox, y: oy, parent: op ?? null })
		}
		if (box.w !== c.w) {
			p.w = box.w
			inv.w = c.w
		}
		if (box.h !== s.h) {
			p.h = box.h
			inv.h = c.h
		}
		if (k.kind === 'chEvent' && side !== c.data.side) {
			p['data.side'] = side
			inv['data.side'] = c.data.side ?? null
		}
		for (const f of ['at', 'from', 'to']) {
			if (k.d[f] !== undefined && k.d[f] !== c.data[f] && (f in changed || k.kind === 'chPeriod')) {
				p['data.' + f] = k.d[f]
				inv['data.' + f] = c.data[f] ?? null
			}
		}
		if (Object.keys(p).length === 0) continue
		if (isLocked(c)) return { error: 'locked' }
		ops.push({ o: 'patch', id: k.id, p })
		inverse.push({ o: 'patch', id: k.id, p: inv })
	}
	if (shift !== 0 || dy !== 0) {
		for (const cid of others) {
			const c = model.get(cid)
			if (isLocked(c)) return { error: 'locked' }
			if (!Number.isFinite(c.x) || !Number.isFinite(c.y)) continue
			ops.push({ o: 'patch', id: cid, p: { x: q2(c.x + shift), y: q2(c.y + dy), parent: id } })
			inverse.push({ o: 'patch', id: cid, p: { x: c.x, y: c.y, parent: id } })
		}
	}
	const fp = {}
	const fi = {}
	const raw = isLocked(it) ? it : model.stored?.(id) ?? it
	if (ch !== null || next.fw !== cur.fw) {
		fp['data.ch'] = storedCh(next)
		fi['data.ch'] = { ...cur }
	}
	if (W !== W0) {
		fp.w = W
		fi.w = W0
	}
	if (H !== raw.h) {
		fp.h = H
		fi.h = H0
	}
	const uwStored = isMap(it.data.chUnitW) ? it.data.chUnitW : null
	// (job 569) a line widened for its cards stores its new unit width
	const uwOut = widened ?? (uwSet !== undefined ? uwNext : undefined)
	if (uwOut !== undefined && JSON.stringify(uwOut) !== JSON.stringify(uwStored)) {
		fp['data.chUnitW'] = uwOut === null ? null : { ...uwOut }
		fi['data.chUnitW'] = uwStored === null ? null : { ...uwStored }
	}
	// (job 643) the end set by hand: set ('hand', an even or "lens" line) or gone ('clear')
	const hand0 = it.data.chEnd ?? null
	const handOut = endBy === 'hand' && handTo !== null ? handTo : endBy === 'clear' ? null : hand0
	if (handOut !== hand0) {
		fp['data.chEnd'] = handOut
		fi['data.chEnd'] = hand0
	}
	const line0 = isMap(it.data.chLine) ? it.data.chLine : null
	const lineRaw = isMap(raw.data.chLine) ? raw.data.chLine : null
	if (chLine?.y !== lineRaw?.y || chLine?.h !== lineRaw?.h) {
		fp['data.chLine'] = chLine
		fi['data.chLine'] = line0 === null ? null : { ...line0 }
	}
	if (shift !== 0 || dy !== 0) {
		Object.assign(fp, { x: q2(it.x - shift), y: q2(it.y - dy), parent: it.parent ?? null })
		Object.assign(fi, { x: it.x, y: it.y, parent: it.parent ?? null })
	}
	if (Object.keys(fp).length > 0) {
		ops.unshift({ o: 'patch', id, p: fp })
		inverse.unshift({ o: 'patch', id, p: fi })
	}
	return { ops, inverse, added, w: W, h: H, shift }
}

/**
 * (Job 547, round 6b step 6; the draft's pav()) Lays a row of cards in their order as near to where each wants to
 * be as they can be without overlapping (isotonic regression, "pool adjacent violators"), gap apart, then keeps
 * them in [lo, hi] (the row moves as a whole at an end).
 *
 * @param {Array<{want: number, w: number}>} row the cards in their order; each gets x
 * @param {number} gap the room between two cards
 * @param {number} [lo] the leftmost x
 * @param {number} [hi] the rightmost right edge
 * @return {Array<object>} the row
 */
export function pav(row, gap, lo = -Infinity, hi = Infinity) {
	const blocks = []
	const off = []
	let o = 0
	row.forEach((c, i) => {
		off.push(o)
		o += c.w + gap
		blocks.push({ s: c.want - off[i], n: 1, i0: i, i1: i })
		while (blocks.length > 1) {
			const p = blocks[blocks.length - 2]
			const q = blocks[blocks.length - 1]
			if (p.s / p.n <= q.s / q.n) break
			p.s += q.s
			p.n += q.n
			p.i1 = q.i1
			blocks.pop()
		}
	})
	// the start of the row may lie between lo and hi less its length (clamping the regression keeps it optimal)
	const max = row.length > 0 ? Math.max(lo, hi - (o - gap)) : Infinity
	for (const b of blocks) {
		const y = Math.max(lo, Math.min(max, b.s / b.n))
		for (let i = b.i0; i <= b.i1; i++) row[i].x = y + off[i]
	}
	return row
}

/**
 * @param {{px: number, w: number, kind: string}} c an event's card
 * @return {number} where its card wants to start: centred on its point (a point event's text right of it)
 */
function wantOf(c) {
	return c.kind === 'point' ? c.px - POINT_DX : c.px - c.w / 2
}

/**
 * (Job 547, round 6b step 6) Exactly one row of cards above and one below the line: on each side the cards in the
 * order of their points (the order given breaks ties: date, then id), each as near to its point as the others
 * leave it (pav, FLOOR_GAP apart), never left of EDGE (nor right of W − EDGE when W is given: the widest line).
 * Above every card ends EV_ABOVE over the line, below it starts at belowStart. Coordinates relative to the line.
 *
 * @param {Array<{side: string, px: number, w: number, h: number, kind: string}>} list the events
 * @param {{belowStart: number}} m chronoMetrics
 * @param {number} [W] the width that holds the rows (absent: they may reach beyond its right edge)
 * @return {Array<object>} each entry with x, y (its card's top left)
 */
export function placeRows(list, m, W = Infinity) {
	const out = list.map((c, i) => ({ ...c, i, want: wantOf(c) }))
	for (const side of ['above', 'below']) {
		const row = out.filter((c) => c.side === side).sort((p, q) => p.px - q.px || p.i - q.i)
		pav(row, FLOOR_GAP, EDGE, W - EDGE)
		for (const c of row) c.y = side === 'above' ? -EV_ABOVE - c.h : m.belowStart
	}
	return out.map(({ i, want, ...c }) => c)
}

/**
 * @param {Array<{side: string, px: number, w: number, h: number, kind: string}>} cards a row's cards
 * @return {number} how far its cards lie from where they want to be, all together
 */
function rowCost(cards) {
	return placeRows(cards, { belowStart: 0 }).reduce((n, c) => n + Math.abs(c.x - wantOf(c)), 0)
}

/**
 * (Job 547, round 6b step 6; the draft's fan()) The side of a new event: above when its card fits there where it
 * wants to be, FLOOR_GAP clear of every card above; else below when it fits there; else the side whose row moves
 * less with it (above when equal). The others keep their sides.
 *
 * @param {Array<object>} others the other events (with k.side, px, size)
 * @param {object} fresh the new one
 * @return {'above'|'below'}
 */
function pickSide(others, fresh) {
	const cards = placeRows(others.map((e) => ({ side: e.k.side === 'below' ? 'below' : 'above', px: e.px, w: e.size.w, h: e.size.h, kind: e.size.kind })), { belowStart: 0 })
	const me = { px: fresh.px, w: fresh.size.w, h: fresh.size.h, kind: fresh.size.kind }
	const x = Math.max(EDGE, wantOf(me))
	const free = (side) => cards.every((c) => c.side !== side || x + me.w + FLOOR_GAP <= c.x + 1e-6 || c.x + c.w + FLOOR_GAP <= x + 1e-6)
	if (free('above')) return 'above'
	if (free('below')) return 'below'
	const cost = (side) => rowCost([...cards.filter((c) => c.side === side), { ...me, side }]) - rowCost(cards.filter((c) => c.side === side))
	return cost('above') <= cost('below') ? 'above' : 'below'
}

/** (Job 569) No card of an even line lies further aside of where it wants to be (as in the magnifier). */
export const STEM_MAX = 110
/** (Job 569) An even line widens its unit in steps of this factor. */
export const STEM_STEP = 1.1
/**
 * (Job 579) An even line widens its units for its cards only while it stays this long: the whole line fits a screen
 * at the smallest zoom, a tablet held upright included (700 px at MIN_SCALE 0.05; "Show everything" leaves 48 px
 * on each side of 820). A longer one with wider units is taken back to it (layoutOps).
 */
export const EVEN_W_MAX = 14000
/** (Job 569) The points of an "infinitely" wide line: units times this. */
const FAR = 1e7

/**
 * (Job 569) Compact cards first: an even line with units wider than CH_UNIT_W finds its dense spots (denseIds) where
 * its points would lie at CH_UNIT_W per unit, so a line widened for its cards keeps them compact (else they grew to
 * full cards and the line again).
 *
 * @param {object} line the line (data.ch with uw)
 * @return {number} the factor for the x of its points (1: as they lie)
 */
export function denseScale(line) {
	return line?.scale === 'even' && unitW(line) > CH_UNIT_W ? CH_UNIT_W / unitW(line) : 1
}

/**
 * (Job 569) The cards of an even line as its layout lays them (layoutOps): points at its unit width (an event before
 * the start: the line starts whole units earlier, as the layout makes it), compact cards in dense spots, key events
 * and picture cards above, a new event ('auto') on the side pickSide gives it, one row on each side (placeRows);
 * and the same cards on a line FAR times as wide (only events on one date stay crowded there).
 *
 * @param {object} line the even line (data.ch with uw)
 * @param {Array<{id: string, at: string, data: object, side?: string}>} evs its events
 * @return {{near: Array<object>, far: Array<object>}} the placed cards (x, want) in the same order
 */
function evenCards(line, evs) {
	const u = unitW(line)
	const pad = padOf(line)
	const pts = evs.map((e) => ({ e, n: unitsOf(line, e.at) })).filter((p) => Number.isFinite(p.n))
		.sort((a, b) => yearValue(a.e.at) - yearValue(b.e.at) || (a.e.id < b.e.id ? -1 : a.e.id > b.e.id ? 1 : 0))
	const min = Math.min(0, ...pts.map((p) => p.n))
	const k = min < 0 ? Math.ceil(1 - min - 1e-9) : 0
	for (const p of pts) p.px = pad + u * (p.n + k)
	const dense = denseIds(pts.map((p) => ({ id: p.e.id, x: p.px * denseScale(line) })))
	const all = pts.map((p) => {
		const size = cardSize(p.e.data, dense.has(p.e.id))
		return { p, px: p.px, size, k: { side: alwaysAbove(size.kind) ? 'above' : p.e.side } }
	})
	for (const a of all) {
		if (a.k.side === 'auto') a.k.side = pickSide(all.filter((o) => o !== a && o.k.side !== 'auto'), a)
	}
	const row = (far) => placeRows(all.map((a) => ({ side: a.k.side === 'below' ? 'below' : 'above', px: far ? pad + FAR * (a.p.n + k) : a.px, w: a.size.w, h: a.size.h, kind: a.size.kind })), { belowStart: 0 })
		.map((c) => ({ ...c, want: wantOf(c) }))
	return { near: row(false), far: row(true) }
}

/**
 * (Job 569) The cards of an even line fit: each lies at most STEM_MAX aside of where it wants to be (centred on its
 * point), or no further than on an infinitely wide line (events on one date, a card at the left edge).
 *
 * @param {object} line the even line (data.ch with uw)
 * @param {Array<{id: string, at: string, data: object, side?: string}>} evs its events
 * @return {boolean}
 */
export function evenStemsFit(line, evs) {
	const { near, far } = evenCards(line, evs)
	return near.every((c, i) => Math.abs(c.x - c.want) <= Math.max(STEM_MAX, Math.abs(far[i].x - far[i].want)) + 0.01)
}

/**
 * (Job 569, 617) The unit width an even line needs for its cards (evenStemsFit): the first that fits of CH_UNIT_W ·
 * STEM_STEP^i (six significant digits), whatever its width now, so the line gets narrower again when a dense spot
 * goes. A line with units below CH_UNIT_W (a finer unit, job 566) starts at its own width, in the same steps up to
 * CH_UNIT_W, and is never made narrower. A width after the first that would make n units longer than max, or above
 * CH_UW_MAX, is never taken (then the widest one that is). Pure: every device gets the same.
 *
 * @param {object} line the even line (data.ch, uw: its unit width now)
 * @param {Array<{id: string, at: string, data: object, side?: string}>} evs its events
 * @param {number} n the units the line must hold
 * @param {number} [max] (job 579) the longest line (layoutOps: EVEN_W_MAX)
 * @return {number} the unit width
 */
export function evenUnitW(line, evs, n, max = CH_W_MAX) {
	const pad = padOf(line)
	const low = Math.min(unitW(line), CH_UNIT_W)
	let best = null
	// the steps below CH_UNIT_W (a finer unit), then those from CH_UNIT_W on: above it the width does not depend
	// on where the line came from
	for (let i = 0, j = 0; i < 400; j++) {
		let u = j === 0 ? low : Number((low * STEM_STEP ** j).toPrecision(6))
		if (u >= CH_UNIT_W) u = Number((CH_UNIT_W * STEM_STEP ** i++).toPrecision(6))
		if (best !== null && (u > CH_UW_MAX || 2 * pad + n * u > max)) break
		best = u
		if (evenStemsFit({ ...line, uw: u }, evs)) break
	}
	return best
}

/**
 * (Job 547, round 6b step 6) The dense spots of a chronology: DENSE_MIN or more points in a row (by x, both sides
 * of the line) whose neighbours lie less than DENSE_GAP apart.
 *
 * @param {Array<{id: string, x: number}>} points the events' points
 * @return {Set<string>} the ids of the events in a dense spot
 */
export function denseIds(points) {
	const out = new Set()
	for (const run of denseRuns(points)) for (const p of run) out.add(p.id)
	return out
}

/**
 * (Job 549) The dense spots themselves (denseIds): each a run of points in their order.
 *
 * @param {Array<{id: string, x: number}>} points the events' points
 * @return {Array<Array<object>>} the runs (the points as given)
 */
export function denseRuns(points) {
	const s = points.filter((p) => Number.isFinite(p.x)).sort((p, q) => p.x - q.x || (p.id < q.id ? -1 : p.id > q.id ? 1 : 0))
	const out = []
	for (let i = 0; i < s.length;) {
		let j = i
		while (j + 1 < s.length && s[j + 1].x - s[j].x < DENSE_GAP) j++
		if (j - i + 1 >= DENSE_MIN) out.push(s.slice(i, j + 1))
		i = j + 1
	}
	return out
}

/** (Job 549) The least and the most stretch of a magnifier. */
export const LENS_K_MIN = 2
export const LENS_K_MAX = 8

/**
 * @param {number} n a day number
 * @return {number} the Monday of its week
 */
function mondayOf(n) {
	return n - ((n % 7) + 7 + 3) % 7
}

/**
 * (Job 549, design round 6b step 7, D3) The magnifiers of a chronology of scale "lens", from its events: the dense
 * spots (denseRuns) found where the events lie on the line without magnifier; each spans whole years (a year line)
 * or whole weeks, Monday to Monday (any other unit), and is stretched k = ⌈ Σ (card width + FLOOR_GAP) / 2 / its
 * width ⌉ times, LENS_K_MIN … LENS_K_MAX (the cards as cardSize draws them in a dense spot); two that overlap become
 * one. A pure function of the dates and kinds: every device computes the same.
 *
 * @param {{scale: string, start: string, unit: string}} ch data.ch (checked)
 * @param {Array<{id: string, at: string, data: object}>} evs the events
 * @return {{lens: Array<{a: string, b: string, k: number}>, dense: Set<string>}} none for any other scale
 */
export function lensOf(ch, evs) {
	if (ch?.scale !== 'lens') return { lens: [], dense: new Set() }
	const even = { ...ch, scale: 'even' }
	delete even.lens
	const uw = unitW(ch)
	const pts = evs.filter((e) => checkDate(e.at)).map((e) => ({ id: e.id, x: uw * unitsOf(even, e.at), e }))
	const runs = denseRuns(pts)
	const dense = new Set()
	const spans = []
	for (const run of runs) {
		for (const p of run) dense.add(p.id)
		const first = run[0].e.at
		const last = run[run.length - 1].e.at
		let a
		let b
		if (ch.unit === 'year') {
			a = yearDate(Math.floor(yearValue(first)))
			b = yearDate(Math.floor(yearValue(last)) + 1)
		} else {
			const fa = Math.floor(dayValue(first))
			const fb = Math.floor(dayValue(last))
			if (fa < DAY_MIN || fb + 7 > DAY_MAX) continue
			a = isoDay(mondayOf(fa))
			b = isoDay(mondayOf(fb) + 7)
		}
		const ua = unitsOf(even, a)
		const ub = unitsOf(even, b)
		if (!(ub > ua)) continue
		spans.push({ a, b, ua, ub, cards: run.map((p) => cardSize(p.e.data, true).w) })
	}
	const merged = []
	for (const s of spans.sort((p, q) => p.ua - q.ua)) {
		const prev = merged[merged.length - 1]
		if (prev && s.ua < prev.ub) {
			if (s.ub > prev.ub) Object.assign(prev, { b: s.b, ub: s.ub })
			prev.cards.push(...s.cards)
		} else merged.push(s)
	}
	const lens = merged.map((s) => {
		const need = s.cards.reduce((t, w) => t + w + FLOOR_GAP, 0) / 2
		const k = Math.max(LENS_K_MIN, Math.min(LENS_K_MAX, Math.ceil(need / (uw * (s.ub - s.ua)) - 1e-9)))
		return { a: s.a, b: s.b, k }
	})
	return { lens, dense }
}

/**
 * (Job 549) The line of a chronology as every date↔x of it reads it: data.ch, with the magnifiers of a "lens" line
 * (lensOf of its stored events) as lens. (chronoEdit.js lineOf is the line of the scene.)
 *
 * @param {object} model SceneModel (get, childrenOf)
 * @param {string} id the chronology
 * @return {object} the line (data.ch itself for any other scale)
 */
export function chronoLine(model, id, origin = null) {
	const it = model.get(id)
	// (job 566) with its unit width
	const ch = lineOfData(it?.data)
	if (ch?.scale !== 'lens') return ch
	const evs = []
	const kids = []
	for (const cid of model.childrenOf(id) ?? []) {
		const c = model.get(cid)
		if (!c || c.parent !== id || !isChShape(c)) continue
		if (c.data?.kind === 'chEvent') evs.push({ id: cid, at: c.data.at, data: c.data })
		// the stored place: of a dragged child its origin, of one a local preview holds elsewhere what the model kept
		const sb = model.storedBox?.(cid) ?? null
		const x = origin?.get?.(cid)?.x ?? sb?.x ?? c.x
		const w = sb?.w ?? c.w
		kids.push(c.data?.kind === 'chEvent' ? { at: c.data.at, x, w } : { from: c.data.from, to: c.data.to, x, w })
	}
	const line = { ...ch, lens: lensOf(ch, evs).lens }
	// (job 620) its squeezed gaps, while its children lie as a layout with them placed them
	const gaps = gapsOf(line, kids)
	return gaps.length > 0 && laidWithGaps(line, gaps, it.w, kids) ? { ...line, gaps } : line
}

/** (Job 620) A stretch without events and periods wider than this (on the line without magnifiers and gaps) is squeezed. */
export const GAP_MIN = 640
/** (Job 620) This much of it stays true to scale beside each neighbour (whole units up). */
export const GAP_KEEP = 160
/** (Job 620) The width the rest of it is squeezed to. */
export const GAP_W = 96

/**
 * (Job 620) The squeezed gaps of a chronology of scale "lens", the counterpart of its magnifiers: between two pieces
 * of content that follow each other (an event's date, a period from its start to its end, a magnifier; overlapping
 * ones count as one) an empty stretch wider than GAP_MIN keeps GAP_KEEP beside each of the two (whole units up, the
 * borders on unit boundaries) and the rest [a, b) is squeezed to GAP_W. Never before the first or after the last
 * content. A pure function of the dates: every device computes the same.
 *
 * @param {{scale: string, start: string, unit: string, lens?: Array<object>}} ch the line with its magnifiers
 * @param {Array<{at?: string, from?: string, to?: string}>} kids its events and periods
 * @return {Array<{a: string, b: string, k: number, from: string, to: string}>} in order; from, to: the dates of the
 *   content before and after it. None for any other scale
 */
export function gapsOf(ch, kids) {
	if (ch?.scale !== 'lens' || !checkDate(ch.start)) return []
	const even = { ...ch, scale: 'even' }
	delete even.lens
	delete even.gaps
	const uw = unitW(ch)
	const spans = []
	const add = (a, b) => {
		if (!checkDate(a) || !checkDate(b)) return
		const ua = unitsOf(even, a)
		const ub = unitsOf(even, b)
		if (!Number.isFinite(ua) || !Number.isFinite(ub)) return
		spans.push(ua <= ub ? { ua, ub, a, b } : { ua: ub, ub: ua, a: b, b: a })
	}
	for (const k of kids) {
		if (k.at !== undefined) add(k.at, k.at)
		else add(k.from, k.to)
	}
	for (const l of ch.lens ?? []) add(l.a, l.b)
	spans.sort((p, q) => p.ua - q.ua || p.ub - q.ub)
	const out = []
	let last = null
	for (const s of spans) {
		if (last !== null && s.ua > last.ub) {
			const keep = GAP_KEEP / uw
			const ua = Math.ceil(last.ub + keep - 1e-9)
			const ub = Math.floor(s.ua - keep + 1e-9)
			if ((s.ua - last.ub) * uw > GAP_MIN + 1e-6 && (ub - ua) * uw > 2 * GAP_W) {
				const a = unitDate(even, ua)
				const b = unitDate(even, ub)
				const w = unitsOf(even, b) - unitsOf(even, a)
				if (w > 0) out.push({ a, b, k: GAP_W / (uw * w), from: last.b, to: s.a })
			}
		}
		if (last === null || s.ub > last.ub) last = s
	}
	return out
}

/**
 * (Job 620) Do the stored places of a chronology's children fit its squeezed gaps? The children lie where their last
 * layout put them: one laid before job 620 (or by an older client) lies without the gaps and keeps its look until its
 * next change. Each event and period dated after the first gap votes: a period by its stored x, an event by its
 * point lying in its box; the majority wins, a tie counts for the gaps.
 *
 * @param {object} line the line with its magnifiers, without gaps
 * @param {Array<object>} gaps gapsOf (not empty)
 * @param {number} W the frame's width
 * @param {Array<{at?: string, from?: string, x: number, w: number}>} kids its events and periods as stored
 * @return {boolean}
 */
export function laidWithGaps(line, gaps, W, kids) {
	const withG = { ...line, gaps }
	const first = unitsOf(line, gaps[0].b)
	const at = (l, d) => Math.max(0, Math.min(W, xOf(l, d, W, '')))
	let yes = 0
	let no = 0
	for (const k of kids) {
		const d = k.at !== undefined ? k.at : k.from
		if (!checkDate(d) || !(unitsOf(line, d) >= first - 1e-9) || !Number.isFinite(k.x)) continue
		const xg = at(withG, d)
		const xn = at(line, d)
		if (!(Math.abs(xg - xn) > 1)) continue
		if (k.at !== undefined) {
			const inG = xg >= k.x - 0.02 && xg <= k.x + k.w + 0.02
			const inN = xn >= k.x - 0.02 && xn <= k.x + k.w + 0.02
			if (inG !== inN) inG ? yes++ : no++
		} else Math.abs(k.x - xg) <= Math.abs(k.x - xn) ? yes++ : no++
	}
	return no <= yes
}

/**
 * @param {Array<{ua: number, ub: number, k: number}>} G gapUnits, (job 627) or scaleUnits
 * @param {number} n units of the even line from its start
 * @return {number} (job 620) how many units the gaps take from the first n (≤ 0); (job 627) magnifiers add some
 */
function squeezed(G, n) {
	let s = 0
	for (const g of G) s += (g.k - 1) * Math.max(0, Math.min(n, g.ub) - g.ua)
	return s
}

/**
 * @param {object} ch a line (chronoLine)
 * @return {object} (job 549) data.ch as stored: without the computed magnifiers
 */
export function storedCh(ch) {
	const out = { ...ch }
	delete out.lens
	delete out.gaps
	delete out.uw
	return out
}

/**
 * @param {string|null|undefined} kind an event's kind as drawn (eventSize)
 * @return {boolean} (job 547, round 6b step 6) its card always lies above the line: a key event, a picture card
 */
export function alwaysAbove(kind) {
	return kind === 'big' || kind === 'image'
}

/**
 * @param {object|null|undefined} data an event's data
 * @param {boolean} dense it lies in a dense spot (denseIds)
 * @return {{kind: string, w: number, h: number, pic: (string|null), ph: number, compact: boolean}} (job 547) its size
 *   as drawn: a card in a dense spot is a compact card COMPACT_W × COMPACT_H, any other as eventSize
 */
export function cardSize(data, dense) {
	const s = eventSize(data)
	// (job 635) an export with uncut texts: its own model gives a card the room its whole text needs (never stored)
	const x = Number.isFinite(data?.xH) && data.xH > 0 ? data.xH : 0
	return dense && s.kind === 'card' ? { ...s, w: COMPACT_W, h: COMPACT_H + x, compact: true } : { ...s, h: s.h + x, compact: false }
}

/**
 * (Job 635) The periods of a chronology for periodPlaces: in an export with uncut texts (a period with data.xW, the
 * width of its whole label, set only in the export's own model) each with x0, x1, its bracket and its label centred on
 * it, so two labels never share a level where they would meet; else as given.
 *
 * @param {Array<{id: string, from: string, to: string, xW?: number}>} periods
 * @param {object} line the line (chronoLine)
 * @param {number} W the chronology's width
 * @param {string} today the local date of today
 * @return {Array<object>} the periods, with x0 and x1 when one has xW
 */
export function periodSpans(periods, line, W, today) {
	if (!periods.some((p) => Number.isFinite(p.xW) && p.xW > 0)) return periods
	return periods.map((p) => {
		const a = xOf(line, p.from, W, today)
		const b = xOf(line, p.to, W, today)
		const lo = Math.min(a, b)
		const hi = Math.max(a, b)
		const half = (Number.isFinite(p.xW) && p.xW > 0 ? p.xW : 0) / 2 + SPAN_GAP
		const mid = (lo + hi) / 2
		return { ...p, x0: Math.min(lo, mid - half), x1: Math.max(hi, mid + half) }
	})
}

/** (Job 635) The least gap between two labels of periods on one level (export with uncut texts). */
const SPAN_GAP = 6

/**
 * (Job 528, F14; job 626: every period) The levels of the brackets (stackLevels). A stored data.display ('line',
 * 'bracket') is valid and means nothing any more.
 *
 * @param {Array<{id: string, from: string, to: string}>} periods (chdates checked)
 * @return {{places: Map<string, number>, levels: number}} each period's level from 0; levels: their number
 */
export function periodPlaces(periods) {
	// (job 635) by their spans when periodSpans gave them (an export with uncut texts)
	if (periods.length > 0 && periods.every((p) => Number.isFinite(p.x0) && Number.isFinite(p.x1))) {
		const list = [...periods].sort((p, q) => p.x0 - q.x0 || (p.id < q.id ? -1 : p.id > q.id ? 1 : 0))
		const ends = []
		const places = new Map()
		for (const p of list) {
			let k = ends.findIndex((e) => e <= p.x0)
			if (k < 0) {
				k = ends.length
				ends.push(p.x1)
			} else ends[k] = p.x1
			places.set(p.id, k)
		}
		return { places, levels: ends.length }
	}
	const places = stackLevels(periods.map((p) => (yearValue(p.to) < yearValue(p.from) ? { ...p, from: p.to, to: p.from } : p)))
	return { places, levels: Math.max(-1, ...places.values()) + 1 }
}

/**
 * @param {number} level a bracket's level
 * @return {number} the top of its box below the line
 */
export function bracketTop(level) {
	return BRACKET_Y + level * BRACKET_STEP - BRACKET_H / 2
}

/**
 * @param {object|null|undefined} data a period's data
 * @return {string} (job 545) its name: its text in one line
 */
export function periodName(data) {
	return plainText(typeof data?.text === 'string' ? data.text : '').split('\n').map((l) => l.trim()).filter((l) => l !== '').join(' ')
}

/**
 * (Job 528; job 545, round 6b step 5) The rows under the line: the labels of the years right under it (YEAR_Y),
 * then the brackets (BRACKET_Y, BRACKET_STEP); the cards below start at EV_BELOW without brackets, else at
 * EV_BELOW_ROWS, lower by BRACKET_STEP per level beyond two.
 *
 * @param {number} levels the number of bracket levels
 * @return {{belowStart: number, rowsEnd: number}} belowStart the top of the cards
 *   below, rowsEnd the end of the rows (from the line)
 */
export function chronoMetrics(levels) {
	const rows = levels > 0
	return { belowStart: rows ? EV_BELOW_ROWS + BRACKET_STEP * Math.max(0, levels - 2) : EV_BELOW, rowsEnd: rows ? bracketTop(levels - 1) + BRACKET_H : YEAR_Y + YEAR_HALF }
}

/**
 * @param {object} model SceneModel (topContainerAt, get, abs)
 * @param {number} wx world x
 * @param {number} wy world y
 * @param {Iterable<string>} [exclude] containers to skip
 * @return {string|null} the topmost container at the point when it is a chronology
 */
export function chronoAt(model, wx, wy, exclude = new Set()) {
	const id = model.topContainerAt(wx, wy, exclude)
	const it = id !== null ? model.get(id) : null
	if (!isChrono(it)) return null
	const a = model.abs(id)
	return a && !a.r ? id : null
}

/**
 * @param {object} model SceneModel
 * @param {object} item a child of a chronology (isChShape)
 * @return {{id: string, a: {x: number, y: number, w: number, h: number}, ch: object}|null} its chronology
 */
export function parentChrono(model, item) {
	const pid = item?.parent ?? null
	const p = pid !== null && model.has?.(pid) ? model.get(pid) : null
	if (!isChShape(item) || !isChrono(p)) return null
	const a = model.abs(pid)
	return a ? { id: pid, a, ch: chronoLine(model, pid) } : null
}

/**
 * The live position of one dragged event or period of a chronology: its
 * date rounded at the dragged x (dateAt), x where that date lies, y as
 * stored (its side or level).
 *
 * @param {object} model SceneModel
 * @param {object} item the dragged item
 * @param {{x: number, y: number, w: number, h: number}} box its box after the raw move (world)
 * @param {string} [today] the local date of today
 * @param {{x: number, w: number}|null} [start] (job 528) its box where the drag started (world): an event's date is read at
 *   its point's place in it (eventPointDx; the model may already hold the moved item); null: the item as stored
 * @return {{x: number, y: number, at?: string, from?: string, to?: string, stopped?: string, stoppedStart?: string}|null} world
 *   x, y and the new dates (job 550: stopped, the last date of the line it stopped at; stoppedStart: the first one);
 *   null: no such item
 */
export function snapDrag(model, item, box, today = localToday(), start = null) {
	const pc = parentChrono(model, item)
	if (pc === null) return null
	const { a, ch } = pc
	const y = a.y + item.y
	// (job 550, design round 6b step 8) an even or "lens" line stops it at its last date (stopped: that date)
	const last = ch.scale !== 'log' ? lastOn(ch, dateAt(ch, lineEnd(ch, a.w), a.w, today)) : null
	// every line stops it at its first date (stoppedStart: that date)
	const first = firstOn(ch, a.w, today)
	if (item.data.kind === 'chEvent') {
		// (job 528) the date at its point, not at the middle of its box
		const dx = eventPointDx(ch, a.w, start ? { x: start.x - a.x, w: start.w, data: item.data } : item, today)
		let at = dateAt(ch, box.x + dx - a.x, a.w, today)
		const c = last !== null ? clampDates(ch, a.w, { at }, last, today) : null
		if (c?.stopped) at = c.dates.at
		const s = clampStart(ch, a.w, { at }, first, today)
		if (s.stopped) at = s.dates.at
		return { x: a.x + xOf(ch, at, a.w, today) - dx, y, at, ...(c?.stopped ? { stopped: last } : {}), ...(s.stopped ? { stoppedStart: first } : {}) }
	}
	if (!checkDate(item.data.from) || !checkDate(item.data.to)) return null
	const from = dateAt(ch, box.x - a.x, a.w, today)
	// even: the period keeps its length in units; logarithmic its width at the new place
	const to = ch.scale === 'log'
		? dateAt(ch, box.x + box.w - a.x, a.w, today)
		: dateAt(ch, xOf(ch, from, a.w, today) + (xOf(ch, item.data.to, a.w, today) - xOf(ch, item.data.from, a.w, today)), a.w, today)
	const c = last !== null ? clampDates(ch, a.w, { from, to }, last, today) : null
	if (c?.stopped) return { x: a.x + xOf(ch, c.dates.from, a.w, today), y, from: c.dates.from, to: c.dates.to, stopped: last }
	const s = clampStart(ch, a.w, { from, to }, first, today)
	return { x: a.x + xOf(ch, s.dates.from, a.w, today), y, from: s.dates.from, to: s.dates.to, ...(s.stopped ? { stoppedStart: first } : {}) }
}

/**
 * @param {{unit: string}} ch the line
 * @param {string} end the date at its end
 * @return {string} the last date a child may take: a year line the year before its end (it reads whole years), else
 *   the day before
 */
export function lastOn(ch, end) {
	if (ch.unit === 'year') return yearDate(Math.round(yearValue(end)) - 1)
	return lastDayBefore(end)
}

/**
 * Dates stopped at the last date of the line: an event on it, a period with its end on it and its length kept.
 *
 * @param {object} ch the line
 * @param {number} W its frame's width
 * @param {{at?: string, from?: string, to?: string}} d the dates
 * @param {string} last the last date
 * @param {string} today the local date of today
 * @return {{dates: object, stopped: boolean}}
 */
export function clampDates(ch, W, d, last, today) {
	const lim = yearValue(last)
	if (d.at !== undefined) return yearValue(d.at) > lim + 1e-9 ? { dates: { at: last }, stopped: true } : { dates: d, stopped: false }
	if (!checkDate(d.to) || yearValue(d.to) <= lim + 1e-9) return { dates: d, stopped: false }
	const len = xOf(ch, d.to, W, today) - xOf(ch, d.from, W, today)
	const from = dateAt(ch, xOf(ch, last, W, today) - len, W, today)
	return { dates: { from: yearValue(from) > lim ? last : from, to: last }, stopped: true }
}

/**
 * @param {object} ch the line
 * @param {number} W its frame's width
 * @param {string} today the local date of today
 * @return {string} the first date a child may take in a drag: the one at the line's left end. A logarithmic line
 *   rounds its dates: the first rounded one that does not lie left of that end (else the line would grow for it)
 */
export function firstOn(ch, W, today) {
	const pad = padOf(ch)
	const d = dateAt(ch, pad, W, today)
	if (ch.scale !== 'log') return d
	for (let i = 0; i <= 64; i++) {
		const r = dateAt(ch, pad + i / 4, W, today)
		if (xOf(ch, r, W, today) >= pad) return r
	}
	return d
}

/**
 * Dates stopped at the first date of the line (the left counterpart of clampDates): an event on it, a period with its
 * start on it and its length on the line kept.
 *
 * @param {object} ch the line
 * @param {number} W its frame's width
 * @param {{at?: string, from?: string, to?: string}} d the dates
 * @param {string} first the first date (firstOn)
 * @param {string} today the local date of today
 * @return {{dates: object, stopped: boolean}}
 */
export function clampStart(ch, W, d, first, today) {
	const lim = yearValue(first)
	if (d.at !== undefined) return yearValue(d.at) < lim - 1e-9 ? { dates: { at: first }, stopped: true } : { dates: d, stopped: false }
	if (!checkDate(d.from) || yearValue(d.from) >= lim - 1e-9) return { dates: d, stopped: false }
	const len = xOf(ch, d.to, W, today) - xOf(ch, d.from, W, today)
	const to = dateAt(ch, xOf(ch, first, W, today) + len, W, today)
	return { dates: { from: first, to: yearValue(to) < lim ? first : to }, stopped: true }
}

/**
 * The live edges of a period whose end is dragged by a handle.
 *
 * @param {object} model SceneModel
 * @param {object} item the period
 * @param {{x: number, w: number}} box its resized box (world)
 * @param {{left: boolean, right: boolean}} moving the edges the handle moves
 * @param {string} [today] the local date of today
 * @return {{x: number, w: number, from: string, to: string}|null} world x, w and its dates; null: no period of a chronology
 */
export function snapEdges(model, item, box, moving, today = localToday()) {
	const pc = parentChrono(model, item)
	if (pc === null || item.data.kind !== 'chPeriod' || !checkDate(item.data.from) || !checkDate(item.data.to)) return null
	const { a, ch } = pc
	let from = moving.left ? dateAt(ch, box.x - a.x, a.w, today) : item.data.from
	let to = moving.right ? dateAt(ch, box.x + box.w - a.x, a.w, today) : item.data.to
	// (job 550) the right edge stops at the last date of an even or "lens" line
	const last = moving.right && ch.scale !== 'log' ? lastOn(ch, dateAt(ch, lineEnd(ch, a.w), a.w, today)) : null
	if (last !== null && yearValue(to) > yearValue(last) + 1e-9) to = last
	// the left edge at the first date of any line
	if (moving.left) from = clampStart(ch, a.w, { at: from }, firstOn(ch, a.w, today), today).dates.at
	if (yearValue(to) < yearValue(from)) {
		if (moving.left) from = to
		else to = from
	}
	const l = xOf(ch, from, a.w, today)
	const r = xOf(ch, to, a.w, today)
	return { x: a.x + l, w: Math.min(BAND_W_MAX, Math.max(BAND_W_MIN, r - l)), from, to }
}

/** The names of chronoCsv's head and of its looks (job 528), untranslated. */
export const CSV_HEAD = Object.freeze({
	kind: 'Kind', text: 'Text', start: 'Start date', end: 'End date', event: 'Event', period: 'Period', look: 'Look', category: 'Category',
	point: 'Dot', card: 'Card', image: 'Picture card', big: 'Key event', bracket: 'Bracket',
})

/**
 * @param {object} model SceneModel (get, childrenOf)
 * @param {string} id a chronology
 * @param {string} [sep] separator (table.js csvSeparator)
 * @param {object} [head] the names (translated, CSV_HEAD's keys; a missing one in English)
 * @return {string|null} UTF-8 with BOM, CRLF after every line; null for no chronology. (Job 528) the columns
 *   Look (an event's kind, a period's bracket) and Category (its name) after the dates
 */
export function chronoCsv(model, id, sep = ',', head = CSV_HEAD) {
	const it = model?.has?.(id) ? model.get(id) : null
	if (!isChrono(it)) return null
	const hd = { ...CSV_HEAD, ...head }
	const cats = new Map(catsOf(it.data.ch).map((c) => [c.id, c.name]))
	const kids = []
	for (const cid of model.childrenOf(id) ?? []) {
		const c = model.get(cid)
		if (!isChShape(c) || c.parent !== id) continue
		const ev = c.data.kind === 'chEvent'
		const start = ev ? c.data.at : c.data.from
		if (!checkDate(start) || (!ev && !checkDate(c.data.to))) continue
		kids.push({ cid, c, ev, start })
	}
	const rows = kids.map(({ cid, c, ev, start }) => {
		const text = plainText(typeof c.data.text === 'string' ? c.data.text : '')
		const look = ev ? hd[eventSize(c.data).kind] : hd.bracket
		const cat = ev ? (cats.get(c.data.cat) ?? '') : ''
		return { y: yearValue(start), top: c.y, line: [ev ? hd.event : hd.period, text, start, ev ? '' : c.data.to, look, cat] }
	})
	rows.sort((p, q) => p.y - q.y || p.top - q.top)
	const lines = [[hd.kind, hd.text, hd.start, hd.end, hd.look, hd.category], ...rows.map((r) => r.line)]
	return '﻿' + lines.map((l) => l.map((f) => csvField(f, sep)).join(sep) + '\r\n').join('')
}

/**
 * The handles of one selected item that a chronology leaves: on a
 * chronology none (job 530: its ends are the pills "earlier" and "later",
 * ChronoController), on its event none, on its period the corners (no
 * rotation).
 *
 * @param {object} model SceneModel
 * @param {object|null|undefined} item the one selected item
 * @param {string} name handle name (tl, tr, br, bl, rot)
 * @return {boolean} the handle stays
 */
export function chronoHandle(model, item, name) {
	if (isChrono(item)) return false
	if (!isChShape(item) || !isChrono(model.has?.(item.parent ?? '') ? model.get(item.parent) : null)) return true
	return item.data.kind === 'chPeriod' && name !== 'rot'
}

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Chronology (factory job 509), pure and without Konva: a frame with
 * data.ch = {start, unit: "day"|"week"|"month"|"year", scale: "even"|"lens"|"log",
 * ref?, fw?} (checkChrono; the server's Chrono::checkChrono, golden
 * tests/fixtures/chrono-golden.json) holds one horizontal line at half its
 * height. Events (shape kind chEvent, data.at, data.side) and periods
 * (chPeriod, data.from, data.to) store their dates; their x follows from
 * them (chronoFrame.js layout).
 *
 * A date (chdate) is a string: "YYYY-MM-DD" (a real date of the years
 * 0001–9999, proleptic Gregorian, UTC), "YYYY" (a year 0001–9999) or "-N"
 * (N years before Christ, 1 ≤ N ≤ CH_N_MAX, no year 0: 1 BC lies right
 * before 0001). Its year value Y: the year plus the part of it gone (a whole
 * year: 0), before Christ 1 − N.
 *
 * Even spacing: unit i spans CH_UNIT_W from the left edge (day: days from
 * start, week: start + 7i days, month: from the 1st of start's month, year:
 * from the 1st of January of start's year). Logarithmic spacing: years back
 * b from the reference R (ref, else today) lie at refX − CH_DEC_W ·
 * log10(1 + b), years ahead f at refX + CH_DEC_W · log10(1 + f) (factory
 * job 513): refX = W − fw, fw the width of the future area at the right
 * end (absent: 0, no area).
 *
 * (Job 528, design round 6 C1) A chronology of the version 2 (data.ch.v = 2,
 * every new one) keeps CH_PAD free at both ends of its line: even, unit i
 * starts at CH_PAD + CH_UNIT_W · i; logarithmic, a power of ten is CH_DEC_W2
 * wide and refX = W − CH_PAD − fw. One without v keeps the geometry above
 * (no margin, CH_DEC_W), so no stored event changes its place. data.ch.cats
 * (both versions): the chronology's categories [{id, name, color}] (checkCats).
 *
 * (Job 549, design round 6b step 7, D3) Scale "lens": an even line whose
 * dense spots are stretched k times (2…8). The magnifiers are computed from
 * the events (chronoFrame.js lensOf), never stored: a caller hands the line
 * on as {...data.ch, lens: [{a, b, k}]} (a, b chdates; chronoFrame.js chronoLine).
 * Without lens it is drawn as even, as older clients draw it.
 *
 * (Job 550, design round 6b step 8) On an even or "lens" line data.ch.fw is the room right of the line's end that
 * the cards of its last events need (lineEnd): the line ends by its content (contentEnd), the frame may be wider.
 * Older clients ignore fw there and draw the line up to the margin.
 */

import { dateLanguage, formatDay, formatRange, inputDay, parseNamedDay } from './timeFormat.js'

/** Width of one unit of an even line (world units). */
export const CH_UNIT_W = 80
/** Width of one power of ten of a logarithmic line. */
export const CH_DEC_W = 160
/** Height of a chronology. */
export const CH_H = 360
/** Units (powers of ten) of a new chronology made by a click; the least units of a drawn one. */
export const CH_UNITS_NEW = 12
export const CH_DECS_NEW = 8
export const CH_UNITS_MIN = 4
/** An event: its card and the stem from the card to the line. */
export const CH_CARD_W = 160
export const CH_STEM = 48
/** The date line at the top of a card. */
export const CH_DATE_H = 20
/** The widest future area of a logarithmic line (data.ch.fw; CH_W_MAX of chronoFrame.js). */
export const CH_FW_MAX = 100000
/** (Job 528) The margin at both ends of the line of a version-2 chronology; its power of ten. */
export const CH_PAD = 48
export const CH_DEC_W2 = 128
/** (Job 528) The height of a new chronology (version 2). */
export const CH_H2 = 420
/** (Job 528) Categories: at most CH_CATS_MAX, an id of 1–16 of [A-Za-z0-9_-], a name of 1–CH_CAT_NAME_MAX characters, a palette key but white. */
export const CH_CATS_MAX = 12
export const CH_CAT_NAME_MAX = 60
export const CH_CAT_COLORS = Object.freeze(['hellblau', 'tuerkis', 'salbei', 'gelb', 'orange', 'koralle', 'rosa', 'lila', 'indigo', 'sand', 'grau', 'schwarz'])
const CAT_ID_RE = /^[A-Za-z0-9_-]{1,16}$/
/** (Job 528) The kinds of an event (data.evKind, absent: card). */
export const CH_EV_KINDS = Object.freeze(['point', 'card', 'image', 'big'])
/** (Job 528) A picture's height per width in thousandths (data.imgR), its bounds and the value when it is missing. */
export const CH_IMGR_MIN = 200
export const CH_IMGR_MAX = 5000
export const CH_IMGR_DEFAULT = 750
/** The most years before Christ. */
export const CH_N_MAX = 1e11
/** The units of an even line, in the order of the context bar. */
export const CH_UNITS = Object.freeze(['day', 'week', 'month', 'year'])
export const CH_SCALES = Object.freeze(['even', 'lens', 'log'])
/** The shape kinds of an event and a period. */
export const CH_KINDS = Object.freeze(['chEvent', 'chPeriod'])
/** Days of a mean Gregorian year (dates before Christ, years back). */
export const YEAR_DAYS = 365.2425

const FULL_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const YEAR_RE = /^(\d{4})$/
const BC_RE = /^-([1-9]\d{0,11})$/
/** Milliseconds of a day. */
export const DAY = 86400000
const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

/**
 * @param {number} y year (any, also below 100)
 * @param {number} m month 1–12
 * @param {number} d day
 * @return {number} UTC day number (days since 1970-01-01)
 */
function dayNum(y, m, d) {
	const t = new Date(0)
	t.setUTCFullYear(y, m - 1, d)
	return Math.round(t.getTime() / DAY)
}

/**
 * @param {number} n UTC day number
 * @return {{y: number, m: number, d: number}}
 */
function ymd(n) {
	const t = new Date(n * DAY)
	return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }
}

/** The first and last day number of the dates of a chronology. */
export const DAY_MIN = dayNum(1, 1, 1)
export const DAY_MAX = dayNum(9999, 12, 31)

/**
 * @param {number} n UTC day number of the years 0001–9999
 * @return {string} "YYYY-MM-DD"
 */
export function isoDay(n) {
	const { y, m, d } = ymd(n)
	return String(y).padStart(4, '0') + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0')
}

/**
 * @param {unknown} s a date
 * @return {{k: 'd', y: number, day: number}|{k: 'y', y: number}|{k: 'b', n: number}|null} its parts, null when it is no chdate
 */
export function parseDate(s) {
	if (typeof s !== 'string') return null
	let m = FULL_RE.exec(s)
	if (m) {
		const y = +m[1]
		const mo = +m[2]
		const d = +m[3]
		if (y < 1 || mo < 1 || mo > 12 || d < 1) return null
		const n = dayNum(y, mo, d)
		const back = ymd(n)
		if (back.y !== y || back.m !== mo || back.d !== d) return null
		return { k: 'd', y, day: n }
	}
	m = YEAR_RE.exec(s)
	if (m) {
		const y = +m[1]
		return y >= 1 ? { k: 'y', y } : null
	}
	m = BC_RE.exec(s)
	if (m) {
		const n = +m[1]
		return n >= 1 && n <= CH_N_MAX ? { k: 'b', n } : null
	}
	return null
}

/**
 * @param {unknown} s a date
 * @return {boolean} a chdate (the server's Chrono::checkDate)
 */
export function checkDate(s) {
	return parseDate(s) !== null
}

/**
 * @param {unknown} s a chdate
 * @return {boolean} a date after Christ
 */
export function isAD(s) {
	const p = parseDate(s)
	return p !== null && p.k !== 'b'
}

/** The keys of data.ch. */
const CH_KEYS = Object.freeze(['start', 'unit', 'scale', 'ref', 'fw', 'v', 'cats'])

/**
 * (Job 528) The verdict of the server (Chrono::checkCats) on data.ch.cats.
 *
 * @param {unknown} cats the categories
 * @return {boolean} a list of at most CH_CATS_MAX maps {id, name, color}, ids unique, a name counted in code points (mb_strlen)
 */
export function checkCats(cats) {
	if (!Array.isArray(cats) || cats.length > CH_CATS_MAX) return false
	const ids = new Set()
	for (const c of cats) {
		if (!isMap(c) || Object.keys(c).some((k) => k !== 'id' && k !== 'name' && k !== 'color')) return false
		if (typeof c.id !== 'string' || !CAT_ID_RE.test(c.id) || ids.has(c.id)) return false
		if (typeof c.name !== 'string' || c.name === '' || [...c.name].length > CH_CAT_NAME_MAX) return false
		if (!CH_CAT_COLORS.includes(c.color)) return false
		ids.add(c.id)
	}
	return true
}

/**
 * @param {{v?: number}} ch data.ch
 * @return {number} (job 528) the margin at both ends of its line
 */
export function padOf(ch) {
	return ch?.v === 2 ? CH_PAD : 0
}

/**
 * @param {{v?: number}} ch data.ch
 * @return {number} (job 528) the width of a power of ten of its logarithmic line
 */
export function decW(ch) {
	return ch?.v === 2 ? CH_DEC_W2 : CH_DEC_W
}

/**
 * (Job 566) The width of one unit of an even or "lens" line: the line's uw (chronoFrame.js unitWOf, read from the
 * frame's data.chUnitW; never stored in data.ch), else CH_UNIT_W.
 *
 * @param {{uw?: number}} ch the line
 * @return {number} world units per unit
 */
export function unitW(ch) {
	const w = ch?.uw
	return typeof w === 'number' && Number.isFinite(w) && w > 0 ? w : CH_UNIT_W
}

/**
 * The verdict of the server (Chrono::checkChrono) on data.ch.
 *
 * @param {unknown} ch data.ch
 * @return {boolean}
 */
export function checkChrono(ch) {
	if (!isMap(ch)) return false
	if (Object.keys(ch).some((k) => !CH_KEYS.includes(k))) return false
	if (ch.v !== undefined && ch.v !== 2) return false
	if (ch.cats !== undefined && !checkCats(ch.cats)) return false
	if (!CH_UNITS.includes(ch.unit) || !CH_SCALES.includes(ch.scale) || !checkDate(ch.start)) return false
	if (ch.unit !== 'year' && !isAD(ch.start)) return false
	if (ch.fw !== undefined && !(Number.isInteger(ch.fw) && ch.fw >= 1 && ch.fw <= CH_FW_MAX)) return false
	return ch.ref === undefined || checkDate(ch.ref)
}

/**
 * (Job 513) Where the reference of a logarithmic line lies: W less the
 * width of its future area.
 *
 * @param {{scale: string, fw?: number}} ch data.ch (checked)
 * @param {number} W the line's width
 * @return {number} x of the reference (even, or no future area: W)
 */
export function refX(ch, W) {
	if (ch.scale !== 'log') return W
	return W - padOf(ch) - (Number.isInteger(ch.fw) ? ch.fw : 0)
}

/**
 * (Job 622) How far a logarithmic line of width W reaches: the years before its reference at its left end, the
 * years after it at its right end (no future area: 0).
 *
 * @param {{scale: string, fw?: number}} ch data.ch (checked)
 * @param {number} W the line's width
 * @return {{back: number, ahead: number}|null} null for a line that is not logarithmic
 */
export function logReach(ch, W) {
	if (ch?.scale !== 'log' || !Number.isFinite(W)) return null
	const rx = refX(ch, W)
	const pad = padOf(ch)
	const dw = decW(ch)
	return { back: Math.pow(10, Math.max(0, rx - pad) / dw) - 1, ahead: Math.pow(10, Math.max(0, W - pad - rx) / dw) - 1 }
}

/**
 * (Job 622) The years a notice names for a reach: rounded down to two digits (13,480: 13,000; below 10 whole
 * years), so the line does reach that far; at least 1.
 *
 * @param {number} n years
 * @return {number}
 */
export function reachYears(n) {
	if (!(n >= 1)) return 1
	const step = Math.pow(10, Math.max(0, Math.floor(Math.log10(n)) - 1))
	// 1e-9: a reach of exactly 100 must not fall to 99 by the float
	return Math.floor(n / step + 1e-9) * step
}

/**
 * (Job 622, round 1) The years the notice of a grown logarithmic line names: how far the typed date lies from the
 * reference, rounded to two digits (11,999: 12,000), never more than the line reaches (reachYears); at least 1.
 * Not the reach alone: the future area also holds half the card of its last event, many years on this scale.
 *
 * @param {number} dist the years from the reference to the date
 * @param {number} reach the years the line reaches on that side
 * @return {number}
 */
export function noticeYears(dist, reach) {
	const max = reachYears(reach)
	if (!(dist >= 1)) return 1
	const step = Math.pow(10, Math.max(0, Math.floor(Math.log10(dist)) - 1))
	return Math.max(1, Math.min(max, Math.round(dist / step) * step))
}

/**
 * @param {number} y a year after Christ
 * @return {number} its days
 */
function yearLen(y) {
	return dayNum(y + 1, 1, 1) - dayNum(y, 1, 1)
}

/**
 * @param {string} s a chdate (checked)
 * @return {number} its year value Y (before Christ: 1 − N)
 */
export function yearValue(s) {
	const p = parseDate(s)
	if (p.k === 'b') return 1 - p.n
	if (p.k === 'y') return p.y
	return p.y + (p.day - dayNum(p.y, 1, 1)) / yearLen(p.y)
}

/**
 * @param {string} s a chdate (checked)
 * @return {number} its day number (a whole year: its 1st of January; before Christ through YEAR_DAYS)
 */
export function dayValue(s) {
	const p = parseDate(s)
	if (p.k === 'd') return p.day
	if (p.k === 'y') return dayNum(p.y, 1, 1)
	return DAY_MIN + (1 - p.n - 1) * YEAR_DAYS
}

/**
 * @param {number} n a day number
 * @return {number} its month index (months since January 1970)
 */
function monthIndex(n) {
	const { y, m } = ymd(Math.floor(n))
	return (y - 1970) * 12 + m - 1
}

/**
 * @param {number} mi a month index
 * @return {number} the day number of its first day
 */
function monthFirst(mi) {
	return dayNum(1970 + Math.floor(mi / 12), ((mi % 12) + 12) % 12 + 1, 1)
}

/**
 * @param {{start: string, unit: string}} ch data.ch (checked)
 * @return {number} the year value of the year at the left end of a year line
 */
function startYear(ch) {
	return Math.floor(yearValue(ch.start))
}

/**
 * Where a date lies on an even line: units from its left end.
 *
 * @param {{start: string, unit: string}} ch data.ch (checked)
 * @param {string} s a chdate (checked)
 * @return {number} units (a fraction)
 */
export function unitsOf(ch, s) {
	if (ch.unit === 'year') return yearValue(s) - startYear(ch)
	const d = dayValue(s)
	const s0 = dayValue(ch.start)
	if (ch.unit === 'day') return d - s0
	if (ch.unit === 'week') return (d - s0) / 7
	const first0 = monthFirst(monthIndex(s0))
	if (d < DAY_MIN) return (yearValue(s) - yearValue(isoDay(first0))) * 12
	const mi = monthIndex(d)
	const first = monthFirst(mi)
	return mi - monthIndex(s0) + (d - first) / (monthFirst(mi + 1) - first)
}

/**
 * @param {{start: string, unit: string}} ch data.ch (checked)
 * @param {number} u units from the left end
 * @return {number} the day number there (a fraction)
 */
function dayAtUnits(ch, u) {
	const s0 = dayValue(ch.start)
	if (ch.unit === 'day') return s0 + u
	if (ch.unit === 'week') return s0 + 7 * u
	const mi = monthIndex(s0) + Math.floor(u)
	const first = monthFirst(mi)
	return first + (u - Math.floor(u)) * (monthFirst(mi + 1) - first)
}

/**
 * @param {number} a an astronomical year (0 = 1 BC)
 * @return {string} its chdate: "YYYY" after Christ (at most 9999), "-N" before (at most CH_N_MAX)
 */
export function yearDate(a) {
	const y = Math.round(a)
	if (y >= 1) return String(Math.min(9999, y)).padStart(4, '0')
	return '-' + String(Math.min(CH_N_MAX, 1 - y))
}

/**
 * @param {string} [now] a date "YYYY-MM-DD"
 * @return {string} the reference of a logarithmic line: ref, else today
 */
export function refOf(ch, today) {
	return ch.ref !== undefined && checkDate(ch.ref) ? ch.ref : today
}

/**
 * @param {{start: string, unit: string, scale: string, ref?: string}} ch data.ch (checked)
 * @param {string} s a chdate
 * @param {number} W the line's width
 * @param {string} today the local date of today ("YYYY-MM-DD")
 * @return {number} x of the date relative to the frame's left edge (never clamped; finite)
 */
export function xOf(ch, s, W, today) {
	if (ch.scale === 'log') {
		const b = yearValue(refOf(ch, today)) - yearValue(s)
		const rx = refX(ch, W)
		const dw = decW(ch)
		return b >= 0 ? rx - dw * Math.log10(1 + b) : rx + dw * Math.log10(1 - b)
	}
	return padOf(ch) + unitW(ch) * stretch(scaleUnits(ch), unitsOf(ch, s))
}

const LENS_MEMO = new WeakMap()

/**
 * (Job 549) The magnifiers of a line in units of its even line, in order.
 *
 * @param {{scale: string, start: string, unit: string, lens?: Array<{a: string, b: string, k: number}>}} ch the line
 * @return {Array<{ua: number, ub: number, k: number, a: string, b: string}>} none for a line that is not "lens" or has no lens
 */
export function lensUnits(ch) {
	if (ch?.scale !== 'lens' || !Array.isArray(ch.lens) || ch.lens.length === 0) return []
	const key = ch.start + '|' + ch.unit
	const m = LENS_MEMO.get(ch.lens)
	if (m && m.key === key) return m.L
	const L = ch.lens
		.filter((l) => checkDate(l?.a) && checkDate(l?.b) && Number.isFinite(l.k) && l.k >= 1)
		.map((l) => ({ ua: unitsOf(ch, l.a), ub: unitsOf(ch, l.b), k: l.k, a: l.a, b: l.b }))
		.filter((l) => Number.isFinite(l.ua) && l.ub > l.ua)
		.sort((p, q) => p.ua - q.ua)
	// overlapping ones count once (lensOf never makes them)
	const out = []
	for (const l of L) if (out.length === 0 || l.ua >= out[out.length - 1].ub) out.push(l)
	LENS_MEMO.set(ch.lens, { key, L: out })
	return out
}

const GAP_MEMO = new WeakMap()

/**
 * (Job 620) The squeezed gaps of a "lens" line in units of its even line, in order: its long stretches without an
 * event or period (chronoFrame.js gapsOf; computed, never stored), each squeezed k times (0 < k < 1). A caller hands
 * them on as {...data.ch, gaps: [{a, b, k, from, to}]} beside lens.
 *
 * @param {{scale: string, start: string, unit: string, gaps?: Array<{a: string, b: string, k: number}>}} ch the line
 * @return {Array<{ua: number, ub: number, k: number, a: string, b: string, gap: true}>} none for a line that is not
 *   "lens" or has no gaps
 */
export function gapUnits(ch) {
	if (ch?.scale !== 'lens' || !Array.isArray(ch.gaps) || ch.gaps.length === 0) return []
	const key = ch.start + '|' + ch.unit
	const m = GAP_MEMO.get(ch.gaps)
	if (m && m.key === key) return m.G
	const G = ch.gaps
		.filter((g) => checkDate(g?.a) && checkDate(g?.b) && Number.isFinite(g.k) && g.k > 0 && g.k < 1)
		.map((g) => ({ ua: unitsOf(ch, g.a), ub: unitsOf(ch, g.b), k: g.k, a: g.a, b: g.b, from: g.from, to: g.to, gap: true }))
		// (job 774) one before the line's start takes nothing from the line
		.filter((g) => g.ua >= -1e-9 && g.ub > g.ua)
		.sort((p, q) => p.ua - q.ua)
	const out = []
	for (const g of G) if (out.length === 0 || g.ua >= out[out.length - 1].ub) out.push(g)
	GAP_MEMO.set(ch.gaps, { key, G: out })
	return out
}

const SCALE_MEMO = new WeakMap()

/**
 * (Job 620) Every stretch of a "lens" line that is not true to scale, in order: its magnifiers (k ≥ 1, lensUnits)
 * and its squeezed gaps (k < 1, gapUnits; one that overlaps a magnifier does not count). Every date ↔ x reads these.
 *
 * @param {object} ch the line
 * @return {Array<{ua: number, ub: number, k: number, a: string, b: string, gap?: true}>}
 */
export function scaleUnits(ch) {
	const L = lensUnits(ch)
	const G = gapUnits(ch)
	if (G.length === 0) return L
	const m = SCALE_MEMO.get(G)
	if (m && m.L === L) return m.out
	const out = [...L, ...G.filter((g) => !L.some((l) => g.ua < l.ub && g.ub > l.ua))].sort((p, q) => p.ua - q.ua)
	SCALE_MEMO.set(G, { L, out })
	return out
}

/**
 * @param {Array<{ua: number, ub: number, k: number}>} L scaleUnits
 * @param {number} u units of the even line
 * @return {number} units of the stretched line
 */
function stretch(L, u) {
	let s = u
	for (const l of L) s += (l.k - 1) * Math.max(0, Math.min(u, l.ub) - l.ua)
	return s
}

/**
 * @param {Array<{ua: number, ub: number, k: number}>} L lensUnits
 * @param {number} s units of the stretched line
 * @return {number} units of the even line (stretch inverted)
 */
function unstretch(L, s) {
	let off = 0
	for (const l of L) {
		const sa = l.ua + off
		if (s <= sa) return s - off
		const sb = sa + (l.ub - l.ua) * l.k
		if (s < sb) return l.ua + (s - sa) / l.k
		off += (l.k - 1) * (l.ub - l.ua)
	}
	return s - off
}

/**
 * @param {{scale: string, lens?: Array}} ch the line
 * @param {number} x relative to the frame's left edge
 * @return {object|null} (job 549) the magnifier at x ({ua, ub, k, a, b}), null outside one
 */
export function lensAt(ch, x) {
	const L = lensUnits(ch)
	if (L.length === 0 || !Number.isFinite(x)) return null
	const u = unstretch(scaleUnits(ch), (x - padOf(ch)) / unitW(ch))
	return L.find((l) => u >= l.ua && u < l.ub) ?? null
}

/**
 * @param {object} ch the line
 * @param {number} x a spot on it (px from its frame's left edge)
 * @return {number} (job 549) units of the even line from its start to x (a magnifier's stretch taken out)
 */
export function evenUnitsAt(ch, x) {
	return unstretch(scaleUnits(ch), (x - padOf(ch)) / unitW(ch))
}

/**
 * @param {object} ch the line
 * @param {number} W its width
 * @return {number} (job 549) units of the even line its width spans (a magnifier's stretch taken out)
 */
export function unitsSpanned(ch, W) {
	return unstretch(scaleUnits(ch), (lineEnd(ch, W) - padOf(ch)) / unitW(ch))
}

/**
 * @param {object} ch the line (data.ch)
 * @param {number} W its frame's width
 * @return {number} (job 550, design round 6b step 8) x where its line ends: W less the margin and, on an even or
 *   "lens" line, the room right of its end that the cards need (data.ch.fw there; a logarithmic line: its future area
 *   lies on the line)
 */
export function lineEnd(ch, W) {
	const room = ch?.scale !== 'log' && Number.isInteger(ch?.fw) && ch.fw > 0 ? ch.fw : 0
	return W - padOf(ch) - room
}

/** (Job 550, design round 6b step 8) The days after the last date that the line still holds. */
export const END_DAYS = 7

/**
 * @param {{start: string, unit: string}} ch data.ch (checked)
 * @param {number} n whole units of its even line from its left end
 * @return {string} (job 550) the chdate where unit n starts
 */
export function unitDate(ch, n) {
	if (ch.unit === 'year') return yearDate(startYear(ch) + n)
	return isoDay(Math.max(DAY_MIN, Math.min(DAY_MAX, Math.round(dayAtUnits(ch, n)))))
}

/**
 * @param {Iterable<string>} dates chdates (invalid ones are skipped)
 * @return {string|null} (job 550) the latest of them, null for none
 */
export function lastDate(dates) {
	let out = null
	let y = -Infinity
	for (const s of dates) {
		if (!checkDate(s)) continue
		const v = yearValue(s)
		if (v > y) {
			y = v
			out = s
		}
	}
	return out
}

/**
 * (Job 550, design round 6b step 8) Where the line of an even or "lens" chronology ends by its content: at the start
 * of the unit after the one that holds the last date plus END_DAYS days, at least CH_UNITS_MIN units after its start
 * (units of the even line: a magnifier's stretch does not count).
 *
 * @param {{start: string, unit: string, scale: string}} ch data.ch (checked)
 * @param {string|null} last the last date of its events and periods (lastDate)
 * @return {{n: number, at: string}|null} n: whole units from the left end, at: the date there; null on a logarithmic
 *   line or without a date
 */
export function contentEnd(ch, last) {
	if (!ch || ch.scale === 'log' || !checkDate(last) || !checkDate(ch.start)) return null
	let u
	if (ch.unit === 'year') u = yearValue(last) + END_DAYS / YEAR_DAYS - startYear(ch)
	else u = unitsOf(ch, isoDay(Math.max(DAY_MIN, Math.min(DAY_MAX, Math.floor(dayValue(last)) + END_DAYS))))
	if (!Number.isFinite(u)) return null
	const n = Math.max(CH_UNITS_MIN, Math.floor(u + 1e-9) + 1)
	return { n, at: unitDate(ch, n) }
}

/**
 * @param {string} end the date where a line ends (contentEnd's at, or dateAt at its end)
 * @return {string} (job 550) the last day on the line: the day before its end (before Christ: the year before)
 */
export function lastDayBefore(end) {
	const p = parseDate(end)
	if (p === null) return end
	if (p.k === 'd') return isoDay(Math.max(DAY_MIN, p.day - 1))
	if (p.k === 'y' && p.y > 1) return isoDay(dayNum(p.y, 1, 1) - 1)
	return yearDate(Math.floor(yearValue(end)) - 1)
}

/**
 * The date at x when an event (a period's end) is dragged there, rounded:
 * even day, week, month to whole days (not before 0001-01-01, not after
 * 9999-12-31), year to whole years; logarithmic to three digits of the years
 * back (below one year back: whole days), a whole year when that step is a
 * year or more, before Christ always whole years; right of the reference
 * (job 513) the same for the years ahead (futureAt).
 *
 * @param {{start: string, unit: string, scale: string, ref?: string}} ch data.ch (checked)
 * @param {number} x relative to the frame's left edge
 * @param {number} W the line's width
 * @param {string} today the local date of today
 * @return {string} a chdate
 */
export function dateAt(ch, x, W, today) {
	if (!Number.isFinite(x)) x = 0
	if (ch.scale === 'log') {
		const R = refOf(ch, today)
		const rx = refX(ch, W)
		const dw = decW(ch)
		// right of the line's end: its end (no future area: the reference)
		// (at most 10^5 years ahead: every date lies before 9999-12-31)
		if (x > rx) return futureAt(R, Math.pow(10, Math.min(5, (Math.min(x, W - padOf(ch)) - rx) / dw)) - 1)
		let b = Math.pow(10, Math.max(0, (rx - x) / dw)) - 1
		if (!Number.isFinite(b) || b > CH_N_MAX * 2) b = CH_N_MAX * 2
		if (b <= 0) return R
		if (b < 1 && isAD(R)) {
			const d = Math.round(dayValue(R) - b * YEAR_DAYS)
			return isoDay(Math.max(DAY_MIN, Math.min(DAY_MAX, d)))
		}
		const step = Math.pow(10, Math.floor(Math.log10(b)) - 2)
		const br = Math.round(b / step) * step
		const Y = yearValue(R) - br
		if (step < 1 && isAD(R) && Y >= 1) {
			const d = Math.round(dayValue(R) - br * YEAR_DAYS)
			if (d >= DAY_MIN) return isoDay(Math.min(DAY_MAX, d))
		}
		const st = Math.max(1, step)
		const Yb = yearValue(R) - b
		// the year itself on that step: after Christ the year, before Christ the years N
		if (Yb >= 1) return yearDate(Math.max(1, Math.round(Yb / st) * st))
		return yearDate(1 - Math.max(1, Math.round((1 - Yb) / st) * st))
	}
	const L = lensUnits(ch)
	const u = unstretch(scaleUnits(ch), (x - padOf(ch)) / unitW(ch))
	// (job 549) in a magnifier a year line reads whole days (a day is wide enough there)
	if (ch.unit === 'year' && L.some((l) => u >= l.ua && u < l.ub)) {
		const y = startYear(ch) + u
		const Y = Math.floor(y)
		if (Y >= 1 && Y <= 9999) return isoDay(Math.max(DAY_MIN, Math.min(DAY_MAX, Math.round(dayNum(Y, 1, 1) + (y - Y) * yearLen(Y)))))
	}
	if (ch.unit === 'year') return yearDate(startYear(ch) + Math.round(u))
	const d = Math.round(dayAtUnits(ch, u))
	return isoDay(Math.max(DAY_MIN, Math.min(DAY_MAX, d)))
}

/**
 * (Job 513) The date f years after the reference R, rounded as dateAt rounds
 * the years back: below one year whole days (R after Christ), else three
 * digits of f (days while that step is below a year), whole years from a
 * step of a year on; never after 9999-12-31, never the year 0.
 *
 * @param {string} R the reference (a chdate)
 * @param {number} f years ahead (≥ 0)
 * @return {string} a chdate
 */
function futureAt(R, f) {
	if (!(f > 0)) return R
	const days = (n) => isoDay(Math.max(DAY_MIN, Math.min(DAY_MAX, Math.round(dayValue(R) + n * YEAR_DAYS))))
	if (f < 1 && isAD(R)) return days(f)
	const step = Math.pow(10, Math.floor(Math.log10(f)) - 2)
	if (step < 1 && isAD(R)) return days(Math.round(f / step) * step)
	const st = Math.max(1, step)
	// the year value of R plus whole years: before Christ 1 − N, so the year 0 never comes up
	const Y = Math.floor(yearValue(R)) + Math.max(1, Math.round(f / st) * st)
	return yearDate(Math.min(9999, Y))
}

/**
 * @param {Date} [now] the moment
 * @return {string} the local calendar date of now ("YYYY-MM-DD")
 */
export function localToday(now = new Date()) {
	return String(now.getFullYear()).padStart(4, '0') + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0')
}

/**
 * @param {string|undefined} lang BCP 47 language
 * @param {object} o Intl.NumberFormat options
 * @return {Intl.NumberFormat}
 */
function numFmt(lang, o = {}) {
	try {
		return new Intl.NumberFormat(lang, o)
	} catch (e) {
		return new Intl.NumberFormat('en', o)
	}
}

/**
 * @param {number} n a count of years
 * @param {string} [lang] BCP 47 language
 * @return {string} with grouping below a million, compact from a million on ("65 Mio.", "65M")
 */
export function yearsText(n, lang = undefined) {
	return n >= 1e6 ? numFmt(lang, { notation: 'compact', maximumFractionDigits: 1 }).format(n) : numFmt(lang).format(n)
}

/**
 * The translated texts of a chronology (the session sets them, BoardSession):
 * a year before Christ, and the ticks of a logarithmic line.
 */
const TEXTS = {
	bc: '{n} BC', year1: '1 year ago', years: '{n} years ago', future: 'Future', ahead1: 'in 1 year', aheads: 'in {n} years',
	// (job 530) the length of a period being drawn, the hint of the line, its ends, the source of a card
	dYear1: '1 year', dYears: '{n} years', dMonth1: '1 month', dMonths: '{n} months', dDay1: '1 day', dDays: '{n} days',
	hint: 'Click: event · Drag: period', earlier: 'earlier', later: 'later', shorten: 'shorten', source: 'Source: {s}', drop: 'Drop a picture here',
	// (job 532) the hint of an empty chronology
	empty: 'Click the line to add an event. Drag along it to add a period',
	// (job 533) the pen's offer on the line and the end of a period tapped after it
	eventAt: 'Event · {date}', periodHere: 'Period from here', tapEnd: 'Tap the end',
	// (job 549) the name of a magnifier
	lens: 'Magnifier · {k}× stretched',
	// (job 550) the end of the line while a child is dragged, its zone and what a release there does
	edgeEnd: 'End of line · {date}', edgeStart: 'Start of line · {date}', extendLine: 'Extend line', releaseLine: 'Release: line +{count}',
	// (job 551) the overview: a dense spot's sign, a magnifier's short name
	cluster: '{range} · {n} events', lensShort: 'Magnifier {k}×',
	// (job 620) the label of a squeezed gap ("12 years later")
	gapLater: '{d} later',
}

/**
 * @param {object} texts translated texts (the keys of TEXTS)
 */
export function setChronoTexts(texts) {
	for (const k of Object.keys(TEXTS)) if (typeof texts?.[k] === 'string') TEXTS[k] = texts[k]
}

/** @return {{bc: string, year1: string, years: string, future: string, ahead1: string, aheads: string}} the texts of a chronology */
export function chronoTexts() {
	return TEXTS
}

/**
 * How a date is shown (card, context bar, axis): a full date in the
 * language's short form, a year as its number, before Christ the bc
 * template with the years (yearsText).
 *
 * @param {string} s a chdate
 * @param {string} [lang] BCP 47 language (default the browser's)
 * @param {string} [bc] the template of a year before Christ ("{n} BC", translated)
 * @return {string} '' for no chdate
 */
export function chLabel(s, lang = dateLanguage(), bc = TEXTS.bc) {
	const p = parseDate(s)
	if (p === null) return ''
	if (p.k === 'b') return bc.replace('{n}', yearsText(p.n, lang))
	if (p.k === 'y') return String(p.y)
	// job 523: the one format of a day (timeFormat.js)
	return formatDay(s, lang)
}

/**
 * (Job 523) A period's dates as one text (the date badge): two full dates
 * as a range (timeFormat.js formatRange), else both labels joined by " – ".
 *
 * @param {string} from a chdate
 * @param {string} to a chdate
 * @param {string} [lang] BCP 47 language
 * @param {number} [thisYear] the current year
 * @return {string}
 */
export function chRange(from, to, lang = dateLanguage(), thisYear = new Date().getFullYear()) {
	if (FULL_RE.test(from ?? '') && FULL_RE.test(to ?? '') && checkDate(from) && checkDate(to)) return formatRange(from, to, lang, thisYear)
	const a = chLabel(from, lang)
	const b = chLabel(to, lang)
	return a === b ? a : a + ' – ' + b
}

const BC_SUFFIX = /^(.*?)\s*(v\.?\s*chr\.?|bce|bc)$/i
/** (Design round 6) a date as written in German: day. month. year */
const DOTTED_RE = /^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{1,4})$/

/**
 * (Design round 6, job 523) A date as a date field shows it to type it
 * again: a full date in German and English as formatDay ("9. Nov. 1989",
 * "Nov 9, 1989"; parseChDate reads it back), in other languages as stored
 * ("1989-11-09"); a year as stored; before Christ as labelled ("44 BC").
 *
 * @param {string} s a chdate
 * @param {string} [lang] the UI language
 * @return {string}
 */
export function chInput(s, lang = 'en') {
	if (typeof s !== 'string') return ''
	if (s.startsWith('-')) return chLabel(s, lang)
	if (!FULL_RE.test(s)) return s
	return inputDay(s, typeof lang === 'string' ? lang.replace(/_/g, '-') : lang)
}
const AD_SUFFIX = /^(.*?)\s*(n\.?\s*chr\.?|ce|ad)$/i
const FACTORS = [
	[/^(mio\.?|millionen|million|millions|m)$/i, 1e6],
	[/^(mrd\.?|milliarden|milliarde|billion|billions|b)$/i, 1e9],
]

/**
 * @param {string} t the number part of a typed year
 * @return {number|null} a whole number of years, null when it is none
 */
function yearsOf(t) {
	const m = /^([\d.,'\s  ]*\d)\s*([a-z.]*)$/i.exec(t.trim())
	if (!m) return null
	const digits = m[1].replace(/[\s  ']/g, '')
	if (m[2] === '') {
		if (!/^\d{1,3}([.,]\d{3})*$|^\d+$/.test(digits)) return null
		return +digits.replace(/[.,]/g, '')
	}
	const f = FACTORS.find(([re]) => re.test(m[2]))
	if (!f) return null
	if (!/^\d+([.,]\d+)?$/.test(digits)) return null
	return Math.round(+digits.replace(',', '.') * f[1])
}

/**
 * A typed date: "YYYY-MM-DD", (design round 6) "D.M.YYYY" as written in
 * German ("9.11.1989", "9. 11. 1989", a year of 1–4 digits), a year ("1492",
 * "44 AD"), "-N", "N BC", "N v. Chr." (any case; thousands separators; with a
 * factor Mio./million/M or Mrd./billion/B also one decimal separator), (job 523) a day with a month name in German or English ("9. Nov. 1989", "Nov 9, 1989").
 *
 * @param {unknown} text what was typed
 * @return {string|null} the chdate, null when it is none
 */
export function parseChDate(text) {
	if (typeof text !== 'string') return null
	const s = text.trim()
	if (s === '' || s.length > 40) return null
	if (FULL_RE.test(s)) return checkDate(s) ? s : null
	const dm = DOTTED_RE.exec(s)
	if (dm) {
		const iso = dm[3].padStart(4, '0') + '-' + dm[2].padStart(2, '0') + '-' + dm[1].padStart(2, '0')
		return +dm[3] >= 1 && checkDate(iso) ? iso : null
	}
	// job 523: a day with a month name ("9. Nov. 1989", "Nov 9, 1989")
	const named = parseNamedDay(s)
	if (named !== null) return named
	if (/^-\d+$/.test(s)) {
		const n = +s.slice(1)
		return n >= 1 && n <= CH_N_MAX ? '-' + n : null
	}
	const bc = BC_SUFFIX.exec(s)
	if (bc) {
		const n = yearsOf(bc[1])
		return n !== null && n >= 1 && n <= CH_N_MAX ? '-' + n : null
	}
	const ad = AD_SUFFIX.exec(s)
	const y = ad ? yearsOf(ad[1]) : /^\d{1,4}$/.test(s) ? +s : null
	return y !== null && y >= 1 && y <= 9999 ? String(y).padStart(4, '0') : null
}

/**
 * @param {unknown} item WireItem
 * @return {boolean} a shape of the kind chEvent or chPeriod
 */
export function isChShape(item) {
	return item?.t === 'shape' && CH_KINDS.includes(item?.data?.kind)
}

/**
 * The stack levels of periods: sorted by the year value of from, then id,
 * each on the lowest level where no period before it still runs (its to
 * after this from; job 626: one may start where another ends, one without
 * a duration holds its date).
 *
 * @param {Array<{id: string, from: string, to: string}>} periods (chdates checked)
 * @return {Map<string, number>} id → level (0 the one next to the line)
 */
export function stackLevels(periods) {
	const list = periods.map((p) => ({ id: p.id, a: yearValue(p.from), b: Math.max(yearValue(p.to), yearValue(p.from) + 1e-3) }))
		.sort((p, q) => p.a - q.a || (p.id < q.id ? -1 : p.id > q.id ? 1 : 0))
	const ends = []
	const out = new Map()
	for (const p of list) {
		let k = ends.findIndex((e) => e <= p.a)
		if (k < 0) {
			k = ends.length
			ends.push(p.b)
		} else ends[k] = p.b
		out.set(p.id, k)
	}
	return out
}

/**
 * The ticks of a line of width W: even, every step-th unit (its label the
 * date of the unit's start, the step so that one and a half of its shown
 * labels fit unitW · step − 8 at about 7 per character); logarithmic, every power of ten of the years back
 * that lies on the line (k: 10^k years; job 513: right of the reference
 * also every power of ten of the years ahead up to W, future: true).
 * (Job 566) A line with its own unit width (uw, data.chUnitW): no cap of the units, steps up to 10^7; a day, week or
 * month line whose single unit is too narrow for its label gets calendar ticks over the whole line instead (as a
 * magnifier has, lensTicks: years, quarters, months, weeks or days, the starts of years and months major, with text).
 *
 * @param {{start: string, unit: string, scale: string, ref?: string}} ch data.ch (checked)
 * @param {number} W width
 * @param {string} today the local date of today
 * @return {Array<{x: number, date?: string, k?: number, future?: true}>}
 */
export function ticks(ch, W, today) {
	const out = []
	if (ch.scale === 'log') {
		const rx = refX(ch, W)
		const dw = decW(ch)
		const pad = padOf(ch)
		for (let k = 0; k <= 12; k++) {
			const x = rx - dw * Math.log10(1 + Math.pow(10, k))
			if (x < pad) break
			out.push({ x, k })
		}
		for (let k = 0; k <= 4 && rx < W - pad; k++) {
			const x = rx + dw * Math.log10(1 + Math.pow(10, k))
			if (x > W - pad) break
			out.push({ x, k, future: true })
		}
		return out
	}
	const pad = padOf(ch)
	const L = lensUnits(ch)
	const own = typeof ch.uw === 'number' && unitW(ch) === ch.uw
	const uw = unitW(ch)
	const n = Math.max(0, Math.min(own ? Infinity : 1500, Math.floor(unitsSpanned(ch, W) + 1e-9)))
	const dateOf = (i) => ch.unit === 'year' ? yearDate(startYear(ch) + i) : isoDay(Math.max(DAY_MIN, Math.min(DAY_MAX, Math.round(dayAtUnits(ch, i)))))
	let longest = 1
	// the shown labels (chLabel), about 7 wide per character; the first one starts at 0, so a step holds one
	// and a half of them
	for (let i = 0; i <= n; i += Math.max(1, Math.floor(n / 20))) longest = Math.max(longest, chLabel(dateOf(i)).length)
	let step = 1
	for (const s of own ? STEPS_OWN : STEPS) {
		step = s
		if (uw * s - 8 >= longest * 7 * 1.5) break
	}
	if (own && step > 1 && ch.unit !== 'year' && n > 0) return gapTicks(ch, W, today, calendarTicks(ch, W, today, L))
	const S = scaleUnits(ch)
	// (job 528) a tick that starts a larger period is major: a decade (step ≥ 10: a century), a January, a month's first tick
	let prev = null
	for (let i = 0; i <= n; i += step) {
		const date = dateOf(i)
		let major
		if (ch.unit === 'year') {
			const y = Math.round(yearValue(date))
			major = ((y % (step >= 10 ? 100 : 10)) + (step >= 10 ? 100 : 10)) % (step >= 10 ? 100 : 10) === 0
		} else if (ch.unit === 'month') {
			major = date.slice(5, 7) === '01'
		} else {
			major = prev === null || prev.slice(0, 7) !== date.slice(0, 7)
		}
		prev = date
		// (job 549) a magnifier has its own ticks
		if (L.some((l) => i >= l.ua - 1e-9 && i < l.ub - 1e-9)) continue
		out.push({ x: pad + uw * stretch(S, i), date, major })
	}
	if (L.length === 0) return gapTicks(ch, W, today, out)
	return gapTicks(ch, W, today, lensTicksOn(ch, W, today, L, out))
}

/** (Job 620) An ordinary tick nearer than this to the tick at a squeezed gap's border is left out. */
export const GAP_TICK_ROOM = 56

/**
 * (Job 620) The ticks of a line with squeezed gaps: none inside a gap, one at each of its borders with the border's
 * date (gap: true), no ordinary one nearer than GAP_TICK_ROOM to a border.
 *
 * @param {object} ch the line
 * @param {number} W its width
 * @param {string} today the local date of today
 * @param {Array<object>} out its ticks
 * @return {Array<object>} the ticks, in order of x when a gap changed them
 */
function gapTicks(ch, W, today, out) {
	const S = scaleUnits(ch)
	const G = gapUnits(ch).filter((g) => S.includes(g))
	if (G.length === 0) return out
	const end = lineEnd(ch, W)
	const edges = []
	const spans = []
	for (const g of G) {
		const x0 = xOf(ch, g.a, W, today)
		const x1 = xOf(ch, g.b, W, today)
		spans.push({ x0, x1 })
		for (const [x, date] of [[x0, g.a], [x1, g.b]]) {
			if (x >= padOf(ch) - 0.5 && x <= end + 0.5) edges.push({ x, date, major: false, text: chLabel(date), gap: true })
		}
	}
	const keep = (t) => !spans.some((p) => t.x > p.x0 && t.x < p.x1) && !edges.some((e) => Math.abs(t.x - e.x) < GAP_TICK_ROOM)
	return [...out.filter(keep), ...edges].sort((p, q) => p.x - q.x)
}

const STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000]
const STEPS_OWN = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 1e4, 2e4, 5e4, 1e5, 2e5, 5e5, 1e6, 2e6, 5e6, 1e7]

/**
 * (Job 566) The calendar ticks of a whole day, week or month line with its own unit width: lensTicks from its start to
 * its end (at most CAL_MAX), those inside a magnifier left to the magnifier's own ticks.
 *
 * @param {object} ch the line
 * @param {number} W its width
 * @param {string} today the local date of today
 * @param {Array<object>} L lensUnits
 * @return {Array<{x: number, date: string, major: boolean, text: string}>}
 */
function calendarTicks(ch, W, today, L) {
	const pad = padOf(ch)
	const end = lineEnd(ch, W)
	const a = dateAt({ ...ch, lens: undefined }, pad, W, today)
	const b = isoDay(Math.min(DAY_MAX, Math.floor(dayAtUnits(ch, unitsSpanned(ch, W))) + 1))
	const out = []
	for (const t of lensTicks(ch, { a, b, k: 1 }, dateLanguage(), CAL_MAX)) {
		const x = xOf(ch, t.date, W, today)
		if (!(x >= pad - 0.5 && x <= end + 0.5)) continue
		if (L.length > 0 && lensAt(ch, x) !== null) continue
		out.push({ ...t, x })
	}
	return L.length === 0 ? out : lensTicksOn(ch, W, today, L, out)
}

/** (Job 566) The most calendar ticks of a whole line. */
const CAL_MAX = 3000

/**
 * @param {object} ch the line
 * @param {number} W its width
 * @param {string} today the local date of today
 * @param {Array<object>} L lensUnits
 * @param {Array<object>} out the ticks outside the magnifiers
 * @return {Array<object>} with the ticks of each magnifier, in order of x
 */
function lensTicksOn(ch, W, today, L, out) {
	const pad = padOf(ch)
	for (const l of L) {
		for (const t of lensTicks(ch, l)) {
			const x = xOf(ch, t.date, W, today)
			if (x >= pad - 0.5 && x <= lineEnd(ch, W) + 0.5) out.push({ ...t, x })
		}
	}
	return out.sort((p, q) => p.x - q.x)
}

/**
 * (Job 549, round 6b "Lupe: Achse") How fine the axis of a magnifier is, by its px per day at 100 %: a year below
 * 14 px every 10 years, below 60 every 5, below 300 every year; a month below 60 quarters, below 400 months; a week
 * below 300 weeks; else days. (Job 566, the calendar ticks of a whole line) a year below 2.8 px every 50 years, below
 * 1.4 every 100, below 0.28 every 500, below 0.14 every 1000.
 *
 * @param {number} px px per day
 * @return {'y1000'|'y500'|'y100'|'y50'|'y10'|'y5'|'y1'|'q'|'m'|'w'|'d'}
 */
export function lensLevel(px) {
	const y = px * YEAR_DAYS
	const m = px * YEAR_DAYS / 12
	const w = px * 7
	if (y < 0.14) return 'y1000'
	if (y < 0.28) return 'y500'
	if (y < 1.4) return 'y100'
	if (y < 2.8) return 'y50'
	if (y < 14) return 'y10'
	if (y < 60) return 'y5'
	if (y < 300) return 'y1'
	if (m < 60) return 'q'
	if (m < 400) return 'm'
	if (w < 300) return 'w'
	return 'd'
}

const PER_DAY = { year: 1 / YEAR_DAYS, month: 12 / YEAR_DAYS, week: 1 / 7, day: 1 }
const YEAR_STEPS = { y1000: 1000, y500: 500, y100: 100, y50: 50, y10: 10, y5: 5, y1: 1 }

/**
 * (Job 549) The ticks inside one magnifier [a, b): years, quarters, months, weeks (Mondays) or days by lensLevel;
 * the start of a year or a month is major. Each carries its short label (text).
 *
 * @param {{unit: string}} ch the line
 * @param {{a: string, b: string, k: number}} l a magnifier (lensUnits)
 * @param {string} [lang] the language of the month names
 * @param {number} [max] (job 566) the most ticks
 * @return {Array<{date: string, major: boolean, text: string}>}
 */
export function lensTicks(ch, l, lang = dateLanguage(), max = 400) {
	const lv = lensLevel(unitW(ch) * l.k * PER_DAY[ch.unit])
	const out = []
	const A = dayValue(l.a)
	const B = dayValue(l.b)
	const ya = Math.floor(yearValue(l.a))
	const yb = Math.ceil(yearValue(l.b))
	if (lv[0] === 'y' || !isAD(l.a)) {
		const st = YEAR_STEPS[lv] ?? 1
		for (let y = Math.ceil(ya / st) * st; y < yb && out.length < max; y += st) {
			const date = yearDate(y)
			if (yearValue(date) >= yearValue(l.a) && yearValue(date) < yearValue(l.b)) out.push({ date, major: true, text: chLabel(date, lang) })
		}
		return out
	}
	const mon = (n) => {
		try {
			return new Intl.DateTimeFormat(lang, { month: 'short', timeZone: 'UTC' }).format(new Date(n * DAY))
		} catch {
			return String(ymd(n).m)
		}
	}
	const monthTick = (n) => {
		const { y, m } = ymd(n)
		return { date: isoDay(n), major: true, text: m === 1 ? String(y) : mon(n) }
	}
	if (lv === 'q' || lv === 'm') {
		const st = lv === 'q' ? 3 : 1
		const s = ymd(A)
		for (let mi = (s.y - 1970) * 12 + s.m - 1; out.length < max; mi++) {
			const n = monthFirst(mi)
			if (n >= B) break
			if (n < A || (mi % st + st) % st !== 0) continue
			out.push(monthTick(n))
		}
		return out
	}
	const de = String(lang).toLowerCase().startsWith('de')
	for (let n = A; n < B && out.length < max; n++) {
		const { d } = ymd(n)
		if (d === 1) out.push(monthTick(n))
		else if (lv === 'd' || (n % 7 + 7 + 3) % 7 === 0) out.push({ date: isoDay(n), major: false, text: de ? d + '.' : String(d) })
	}
	return out
}

/**
 * (Job 530) The start of an even line k units earlier (k < 0: later): a day,
 * week or month line keeps its day (a month line: the 1st of the month), a
 * year line whole years (before Christ "-N").
 *
 * @param {{start: string, unit: string}} ch data.ch (checked, even)
 * @param {number} k whole units
 * @return {string|null} the new start; null before 0001-01-01 (day, week, month), beyond the years
 */
export function shiftStart(ch, k) {
	if (ch.unit === 'year') {
		const y = startYear(ch) - k
		return y > 9999 || 1 - y > CH_N_MAX ? null : yearDate(y)
	}
	if (!isAD(ch.start)) return null
	const s0 = dayValue(ch.start)
	const n = ch.unit === 'day' ? s0 - k : ch.unit === 'week' ? s0 - 7 * k : monthFirst(monthIndex(s0) - k)
	return !Number.isFinite(n) || n < DAY_MIN || n > DAY_MAX ? null : isoDay(n)
}

/**
 * (Job 530) The date at x snapped for making an event or period: an even
 * week or month line to the start of its unit (a week from the line's start,
 * a month its 1st), a day line to the day, a year line to the year; with Alt
 * a week, month or year line to the day (a year after Christ only). A
 * logarithmic line as dateAt.
 *
 * @param {{start: string, unit: string, scale: string, ref?: string}} ch data.ch (checked)
 * @param {number} x relative to the frame's left edge
 * @param {number} W the line's width
 * @param {string} today the local date of today
 * @param {boolean} [alt] Alt held
 * @return {string} a chdate
 */
export function snapAt(ch, x, W, today, alt = false) {
	if (ch.scale === 'log' || !Number.isFinite(x)) return dateAt(ch, x, W, today)
	// (job 549) in a magnifier to the day
	if (lensAt(ch, x) !== null) return dateAt(ch, x, W, today)
	const u = unstretch(scaleUnits(ch), (x - padOf(ch)) / unitW(ch))
	const clampDay = (n) => isoDay(Math.max(DAY_MIN, Math.min(DAY_MAX, Math.round(n))))
	if (ch.unit === 'year') {
		const y = startYear(ch) + u
		const Y = Math.floor(y)
		if (alt && Y >= 1 && Y <= 9999) return clampDay(dayNum(Y, 1, 1) + (y - Y) * yearLen(Y))
		return dateAt(ch, x, W, today)
	}
	if (alt || ch.unit === 'day' || !isAD(ch.start)) return dateAt(ch, x, W, today)
	const s0 = dayValue(ch.start)
	if (ch.unit === 'week') return clampDay(s0 + 7 * Math.round(u))
	return clampDay(monthFirst(monthIndex(s0) + Math.round(u)))
}

/**
 * (Job 530) A date k units of an even line later (k < 0: earlier): a day or
 * week line by days, a month line by months (the day kept, at most the
 * month's last), a year line by years (a full date keeps its day).
 *
 * @param {{unit: string}} ch data.ch (checked)
 * @param {string} s a chdate
 * @param {number} k whole units
 * @return {string|null} the date; null when it leaves the dates of a chronology
 */
export function stepDate(ch, s, k) {
	const p = parseDate(s)
	if (p === null) return null
	if (ch.unit === 'year' || p.k !== 'd') {
		if (p.k === 'd') {
			const { m, d } = ymd(p.day)
			const y = p.y + k
			if (y < 1 || y > 9999) return null
			const last = ymd(dayNum(y, m + 1, 0)).d
			return isoDay(dayNum(y, m, Math.min(d, last)))
		}
		if (ch.unit !== 'year') return null
		const y = Math.floor(yearValue(s)) + k
		return y > 9999 || 1 - y > CH_N_MAX ? null : yearDate(y)
	}
	let n
	if (ch.unit === 'day') n = p.day + k
	else if (ch.unit === 'week') n = p.day + 7 * k
	else {
		const { y, m, d } = ymd(p.day)
		const mi = (y - 1970) * 12 + m - 1 + k
		const first = monthFirst(mi)
		n = first + Math.min(d, monthFirst(mi + 1) - first) - 1
	}
	return !Number.isFinite(n) || n < DAY_MIN || n > DAY_MAX ? null : isoDay(n)
}

/**
 * (Job 583) A date k years later (k < 0: earlier): a full date keeps its day
 * (at most the month's last) and becomes a year before the year 1, a year
 * stays a year (before Christ "-N").
 *
 * @param {string} s a chdate
 * @param {number} k whole years
 * @return {string|null} the date; null when it leaves the dates of a chronology
 */
export function yearsLater(s, k) {
	const p = parseDate(s)
	if (p === null || !Number.isInteger(k)) return null
	const y = (p.k === 'd' ? p.y : Math.floor(yearValue(s))) + k
	if (y > 9999 || 1 - y > CH_N_MAX) return null
	if (p.k !== 'd' || y < 1) return yearDate(y)
	const { m, d } = ymd(p.day)
	return isoDay(dayNum(y, m, Math.min(d, ymd(dayNum(y, m + 1, 0)).d)))
}

/**
 * (Job 583) The years one arrow key moves a date of a logarithmic line: the
 * power of ten of its whole years b from the reference, as the labels step
 * (1 year up to 10 years away, then 10, 100, …). Away from the reference the
 * largest power p ≤ b, towards it the largest p with b − p ≥ p, so a step
 * back undoes a step forth (10 years back: 9, never the reference at once).
 *
 * @param {{ref?: string}} ch data.ch (checked, logarithmic)
 * @param {string} s a chdate (checked)
 * @param {number} dir 1 (later) or −1 (earlier)
 * @param {string} today the local date of today
 * @return {number} whole years, at least 1
 */
export function logStep(ch, s, dir, today) {
	const r = Math.floor(yearValue(refOf(ch, today)))
	const y = Math.floor(yearValue(s))
	const b = Math.abs(r - y)
	const away = b === 0 || (dir > 0) === (y > r)
	let p = 1
	while (away ? p * 10 <= b : b - p * 10 >= p * 10) p *= 10
	return p
}

/**
 * (Job 583) A date one arrow key later (dir 1) or earlier (−1) on its line:
 * an even or "lens" line one unit (stepDate), a logarithmic one logStep years.
 *
 * @param {{unit: string, scale: string, ref?: string}} ch data.ch (checked)
 * @param {string} s a chdate
 * @param {number} dir 1 or −1
 * @param {string} today the local date of today
 * @return {string|null} the date; null when it leaves the dates of a chronology
 */
export function keyStep(ch, s, dir, today) {
	if (ch.scale !== 'log') return stepDate(ch, s, dir)
	return checkDate(s) ? yearsLater(s, dir * logStep(ch, s, dir, today)) : null
}

/**
 * (Job 583) The dates an event or period takes with one arrow key: an event
 * its date one keyStep on; a period both ends by the same step (logarithmic:
 * the smaller of the steps of its ends, its length in years stays), with
 * endOnly its end alone, never before its start.
 *
 * @param {{unit: string, scale: string, ref?: string}} ch data.ch (checked)
 * @param {{kind: string, at?: string, from?: string, to?: string}} d the child's data
 * @param {number} dir 1 or −1
 * @param {boolean} endOnly a period's end only
 * @param {string} today the local date of today
 * @return {{at: string}|{to: string}|{from: string, to: string}|null} null: it cannot go
 */
export function keyDates(ch, d, dir, endOnly, today) {
	if (dir !== 1 && dir !== -1) return null
	if (d?.kind === 'chEvent') {
		const at = keyStep(ch, d.at, dir, today)
		return at === null ? null : { at }
	}
	if (d?.kind !== 'chPeriod' || !checkDate(d.from) || !checkDate(d.to)) return null
	if (endOnly) {
		const to = keyStep(ch, d.to, dir, today)
		return to === null || yearValue(to) < yearValue(d.from) ? null : { to }
	}
	let from
	let to
	if (ch.scale === 'log') {
		const k = dir * Math.min(logStep(ch, d.from, dir, today), logStep(ch, d.to, dir, today))
		from = yearsLater(d.from, k)
		to = yearsLater(d.to, k)
	} else {
		from = stepDate(ch, d.from, dir)
		to = stepDate(ch, d.to, dir)
	}
	return from === null || to === null ? null : { from, to }
}

/**
 * (Job 530) The length of a period as the date badge names it: whole years
 * when it spans one or more, else whole months, else days ("41 years").
 *
 * @param {string} from a chdate
 * @param {string} to a chdate (not before from)
 * @return {string} '' for no dates
 */
export function durationText(from, to) {
	if (!checkDate(from) || !checkDate(to)) return ''
	const T = TEXTS
	const n = (v, one, many) => (v === 1 ? one : many.replace('{n}', String(v)))
	const years = Math.floor(yearValue(to) - yearValue(from) + 1e-9)
	if (years >= 1 || !isAD(from) || !isAD(to)) return n(Math.max(0, years), T.dYear1, T.dYears)
	const days = Math.round(dayValue(to) - dayValue(from))
	const months = Math.floor(days / 30.44 + 1e-9)
	if (months >= 1) return n(months, T.dMonth1, T.dMonths)
	return n(Math.max(0, days), T.dDay1, T.dDays)
}

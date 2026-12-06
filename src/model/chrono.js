/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Chronology (factory job 509), pure and without Konva: a frame with
 * data.ch = {start, unit: "day"|"week"|"month"|"year", scale: "even"|"log",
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
 */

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
export const CH_CARD_H = 72
export const CH_STEM = 48
/** The date line at the top of a card. */
export const CH_DATE_H = 20
/** A period's band and the gap between stacked bands. */
export const CH_BAND_H = 20
export const CH_BAND_GAP = 4
/** The widest future area of a logarithmic line (data.ch.fw; CH_W_MAX of chronoFrame.js). */
export const CH_FW_MAX = 100000
/** The most years before Christ. */
export const CH_N_MAX = 1e11
/** The units of an even line, in the order of the context bar. */
export const CH_UNITS = Object.freeze(['day', 'week', 'month', 'year'])
export const CH_SCALES = Object.freeze(['even', 'log'])
/** The shape kinds of an event and a period. */
export const CH_KINDS = Object.freeze(['chEvent', 'chPeriod'])
export const CH_SIDES = Object.freeze(['above', 'below'])
/** Days of a mean Gregorian year (dates before Christ, years back). */
export const YEAR_DAYS = 365.2425

const FULL_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const YEAR_RE = /^(\d{4})$/
const BC_RE = /^-([1-9]\d{0,11})$/
const DAY = 86400000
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

/**
 * The verdict of the server (Chrono::checkChrono) on data.ch.
 *
 * @param {unknown} ch data.ch
 * @return {boolean}
 */
export function checkChrono(ch) {
	if (!isMap(ch)) return false
	if (Object.keys(ch).some((k) => k !== 'start' && k !== 'unit' && k !== 'scale' && k !== 'ref' && k !== 'fw')) return false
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
	return ch.scale === 'log' && Number.isInteger(ch.fw) ? W - ch.fw : W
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
		return b >= 0 ? rx - CH_DEC_W * Math.log10(1 + b) : rx + CH_DEC_W * Math.log10(1 - b)
	}
	return CH_UNIT_W * unitsOf(ch, s)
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
		// right of the line's end: its end (no future area: the reference)
		// (at most 10^5 years ahead: every date lies before 9999-12-31)
		if (x > rx) return futureAt(R, Math.pow(10, Math.min(5, (Math.min(x, W) - rx) / CH_DEC_W)) - 1)
		let b = Math.pow(10, Math.max(0, (rx - x) / CH_DEC_W)) - 1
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
	const u = x / CH_UNIT_W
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
const TEXTS = { bc: '{n} BC', year1: '1 year ago', years: '{n} years ago', future: 'Future', ahead1: 'in 1 year', aheads: 'in {n} years' }

/**
 * @param {{bc?: string, year1?: string, years?: string, future?: string, ahead1?: string, aheads?: string}} texts translated texts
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
export function chLabel(s, lang = undefined, bc = TEXTS.bc) {
	const p = parseDate(s)
	if (p === null) return ''
	if (p.k === 'b') return bc.replace('{n}', yearsText(p.n, lang))
	if (p.k === 'y') return String(p.y)
	const t = new Date(0)
	t.setUTCFullYear(p.y, ymd(p.day).m - 1, ymd(p.day).d)
	let f
	try {
		f = new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
	} catch (e) {
		f = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
	}
	return f.format(t)
}

const BC_SUFFIX = /^(.*?)\s*(v\.?\s*chr\.?|bce|bc)$/i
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
 * A typed date: "YYYY-MM-DD", a year ("1492", "44 AD"), "-N", "N BC",
 * "N v. Chr." (any case; thousands separators; with a factor Mio./million/M
 * or Mrd./billion/B also one decimal separator).
 *
 * @param {unknown} text what was typed
 * @return {string|null} the chdate, null when it is none
 */
export function parseChDate(text) {
	if (typeof text !== 'string') return null
	const s = text.trim()
	if (s === '' || s.length > 40) return null
	if (FULL_RE.test(s)) return checkDate(s) ? s : null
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
 * each on the lowest level where no period before it still runs (its to at
 * or after this from).
 *
 * @param {Array<{id: string, from: string, to: string}>} periods (chdates checked)
 * @return {Map<string, number>} id → level (0 on the line)
 */
export function stackLevels(periods) {
	const list = periods.map((p) => ({ id: p.id, a: yearValue(p.from), b: yearValue(p.to) }))
		.sort((p, q) => p.a - q.a || (p.id < q.id ? -1 : p.id > q.id ? 1 : 0))
	const ends = []
	const out = new Map()
	for (const p of list) {
		let k = ends.findIndex((e) => e < p.a)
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
 * labels fit CH_UNIT_W · step − 8 at about 7 per character); logarithmic, every power of ten of the years back
 * that lies on the line (k: 10^k years; job 513: right of the reference
 * also every power of ten of the years ahead up to W, future: true).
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
		for (let k = 0; k <= 12; k++) {
			const x = rx - CH_DEC_W * Math.log10(1 + Math.pow(10, k))
			if (x < 0) break
			out.push({ x, k })
		}
		for (let k = 0; k <= 4 && rx < W; k++) {
			const x = rx + CH_DEC_W * Math.log10(1 + Math.pow(10, k))
			if (x > W) break
			out.push({ x, k, future: true })
		}
		return out
	}
	const n = Math.max(0, Math.min(1500, Math.floor(W / CH_UNIT_W + 1e-9)))
	const dateOf = (i) => ch.unit === 'year' ? yearDate(startYear(ch) + i) : isoDay(Math.max(DAY_MIN, Math.min(DAY_MAX, Math.round(dayAtUnits(ch, i)))))
	let longest = 1
	// the shown labels (chLabel), about 7 wide per character; the first one starts at 0, so a step holds one
	// and a half of them
	for (let i = 0; i <= n; i += Math.max(1, Math.floor(n / 20))) longest = Math.max(longest, chLabel(dateOf(i)).length)
	let step = 1
	for (const s of [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000]) {
		step = s
		if (CH_UNIT_W * s - 8 >= longest * 7 * 1.5) break
	}
	for (let i = 0; i <= n; i += step) out.push({ x: i * CH_UNIT_W, date: dateOf(i) })
	return out
}

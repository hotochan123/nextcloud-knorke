/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Building blocks of the project plan and the chronology (job 523, design
 * round 6 step 0), pure:
 * - the one date format per language for the canvas, the date badge and the
 *   date fields: formatDay ("9. Nov. 1989" / "Nov 9, 1989"), formatRange
 *   ("8.–26. Feb." / "Feb 8–26"), inputDay (what a date field shows) and
 *   parseNamedDay (a typed date with a month name, German or English)
 * - the language they follow (setDateLanguage: the UI language, set when a
 *   board session starts; else the browser's)
 * - the zoom rule: readable (text only from TEXT_MIN_SCREEN_PX screen px, a
 *   frame title from TITLE_MIN_SCREEN_PX)
 */

/** Text below this size on the screen (px) is not drawn. */
export const TEXT_MIN_SCREEN_PX = 7
/** A frame title stays down to this size on the screen (px). */
export const TITLE_MIN_SCREEN_PX = 5

/**
 * @param {number} fontSize font size (world)
 * @param {number} scale camera scale
 * @param {number} [min] smallest size on the screen (px)
 * @return {boolean} the text is drawn at that scale
 */
export function readable(fontSize, scale, min = TEXT_MIN_SCREEN_PX) {
	return fontSize * scale >= min - 1e-9
}

/** The language of the dates; undefined: the browser's. */
let LANG

/**
 * @param {string|undefined} lang the UI language (Nextcloud "de", "de_DE", "en_GB", …)
 */
export function setDateLanguage(lang) {
	LANG = typeof lang === 'string' && lang !== '' ? lang.replace(/_/g, '-') : undefined
}

/** @return {string|undefined} the language of the dates */
export function dateLanguage() {
	return LANG
}

const FORMATS = new Map()

/**
 * @param {string|undefined} lang BCP 47 language
 * @param {object} o Intl options (timeZone UTC added)
 * @return {Intl.DateTimeFormat} that language's format, else its base language's, else English
 */
function fmt(lang, o) {
	const key = String(lang) + JSON.stringify(o)
	let f = FORMATS.get(key)
	if (f) return f
	for (const l of [lang, typeof lang === 'string' ? lang.split('-')[0] : undefined, 'en']) {
		try {
			f = new Intl.DateTimeFormat(l, { ...o, timeZone: 'UTC' })
			break
		} catch (e) {
			// next one
		}
	}
	FORMATS.set(key, f)
	return f
}

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/

/**
 * @param {unknown} iso "YYYY-MM-DD"
 * @return {{y: number, m: number, d: number, t: Date}|null} a valid calendar day of the years 1–9999
 */
function partsOf(iso) {
	const m = typeof iso === 'string' ? ISO_RE.exec(iso) : null
	if (!m) return null
	const y = +m[1]
	const mo = +m[2]
	const d = +m[3]
	if (y < 1 || mo < 1 || mo > 12 || d < 1) return null
	const t = new Date(0)
	t.setUTCFullYear(y, mo - 1, d)
	if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return null
	return { y, m: mo, d, t }
}

const DAY_O = { day: 'numeric', month: 'short', year: 'numeric' }
const DM_O = { day: 'numeric', month: 'short' }

/**
 * A day in the language's short form: "9. Nov. 1989", "Nov 9, 1989".
 *
 * @param {string} iso "YYYY-MM-DD"
 * @param {string} [lang] BCP 47 language (default dateLanguage())
 * @param {boolean} [year] with the year
 * @return {string} '' for no date
 */
export function formatDay(iso, lang = LANG, year = true) {
	const p = partsOf(iso)
	return p === null ? '' : fmt(lang, year ? DAY_O : DM_O).format(p.t)
}

/**
 * A range of days, end inclusive, swapped when it runs backwards: within a
 * month "8.–26. Feb." / "Feb 8–26", within a year "18. Jan. – 5. Feb." /
 * "Jan 18 – Feb 5", else both days in full joined by " – ". The year is left
 * out when both days lie in the current year.
 *
 * @param {string} a "YYYY-MM-DD"
 * @param {string} b "YYYY-MM-DD"
 * @param {string} [lang] BCP 47 language (default dateLanguage())
 * @param {number} [thisYear] the current year
 * @return {string} '' when a date is none
 */
export function formatRange(a, b, lang = LANG, thisYear = new Date().getFullYear()) {
	let p = partsOf(a)
	let q = partsOf(b)
	if (p === null || q === null) return ''
	if (p.t > q.t) [p, q] = [q, p]
	const year = !(p.y === thisYear && q.y === thisYear)
	if (p.t.getTime() === q.t.getTime()) return fmt(lang, year ? DAY_O : DM_O).format(q.t)
	if (p.y === q.y && p.m === q.m) {
		// the second day's form, its day replaced by "a–b" (German "8.–26": the day's own dot kept)
		const parts = fmt(lang, year ? DAY_O : DM_O).formatToParts(q.t)
		const i = parts.findIndex((x) => x.type === 'day')
		if (i >= 0) {
			const dot = parts[i + 1]?.type === 'literal' && parts[i + 1].value.startsWith('.') ? '.' : ''
			return parts.map((x, k) => (k === i ? p.d + dot + '–' + x.value : x.value)).join('')
		}
	}
	if (p.y === q.y) return fmt(lang, DM_O).format(p.t) + ' – ' + fmt(lang, year ? DAY_O : DM_O).format(q.t)
	return fmt(lang, DAY_O).format(p.t) + ' – ' + fmt(lang, DAY_O).format(q.t)
}

/**
 * @param {string|undefined} lang a language
 * @return {boolean} German or English: their month names are read back (parseNamedDay)
 */
function namedLang(lang) {
	return /^(de|en)(\b|-|$)/i.test(String(lang ?? ''))
}

/**
 * What a date field shows of a full day to type it again: in German and
 * English formatDay (parseNamedDay reads it back), in other languages the
 * stored "YYYY-MM-DD".
 *
 * @param {string} iso "YYYY-MM-DD"
 * @param {string} [lang] the UI language (default dateLanguage())
 * @return {string}
 */
export function inputDay(iso, lang = LANG) {
	if (partsOf(iso) === null) return typeof iso === 'string' ? iso : ''
	// Nextcloud writes "de_DE"
	const l = typeof lang === 'string' ? lang.replace(/_/g, '-') : undefined
	return namedLang(l ?? (typeof navigator !== 'undefined' ? navigator.language : 'en')) ? formatDay(iso, l) : iso
}

/** Month names (German and English, long, short, with umlaut or ae), lower case without a dot → 1–12. */
const MONTHS = (() => {
	const m = new Map()
	const add = (names, i) => {
		for (const n of names) m.set(n, i)
	}
	add(['jan', 'januar', 'january', 'jän', 'jänner', 'jaen'], 1)
	add(['feb', 'febr', 'februar', 'february'], 2)
	add(['mär', 'märz', 'maerz', 'mrz', 'mar', 'march'], 3)
	add(['apr', 'april'], 4)
	add(['mai', 'may'], 5)
	add(['jun', 'juni', 'june'], 6)
	add(['jul', 'juli', 'july'], 7)
	add(['aug', 'august'], 8)
	add(['sep', 'sept', 'september'], 9)
	add(['okt', 'oct', 'oktober', 'october'], 10)
	add(['nov', 'november'], 11)
	add(['dez', 'dec', 'dezember', 'december'], 12)
	return m
})()

const DMY_RE = /^(\d{1,2})\.?\s*([a-zäöü]+)\.?\s*,?\s*(\d{1,4})$/i
const MDY_RE = /^([a-zäöü]+)\.?\s*(\d{1,2})(?:st|nd|rd|th)?\.?\s*,?\s+(\d{1,4})$/i

/**
 * A typed day with a month name, German or English, in any case: "9. Nov.
 * 1989", "9. November 1989", "9 Nov 1989", "Nov 9, 1989", "November 9 1989",
 * "3. Mai 2027", "3. Maerz 2027" (also with the spaces Intl writes).
 *
 * @param {unknown} text what was typed
 * @return {string|null} "YYYY-MM-DD", null when it is no such day
 */
export function parseNamedDay(text) {
	if (typeof text !== 'string') return null
	const s = text.replace(/[\u00a0\u202f\u2009]/g, ' ').trim().replace(/\s+/g, ' ')
	const a = DMY_RE.exec(s)
	const b = a ? null : MDY_RE.exec(s)
	if (!a && !b) return null
	const d = +(a ? a[1] : b[2])
	const mo = MONTHS.get((a ? a[2] : b[1]).toLowerCase())
	const y = +(a ? a[3] : b[3])
	if (mo === undefined) return null
	const iso = String(y).padStart(4, '0') + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0')
	return partsOf(iso) === null ? null : iso
}

/**
 * (Zoom rule) The level a scale-sensitive node of a project plan or a
 * chronology is built at (nodes/frame.js, nodes/shape.js levelOf): 0 while
 * all its text is readable, else ZOOM_LEVEL_BASE plus the scale in
 * thousandths, which shownAt reads back.
 */
export const ZOOM_LEVEL_BASE = 1000

/**
 * @param {number} scale camera scale
 * @return {number} the level of that scale (ZOOM_LEVEL_BASE + thousandths)
 */
export function zoomLevel(scale) {
	return ZOOM_LEVEL_BASE + Math.max(0, Math.round(scale * 1000))
}

/**
 * @param {number} level a node's level: 0 (everything), 1 (LOD 1: no text) or a zoomLevel
 * @param {number} size font size (world)
 * @param {number} [min] smallest size on the screen (px)
 * @return {boolean} a text of that size is drawn at that level
 */
export function shownAt(level, size, min = TEXT_MIN_SCREEN_PX) {
	if (level === 0) return true
	if (level < ZOOM_LEVEL_BASE) return false
	return readable(size, (level - ZOOM_LEVEL_BASE) / 1000, min)
}

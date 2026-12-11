/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * The views of a project plan and a chronology beside the board (factory
 * job 534, design round 6 Z2, C2, C3, A8), pure and without the DOM: the
 * view itself is components/TimeView.vue (a lazy part), only this tab's
 * choice; nothing here makes an op.
 *
 * - planTableRows: the plan as a table, one group per row (its name and
 *   colour), one line per bar and milestone in the order of the CSV
 *   (timelineFrame.js timelineCsv: start, then y), with its name, start,
 *   end as shown (F4) and duration in units
 * - chronoRead: a chronology's events (by date) and periods with what the
 *   views show of them (texts, category and its tones, picture, source)
 * - lanesLayout: C2, one lane per category (and "No category" when an
 *   event has none), x as on the board (chrono.js xOf, also logarithmic)
 *   right of a head, a text that would run into the one before on its side
 *   goes under the line (drawC2 of the design)
 * - verticalLayout: C3, the events top to bottom; between two the room
 *   min(GAP_MAX, GAP_PER_YEAR · years), over GAP_LABEL_YEARS years a label
 *   "n years later"; each period colours the line from its first to its
 *   last event, a period without an event inside is one line of its own;
 *   (job 554, design round 6b step 11) on the phone an event of a dense
 *   spot is a compact row, and in a magnifier the months stand left of the
 *   line on a grey strip
 */
import { chLabel, chRange, checkDate, isChShape, localToday, parseDate, ticks, xOf, yearValue, yearsText } from './chrono.js'
import { catsOf, chronoLine, eventSize, eventTexts, isChrono, lineOfData, lineYOf, shownPlaces } from './chronoFrame.js'
import { sourceLink } from './chronoEdit.js'
import { NO_CAT, bigCardInk, denseSpots } from './chronoView.js'
import { isTimeline, laneBands, laneHeadW, laneMembers } from './lanes.js'
import { isLocked } from './locks.js'
import { lineWidth, rowColor } from './planView.js'
import { plainText } from './richText.js'
import { boldLineWidth } from './text.js'
import { dateLanguage } from './timeFormat.js'
import { TL_UNIT_W, barDates, isTlShape, milestoneDate, shownEnd } from './timeline.js'
import { PALETTE, frameStroke, shownColor } from './tokens.js'

/** C3: room per year between two events, at most GAP_MAX; a label over GAP_LABEL_YEARS years. */
export const GAP_PER_YEAR = 4
export const GAP_MAX = 70
export const GAP_LABEL_YEARS = 8
/** (Job 554) C3 on the phone: a compact row's height; a magnifier's strip names itself from this many rows. */
export const COMPACT_ROW_H = 48
export const LENS_LABEL_ROWS = 3
/** C2: the head, the lanes' top, one lane's height, the room under the lanes for the years. */
export const LANE_HEAD = 150
export const LANE_TOP = 76
export const LANE_H = 116
export const LANE_FOOT = 48
/** C2: a text starts LANE_TEXT_DX right of its point; a picture LANE_PIC_H high; texts closer than LANE_KEEP flip. */
export const LANE_TEXT_DX = 12
export const LANE_PIC_H = 48
export const LANE_KEEP = 10
/** C2: the brackets' line under the lanes, one more level higher. */
export const LANE_BRACKET_DY = 30
export const LANE_BRACKET_STEP = 26

const tonesOf = (key) => {
	const p = PALETTE.find((e) => e.key === key)
	return p ? { light: p.light, strong: p.strong } : NO_CAT
}

/**
 * @param {object} model SceneModel (get, has, abs, childrenOf)
 * @param {string} id a project plan
 * @return {{id: string, unit: string, locked: boolean,
 *   groups: Array<{key: string, title: string, light: string, strong: string,
 *   entries: Array<{id: string, kind: 'bar'|'ms', name: string, start: string, end: (string|null), units: (number|null), locked: boolean}>}>}|null}
 *   null for no plan; start and end as ISO days (a milestone: end null), units the bar's width in units
 */
export function planTableRows(model, id) {
	const it = model?.has?.(id) ? model.get(id) : null
	if (!isTimeline(it)) return null
	const a = model.abs(id)
	if (!a) return null
	const tl = it.data.tl
	const x0 = a.x + laneHeadW(it, a.w)
	const bands = laneBands(it, a.h)
	const members = laneMembers(model, id, bands)
	const locked = isLocked(it)
	const groups = bands.map((b, i) => {
		const rows = []
		for (const cid of members.get(b.key) ?? []) {
			const c = model.get(cid)
			if (!isTlShape(c) || c.parent !== id) continue
			const ca = model.abs(cid)
			if (!ca || !Number.isFinite(ca.x) || !Number.isFinite(ca.w)) continue
			const box = { x: ca.x, w: ca.w }
			const name = plainText(typeof c.data.text === 'string' ? c.data.text : '').replace(/\s*\n\s*/g, ' ').trim()
			const own = locked || isLocked(c)
			if (c.data.kind === 'tlMilestone') {
				const d = milestoneDate(tl, box, x0)
				rows.push({ from: d.from, y: ca.y, e: { id: cid, kind: 'ms', name, start: d.date, end: null, units: null, locked: own } })
			} else {
				const d = barDates(tl, box, x0)
				rows.push({ from: d.from, y: ca.y, e: { id: cid, kind: 'bar', name, start: d.start, end: shownEnd(tl, d.start, d.end), units: Math.round(ca.w / TL_UNIT_W * 100) / 100, locked: own } })
			}
		}
		rows.sort((p, q) => p.from - q.from || p.y - q.y)
		const color = rowColor(i)
		return { key: b.key, title: b.title, light: color.light, strong: color.strong, entries: rows.map((r) => r.e) }
	})
	return { id, unit: tl.unit, locked, groups }
}

/**
 * @param {string} at a chdate
 * @param {string} [lang] the language
 * @return {string} its year as the vertical view writes it: the year, before Christ as chLabel ("44 BC")
 */
export function yearLabel(at, lang = undefined) {
	const p = parseDate(at)
	if (p === null) return ''
	if (p.k === 'b') return chLabel(at, lang)
	return String(p.y)
}

/**
 * @param {object} model SceneModel
 * @param {string} id a chronology
 * @param {{today: string, lang?: string}} o today's local date, the language of the dates
 * @return {{id: string, ch: object, W: number, cats: object[],
 *   events: Array<{id: string, at: string, y: number, top: number, label: string, year: string, kind: string, title: string, text: string,
 *     cat: ({id: string, name: string}|null), light: string, strong: string, icon: (string|null), img: (string|null), imgR: number,
 *     src: string, link: (string|null)}>,
 *   periods: Array<{id: string, from: string, to: string, a: number, b: number, name: string, range: string, light: string, strong: string,
 *     bracket: boolean, level: number}>}|null} null for no chronology; events by date (then by their y on the board);
 *   (job 554) each event also with dense (it lies in a dense spot, as on the board), spot (the index of that spot), lens (the index of the
 *   magnifier of a "lens" line its date lies in, else null) and month (monthLabel)
 */
export function chronoRead(model, id, o) {
	const it = model?.has?.(id) ? model.get(id) : null
	if (!isChrono(it)) return null
	const a = model.abs(id)
	if (!a) return null
	const ch = lineOfData(it.data)
	// (job 554) the dense spots as the board finds them, the magnifiers of a "lens" line
	const dense = denseSpots(model, id, o?.today ?? localToday())
	// (job 587) prepared once: each event finds its magnifier by a binary search
	const lensAt = lensFinder(ch.scale === 'lens' ? (chronoLine(model, id).lens ?? []) : [])
	const cats = catsOf(ch).map((c) => ({ ...c, ...tonesOf(c.color) }))
	const byId = new Map(cats.map((c) => [c.id, c]))
	const events = []
	const pers = []
	for (const cid of model.childrenOf(id) ?? []) {
		const c = model.get(cid)
		if (!isChShape(c) || c.parent !== id) continue
		if (c.data.kind === 'chEvent') {
			if (!checkDate(c.data.at)) continue
			const size = eventSize(c.data)
			const lines = plainText(typeof c.data.text === 'string' ? c.data.text : '').split('\n').map((l) => l.trim()).filter((l) => l !== '')
			const t = eventTexts(c.data)
			const cat = byId.get(c.data.cat) ?? null
			const src = typeof c.data.src === 'string' ? c.data.src.trim() : ''
			events.push({
				id: cid, at: c.data.at, y: yearValue(c.data.at), top: Number.isFinite(c.y) ? c.y : 0,
				label: chLabel(c.data.at, o?.lang), year: yearLabel(c.data.at, o?.lang), kind: size.kind,
				// a card shows its whole text in one line as its title; the sheet its first line and the rest
				title: t.title, head: lines[0] ?? '', text: lines.slice(1).join('\n'),
				cat: cat ? { id: cat.id, name: cat.name } : null, light: cat ? cat.light : NO_CAT.light, strong: cat ? cat.strong : NO_CAT.strong,
				icon: typeof c.data.icon === 'string' && c.data.icon !== 'circle' ? c.data.icon : null,
				img: size.pic ?? null, imgR: size.w > 0 && size.ph > 0 ? size.ph / size.w : 0.75,
				src, link: sourceLink(src),
				dense: dense.has(cid), spot: dense.get(cid) ?? null, lens: lensAt(c.data.at), month: monthLabel(c.data.at, o?.lang),
			})
		} else if (checkDate(c.data.from) && checkDate(c.data.to)) {
			pers.push({ id: cid, c })
		}
	}
	events.sort((p, q) => p.y - q.y || p.top - q.top || (p.id < q.id ? -1 : p.id > q.id ? 1 : 0))
	// (job 567) as the board draws them (chronoFrame.js shownPlaces)
	const pl = shownPlaces(pers.map(({ id: pid, c }) => ({ id: pid, from: c.data.from, to: c.data.to, display: c.data.display, y: c.y, h: c.h })), lineYOf(it.data, a.h))
	const periods = pers.map(({ id: pid, c }) => {
		const fill = typeof c.style?.fill === 'string' ? c.style.fill : '#b3e8b3'
		const ya = yearValue(c.data.from)
		const yb = yearValue(c.data.to)
		const place = pl.places.get(pid) ?? { bracket: false, level: 0 }
		return {
			id: pid, from: c.data.from, to: c.data.to, a: Math.min(ya, yb), b: Math.max(ya, yb),
			name: plainText(typeof c.data.text === 'string' ? c.data.text : '').split('\n').map((l) => l.trim()).filter((l) => l !== '').join(' '),
			range: chRange(c.data.from, c.data.to, o?.lang), light: shownColor(fill), strong: frameStroke(fill), bracket: place.bracket, level: place.level,
		}
	}).sort((p, q) => p.a - q.a || p.b - q.b)
	return { id, ch, W: a.w, cats, events, periods }
}

/**
 * (Job 587) The magnifier of a date, prepared once for a line: the year values of the ranges are read once, and a
 * date finds its range by a binary search (the ranges of lensOf lie in order and never overlap). Ranges that do
 * overlap are searched one by one in the order of the list, the first that holds the date wins, as before job 587.
 *
 * @param {Array<{a: string, b: string}>} lenses the magnifiers of a line (chronoLine)
 * @return {function(string): (number|null)} (job 554) for a chdate the index of the magnifier [a, b) it lies in
 */
export function lensFinder(lenses) {
	const R = []
	;(Array.isArray(lenses) ? lenses : []).forEach((l, i) => {
		if (!checkDate(l?.a) || !checkDate(l?.b)) return
		const a = yearValue(l.a)
		const b = yearValue(l.b)
		if (b > a) R.push({ i, a, b })
	})
	if (R.length === 0) return () => null
	const S = R.slice().sort((p, q) => p.a - q.a)
	if (S.some((r, n) => n > 0 && r.a < S[n - 1].b)) {
		return (at) => {
			if (!checkDate(at)) return null
			const y = yearValue(at)
			const hit = R.find((r) => y >= r.a && y < r.b)
			return hit ? hit.i : null
		}
	}
	return (at) => {
		if (!checkDate(at)) return null
		const y = yearValue(at)
		// the last range that starts at or before the date
		let lo = 0
		let hi = S.length
		while (lo < hi) {
			const mid = (lo + hi) >> 1
			if (S[mid].a <= y) lo = mid + 1
			else hi = mid
		}
		return lo > 0 && y < S[lo - 1].b ? S[lo - 1].i : null
	}
}

/** (Job 587) The month formats made so far, by language and kind: making one costs more than a thousand uses. */
const MONTH_FORMATS = new Map()

/**
 * @param {string|undefined} lang the language
 * @param {'short'|'long'} kind "Nov" or "Nov 1990"
 * @return {Intl.DateTimeFormat} that language's format, English for a language Intl does not take
 */
function monthFormat(lang, kind) {
	const key = kind + '|' + String(lang)
	let f = MONTH_FORMATS.get(key)
	if (!f) {
		const opt = { month: 'short', ...(kind === 'long' ? { year: 'numeric' } : {}), timeZone: 'UTC' }
		try {
			f = new Intl.DateTimeFormat(lang, opt)
		} catch {
			f = new Intl.DateTimeFormat('en', opt)
		}
		MONTH_FORMATS.set(key, f)
	}
	return f
}

/**
 * @param {string} at a chdate
 * @param {string} [lang] the language
 * @return {{key: number, year: number, short: string, long: string}|null} (job 554) its month as the phone's
 *   magnifier writes it ("Nov", with the year "Jan 1990"); null for a date without a month
 */
export function monthLabel(at, lang = dateLanguage()) {
	const p = parseDate(at)
	if (p === null || p.k !== 'd') return null
	const d = new Date(Date.UTC(2000, 0, 1))
	const [y, m, day] = at.split('-').map(Number)
	d.setUTCFullYear(y, m - 1, day)
	return { key: y * 12 + m - 1, year: y, short: monthFormat(lang, 'short').format(d), long: monthFormat(lang, 'long').format(d) }
}

/**
 * C2: one lane per category of the chronology (its order), then "No
 * category" when an event has none; a lane without events stays.
 *
 * @param {object} read chronoRead
 * @param {{today: string, noCat: string, lang?: string, bc?: string}} o today, the name of the lane without category
 * @return {{width: number, height: number, lanes: Array<{key: string, name: string, light: string, strong: string, y: number}>,
 *   events: Array<{id: string, x: number, y: number, below: boolean, r: number, tx: number, ty: number, picW: number}>,
 *   bands: Array<{id: string, x: number, w: number, name: string, light: string, strong: string}>,
 *   brackets: Array<{id: string, x: number, w: number, y: number, text: string, strong: string}>,
 *   ticks: Array<{x: number, label: string, major: boolean}>}}
 */
export function lanesLayout(read, o) {
	const keys = read.cats.map((c) => ({ key: c.id, name: c.name, light: c.light, strong: c.strong }))
	if (read.events.some((e) => e.cat === null)) keys.push({ key: '', name: o.noCat, light: NO_CAT.light, strong: NO_CAT.strong })
	const lanes = keys.map((k, i) => ({ ...k, y: LANE_TOP + i * LANE_H + LANE_H / 2 - 10 }))
	const at = (s) => {
		const x = xOf(read.ch, s, read.W, o.today)
		return LANE_HEAD + Math.max(0, Math.min(read.W, Number.isFinite(x) ? x : 0))
	}
	const events = []
	for (const lane of lanes) {
		let endA = -Infinity
		let endB = -Infinity
		for (const e of read.events) {
			if ((e.cat?.id ?? '') !== lane.key) continue
			const x = at(e.at)
			const picW = e.img ? Math.round(LANE_PIC_H / e.imgR) + 8 : 0
			const lw = Math.max(boldLineWidth(e.title, 14), lineWidth(e.label, 12)) + picW
			const below = x < endA + LANE_KEEP && x >= endB + LANE_KEEP
			if (below) endB = x + LANE_TEXT_DX + lw
			else endA = x + LANE_TEXT_DX + lw
			events.push({ id: e.id, x, y: lane.y, below, r: e.kind === 'big' ? 9 : 7, tx: x + LANE_TEXT_DX, ty: below ? lane.y + 20 : lane.y - 36, picW })
		}
	}
	const n = Math.max(1, lanes.length)
	const levels = read.periods.filter((p) => p.bracket).reduce((m, p) => Math.max(m, p.level + 1), 0)
	const height = LANE_TOP + n * LANE_H + LANE_FOOT + levels * LANE_BRACKET_STEP
	const bands = []
	const brackets = []
	for (const p of read.periods) {
		const x0 = at(p.from)
		const x1 = at(p.to)
		const x = Math.min(x0, x1)
		const w = Math.max(2, Math.abs(x1 - x0))
		if (p.bracket) brackets.push({ id: p.id, x, w, y: height - LANE_BRACKET_DY - p.level * LANE_BRACKET_STEP, text: p.name === '' ? p.range : p.name + ' · ' + p.range, strong: p.strong })
		else bands.push({ id: p.id, x, w, name: p.name, light: p.light, strong: p.strong })
	}
	const tk = ticks(read.ch, read.W, o.today).map((t) => ({
		x: LANE_HEAD + t.x,
		label: t.date !== undefined ? chLabel(t.date, o.lang) : yearsText(Math.pow(10, t.k), o.lang),
		major: t.major === true,
	}))
	const right = Math.max(read.W, ...events.map((e) => e.tx - LANE_HEAD + 200))
	return { width: LANE_HEAD + right, height, lanes, events, bands, brackets, ticks: tk }
}

/** (Job 555) The text colour of a key event's card on its tone: since job 560 in chronoView.js, shared with the board. */
export { bigCardInk }

/**
 * C3: the rows of the vertical view: an event, before it the room to the
 * one before (min(GAP_MAX, GAP_PER_YEAR · years)), over GAP_LABEL_YEARS
 * years as a row "gap" of its own with the rounded years; a period without
 * an event inside as a row "period" where its start lies. Each event and
 * gap row carries the period that colours its part of the line (the first
 * period by start whose first to last event holds it) and whether it starts
 * there.
 *
 * (Job 554, design round 6b step 11) On the phone (o.compact) an event of a
 * dense spot (read: dense) that is no key event and no picture card is a
 * compact row (COMPACT_ROW_H), and within a dense spot no room for the time
 * between two events; on a "lens" line the rows from the first to the last
 * event of a magnifier carry its index (lens, the grey strip), each event
 * there its month (only where it changes; with the year in its first row and
 * where the year changes) instead of its year, the last row of a strip of LENS_LABEL_ROWS
 * or more rows the strip's name (lensLabel).
 *
 * @param {object} read chronoRead
 * @param {{compact?: boolean}} [o] compact: the phone
 * @return {Array<{t: 'event', ev: object, space: number, band: (object|null), first: boolean, compact: boolean,
 *   tight: boolean, month: (string|null), lens: (number|null), lensFirst: boolean, lensLast: boolean, lensLabel: boolean}
 *   |{t: 'gap', n: number, space: number, band: (object|null), lens: (number|null)}|{t: 'period', p: object, lens: (number|null)}>}
 *   tight: a compact row right after a compact row (no room above it)
 */
export function verticalLayout(read, o = {}) {
	const phone = o.compact === true
	const evs = read.events
	const spans = []
	const alone = []
	for (const p of read.periods) {
		let first = -1
		let last = -1
		evs.forEach((e, i) => {
			if (e.y >= p.a && e.y <= p.b) {
				if (first < 0) first = i
				last = i
			}
		})
		if (first < 0) alone.push(p)
		else spans.push({ p, first, last })
	}
	const bandAt = (i, between) => {
		for (const s of spans) {
			if (between ? (s.first < i && i <= s.last) : (s.first <= i && i <= s.last)) return s
		}
		return null
	}
	const rows = []
	let k = 0
	const flush = (y) => {
		while (k < alone.length && alone[k].a <= y) rows.push({ t: 'period', p: alone[k++] })
	}
	const isCompact = (e) => phone && e.dense === true && e.kind !== 'big' && e.kind !== 'image'
	evs.forEach((e, i) => {
		flush(e.y)
		let space = 0
		const compact = isCompact(e)
		const same = i > 0 && phone && e.dense === true && evs[i - 1].dense === true && e.spot === evs[i - 1].spot
		if (same) {
			// (job 554) within one dense spot the rows follow each other; two spots keep the time between them
		} else if (i > 0) {
			const g = e.y - evs[i - 1].y
			space = Math.min(GAP_MAX, GAP_PER_YEAR * Math.max(0, g))
			if (g > GAP_LABEL_YEARS) {
				const s = bandAt(i, true)
				rows.push({ t: 'gap', n: Math.round(g), space, band: s ? s.p : null })
				space = 0
			}
		}
		const s = bandAt(i, false)
		rows.push({ t: 'event', ev: e, space, band: s ? s.p : null, first: s !== null && s.first === i, compact, tight: compact && same && isCompact(evs[i - 1]) })
	})
	flush(Infinity)
	// (job 554) the magnifiers on the phone: the strip from the first to the last event of each, the months
	const inLens = (r) => (phone && read.ch?.scale === 'lens' && r.t === 'event' && Number.isInteger(r.ev.lens) ? r.ev.lens : null)
	for (const r of rows) Object.assign(r, r.t === 'event' ? { month: null, lens: null, lensFirst: false, lensLast: false, lensLabel: false } : { lens: null })
	const ends = new Map()
	rows.forEach((r, i) => {
		const l = inLens(r)
		if (l === null) return
		const e = ends.get(l)
		if (e) e.last = i
		else ends.set(l, { first: i, last: i })
	})
	for (const [l, { first, last }] of ends) {
		let prev = null
		for (let i = first; i <= last; i++) {
			const r = rows[i]
			r.lens = l
			if (r.t !== 'event') continue
			const m = r.ev.month
			if (m) {
				if (prev === null || m.key !== prev.key) r.month = prev === null || m.year !== prev.year ? m.long : m.short
				prev = m
			} else r.month = r.ev.year
		}
		rows[first].lensFirst = true
		rows[last].lensLast = true
		rows[last].lensLabel = last - first + 1 >= LENS_LABEL_ROWS
	}
	return rows
}


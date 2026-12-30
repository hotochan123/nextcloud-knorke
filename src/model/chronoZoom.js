/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Factory job 551, design round 6b step 9) The zoom steps of a chronology, pure:
 *
 * - from CARD_STEP (60 %) its cards, as laid out (chronoFrame.js layoutOps);
 * - from LABEL_STEP (25 %, job 651: was 35 %) up to CARD_STEP a label per event in screen size (title 12 bold, cut at 150 px with "…",
 *   date 11, a picture card's picture as a preview 26 high; job 651: below SHORT_STEP, 35 %, the name alone, cut at
 *   120 px), one row above and one below the line like the cards (labelLayout);
 * - below LABEL_STEP an overview (overviewLayout): a strip of density above the line (a stack of boxes per year, a
 *   quarter in a magnifier …) and, in one row above it, the names of the key events and picture cards and one sign
 *   per dense spot "1989–1990 · 11 events".
 *
 * Every size given in screen px is divided by the scale s (world units). Nothing of it is stored: every device
 * computes it from the children and its own zoom; the chronology's view keeps it per zoom level (chronoView.js).
 */
import {
	YEAR_DAYS, chLabel, chRange, chronoTexts, checkDate, dateAt, dayValue, isAD, isoDay, lensTicks, scaleUnits,
	lineEnd, padOf, unitW, unitsOf, xOf, yearDate, yearValue,
} from './chrono.js'
import { BRACKET_STEP, BRACKET_Y, denseRuns, denseScale, pav } from './chronoFrame.js'
import { boldLineWidth, lineWidth } from './text.js'

/** The zoom steps: cards from CARD_STEP, labels from LABEL_STEP, below it the overview. */
export const CARD_STEP = 0.6
export const LABEL_STEP = 0.25
/**
 * (Job 651) Below SHORT_STEP (the label step before job 651) a label is the event's name alone: bold LABEL_TITLE, cut
 * with "…" at SHORT_MAX, SHORT_H high, no date and no preview, so that about every other name still fits on a line
 * seen whole ("Show all" on a laptop, ≈ 31 %).
 */
export const SHORT_STEP = 0.35
export const SHORT_MAX = 120
export const SHORT_H = 18
/** A label (screen px): title and date size, the title's widest, its height, padding, the preview, the gap in a row. */
export const LABEL_TITLE = 12
export const LABEL_DATE = 11
export const LABEL_MAX = 150
export const LABEL_H = 30
export const LABEL_PAD = 8
export const LABEL_PIC_H = 26
export const LABEL_PIC_W = 40
export const LABEL_PIC_DX = 46
export const ROW_GAP = 10
/** A label above ends this far over the band; a row keeps this far from the frame's sides (screen px). */
export const LABEL_ABOVE = 24
export const ROW_EDGE = 4
/** The line at least this thick on the screen (px) below CARD_STEP, and the room kept free around it. */
export const LINE_MIN = 3
export const BAND_MIN = 16
/** The axis below CARD_STEP: its labels' size (screen px). */
export const AXIS_SIZE = 11
/** The overview: a name's size and height, a sign's height and its text's size, the strip's gap to the band. */
export const NAME_SIZE = 12
export const NAME_H = 18
export const SIGN_H = 24
export const SIGN_SIZE = 12
export const STRIP_GAP = 5
export const STRIP_ROW_GAP = 8
/** (Job 606) The strip keeps this far below the frame's upper edge; in a low frame its gap to the band shrinks to this. */
export const STRIP_EDGE = 1
export const STRIP_GAP_MIN = 2
/** At most this many classes in the strip. */
const BINS_MAX = 4000

/**
 * @param {number} s the camera scale
 * @return {'card'|'label'|'over'} the zoom step
 */
export function zoomStep(s) {
	if (!(s > 0) || s >= CARD_STEP) return 'card'
	return s >= LABEL_STEP ? 'label' : 'over'
}

/**
 * @param {number} s the camera scale
 * @return {number} half the room kept free around the line (world)
 */
export function halfBand(s) {
	return Math.max(14, BAND_MIN / 2 / s)
}

/**
 * @param {number} s the camera scale
 * @param {number} w the line's width at 100 %
 * @param {string} step zoomStep
 * @return {number} the line's width (world)
 */
export function lineAt(s, w, step = zoomStep(s)) {
	return step === 'card' ? w : Math.max(w, LINE_MIN / s)
}

/**
 * @param {string} step 'label' or 'over'
 * @param {number} s the camera scale
 * @return {number} the row of the years under the line (world, from its middle)
 */
export function yearsRow(step, s) {
	return (step === 'over' ? 15 : 18) / s
}

/**
 * (Job 626) Where a period's bracket is drawn: at the card step in its box, below it in its row under the years, in
 * screen size (the first 13 px under them, then 12 px a level). A row that does not lie inside the frame: its line at the frame's lower edge, without a text.
 *
 * @param {number} level its level
 * @param {number} s the camera scale
 * @param {number} room from the line to the frame's lower edge (world)
 * @param {string} [step] zoomStep
 * @return {{y: number, text: boolean}} its middle below the line (world); text: its label has room
 */
export function bracketRow(level, s, room, step = zoomStep(s)) {
	if (step === 'card') return { y: BRACKET_Y + level * BRACKET_STEP, text: true }
	const y = yearsRow(step, s) + (13 + 12 * level) / s
	return { y: Math.min(y, room - 3 / s), text: y + 9 / s <= room }
}

/**
 * @param {string} text a title
 * @param {number} [max] the widest it may be (px at size)
 * @param {number} [size] its size
 * @return {string} the title, cut with "…" when it is wider than max in bold
 */
export function cutTitle(text, max = LABEL_MAX, size = LABEL_TITLE) {
	const t = String(text ?? '').split('\n')[0]
	if (boldLineWidth(t, size) <= max) return t
	const cps = Array.from(t)
	let lo = 0
	let hi = cps.length
	while (lo < hi) {
		const mid = Math.ceil((lo + hi) / 2)
		if (boldLineWidth(cps.slice(0, mid).join('').trimEnd() + '…', size) <= max) lo = mid
		else hi = mid - 1
	}
	return cps.slice(0, lo).join('').trimEnd() + '…'
}

/**
 * The one row of things in screen size: in the order of their x, gap apart, as near as they can be to where they
 * want to be (pav), inside [lo, hi]. A row longer than the room is thinned first: again and again the one whose
 * point lies nearest to a neighbour's leaves the row (the densest place), the preferred ones (pref) last.
 *
 * @param {Array<{want: number, w: number, px: number, pref?: boolean, id?: string}>} row in their order
 * @param {number} gap the gap
 * @param {number} lo leftmost x
 * @param {number} hi rightmost right edge
 * @param {boolean} [spread] (job 651) on a tie the one whose both neighbours are nearer leaves first (before the
 *   wider one): where it is evenly dense, every other one stays instead of a run of them leaving together
 * @return {Array<object>} the ones that fit, each with x
 */
export function fitRow(row, gap, lo, hi, spread = false) {
	const keep = [...row]
	let len = keep.reduce((t, c) => t + c.w + gap, 0) - gap
	while (keep.length > 0 && len > hi - lo + 1e-6) {
		let pick = -1
		let best = Infinity
		let both = Infinity
		const prefOnly = keep.every((c) => c.pref)
		for (let i = 0; i < keep.length; i++) {
			if (keep[i].pref && !prefOnly) continue
			const l = i > 0 ? keep[i].px - keep[i - 1].px : Infinity
			const r = i < keep.length - 1 ? keep[i + 1].px - keep[i].px : Infinity
			const d = Math.min(l, r)
			const tie = pick >= 0 && Math.abs(d - best) <= 1e-6
			const lr = spread ? l + r : 0
			if ((!tie && d < best) || (tie && (lr < both - 1e-6 || (Math.abs(lr - both) <= 1e-6 && keep[i].w > keep[pick].w)))) {
				best = d
				both = lr
				pick = i
			}
		}
		if (pick < 0) pick = keep.length - 1
		len -= keep[pick].w + (keep.length > 1 ? gap : 0)
		keep.splice(pick, 1)
	}
	pav(keep, gap, lo, hi)
	return keep
}

/**
 * The labels of a chronology's events at scale s (LABEL_STEP ≤ s < CARD_STEP): each above or below the line
 * (key events and picture cards always above; else above when it fits where it wants to be, else below when it fits
 * there, else the side that reaches less far; the draft's fan()), the rows laid out like the cards (pav, ROW_GAP)
 * inside the frame.
 *
 * @param {{W: number, H: number, lineY: number, rows: number}} f the chronology (rows: the levels of its brackets,
 *   which take the rows under the years)
 * @param {Array<{id: string, x: number, title: string, date: string, ek: string, pic: boolean}>} events x in the frame
 * @param {number} s the camera scale
 * @return {Map<string, {x: number, y: number, w: number, h: number, up: boolean, title: string, date: string, pic: boolean}>}
 *   the labels that fit, in frame coordinates
 */
export function labelLayout(f, events, s) {
	const k = 1 / s
	const gap = ROW_GAP * k
	const short = s < SHORT_STEP
	const list = events.filter((e) => Number.isFinite(e.x)).map((e) => {
		const pref = e.ek === 'big' || e.ek === 'image'
		if (short) {
			const title = cutTitle(e.title, SHORT_MAX)
			return { id: e.id, px: e.x, title, date: '', pic: false, w: (boldLineWidth(title, LABEL_TITLE) + LABEL_PAD) * k, h: SHORT_H * k, pref }
		}
		const title = cutTitle(e.title)
		const pic = e.pic === true
		const w = (Math.max(boldLineWidth(title, LABEL_TITLE), lineWidth(e.date ?? '', LABEL_DATE)) + LABEL_PAD + (pic ? LABEL_PIC_DX : 0)) * k
		return { id: e.id, px: e.x, title, date: e.date ?? '', pic, w, h: LABEL_H * k, pref }
	}).sort((p, q) => p.px - q.px || (p.id < q.id ? -1 : p.id > q.id ? 1 : 0))
	const last = { up: -Infinity, dn: -Infinity }
	// (job 626) the row below starts under the last bracket; without room for that its labels go above
	const avail = f.H - f.lineY - 32 * k
	const need = f.rows ? (27 + 12 * f.rows) * k : 0
	for (const it of list) {
		it.want = it.px - it.w / 2
		let side
		if (it.pref || avail < need || it.want >= last.up + gap) side = 'up'
		else if (it.want >= last.dn + gap) side = 'dn'
		else side = last.up <= last.dn ? 'up' : 'dn'
		it.up = side === 'up'
		last[side] = Math.max(last[side] + gap, it.want) + it.w
	}
	const hb = halfBand(s)
	const lane = Math.min(Math.max((f.rows ? 60 : 30) * k, need), avail)
	const out = new Map()
	for (const up of [true, false]) {
		const row = fitRow(list.filter((c) => c.up === up), gap, ROW_EDGE * k, f.W - ROW_EDGE * k, short)
		for (const c of row) {
			let y = up ? f.lineY - hb - LABEL_ABOVE * k - c.h : f.lineY + lane
			y = Math.max(2 * k, Math.min(f.H - 2 * k - c.h, y))
			out.set(c.id, { x: c.x, y, w: c.w, h: c.h, up, title: c.title, date: c.date, pic: c.pic })
		}
	}
	return out
}

/**
 * @param {object} ch the line (chronoLine: with its magnifiers)
 * @param {number} W its frame's width
 * @param {string} today the local date of today
 * @return {Array<{a: string, b: string, k: number}>} its stretches from its start to its end: the magnifiers (k) and
 *   the parts between them (k 1); none for a logarithmic line
 */
export function sectionsOf(ch, W, today) {
	if (ch?.scale === 'log') return []
	const a = dateAt(ch, padOf(ch), W, today)
	const b = dateAt(ch, lineEnd(ch, W), W, today)
	const ua = unitsOf(ch, a)
	const ub = unitsOf(ch, b)
	if (!(ub > ua)) return []
	const out = []
	let cur = a
	let cu = ua
	// (job 620) a squeezed gap is a stretch of its own (gap: true): no labels and no classes of density in it
	for (const l of scaleUnits(ch)) {
		if (l.ub <= cu || l.ua >= ub) continue
		if (l.ua > cu) out.push({ a: cur, b: l.a, k: 1 })
		out.push({ a: l.ua > cu ? l.a : cur, b: l.ub < ub ? l.b : b, k: l.k, ...(l.gap ? { gap: true } : { lens: true }) })
		cur = l.b
		cu = l.ub
	}
	if (cu < ub) out.push({ a: cur, b, k: 1 })
	return out
}

/**
 * The labels of the axis below CARD_STEP: per stretch of the line (sectionsOf) as fine as its width on the screen
 * allows (chrono.js lensLevel with 80 · k · s px per unit), AXIS_SIZE, the starts of years and months bold; a label
 * that would overlap one placed before (bold ones first) or leave the frame is left out. A logarithmic line takes
 * its own marks (given).
 *
 * @param {object} ch the line (chronoLine)
 * @param {number} W the frame's width
 * @param {number} s the camera scale
 * @param {string} today the local date of today
 * @param {string} lang the language of the month names
 * @param {Array<{x: number, text: string, major: boolean}>} [own] the marks of a logarithmic line
 * @return {Array<{x: number, text: string, major: boolean}>} the labels shown
 */
export function zoomAxis(ch, W, s, today, lang, own = []) {
	const k = 1 / s
	let marks = own
	if (ch?.scale !== 'log') {
		marks = []
		for (const sec of sectionsOf(ch, W, today)) {
			if (sec.gap) {
				// (job 620) a squeezed gap: no labels in it, the date where it starts (its end starts the next stretch)
				const x = xOf(ch, sec.a, W, today)
				if (Number.isFinite(x)) marks.push({ x, text: chLabel(sec.a, lang), major: false })
				continue
			}
			for (const t of lensTicks(ch, { a: sec.a, b: sec.b, k: sec.k * s }, lang)) {
				const x = xOf(ch, t.date, W, today)
				if (Number.isFinite(x)) marks.push({ x, text: t.text, major: t.major })
			}
		}
	}
	const placed = []
	const out = []
	const sorted = marks.map((m, i) => ({ ...m, i })).sort((p, q) => Number(q.major) - Number(p.major) || p.i - q.i)
	for (const m of sorted) {
		const w = (m.major ? boldLineWidth(m.text, AXIS_SIZE) : lineWidth(m.text, AXIS_SIZE)) * k
		const l = m.x - w / 2
		if (l < ROW_EDGE * k || l + w > W - ROW_EDGE * k) continue
		if (placed.some((p) => l < p.r + 8 * k && l + w > p.l - 8 * k)) continue
		placed.push({ l, r: l + w })
		out.push({ x: m.x, text: m.text, major: m.major, i: m.i })
	}
	return out.sort((p, q) => p.i - q.i).map(({ i, ...m }) => m)
}

/**
 * @param {string} at a chdate
 * @return {number} its whole year
 */
function yearOf(at) {
	return Math.floor(yearValue(at))
}

/**
 * @param {number} y a year (AD)
 * @param {number} m a month index from 0 (may run past 11)
 * @return {string} its first day as a chdate
 */
function monthStart(y, m) {
	const yy = y + Math.floor(m / 12)
	const mm = ((m % 12) + 12) % 12 + 1
	return String(yy).padStart(4, '0') + '-' + String(mm).padStart(2, '0') + '-01'
}

/**
 * The classes of the strip of density, per stretch of the line: on a year line a year while a year is narrower than
 * 60 screen px, else a quarter while it is, else a month; on any other line a week (Monday to Monday) while it is
 * narrower than 40 px, else a day. A logarithmic line: classes of 24 screen px.
 *
 * @param {object} ch the line (chronoLine)
 * @param {number} W the frame's width
 * @param {number} s the camera scale
 * @param {string} today the local date of today
 * @return {Array<{x0: number, x1: number}>} the classes by x
 */
export function stripClasses(ch, W, s, today) {
	const out = []
	if (ch?.scale === 'log') {
		const step = 24 / s
		const x1 = lineEnd(ch, W)
		for (let x = padOf(ch); x < x1 && out.length < BINS_MAX; x += step) out.push({ x0: x, x1: Math.min(x1, x + step) })
		return out
	}
	const push = (a, b) => {
		const x0 = xOf(ch, a, W, today)
		const x1 = xOf(ch, b, W, today)
		if (Number.isFinite(x0) && Number.isFinite(x1) && x1 > x0) out.push({ x0, x1 })
	}
	for (const sec of sectionsOf(ch, W, today)) {
		if (sec.gap) continue
		const unitPx = unitW(ch) * sec.k * s
		if (ch.unit === 'year') {
			const ya = yearOf(sec.a)
			const yb = yearValue(sec.b)
			const fine = unitPx >= 60 && isAD(sec.a) && ya >= 1 && yb <= 9999
			if (!fine) {
				let prev = sec.a
				for (let y = ya + 1; out.length < BINS_MAX; y++) {
					const d = yearDate(y)
					const end = yearValue(d) >= yb || y > 9999
					push(prev, end ? sec.b : d)
					if (end) break
					prev = d
				}
				continue
			}
			const st = unitPx / 4 < 60 ? 3 : 1
			const s0 = sec.a.length === 4 ? sec.a + '-01-01' : sec.a
			const y0 = Number(s0.slice(0, 4))
			const m0 = Number(s0.slice(5, 7)) - 1
			let mi = Math.floor(m0 / st) * st
			let prev = sec.a
			while (out.length < BINS_MAX) {
				mi += st
				const d = monthStart(y0, mi)
				const end = yearValue(d) >= yb
				push(prev, end ? sec.b : d)
				if (end) break
				prev = d
			}
			continue
		}
		const perDay = { month: 12 / YEAR_DAYS, week: 1 / 7, day: 1 }[ch.unit] ?? 1
		const week = unitPx * perDay * 7 < 40
		const A = Math.floor(dayValue(sec.a))
		const B = Math.floor(dayValue(sec.b))
		if (!Number.isFinite(A) || !Number.isFinite(B)) continue
		let prev = A
		while (prev < B && out.length < BINS_MAX) {
			const next = Math.min(B, week ? prev - ((prev % 7) + 7 + 3) % 7 + 7 : prev + 1)
			push(isoDay(prev), isoDay(next))
			prev = next
		}
	}
	return out
}

/**
 * The overview of a chronology at scale s (below LABEL_STEP).
 *
 * @param {{W: number, H: number, lineY: number, line: object, cats: Array<{id: string, strong: string}>}} f the
 *   chronology (line: chronoLine)
 * @param {Array<{id: string, at: string, x: number, title: string, date: string, ek: string, cat: string,
 *   strong: string}>} events its events, x in the frame
 * @param {number} s the camera scale
 * @param {string} today the local date of today
 * @param {string} lang the language of the dates
 * @return {{bins: Array<{x0: number, x1: number, boxes: string[]}>, bh: number, gap: number, top: number,
 *   items: Array<{kind: 'name'|'sign', x: number, y: number, w: number, h: number, text: string, tx: number,
 *   colour: string, ids: string[]}>}} the strip (bh the height of a box and gap its distance to the band, screen px;
 *   top its upper edge, world; (job 606) no bins where it has no room in the frame) and the
 *   row of names and signs above it
 */
export function overviewLayout(f, events, s, today, lang) {
	const k = 1 / s
	const ch = f.line
	const hb = halfBand(s)
	const evs = events.filter((e) => Number.isFinite(e.x)).sort((p, q) => p.x - q.x || (p.id < q.id ? -1 : p.id > q.id ? 1 : 0))
	const order = new Map((f.cats ?? []).map((c, i) => [c.id, i]))
	const rank = (e) => order.get(e.cat) ?? order.size
	const bins = stripClasses(ch, f.W, s, today).map((b) => ({ ...b, evs: [] }))
	let j = 0
	for (const e of evs) {
		while (j < bins.length - 1 && e.x >= bins[j].x1) j++
		const b = bins[j]
		if (b && e.x >= b.x0 - 1e-6 && e.x <= b.x1 + 1e-6) b.evs.push(e)
	}
	const max = Math.max(1, ...bins.map((b) => b.evs.length))
	const avail = (f.lineY - hb) * s - 34
	let bh = Math.max(2, Math.min(5, (avail - 6) / max - 1))
	// the names of the key events and picture cards, one sign per dense spot
	const row = []
	for (const e of evs) {
		if (e.ek !== 'big' && e.ek !== 'image') continue
		const when = ch?.unit === 'year' && checkDate(e.at) ? chLabel(yearDate(yearOf(e.at)), lang) : e.date
		const text = cutTitle(e.title, 1e9, NAME_SIZE) + ' · ' + when
		row.push({ kind: 'name', tx: e.x, w: (boldLineWidth(text, NAME_SIZE) + 8) * k, h: NAME_H * k, text, colour: e.strong, ids: [e.id] })
	}
	const pts = ch?.scale === 'lens'
		? evs.map((e) => ({ id: e.id, x: unitW(ch) * unitsOf({ ...ch, scale: 'even', lens: undefined, gaps: undefined }, e.at), e }))
		: evs.map((e) => ({ id: e.id, x: e.x * denseScale(ch), e }))
	for (const run of denseRuns(pts)) {
		const text = spotText(ch, run[0].e, run[run.length - 1].e, run.length, lang)
		const xs = run.map((p) => p.e.x)
		row.push({ kind: 'sign', tx: (Math.min(...xs) + Math.max(...xs)) / 2, w: (boldLineWidth(text, SIGN_SIZE) + 24) * k, h: SIGN_H * k, text, colour: '#191b1d', ids: run.map((p) => p.id) })
	}
	row.sort((p, q) => p.tx - q.tx || (p.kind < q.kind ? -1 : p.kind > q.kind ? 1 : 0))
	for (const it of row) Object.assign(it, { want: it.tx - it.w / 2, px: it.tx, pref: it.kind === 'sign' })
	// (round 1) the row needs its room above the strip inside the frame: the strip stacks at most `cap` boxes then
	// (the sign above a dense spot names its count); a frame too low for the row and one box shows the strip alone,
	// and the strip never reaches above the frame
	const R = (f.lineY - hb) * s
	const roomFor = (h) => Math.floor((R - STRIP_GAP - (h > 0 ? h + STRIP_ROW_GAP + 2 : 0)) / (bh + 1))
	const rowH = Math.max(0, ...row.map((it) => it.h * s))
	// (job 606) the strip keeps STRIP_EDGE px below the frame's upper edge: fewer boxes first; where not even one
	// fits, one flatter box nearer to the band (tight); where that does not fit either, no strip at all
	const fits = Math.floor((R - STRIP_GAP - STRIP_EDGE) / (bh + 1))
	const tight = !(fits >= 1)
	const none = tight && !(R >= STRIP_EDGE + STRIP_GAP_MIN + 2)
	const withRow = !tight && roomFor(rowH) >= 1
	const cap = none ? 0 : tight ? 1 : Math.max(1, Math.min(max, fits, withRow ? roomFor(rowH) : roomFor(0)))
	if (tight && !none) bh = Math.max(1, Math.min(bh, R - STRIP_EDGE - STRIP_GAP_MIN - 1))
	const gap = tight && !none ? Math.max(STRIP_GAP_MIN, Math.min(STRIP_GAP, R - STRIP_EDGE - bh - 1)) : STRIP_GAP
	if (!withRow) row.length = 0
	const out = none ? [] : bins.filter((b) => b.evs.length > 0).map((b) => ({
		x0: b.x0, x1: b.x1,
		boxes: [...b.evs].sort((p, q) => rank(p) - rank(q)).slice(0, cap).map((e) => e.strong),
	}))
	const top = f.lineY - hb - (gap + cap * (bh + 1)) * k
	const items = fitRow(row, ROW_GAP * k, ROW_EDGE * k, f.W - ROW_EDGE * k).map((it) => ({
		kind: it.kind, x: it.x, y: top - STRIP_ROW_GAP * k - it.h, w: it.w, h: it.h, text: it.text, tx: it.tx, colour: it.colour, ids: it.ids,
	})).filter((it) => it.y >= 2 * k - 1e-9)
	return { bins: out, bh, gap, top, items }
}

/**
 * (Job 552) The text of a dense spot's sign and of its list's head: "{range} · {n} events", the range in whole years
 * on a year line ("1989–1990", one year "1989"), else from the first to the last date (chRange).
 *
 * @param {object} ch the line
 * @param {{at: string}} first its first event
 * @param {{at: string}} last its last event
 * @param {number} n how many events
 * @param {string} lang the language of the dates
 * @return {string}
 */
export function spotText(ch, first, last, n, lang) {
	const range = ch?.unit === 'year'
		? (yearOf(first.at) === yearOf(last.at) ? chLabel(yearDate(yearOf(first.at)), lang) : chLabel(yearDate(yearOf(first.at)), lang) + '–' + chLabel(yearDate(yearOf(last.at)), lang))
		: chRange(first.at, last.at, lang)
	return chronoTexts().cluster.replace('{range}', range).replace('{n}', String(n))
}

/** (Job 552) The hit tolerance of a pen and a finger on a sign or a magnifier (screen px): the sign 24 + 2 · 10 ≥ 44. */
export const SPOT_TOL = 10

/**
 * (Job 552, round 6b step 10) In the overview (below LABEL_STEP) the target under a point whose list of events
 * opens: the sign of a dense spot (its events), else the area of a magnifier over the whole height of the frame
 * except the band of the line (the events dated in it). Nothing at the other steps and without events.
 *
 * @param {object} f the chronology's view (chronoView.js: W, H, lineY, lenses, points, line, overview(s))
 * @param {number} s the camera scale
 * @param {number} x x in the chronology
 * @param {number} y y in the chronology
 * @param {number} [tol] tolerance (world)
 * @param {string} [lang] the language of the dates
 * @return {{kind: 'sign'|'lens', key: string, ids: string[], text: string, rect: {x: number, y: number, w: number,
 *   h: number}}|null} the target (rect in the chronology; ids in the order of the line)
 */
export function spotAt(f, s, x, y, tol = 0, lang) {
	if (zoomStep(s) !== 'over' || !f || typeof f.overview !== 'function') return null
	if (!(x >= -tol && x <= f.W + tol && y >= -tol && y <= f.H + tol)) return null
	const over = f.overview(s)
	for (const it of over.items) {
		if (it.kind !== 'sign' || it.ids.length === 0) continue
		if (x >= it.x - tol && x <= it.x + it.w + tol && y >= it.y - tol && y <= it.y + it.h + tol) {
			return { kind: 'sign', key: 'sign:' + it.ids[0], ids: [...it.ids], text: it.text, rect: { x: it.x, y: it.y, w: it.w, h: it.h } }
		}
	}
	if (Math.abs(y - f.lineY) <= halfBand(s)) return null
	for (const l of f.lenses ?? []) {
		const x0 = Math.max(0, Math.min(f.W, l.x0))
		const x1 = Math.max(0, Math.min(f.W, l.x1))
		if (!(x1 > x0) || x < x0 - tol || x > x1 + tol) continue
		const evs = (f.points ?? []).filter((p) => Number.isFinite(p.x) && p.x >= l.x0 && p.x < l.x1).sort(byLine)
		if (evs.length === 0) return null
		return {
			kind: 'lens', key: 'lens:' + l.a, ids: evs.map((p) => p.id), text: spotText(f.line, evs[0], evs[evs.length - 1], evs.length, lang ?? f.lang),
			rect: { x: x0, y: 0, w: x1 - x0, h: f.H },
		}
	}
	return null
}

/**
 * (Job 552) The rows of a target's list: per event its colour (the strong tone of its category), title and the date of
 * its card, in the order of the line; events no longer there are left out.
 *
 * @param {object} f the chronology's view
 * @param {string[]} ids the target's events
 * @return {Array<{id: string, colour: string, title: string, date: string}>}
 */
export function spotEntries(f, ids) {
	const byId = new Map((f?.points ?? []).map((p) => [p.id, p]))
	return ids.map((id) => byId.get(id)).filter(Boolean).sort(byLine)
		.map((p) => ({ id: p.id, colour: p.strong, title: p.title, date: p.date }))
}

/** The order of the line: by x, then by date, then by id. */
function byLine(p, q) {
	return p.x - q.x || (p.at < q.at ? -1 : p.at > q.at ? 1 : 0) || (p.id < q.id ? -1 : p.id > q.id ? 1 : 0)
}

/**
 * (Job 551) The event whose label lies under a point (labels do not overlap, labelLayout).
 *
 * @param {Map<string, {x: number, y: number, w: number, h: number}>} labels labelLayout of a chronology
 * @param {number} x x in the chronology
 * @param {number} y y in the chronology
 * @param {number} [tol] tolerance (world)
 * @return {string|null} event id
 */
export function labelAt(labels, x, y, tol = 0) {
	for (const [id, l] of labels) {
		if (x >= l.x - tol && x <= l.x + l.w + tol && y >= l.y - tol && y <= l.y + l.h + tol) return id
	}
	return null
}

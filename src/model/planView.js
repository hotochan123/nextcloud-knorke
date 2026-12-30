/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * What the children of a project plan draw (factory job 524, design round 6
 * Z1), pure: the nodes of a bar, a milestone and a connector see only their
 * own item, so the renderer asks planViews for the facts that depend on the
 * plan (model/timeline.js, model/timelineFrame.js) and hands them over.
 *
 * - rows: row i (in order) has the colour PALETTE[i mod 10] (light blue …
 *   sand); a bar without an own colour (no style.fill, or the pair of a bar of
 *   job 291: TL_BAR_FILL with TL_BAR_STROKE) takes its row's, else its fill
 *   and the border frameStroke gives it
 * - a bar's texts: its name (one line) and its dates (formatRange from its
 *   start to its shown end, " · 60 %" with progress); the room rule: inside
 *   when both fit (plus 2 × BAR_PAD), else beside it up to the next object of
 *   its row when that room holds min(name, BESIDE_MIN), else the name in
 *   SHORT_SIZE inside from SHORT_MIN_W, else none (the badge on hover);
 *   (job 589) a text inside ends MS_CLEAR before a milestone's diamond that
 *   lies on the bar and is drawn above it (view.inner: where it starts and how wide it is; it
 *   starts behind a diamond with less than INNER_MIN left of it), and is not
 *   inside at all when less than INNER_MIN is left
 * - a milestone's texts: its name and its date (without the year in the
 *   current year), right of the diamond, left of it when the right lacks
 *   min(text, BESIDE_MIN); (job 586) when both sides lack it (the diamond
 *   sits on a bar, or is squeezed between two) "name · date" in one line
 *   under the bar (view.under: centred on the diamond, inside the plan,
 *   after an earlier such line of its row; above the bar when a bar of a
 *   second lane lies below and none above); (job 542) with data.allRows
 *   on instead "name · date" as a flag at the top of the axis (centred over
 *   its line, at most FLAG_EDGE left of the plan's right edge, not left of
 *   the axis) and the ys of its line from below the flag to the plan's bottom
 * - a dependency: a connector from bar A (start) to bar B (end) of the same
 *   plan, each end auto or at an anchor on A's right (ax 1) and B's left
 *   (ax 0) side; a conflict when B starts on or before A's last day, with the
 *   centre of its warning sign WARN_DX left of and WARN_DY above B's top
 *   left corner ((job 774) or beside a label that lies there); (job 591) when A's text stands beside it, the box of that
 *   text widened by LABEL_CLEAR (view.label of the bar, beside of the
 *   views): the model routes the dependency around it; (job 619) and around
 *   every label of the plan (labels of the views: the texts beside bars and
 *   milestones, the lines under bars and the flags, each widened by
 *   LABEL_CLEAR; besideEnd: the text beside the bar it enters). A label a
 *   dependency's line still runs through (no free way, or a straight or
 *   curved line) gets view.ground: its text box, GROUND_PAD wider on each
 *   side, in the plan's fill; (job 782) the line itself leaves out every text
 *   of the plan it runs through (gaps of the connector's view), as it is
 *   drawn above the labels
 *
 * Milestones are laid out first, left to right, so a bar's beside text stops
 * before a milestone's left text and no text covers another.
 *
 * (Job 528) A chronology takes the same way (model/chronoView.js): planOf
 * gives a chronology for itself and its events and periods, planViews its
 * views, touchedPlans and planDependents include it.
 */
import { isChShape } from './chrono.js'
import { isChrono } from './chronoFrame.js'
import { chronoViews } from './chronoView.js'
import { capSize, endpointForm } from './connectors.js'
import { isTimeline, laneBands, laneHeadW, laneMembers } from './lanes.js'
import { AXIS_UNIT_Y, planAxis, unitSpans } from './planAxis.js'
import { plainText } from './richText.js'
import { boldLineWidth, lineWidth } from './text.js'
import { formatDay, formatRange } from './timeFormat.js'
import { TL_BAR_H, barDates, dayOf, isTlShape, milestoneDate, shownEnd } from './timeline.js'
import { PALETTE, TL_BAR_FILL, TL_BAR_STROKE, frameStroke, shownColor } from './tokens.js'

// lineWidth lives in text.js (chronoZoom.js reads it there: no cycle through this module)
export { lineWidth }

/** The colours rows take in turn: the ten coloured tones of the palette. */
export const ROW_COLORS = Object.freeze(PALETTE.slice(0, 10))
/** A bar's text: padding, the name's and the dates' sizes, the short name's size and least bar width. */
export const BAR_PAD = 12
export const BAR_NAME_SIZE = 14
export const BAR_DATE_SIZE = 12
export const SHORT_SIZE = 12
export const SHORT_MIN_W = 44
/** (Job 589) The short name's padding, the gap between a text inside a bar and a diamond on it, the least room for such a text. */
export const SHORT_PAD = 8
export const MS_CLEAR = 4
export const INNER_MIN = 24
/** Gap between a bar or diamond and the text beside it, the least room beside, the gap before the next object. */
export const BESIDE_GAP = 10
export const MS_GAP = 8
export const BESIDE_MIN = 60
export const NEXT_GAP = 6
/** (Job 591) How far a dependency keeps away from the text beside the bar it leaves. */
export const LABEL_CLEAR = 3
/** (Job 619) How far the ground of a label a dependency runs through reaches left and right of its text. */
export const GROUND_PAD = 2
/** (Job 635) What a whole text gets beyond its measured width in an export with uncut texts (Konva measures by a hair otherwise). */
export const UNCUT_SLACK = 4
/** How far left of a milestone's centre a text before it must stop. */
export const MS_KEEP = 16
/**
 * (Job 542, design round 6b) The flag of a milestone across all rows: its top below the axis' top, height, text
 * size, padding each side, gap to the plan's right edge; its line starts FLAG_LINE_TOP below the axis' top.
 */
export const FLAG_TOP = 5
export const FLAG_H = 20
export const FLAG_SIZE = 12
export const FLAG_PAD = 10
export const FLAG_EDGE = 6
export const FLAG_LINE_TOP = 26
/** (Job 586) The line of a milestone without room beside it: text size, height, gap to the bar above or below it. */
export const UNDER_SIZE = 12
export const UNDER_H = 15
export const UNDER_GAP = 1
/** The warning sign of a conflict: its size and its centre from the successor's top left corner. */
export const WARN_SIZE = 20
export const WARN_DX = 24
export const WARN_DY = 16
/** (Job 774) How far the sign moves at most to keep clear of a label. */
export const WARN_REACH = 48

const lower = (v) => (typeof v === 'string' ? v.toLowerCase() : null)

/** The translated texts a plan draws: the flag of today, an ISO week ({n} its number). */
const TEXTS = { today: 'Today', week: 'W{n}' }

/**
 * @param {{today?: string, week?: string}} texts translated texts (BoardSession)
 */
export function setPlanTexts(texts) {
	for (const k of Object.keys(TEXTS)) if (typeof texts?.[k] === 'string') TEXTS[k] = texts[k]
}

/** @return {{today: string, week: string}} the texts of a plan */
export function planTexts() {
	return TEXTS
}

/**
 * @param {number} i the index of a row in order
 * @return {{key: string, light: string, strong: string}} its palette entry
 */
export function rowColor(i) {
	return ROW_COLORS[((i % ROW_COLORS.length) + ROW_COLORS.length) % ROW_COLORS.length]
}

/**
 * @param {object} item a bar (WireItem)
 * @return {boolean} it has no own colour: no style.fill, or the pair of a bar of job 291
 */
export function rowColored(item) {
	const fill = lower(item?.style?.fill)
	if (fill === null) return true
	return fill === TL_BAR_FILL && lower(item?.style?.stroke) === TL_BAR_STROKE
}

/**
 * @param {object} item a bar
 * @return {{light: string, strong: string}} the colours of its own fill (shownColor, frameStroke)
 */
export function ownColor(item) {
	const fill = item?.style?.fill
	return { light: shownColor(typeof fill === 'string' ? fill : TL_BAR_FILL), strong: frameStroke(typeof fill === 'string' ? fill : TL_BAR_FILL) }
}

/**
 * @param {unknown} v data.progress
 * @return {number} 0–100 (0 for none)
 */
export function progressOf(v) {
	return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 100 ? v : 0
}

/**
 * @param {object} item a bar or milestone
 * @return {string} its name in one line
 */
function nameOf(item) {
	return plainText(typeof item?.data?.text === 'string' ? item.data.text : '').replace(/\s*\n\s*/g, ' ').trim()
}

/**
 * The dates of a bar as it shows them.
 *
 * @param {{start: string, unit: string}} tl data.tl (checked)
 * @param {{start: string, end: string, from: number}} d barDates
 * @param {number} progress 0–100
 * @param {{lang?: string, thisYear?: number}} [o] language and current year
 * @return {string} "18. Jan. – 5. Feb. · 60 %"
 */
export function barDateText(tl, d, progress, o = {}) {
	const r = formatRange(d.start, shownEnd(tl, d.start, d.end), o.lang, o.thisYear)
	return progress > 0 ? r + ' · ' + progress + ' %' : r
}

/**
 * @param {string} iso a milestone's date
 * @param {{lang?: string, thisYear?: number}} [o] language and current year
 * @return {string} its date, without the year in the current year
 */
export function milestoneDateText(iso, o = {}) {
	const y = Number(String(iso).slice(0, 4))
	return formatDay(iso, o.lang, y !== (o.thisYear ?? new Date().getFullYear()))
}

/**
 * (Job 586) The line "name · date" of a milestone without room beside its diamond.
 *
 * @param {Array<{kind: string, box: {x: number, y: number, w: number, h: number}}>} row the bars and milestones of its row
 * @param {{x: number, y: number, w: number, h: number}} box the milestone's box (absolute)
 * @param {string} text the line
 * @param {number} x0 the left end of the plan's units
 * @param {number} right the plan's right edge
 * @param {number} after where an earlier such line of the row ends (-Infinity for none)
 * @return {{x: number, y: number, w: number, h: number, text: string}|null} the line (absolute), null without room
 */
function underLine(row, box, text, x0, right, after) {
	const w0 = boldLineWidth(text, UNDER_SIZE)
	const c = box.x + box.w / 2
	const x = Math.max(x0, Math.min(c - w0 / 2, right - w0), after + NEXT_GAP)
	const w = Math.min(w0, right - x)
	if (!(w >= 1)) return null
	const cy = box.y + box.h / 2
	const bars = row.filter((r) => r.kind === 'tlBar' && Number.isFinite(r.box.y) && Number.isFinite(r.box.h) && r.box.x < x + w && r.box.x + r.box.w > x)
	// the bars the diamond sits on
	const hosts = bars.filter((r) => r.box.y <= cy && cy <= r.box.y + r.box.h)
	const below = Math.max(cy + TL_BAR_H / 2, ...hosts.map((r) => r.box.y + r.box.h)) + UNDER_GAP
	const above = Math.min(cy - TL_BAR_H / 2, ...hosts.map((r) => r.box.y)) - UNDER_GAP - UNDER_H
	const hits = (y) => bars.some((r) => r.box.y < y + UNDER_H && r.box.y + r.box.h > y)
	return { x, y: hits(below) && !hits(above) ? above : below, w, h: UNDER_H, text }
}

/**
 * (Job 589) The room of a text inside a bar that no diamond on the bar covers.
 *
 * @param {{x: number, y: number, w: number, h: number}} b the bar's box (absolute)
 * @param {Array<{x: number, y: number, w: number, h: number}>} diamonds the boxes of the plan's milestones drawn above the bar, by x
 * @param {number} pad the text's padding each side
 * @return {{x: number, w: number, cut: boolean}} its start from the bar's left edge and its width; cut: a diamond changed it
 */
function innerRoom(b, diamonds, pad) {
	let s = b.x + pad
	let e = b.x + b.w - pad
	let cut = false
	for (const m of diamonds) {
		if (!(m.y < b.y + b.h && m.y + m.h > b.y)) continue
		const l = m.x - MS_CLEAR
		const r = m.x + m.w + MS_CLEAR
		if (!(l < e && r > s)) continue
		cut = true
		if (l - s < INNER_MIN) {
			s = Math.max(s, r)
			continue
		}
		e = l
		break
	}
	return { x: s - b.x, w: Math.max(0, e - s), cut }
}

/**
 * (Job 782) @param {object} c connector
 * @param {'startCap'|'endCap'} side
 * @return {number} how far the tip at that end reaches back from it (0 without one)
 */
const tipOf = (c, side) => ((c?.style?.[side] ?? 'none') === 'none' ? 0 : capSize(c.style.strokeWidth))

/**
 * (Job 782) @param {object} c connector
 * @param {number[]} p flat points of its line
 * @return {number[][]} the line, then the axis of each tip: it reaches back straight, past a corner close to the end
 */
function drawnLines(c, p) {
	const out = [p]
	const n = p.length
	for (const [side, x, y, qx, qy] of [['startCap', p[0], p[1], p[2], p[3]], ['endCap', p[n - 2], p[n - 1], p[n - 4], p[n - 3]]]) {
		const k = tipOf(c, side) / Math.hypot(qx - x, qy - y)
		if (k > 0 && Number.isFinite(k)) out.push([x, y, x + (qx - x) * k, y + (qy - y) * k])
	}
	return out
}

/**
 * @param {number[]} pts flat points of a line
 * @param {number[]} r [x0, y0, x1, y1]
 * @return {boolean} a segment of the line runs through the open rectangle
 */
export function lineCrosses(pts, r) {
	for (let i = 0; i + 3 < pts.length; i += 2) {
		const x0 = pts[i]
		const y0 = pts[i + 1]
		const dx = pts[i + 2] - x0
		const dy = pts[i + 3] - y0
		// the part of the segment inside the rectangle (Liang–Barsky), open on every side
		let t0 = 0
		let t1 = 1
		let out = false
		for (const [d, lo, hi] of [[dx, r[0] - x0, r[2] - x0], [dy, r[1] - y0, r[3] - y0]]) {
			if (d === 0) {
				if (!(lo < 0 && hi > 0)) out = true
				continue
			}
			const a = lo / d
			const b = hi / d
			t0 = Math.max(t0, Math.min(a, b))
			t1 = Math.min(t1, Math.max(a, b))
		}
		if (!out && t0 < t1) return true
	}
	return false
}

/**
 * @param {number} x left edge of a text box
 * @param {number} y its top
 * @param {number} w its width
 * @param {number} h its height
 * @return {number[]} the box widened by LABEL_CLEAR, [x0, y0, x1, y1]
 */
function labelRect(x, y, w, h) {
	return [x - LABEL_CLEAR, y - LABEL_CLEAR, x + w + LABEL_CLEAR, y + h + LABEL_CLEAR]
}

/**
 * (Job 774) The centre of a conflict's warning sign: WARN_DX left of and WARN_DY above the successor's top left corner;
 * where a label lies there, the nearest place beside, above or under the labels that is clear of them, of the bars and
 * of the diamonds, at most WARN_REACH away (none: the usual place).
 *
 * @param {{x: number, y: number}} b the successor's box
 * @param {number[][]} labels the labels of the plan, [x0, y0, x1, y1]
 * @param {Array<{x: number, y: number, w: number, h: number}>} boxes its bars and diamonds
 * @return {{x: number, y: number}}
 */
function warnAt(b, labels, boxes) {
	const at = { x: b.x - WARN_DX, y: b.y - WARN_DY }
	const half = WARN_SIZE / 2
	const meets = (p, r) => p.x - half < r[2] - 0.01 && p.x + half > r[0] + 0.01 && p.y - half < r[3] - 0.01 && p.y + half > r[1] + 0.01
	if (!labels.some((r) => meets(at, r))) return at
	const near = labels.filter((r) => r[0] < at.x + WARN_REACH && r[2] > at.x - WARN_REACH && r[1] < at.y + WARN_REACH && r[3] > at.y - WARN_REACH)
	const taken = [...near, ...boxes.map((q) => [q.x, q.y, q.x + q.w, q.y + q.h])]
	let best = at
	let least = WARN_REACH
	for (const x of [at.x, ...near.flatMap((r) => [r[0] - half, r[2] + half])]) {
		for (const y of [at.y, ...near.flatMap((r) => [r[1] - half, r[3] + half])]) {
			const d = Math.hypot(x - at.x, y - at.y)
			if (d >= least || taken.some((r) => meets({ x, y }, r))) continue
			best = { x, y }
			least = d
		}
	}
	return best
}

/**
 * @param {object} model SceneModel (get, has, abs, childrenOf, connectorsOf; routeOf for the grounds)
 * @param {string} id a project plan (isTimeline)
 * @param {{lang?: string, thisYear?: number, uncut?: boolean}} [o] language and current year; (job 635) uncut: an
 *   export with uncut texts: a bar's texts inside where they fit whole (UNCUT_SLACK), else beside it whole, a
 *   milestone's right of it whole (a flag as always), whatever lies next to them; ext then holds each one's right end
 *   with its text (planLanes.js planLaneLayout lays the rows by it, so no text meets another object)
 * @return {{items: Map<string, object>, connectors: Map<string, object>, beside?: Map<string, number[]>, besideEnd?: Map<string, number[]>,
 *   deps?: Set<string>, labels?: Array<{id: string, rect: number[], flag?: boolean}>, flags?: number[][], ext?: Map<string, number>}|null} the view of each bar and
 *   milestone (direct children) and of each dependency connector in conflict; (job 782) of each connector between two of
 *   them whose line runs through texts of the plan, too: gaps, the boxes it leaves out, with their text sizes; (job 591) beside: of each
 *   dependency that leaves a bar with its text beside it, the box of that text [x0, y0, x1, y1]; (job 619)
 *   besideEnd: the same for the bar it enters, deps: every dependency, labels: the box of every label of the
 *   plan (widened by LABEL_CLEAR) with the bar or milestone it belongs to; (job 637) flags: [x0, x1] of each flag of a
 *   milestone across all rows from the plan's left edge (the axis' month names keep clear of them); null for no plan
 */
export function planViews(model, id, o = {}) {
	const it = model?.has?.(id) ? model.get(id) : null
	// (job 528) a chronology
	if (isChrono(it)) return chronoViews(model, id, o)
	if (!isTimeline(it)) return null
	const a = model.abs(id)
	if (!a) return null
	const tl = it.data.tl
	const x0 = a.x + laneHeadW(it, a.w)
	const right = a.x + a.w
	const bands = laneBands(it, a.h)
	const members = laneMembers(model, id, bands)
	const items = new Map()
	const bars = new Map()
	const uncut = o.uncut === true
	const ext = new Map()
	// (job 619) every label of the plan, widened
	const labels = []
	// (job 637) the flags of milestones across all rows, [x0, x1] from the plan's left edge: the month names keep clear
	const flags = []
	// (job 781) the texts inside bars and the milestones across all rows: their lines leave every text free
	const inside = []
	const across = []
	// (job 589) the diamonds of every row, left to right: a text inside a bar ends before one that lies on it
	const diamonds = []
	for (const cid of model.childrenOf?.(id) ?? []) {
		const c = model.get(cid)
		if (!isTlShape(c) || c.data.kind !== 'tlMilestone') continue
		const ca = model.abs(cid)
		if (ca && [ca.x, ca.y, ca.w, ca.h].every(Number.isFinite)) diamonds.push({ id: cid, box: ca })
	}
	diamonds.sort((p, q) => p.box.x - q.box.x)
	// (job 782) the room a text keeps before each bar a dependency enters from the left: its tip stands there
	const tips = new Map()
	const kids = new Set(model.childrenOf?.(id) ?? [])
	for (const cid of model.connectorsOf?.([...kids]) ?? []) {
		const c = model.get(cid)
		const e = c?.data?.end
		const tip = tipOf(c, 'endCap')
		if (tip === 0 || !kids.has(e?.item) || !kids.has(c.data.start?.item) || (endpointForm(e) !== 'auto' && e.ax !== 0)) continue
		tips.set(e.item, Math.max(tips.get(e.item) ?? NEXT_GAP, tip + LABEL_CLEAR))
	}
	const gapTo = (q) => (q.kind === 'tlBar' ? tips.get(q.id) ?? NEXT_GAP : NEXT_GAP)
	bands.forEach((b, i) => {
		const row = []
		for (const cid of members.get(b.key) ?? []) {
			const c = model.get(cid)
			if (!isTlShape(c) || c.parent !== id) continue
			const ca = model.abs(cid)
			if (!ca || !Number.isFinite(ca.x) || !Number.isFinite(ca.w)) continue
			row.push({ id: cid, item: c, box: ca, kind: c.data.kind })
		}
		row.sort((p, q) => p.box.x - q.box.x)
		const ms = row.filter((r) => r.kind === 'tlMilestone')
		// where a text left of an object must stop: a bar's left edge, a milestone's centre less MS_KEEP or its left text
		const stopAt = new Map()
		// (job 586) where the last line under a milestone of this row ends
		let underEnd = -Infinity
		for (const m of ms) {
			const name = nameOf(m.item)
			const d = milestoneDate(tl, m.box, x0)
			const date = milestoneDateText(d.date, o)
			const tw = Math.max(boldLineWidth(name, 14), lineWidth(date, 12))
			const c = m.box.x + m.box.w / 2
			const half = m.box.w / 2
			if (m.item.data.allRows === 'on') {
				// (job 542) its name and date as a flag at the top of the axis, nothing beside the diamond
				const text = name !== '' ? name + ' · ' + date : date
				const w = boldLineWidth(text, FLAG_SIZE) + 2 * FLAG_PAD
				// the axis runs from the plan's top to colTop
				const top = a.y
				const fx = Math.max(x0, Math.min(c - w / 2, right - FLAG_EDGE - w))
				items.set(m.id, {
					plan: id, kind: 'tlMilestone', name, date, side: 'right', room: 0,
					line: { top: top + FLAG_LINE_TOP, bottom: a.y + a.h },
					flag: { x: fx, y: top + FLAG_TOP, w, h: FLAG_H, text },
				})
				labels.push({ id: m.id, rect: labelRect(fx, top + FLAG_TOP, w, FLAG_H), flag: true })
				flags.push([fx - a.x, fx - a.x + w])
				across.push({ id: m.id, x: c })
				// (job 774) uncut: its diamond keeps clear of the texts of its row
				if (uncut) ext.set(m.id, c + half + NEXT_GAP)
				stopAt.set(m.id, { start: c - MS_KEEP, end: c + MS_KEEP })
				continue
			}
			if (uncut) {
				// (job 635) its name and date whole right of it
				const room = tw > 0 ? tw + UNCUT_SLACK : 0
				items.set(m.id, { plan: id, kind: 'tlMilestone', name, date, side: 'right', room })
				if (room > 0) labels.push({ id: m.id, rect: labelRect(c + half + MS_GAP, m.box.y + m.box.h / 2 - 17, room, 34) })
				ext.set(m.id, c + half + (room > 0 ? MS_GAP + room + NEXT_GAP : 0))
				stopAt.set(m.id, { start: c - MS_KEEP, end: c + half + MS_GAP + room })
				continue
			}
			let next = right
			let stop = right - NEXT_GAP
			for (const r of row) {
				if (r === m) continue
				if (r.kind === 'tlBar' && r.box.x > c) stop = Math.min(stop, r.box.x - gapTo(r))
				// a bar right of its centre, or one that covers it (then no room on either side)
				if (r.kind === 'tlBar' && r.box.x + r.box.w > c) next = Math.min(next, Math.max(r.box.x, c))
				if (r.kind === 'tlMilestone' && r.box.x + r.box.w / 2 > c) next = Math.min(next, r.box.x + r.box.w / 2 - MS_KEEP)
			}
			let prev = x0
			for (const r of row) {
				if (r === m) continue
				if (r.kind === 'tlBar' && r.box.x < c) prev = Math.max(prev, Math.min(r.box.x + r.box.w, c))
				if (r.kind === 'tlMilestone' && r.box.x + r.box.w / 2 < c) prev = Math.max(prev, stopAt.get(r.id)?.end ?? r.box.x + r.box.w / 2 + MS_KEEP)
			}
			const roomR = next - (c + half + MS_GAP) - NEXT_GAP
			const roomL = (c - half - MS_GAP) - prev - NEXT_GAP
			const need = Math.min(tw, BESIDE_MIN)
			const left = roomR < need && roomL >= need
			if (roomR < need && !left) {
				// (job 586) no room beside the diamond (it sits on a bar, or between two): one line under the bar
				const view = { plan: id, kind: 'tlMilestone', name, date, side: 'right', room: 0 }
				const under = underLine(row, m.box, name !== '' ? name + ' · ' + date : date, x0, right, underEnd)
				if (under) {
					view.under = under
					underEnd = under.x + under.w
					labels.push({ id: m.id, rect: labelRect(under.x, under.y, under.w, under.h) })
				}
				items.set(m.id, view)
				stopAt.set(m.id, { start: c - MS_KEEP, end: c + half + MS_GAP })
				continue
			}
			const room = Math.max(0, Math.min(tw, left ? roomL : Math.min(roomR, stop - (c + half + MS_GAP))))
			const view = { plan: id, kind: 'tlMilestone', name, date, side: left ? 'left' : 'right', room }
			items.set(m.id, view)
			if (room > 0) labels.push({ id: m.id, rect: labelRect(left ? c - half - MS_GAP - room : c + half + MS_GAP, m.box.y + m.box.h / 2 - 17, room, 34) })
			// a text left of it stops before its left text, a text right of it starts after its right text
			stopAt.set(m.id, left ? { start: c - half - MS_GAP - room, end: c + MS_KEEP } : { start: c - MS_KEEP, end: c + half + MS_GAP + room })
		}
		for (const r of row) {
			if (r.kind !== 'tlBar') continue
			const d = barDates(tl, r.box, x0)
			const progress = progressOf(r.item.data.progress)
			const name = nameOf(r.item)
			const dates = barDateText(tl, d, progress, o)
			const nw = boldLineWidth(name, BAR_NAME_SIZE)
			const dw = lineWidth(dates, BAR_DATE_SIZE)
			const w = r.box.w
			let next = right
			let stop = right - NEXT_GAP
			let gap = NEXT_GAP
			for (const q of row) {
				if (q === r) continue
				if (q.kind === 'tlBar' && q.box.x > r.box.x) {
					next = Math.min(next, q.box.x)
					stop = Math.min(stop, q.box.x - gapTo(q))
					gap = Math.max(gap, gapTo(q))
				}
				if (q.kind === 'tlMilestone' && q.box.x + q.box.w / 2 > r.box.x + w) next = Math.min(next, stopAt.get(q.id).start)
			}
			const room = next - (r.box.x + w + BESIDE_GAP) - NEXT_GAP
			let mode = 'none'
			// (job 589) inside only with INNER_MIN clear of the diamonds on the bar: those drawn above it (one below it covers nothing)
			const on = diamonds.filter((m) => (model.compareOrder?.(m.id, r.id) ?? 1) > 0).map((m) => m.box)
			let inner = null
			const tw = Math.max(nw, dw) + UNCUT_SLACK
			if (uncut) {
				// (job 635) inside where both fit whole, else beside it whole
				inner = innerRoom(r.box, on, BAR_PAD)
				mode = inner.w >= Math.max(INNER_MIN, tw) ? 'inside' : 'beside'
			} else if (nw + 2 * BAR_PAD <= w && dw + 2 * BAR_PAD <= w && (inner = innerRoom(r.box, on, BAR_PAD)).w >= INNER_MIN) mode = 'inside'
			else if (room >= Math.min(nw, BESIDE_MIN) && room > 0) mode = 'beside'
			else if (w >= SHORT_MIN_W && (inner = innerRoom(r.box, on, SHORT_PAD)).w >= INNER_MIN) mode = 'short'
			const color = rowColored(r.item) ? rowColor(i) : ownColor(r.item)
			const shown = uncut ? tw : Math.max(0, Math.min(room, stop - (r.box.x + w + BESIDE_GAP)))
			if (uncut) ext.set(r.id, r.box.x + w + (mode === 'beside' ? BESIDE_GAP + tw + gap : 0))
			const view = { plan: id, kind: 'tlBar', name, dates, progress, mode, room: mode === 'beside' ? shown : 0, light: color.light, strong: color.strong, from: d.from, last: dayOf(d.end) }
			if ((mode === 'inside' || mode === 'short') && inner.cut) view.inner = { x: inner.x, w: inner.w }
			if (mode === 'beside') {
				// (job 591) where its name and dates stand (nodes/planParts.js), widened: a dependency keeps out of it
				const lx = r.box.x + w + BESIDE_GAP
				const cy = r.box.y + r.box.h / 2
				view.label = [lx - LABEL_CLEAR, cy - 17 - LABEL_CLEAR, lx + Math.min(shown, Math.max(nw, dw)) + LABEL_CLEAR, cy + 17 + LABEL_CLEAR]
				labels.push({ id: r.id, rect: view.label })
			}
			if (mode === 'inside' || mode === 'short') {
				const lx = view.inner?.x ?? (mode === 'short' ? SHORT_PAD : BAR_PAD)
				const lw = Math.min(view.inner?.w ?? w - 2 * lx, mode === 'short' ? boldLineWidth(name, SHORT_SIZE) : Math.max(nw, dw))
				const lh = mode === 'short' ? SHORT_SIZE * 1.2 : 34
				if (lw > 0) inside.push({ rect: labelRect(r.box.x + lx, r.box.y + (r.box.h - lh) / 2, lw, lh), size: mode === 'short' ? SHORT_SIZE : BAR_NAME_SIZE })
			}
			items.set(r.id, view)
			bars.set(r.id, { box: r.box, view })
		}
	})
	const connectors = new Map()
	const beside = new Map()
	const besideEnd = new Map()
	const deps = new Set()
	const boxes = [...[...bars.values()].map((b) => b.box), ...diamonds.map((d) => d.box)]
	for (const cid of model.connectorsOf?.([...bars.keys()]) ?? []) {
		const c = model.get(cid)
		const s = c?.data?.start
		const e = c?.data?.end
		const A = bars.get(s?.item)
		const B = bars.get(e?.item)
		if (!A || !B || s.item === e.item) continue
		const okS = endpointForm(s) === 'auto' || (endpointForm(s) === 'anchor' && s.ax === 1)
		const okE = endpointForm(e) === 'auto' || (endpointForm(e) === 'anchor' && e.ax === 0)
		if (!okS || !okE) continue
		deps.add(cid)
		if (A.view.label) beside.set(cid, A.view.label)
		if (B.view.label) besideEnd.set(cid, B.view.label)
		if (B.view.from > A.view.last) continue
		connectors.set(cid, { plan: id, conflict: true, warn: warnAt(B.box, labels.map((l) => l.rect), boxes), title: A.view.name })
	}
	// (job 782) the lines between two bars or milestones of the plan
	const lines = []
	for (const cid of typeof model.routeOf === 'function' ? model.connectorsOf?.([...items.keys()]) ?? [] : []) {
		const c = model.get(cid)
		const g = model.routeOf(cid)?.geom
		if (items.has(c?.data?.start?.item) && items.has(c.data.end?.item) && Array.isArray(g?.hitPts) && g.hitPts.length >= 4) lines.push({ id: cid, drawn: drawnLines(c, g.hitPts) })
	}
	// (job 781) every text a line could run through: the units of the axis, every label, the texts inside bars
	const texts = across.length > 0 || lines.length > 0 ? [
		...unitSpans(planAxis(tl, laneHeadW(it, a.w), a.w, { lang: o.lang, week: TEXTS.week }).units, a.w)
			.map((s) => ({ rect: labelRect(a.x + s.x0, a.y + AXIS_UNIT_Y - s.size * 0.6, s.x1 - s.x0, s.size * 1.2), size: s.size })),
		...labels.map((l) => ({ id: l.id, flag: l.flag, rect: l.rect, size: l.flag ? FLAG_SIZE : items.get(l.id).under ? UNDER_SIZE : BAR_NAME_SIZE })),
		...inside,
	] : []
	const fill = shownColor(it.style?.fill)
	for (const { id: cid, drawn } of lines) {
		const gaps = []
		for (const x of texts) {
			const r = x.rect
			if (!drawn.some((p) => lineCrosses(p, r))) continue
			const box = { x: r[0] + LABEL_CLEAR - GROUND_PAD, y: r[1] + LABEL_CLEAR, w: r[2] - r[0] - 2 * LABEL_CLEAR + 2 * GROUND_PAD, h: r[3] - r[1] - 2 * LABEL_CLEAR }
			gaps.push({ ...box, size: x.size })
			// (job 619) a label a line runs through stands on a ground in the plan's fill (a flag has its own)
			if (x.id && !x.flag) items.get(x.id).ground = { ...box, fill: typeof fill === 'string' && /^#[0-9a-f]{6}$/.test(fill) ? fill : '#ffffff' }
		}
		if (gaps.length > 0) connectors.set(cid, { plan: id, ...connectors.get(cid), gaps })
	}
	// (job 781) the line of a milestone across all rows leaves the texts it would run through free
	if (across.length > 0) {
		for (const m of across) {
			const line = items.get(m.id).line
			line.gaps = texts.filter((x) => x.id !== m.id && x.rect[0] < m.x && x.rect[2] > m.x && x.rect[1] < line.bottom && x.rect[3] > line.top)
				.map((x) => ({ y0: x.rect[1], y1: x.rect[3], size: x.size }))
				.sort((p, q) => p.y0 - q.y0)
		}
	}
	return uncut ? { items, connectors, beside, besideEnd, deps, labels, flags, ext } : { items, connectors, beside, besideEnd, deps, labels, flags }
}

/**
 * @param {object} model SceneModel (get)
 * @param {string} id an item
 * @return {string|null} the project plan whose view it draws: a bar's or milestone's parent, a connector's start
 *   item's; null for none
 */
export function planOf(model, id) {
	const it = model.get(id)
	if (!it) return null
	const of = (cid) => {
		const c = model.get(cid)
		return isTlShape(c) && c.parent !== null && c.parent !== undefined && isTimeline(model.get(c.parent)) ? c.parent : null
	}
	if (it.t === 'connector') return typeof it.data?.start?.item === 'string' ? of(it.data.start.item) : null
	// (job 528) a chronology draws from its own view, its events and periods from it too
	if (isChrono(it)) return id
	if (isChShape(it) && it.parent !== null && it.parent !== undefined && isChrono(model.get(it.parent))) return it.parent
	return of(id)
}

/**
 * The project plans a change touches: a plan itself, the plan of a bar or milestone, both plans of a connector's
 * ends, and the plan an item drew before (was).
 *
 * @param {object} model SceneModel (after the change)
 * @param {Iterable<string>} ids the changed items (added, removed, updated, moved)
 * @param {(id: string) => (string|null)} [was] the plan an item's node drew before
 * @return {Set<string>} plan ids
 */
export function touchedPlans(model, ids, was = () => null) {
	const out = new Set()
	for (const id of ids) {
		const before = was(id)
		if (before) out.add(before)
		const it = model.get(id)
		if (!it) continue
		if (isTimeline(it)) out.add(id)
		const p = planOf(model, id)
		if (p !== null) out.add(p)
		if (it.t === 'connector' && typeof it.data?.end?.item === 'string') {
			const q = planOf(model, it.data.end.item)
			if (q !== null) out.add(q)
		}
	}
	return out
}

/**
 * @param {object} model SceneModel (get, childrenOf, connectorsOf)
 * @param {Iterable<string>} plans plan ids
 * @return {Set<string>} what draws from their views: their bars and milestones and the connectors at those
 */
export function planDependents(model, plans) {
	const kids = []
	const chronos = []
	for (const tid of plans) {
		// (job 528) a chronology: itself, its events and periods
		if (isChrono(model.get(tid))) {
			chronos.push(tid)
			for (const cid of model.childrenOf(tid) ?? []) if (isChShape(model.get(cid))) chronos.push(cid)
			continue
		}
		for (const cid of model.childrenOf(tid)) if (isTlShape(model.get(cid))) kids.push(cid)
		// (job 637) the plan itself: its month names keep clear of the flags of its milestones
		chronos.push(tid)
	}
	const out = new Set([...kids, ...chronos])
	for (const c of model.connectorsOf?.(kids) ?? []) out.add(c)
	return out
}

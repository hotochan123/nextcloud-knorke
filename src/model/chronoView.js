/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * What a chronology and its children draw (factory job 528, design round 6
 * C1), pure: like a project plan's (planView.js), the nodes of an event, a
 * period and the chronology see only their own item, so the renderer asks
 * chronoViews for what depends on the whole chronology and hands it over
 * (abs.plan).
 *
 * - colours: an event takes its category's tones (data.cat, a category of
 *   data.ch.cats), else grey; a period the palette tone of its style.fill
 * - an event: its kind as drawn (chronoFrame.js cardSize: job 547, a card in a dense spot compact), its card inside
 *   its box (at the outer side, at most as wide as the box, its x where the
 *   layout puts it, kept inside the box), the point on the line (x at its
 *   date; outside the box: the box's middle), its texts (date, title, a key
 *   event's second line) and picture; a box stored before job 528 draws the
 *   same way; (job 545, round 6b A1) its anchor on the edge of the line
 *   towards the card (ANCHOR_EDGE) and the distance to its nearest
 *   neighbour (gap)
 * - a period: its bracket's level (chronoFrame.js periodPlaces), its name
 *   and dates and the room of its label (periodLabel)
 * - the chronology: its line's y, margin and the move of the years' labels
 *   for the brackets, its categories and legend, the points of its events
 *   and (job 551, round 6b step 9) below chronoZoom.js CARD_STEP the labels
 *   of its events or the overview at a zoom (labels, overview; kept per zoom
 *   level)
 */
import { chLabel, chRange, checkDate, chronoTexts, durationText, isChShape, lensUnits, localToday, padOf, scaleUnits, unitW, unitsOf, xOf } from './chrono.js'
import {
	BOTTOM_PAD, BRACKET_H, CH_H_MAX, EDGE, FLOOR_GAP, cardPictureH, POINT_DX, TOP_PLAIN, bracketTop, cardSize, catsOf, denseIds, denseRuns, denseScale, eventPointDx, chronoMetrics, eventSize, eventTexts, isChrono,
	legendShown, chronoLine, lensOf, lineOfData, lineYOf, periodName, periodPlaces, periodSpans,
} from './chronoFrame.js'
import { PALETTE, contrastTextOn, frameStroke } from './tokens.js'
import { cutTitle, labelLayout, overviewLayout } from './chronoZoom.js'
import { boldLineWidth } from './text.js'

/** The tones of an event without a category (F14: grey). */
export const NO_CAT = Object.freeze({ light: '#e0e0dd', strong: '#6f6f6d' })

/**
 * (Job 555) The text colour of a key event's card on its category tone: #191b1d on the light tones,
 * white on a dark one (the category "Black"), so the card stays readable (at least 4.5 : 1).
 * (Job 560) Here, so the board's card (scene/nodes/chronoParts.js) uses it too without loading
 * the vertical view's module; timeViews.js re-exports it.
 *
 * @param {string} light the card's tone, #rrggbb
 * @return {'#191b1d'|'#ffffff'} its text colour
 */
export function bigCardInk(light) {
	return contrastTextOn(light) === '#ffffff' ? '#ffffff' : '#191b1d'
}
/** (Job 545, round 6b A1) How far the middle of an event's anchor lies from the middle of the line, towards its card: the line's edge. */
export const ANCHOR_EDGE = 3
/** An event's card keeps at least this much of its box for the stem. */
export const STEM_MIN = 8

/**
 * @param {string} key a palette key
 * @return {{light: string, strong: string}} its tones
 */
function tonesOf(key) {
	const p = PALETTE.find((e) => e.key === key)
	return p ? { light: p.light, strong: p.strong } : NO_CAT
}

/**
 * Where an event draws its card and its point inside its box (see the file
 * comment); also its hit area (SceneModel, round 1 of job 528: an event on an
 * outer floor must not catch the clicks on the cards of the inner floors).
 *
 * @param {object} ch its chronology's data.ch
 * @param {number} W the chronology's width
 * @param {{x: number, w: number, h: number, data: object}} c the event (its box relative to the chronology)
 * @param {string} today the local date of today
 * @param {boolean} [dense] (job 547) it lies in a dense spot (denseEvents): a card is a compact card
 * @return {{size: object, below: boolean, px: number, card: object, point: object}} card {x, y, w, h} and point {x, y}
 *   relative to the box; px the point's x in the chronology
 */
export function eventGeometry(ch, W, c, today, dense = false) {
	const size = cardSize(c.data, dense)
	const below = c.data.side === 'below'
	const x = xOf(ch, c.data.at, W, today)
	const px = Math.max(0, Math.min(W, Number.isFinite(x) ? x : 0))
	const cw = Math.max(0, Math.min(size.w, c.w))
	const chh = Math.max(0, Math.min(size.h, c.h - STEM_MIN))
	const want = Math.max(EDGE, Math.min(W - EDGE - cw, size.kind === 'point' ? px - POINT_DX : px - cw / 2))
	// (job 547) a card moved aside in its row lies at the end of its box away from its point
	const cx = px <= c.x + 0.01 && c.w > cw ? c.w - cw : px >= c.x + c.w - 0.01 && c.w > cw ? 0 : Math.max(c.x, Math.min(c.x + c.w - cw, want)) - c.x
	const pxr = eventPointDx(ch, W, c, today)
	return { size, below, px, card: { x: cx, y: below ? c.h - chh : 0, w: cw, h: chh }, point: { x: pxr, y: below ? 0 : c.h } }
}

/**
 * @param {object} ch a chronology's data.ch
 * @param {number} W its width
 * @param {string} at an event's date
 * @param {string} today the local date of today
 * @return {number} x of the event's point, kept on the chronology
 */
function pointX(ch, W, at, today) {
	const x = xOf(ch, at, W, today)
	return Math.max(0, Math.min(W, Number.isFinite(x) ? x : 0))
}

/**
 * (Job 547, round 6b step 6) The events of a chronology that lie in a dense spot (chronoFrame.js denseIds, the rule
 * its layout follows): their cards are compact cards.
 *
 * @param {object} model SceneModel (get, abs, childrenOf)
 * @param {string} id a chronology (isChrono)
 * @param {string} today the local date of today
 * @return {Set<string>} their ids
 */
export function denseEvents(model, id, today) {
	return new Set(denseSpots(model, id, today).keys())
}

/**
 * (Job 554) The dense spots of a chronology one by one (the rule of denseEvents): each event in one with the index
 * of its spot, so two spots that follow each other stay apart (the vertical view on the phone).
 *
 * @param {object} model SceneModel (get, abs, childrenOf)
 * @param {string} id a chronology (isChrono)
 * @param {string} today the local date of today
 * @return {Map<string, number>} event id → index of its dense spot, in the order of the line
 */
export function denseSpots(model, id, today) {
	const ch = lineOfData(model.get(id).data)
	const W = model.abs(id)?.w ?? 0
	const points = []
	const evs = []
	for (const cid of model.childrenOf(id) ?? []) {
		const c = model.get(cid)
		if (isChShape(c) && c.parent === id && c.data.kind === 'chEvent' && checkDate(c.data.at)) {
			// (job 569) a widened even line: as at CH_UNIT_W per unit
			points.push({ id: cid, x: pointX(ch, W, c.data.at, today) * denseScale(ch) })
			evs.push({ id: cid, at: c.data.at, data: c.data })
		}
	}
	// (job 549) a "lens" line finds them where they lie without its magnifiers (as lensOf)
	const even = { ...ch, scale: 'even' }
	delete even.lens
	const pts = ch.scale === 'lens' ? evs.map((e) => ({ id: e.id, x: unitW(ch) * unitsOf(even, e.at) })) : points
	const out = new Map()
	denseRuns(pts).forEach((run, i) => {
		for (const q of run) out.set(q.id, i)
	})
	return out
}

/**
 * (Job 547, round 1) The card an event of a chronology draws, in its box: moved aside in its row, compact in a dense
 * spot (the text editor lies on it).
 *
 * @param {object} model SceneModel (get, has, abs, childrenOf)
 * @param {string} id an event
 * @param {string} [today] the local date of today
 * @return {{x: number, y: number, w: number, h: number}|null} relative to its box; null: no event of a chronology
 */
export function eventCardOf(model, id, today = localToday()) {
	const it = model?.has?.(id) ? model.get(id) : null
	const fid = it?.parent ?? null
	const f = fid !== null && model.has(fid) ? model.get(fid) : null
	if (it?.t !== 'shape' || it.data?.kind !== 'chEvent' || !checkDate(it.data.at) || !isChrono(f)) return null
	const fa = model.abs(fid)
	const ea = model.abs(id)
	if (!fa || !ea) return null
	const dense = cardSize(it.data, false).kind === 'card' && denseEvents(model, fid, today).has(id)
	return eventGeometry(chronoLine(model, fid), fa.w, { x: ea.x - fa.x, w: ea.w, h: ea.h, data: it.data }, today, dense).card
}

/**
 * (Job 560) The text colour of an event's key-event card as the board draws it (bigCardInk on its
 * category's light tone), for the editor lying on the card; null for any other event or item.
 *
 * @param {object} model SceneModel (get, has)
 * @param {string} id an item
 * @return {('#191b1d'|'#ffffff'|null)} the card's text colour
 */
export function eventCardInk(model, id) {
	const it = model?.has?.(id) ? model.get(id) : null
	const fid = it?.parent ?? null
	const f = fid !== null && model.has(fid) ? model.get(fid) : null
	if (it?.t !== 'shape' || it.data?.kind !== 'chEvent' || !isChrono(f) || eventSize(it.data).kind !== 'big') return null
	const cat = catsOf(chronoLine(model, fid)).find((c) => c.id === it.data.cat)
	return bigCardInk((cat ? tonesOf(cat.color) : NO_CAT).light)
}

/**
 * (Job 640) The ground of an event's card with a picture as the board draws it (a picture card white, a key event its
 * category's light tone), for the editor covering that card while its text is edited; null for any other event or item.
 *
 * @param {object} model SceneModel (get, has)
 * @param {string} id an item
 * @return {string|null} the card's fill, #rrggbb
 */
export function eventCardFill(model, id) {
	const it = model?.has?.(id) ? model.get(id) : null
	const fid = it?.parent ?? null
	const f = fid !== null && model.has(fid) ? model.get(fid) : null
	if (it?.t !== 'shape' || it.data?.kind !== 'chEvent' || !isChrono(f)) return null
	const size = eventSize(it.data)
	if (size.ph <= 0) return null
	if (size.kind !== 'big') return '#ffffff'
	const cat = catsOf(chronoLine(model, fid)).find((c) => c.id === it.data.cat)
	return (cat ? tonesOf(cat.color) : NO_CAT).light
}

/**
 * @param {{x: number, w: number}} b a bracket
 * @param {Array<{x: number, w: number}>} others the others of its level
 * @param {number} W the width they lie in
 * @return {number} (job 626) the width its label may take around its middle: half the gap to the next one on both sides,
 *   all of it to the edge
 */
export function labelRoom(b, others, W) {
	return b.w + Math.max(0, Math.min(2 * b.x, 2 * (W - b.x - b.w), ...others.map((o) => Math.max(o.x - b.x - b.w, b.x - o.x - o.w))))
}

/**
 * (Job 626) The label of a bracket: "name · dates" on its line where it fits there, else under the line, as wide as the
 * room beside the bracket allows (view.room); where that is too narrow the name alone, at last cut with "…".
 *
 * @param {{name: string, range: string, room: number}} view the period's view
 * @param {number} w the bracket's width
 * @param {number} size the text's size (screen px)
 * @param {number} k world units of a screen px
 * @return {{text: string, w: number, under: boolean}|null} w: its width (screen px); null: no room at all
 */
export function periodLabel(view, w, size, k) {
	const inside = w / k - 28
	const room = view.room / k - 6
	const short = view.name || view.range
	// (job 635) an export with uncut texts: "name · dates" whole, on the line where it fits there, else under it
	if (view.uncut === true) {
		const text = view.name ? view.name + ' · ' + view.range : short
		if (!text) return null
		const tw = boldLineWidth(text, size)
		return { text, w: tw, under: tw > inside }
	}
	for (const text of [view.name ? view.name + ' · ' + view.range : short, short]) {
		const tw = boldLineWidth(text, size)
		if (tw <= inside || tw <= room) return { text, w: tw, under: tw > inside }
	}
	const text = room < 24 ? '' : cutTitle(short, room, size)
	return text.length < 2 ? null : { text, w: boldLineWidth(text, size), under: true }
}

/**
 * @param {object} f a chronology
 * @param {object[]} kids its children
 * @return {object} a model of only them (get, abs, childrenOf), for chronoLine
 */
function kidModel(f, kids) {
	const byId = new Map([[f.id, f], ...kids.map((c) => [c.id, c])])
	return { get: (i) => byId.get(i), abs: (i) => byId.get(i), childrenOf: () => kids.map((c) => c.id) }
}

/**
 * (Job 626) Where a chronology shows what is stored off its place: every period at its bracket (before job 626 one was a
 * band on the line), the cards below the line no higher than under the brackets, a card that lay below a moved one
 * below it again, every box at the line, the frame as high as that needs. So neither an old chronology nor an undo
 * that puts back only a part (a child locked or changed by somebody else meanwhile) covers a card. The frame's
 * corner, every x and all other children stay, the line too unless a card above would lie outside. Nothing is
 * stored: every device computes the same, and the next layout of the chronology (layoutOps) saves it.
 *
 * @param {object} f the chronology as stored (isChrono)
 * @param {object[]} kids its events and periods as stored (isChShape)
 * @return {Map<string, {y?: number, h: number, data?: object}>} what shows differently, by id; empty: nothing
 */
export function settledBrackets(f, kids) {
	const out = new Map()
	const pers = kids.filter((c) => c.data.kind === 'chPeriod' && checkDate(c.data.from) && checkDate(c.data.to))
	const evs = kids.filter((c) => c.data.kind === 'chEvent' && checkDate(c.data.at))
	const L0 = lineYOf(f.data, f.h)
	const off = (a, b) => Math.abs(a - b) >= 1
	// without a bracket only what lies off the line or outside the frame
	if (pers.length === 0 && evs.every((c) => (c.data.side === 'below' ? !off(c.y, L0) && c.y + c.h < f.h + 1 : !off(c.y + c.h, L0) && c.y > -1))) return out
	const up = Math.max(0, ...evs.filter((c) => c.data.side !== 'below').map((c) => c.h))
	const L = up > L0 + 1 ? Math.ceil(up + TOP_PLAIN) : L0
	// (job 635) an export's own model with uncut texts: the levels by the spans of the labels
	const spans = pers.map((c) => ({ id: c.id, from: c.data.from, to: c.data.to, xW: c.data.xW }))
	const pl = periodPlaces(spans.some((q) => q.xW > 0) ? periodSpans(spans, chronoLine(kidModel(f, kids), f.id), f.w, localToday()) : spans)
	for (const c of pers) {
		const y = L + bracketTop(pl.places.get(c.id))
		if (off(c.y, y)) out.set(c.id, { y, h: BRACKET_H })
	}
	const m = chronoMetrics(pl.levels)
	let down = m.rowsEnd
	const byId = new Map([[f.id, f], ...kids.map((c) => [c.id, c])])
	const model = { get: (i) => byId.get(i), abs: (i) => byId.get(i), childrenOf: () => kids.map((c) => c.id) }
	const today = localToday()
	const line = chronoLine(model, f.id)
	const dense = denseEvents(model, f.id, today)
	const cards = []
	for (const c of evs) {
		if (c.data.side === 'below') {
			const g = eventGeometry(line, f.w, c, today, dense.has(c.id)).card
			cards.push({ c, x: c.x + g.x, w: g.w, h: g.h, y: g.y, to: 0 })
		} else if (off(c.y + c.h, L)) out.set(c.id, { y: L - c.h, h: c.h })
	}
	cards.sort((p, q) => p.y - q.y || (p.c.id < q.c.id ? -1 : 1))
	cards.forEach((p, i) => {
		p.to = pers.length > 0 ? Math.max(p.y, m.belowStart) : p.y
		for (const q of cards.slice(0, i)) {
			if (q.to > q.y && q.y + q.h <= p.y && q.x < p.x + p.w && p.x < q.x + q.w) p.to = Math.max(p.to, q.to + q.h + FLOOR_GAP)
		}
		const y = off(p.c.y, L) ? { y: L } : null
		if (y || p.to > p.y) out.set(p.c.id, { ...y, h: p.c.h + p.to - p.y })
		down = Math.max(down, p.to + p.h)
	})
	const h = Math.min(CH_H_MAX, Math.ceil(L + down + BOTTOM_PAD))
	if (L !== L0 || (h > f.h && (out.size > 0 || L + down > f.h))) out.set(f.id, { h: Math.max(h, f.h), data: { ...f.data, chLine: { y: Math.round(L), h: Math.max(h, f.h) } } })
	return out
}

/**
 * @param {object} model SceneModel (get, has, abs, childrenOf)
 * @param {string} id a chronology
 * @param {object} [o] options
 * @param {string} [o.today] the local date of today
 * @param {string} [o.lang] the language of the dates
 * @return {{items: Map<string, object>, connectors: Map}|null} the view of the chronology itself (under its id) and
 *   of each event and period (direct children); null for no chronology
 */
export function chronoViews(model, id, o = {}) {
	const it = model?.has?.(id) ? model.get(id) : null
	if (!isChrono(it)) return null
	const a = model.abs(id)
	if (!a) return null
	const today = o.today ?? localToday()
	// (job 549) the line with its magnifiers
	const ch = chronoLine(model, id)
	const W = a.w
	// (job 564) the line may lie off the middle (data.chLine)
	const lineY = lineYOf(it.data, a.h)
	const cats = catsOf(ch)
	const catTones = new Map(cats.map((c) => [c.id, tonesOf(c.color)]))
	const catTonesList = cats.map((c) => ({ id: c.id, ...tonesOf(c.color) }))
	const evs = []
	const pers = []
	for (const cid of model.childrenOf(id) ?? []) {
		const c = model.get(cid)
		if (!isChShape(c) || c.parent !== id) continue
		if (c.data.kind === 'chEvent' ? checkDate(c.data.at) : checkDate(c.data.from) && checkDate(c.data.to)) {
			;(c.data.kind === 'chEvent' ? evs : pers).push({ id: cid, c })
		}
	}
	const pl = periodPlaces(periodSpans(pers.map(({ id: pid, c }) => ({ id: pid, from: c.data.from, to: c.data.to, xW: c.data.xW })), ch, W, today))
	// (job 547) the cards in dense spots are compact
	const dense = ch.scale === 'lens'
		? lensOf(ch, evs.map(({ id: eid, c }) => ({ id: eid, at: c.data.at, data: c.data }))).dense
		: denseIds(evs.map(({ id: eid, c }) => ({ id: eid, x: pointX(ch, W, c.data.at, today) * denseScale(ch) })))
	const items = new Map()
	const points = []
	// (job 551) the labels and the overview per zoom level (thousandths of the scale)
	const memo = { labels: new Map(), over: new Map() }
	const lang = o.lang
	const keep = (map, s, f) => {
		const key = Math.round(s * 1000)
		if (!map.has(key)) {
			if (map.size > 64) map.clear()
			map.set(key, f(key / 1000))
		}
		return map.get(key)
	}
	const frame = {
		kind: 'chrono', W, H: a.h, lineY, pad: padOf(ch), line: ch, lenses: lensUnits(ch).map((l) => ({ x0: xOf(ch, l.a, W, today), x1: xOf(ch, l.b, W, today), k: l.k, a: l.a, b: l.b })),
		// (job 620) its squeezed gaps: where they lie and their label ("40 years later": from the content before to the content after)
		gaps: scaleUnits(ch).filter((g) => g.gap).map((g) => ({ x0: xOf(ch, g.a, W, today), x1: xOf(ch, g.b, W, today), a: g.a, b: g.b, text: chronoTexts().gapLater.replace('{d}', durationText(g.from, g.to)) })), cats: cats.map((c) => ({ ...c, ...tonesOf(c.color) })), legend: legendShown(ch), points,
		today,
		// (job 552) the language of its dates (the list of a magnifier names its range in it)
		lang,
		/** @param {number} s the camera scale @return {Map<string, object>} (job 551) the labels of its events (chronoZoom.js labelLayout) */
		labels(s) {
			return keep(memo.labels, s, (q) => labelLayout({ W, H: a.h, lineY, rows: pl.levels }, points, q))
		},
		/** @param {number} s the camera scale @return {object} (job 551) its overview (chronoZoom.js overviewLayout) */
		overview(s) {
			return keep(memo.over, s, (q) => overviewLayout({ W, H: a.h, lineY, line: ch, cats: catTonesList }, points, q, today, lang))
		},
	}
	items.set(id, frame)
	for (const { id: eid, c } of evs) {
		const { size, below, px, card, point } = eventGeometry(ch, W, c, today, dense.has(eid))
		const tones = catTones.get(c.data.cat) ?? NO_CAT
		const t = eventTexts(c.data)
		const date = chLabel(c.data.at, o.lang)
		points.push({ id: eid, x: px, at: c.data.at, title: t.title, date, ek: size.kind, pic: size.ph > 0, cat: c.data.cat, strong: tones.strong })
		items.set(eid, {
			kind: 'chEvent', id: eid, ek: size.kind, compact: size.compact, ...tones, below,
			card, point, anchor: { x: point.x, y: below ? point.y + ANCHOR_EDGE : point.y - ANCHOR_EDGE },
			// the distance to the nearest other point (world units; set below)
			gap: Infinity,
			title: t.title, rest: t.rest, date, pic: size.pic,
			// (job 551) its box in the chronology (the labels lie in the chronology's coordinates)
			box: { x: c.x, y: c.y },
			// job 530: its symbol (null: the circle)
			icon: typeof c.data.icon === 'string' && c.data.icon !== 'circle' ? c.data.icon : null,
			ph: cardPictureH(size, card),
			frame,
		})
	}
	// (job 545) each point's distance to its nearest neighbour on the line (both sides of it)
	const byX = [...points].sort((p, q) => p.x - q.x)
	for (let i = 0; i < byX.length; i++) {
		const v = items.get(byX[i].id)
		const l = i > 0 ? byX[i].x - byX[i - 1].x : Infinity
		const r = i < byX.length - 1 ? byX[i + 1].x - byX[i].x : Infinity
		v.gap = Math.min(l, r)
	}
	for (const { id: pid, c } of pers) {
		const level = pl.places.get(pid) ?? 0
		const fill = typeof c.style?.fill === 'string' ? c.style.fill : '#b3e8b3'
		items.set(pid, {
			kind: 'chPeriod', id: pid, level, strong: frameStroke(fill),
			name: periodName(c.data), range: chRange(c.data.from, c.data.to, o.lang),
			room: labelRoom(c, pers.filter((q) => q.id !== pid && pl.places.get(q.id) === level).map((q) => q.c), W),
			// (job 635) an export with uncut texts: its whole label (periodLabel)
			uncut: o.uncut === true,
			// (job 551) the line's middle in its box
			ly: lineY - c.y,
			frame,
		})
	}
	return { items, connectors: new Map() }
}

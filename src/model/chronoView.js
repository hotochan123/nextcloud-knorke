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
 *   same way; (job 545, round 6b A1) its anchor on the edge towards the card
 *   (ANCHOR_BAND_EDGE on the band of a period on the line, else ANCHOR_EDGE)
 *   and the distance to its nearest neighbour (gap)
 * - a period: on the line or a bracket (chronoFrame.js periodPlaces), its
 *   name inside the band when it fits, else under it up to the next period
 *   on the line; a bracket's text "name · dates"
 * - the chronology: its line's y, margin and the move of the years' labels
 *   for the brackets, its categories and legend, the points of its events
 *   and (job 551, round 6b step 9) below chronoZoom.js CARD_STEP the labels
 *   of its events or the overview at a zoom (labels, overview; kept per zoom
 *   level)
 */
import { chLabel, chRange, checkDate, chronoTexts, durationText, isChShape, lensUnits, localToday, padOf, scaleUnits, unitW, unitsOf, xOf, yearValue } from './chrono.js'
import {
	BAND_NAME_SIZE, BAND_PAD, BRACKET_H, CH_LINE_BAND_H, EDGE, POINT_DX, cardSize, catsOf, denseIds, denseRuns, denseScale, eventPointDx, chronoMetrics, eventSize, eventTexts, isChrono,
	legendShown, chronoLine, lensOf, lineOfData, lineYOf, nameFits, periodName, shownPlaces,
} from './chronoFrame.js'
import { PALETTE, contrastTextOn, frameStroke, shownColor } from './tokens.js'
import { labelLayout, overviewLayout } from './chronoZoom.js'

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
/** A period's name inside its band: its size and the padding on both sides (job 545: chronoFrame.js). */
export { BAND_NAME_SIZE, BAND_PAD }
/**
 * (Job 545, round 6b A1) How far the middle of an event's anchor lies from the middle of the line, towards its
 * card: on a period on the line the edge of its band, else the edge of the line.
 */
export const ANCHOR_EDGE = 3
export const ANCHOR_BAND_EDGE = CH_LINE_BAND_H / 2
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
	// (job 567) as its layout placed them (a chronology laid out before keeps its look until its next layout)
	const pl = shownPlaces(pers.map(({ id: pid, c }) => ({ id: pid, from: c.data.from, to: c.data.to, display: c.data.display, y: c.y, h: c.h })), lineY)
	// (job 545) the periods on the line (their years) and whether a name lies under its band
	const bands = []
	let nameBelow = false
	for (const { id: pid, c } of pers) {
		if (pl.places.get(pid)?.bracket) continue
		const a = yearValue(c.data.from)
		const b = yearValue(c.data.to)
		bands.push({ a: Math.min(a, b), b: Math.max(a, b) })
		const name = periodName(c.data)
		if (name !== '' && !nameFits(name, c.w)) nameBelow = true
	}
	const m = chronoMetrics(pl.levels, nameBelow)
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
		gaps: scaleUnits(ch).filter((g) => g.gap).map((g) => ({ x0: xOf(ch, g.a, W, today), x1: xOf(ch, g.b, W, today), a: g.a, b: g.b, text: chronoTexts().gapLater.replace('{d}', durationText(g.from, g.to)) })), metrics: m, cats: cats.map((c) => ({ ...c, ...tonesOf(c.color) })), legend: legendShown(ch), points,
		today,
		// (job 552) the language of its dates (the list of a magnifier names its range in it)
		lang,
		/** @param {number} s the camera scale @return {Map<string, object>} (job 551) the labels of its events (chronoZoom.js labelLayout) */
		labels(s) {
			return keep(memo.labels, s, (q) => labelLayout({ W, H: a.h, lineY, rows: m.rows }, points, q))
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
		// (job 545, A1) the anchor on the edge towards the card: of the band of a period on the line, else of the line
		const Y = yearValue(c.data.at)
		const edge = bands.some((q) => Y >= q.a && Y <= q.b) ? ANCHOR_BAND_EDGE : ANCHOR_EDGE
		items.set(eid, {
			kind: 'chEvent', id: eid, ek: size.kind, compact: size.compact, ...tones, below,
			card, point, edge, anchor: { x: point.x, y: below ? point.y + edge : point.y - edge },
			// the distance to the nearest other point (world units; set below)
			gap: Infinity,
			title: t.title, rest: t.rest, date, pic: size.pic,
			// (job 551) its box in the chronology (the labels lie in the chronology's coordinates)
			box: { x: c.x, y: c.y },
			// job 530: its symbol (null: the circle)
			icon: typeof c.data.icon === 'string' && c.data.icon !== 'circle' ? c.data.icon : null,
			ph: size.ph > 0 && size.w > 0 ? Math.min(card.h, Math.round(size.ph * card.w / size.w)) : 0,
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
	// the periods on the line by x: the room of a name under its band ends at the next one
	const onLine = pers.filter(({ id: pid }) => !pl.places.get(pid)?.bracket).map(({ id: pid, c }) => ({ id: pid, x: c.x })).sort((p, q) => p.x - q.x)
	for (const { id: pid, c } of pers) {
		const place = pl.places.get(pid) ?? { bracket: false, level: 0 }
		const fill = typeof c.style?.fill === 'string' ? c.style.fill : '#b3e8b3'
		const name = periodName(c.data)
		const nextX = onLine.find((q) => q.x > c.x + 0.5)?.x ?? (W - padOf(ch))
		items.set(pid, {
			kind: 'chPeriod', id: pid, bracket: place.bracket, level: place.level, light: shownColor(fill), strong: frameStroke(fill),
			name, range: chRange(c.data.from, c.data.to, o.lang),
			inside: nameFits(name, c.w),
			room: Math.max(c.w, nextX - c.x - 6),
			barH: BRACKET_H,
			// (job 551) the line's middle in its box
			ly: lineY - c.y,
			frame,
		})
	}
	return { items, connectors: new Map() }
}

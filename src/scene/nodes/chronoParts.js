/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Job 528, design round 6 C1) The parts of an event and a period of a
 * chronology, drawn from its view (model/chronoView.js), which the renderer
 * passes as abs.plan; nodes/shape.js builds them instead of the shape's own
 * body and text. Coordinates are the shape's (top left of its box).
 *
 * - event: the card at its view's place (white, a key event in its light
 *   tone, its text and symbol white on a dark tone (job 560, bigCardInk),
 *   a border of its strong tone at CARD_EDGE_ALPHA (key event
 *   BIG_EDGE_ALPHA), the shadows of a note), a picture over its top (whole,
 *   its own proportions), the symbol and the date in its first row, the title
 *   (a card two lines, a picture card one, a key event one large plus a second
 *   line of text); a point event only its title and date beside the point;
 *   (job 545, round 6b step 5) the stem from the card to its anchor: STEM_OUT
 *   straight out of the card, then slanted to STEM_BEFORE before the edge, then
 *   straight to the anchor; the anchor (A1) a filled point in its strong tone
 *   with a white rim on the edge towards the card (chronoView.js edge), a short
 *   mark TICK_W × TICK_LEN instead while its neighbour is closer than TIGHT_PX
 *   on the screen, the main colour with a ring while the own user selects it
 * - period: on the line a band in its strong tone with its name in white
 *   inside or (job 545) on a white ground in the first row under the years;
 *   a bracket a line with its ends and a white badge with "name · dates"
 *
 * The zoom rule (applyChronoLevel; job 551, round 6b step 9, chronoZoom.js):
 * from CARD_STEP the card, its texts while readable; from LABEL_STEP an
 * event's label in screen size (the chronology's labels: its view's
 * frame.labels) with its stem and its anchor in screen size; below it the
 * event draws nothing (the chronology draws the overview). A period below
 * CARD_STEP: its band at least BAND_MIN screen px high, its name in screen
 * size inside or under it; a bracket in the rows under the years.
 */
import { POINT_DX } from '../../model/chronoFrame.js'
import { ICON_KINDS } from '../../model/chronoEdit.js'
import { iconCommands } from '../../model/shapes.js'
import { traceCommands } from '../../model/svgPath.js'
import { BRACKET_Y } from '../../model/chronoFrame.js'
import { ANCHOR_BAND_EDGE, ANCHOR_EDGE, BAND_NAME_SIZE, BAND_PAD, bigCardInk } from '../../model/chronoView.js'
import {
	LABEL_DATE, LABEL_PIC_DX, LABEL_PIC_H, LABEL_PIC_W, LABEL_TITLE, halfBand, rowsBelow, zoomStep,
} from '../../model/chronoZoom.js'
import { lineWidth } from '../../model/planView.js'
import { boldLineWidth } from '../../model/text.js'
import { ZOOM_LEVEL_BASE, shownAt } from '../../model/timeFormat.js'
import { FONT_FAMILY } from '../../model/tokens.js'
import { imageFor } from '../imageCache.js'
import { SHAPE_BASE, positive } from './common.js'
import { PLAN_INK, PLAN_MUTED } from './planParts.js'
import { paintShade } from './shade.js'

/** The card: corner radius, padding, the alpha of its border (a key event's), the stem's width and bend. */
export const CARD_RADIUS = 8
export const CARD_PAD = 12
export const CARD_EDGE_ALPHA = 0.22
export const BIG_EDGE_ALPHA = 0.5
export const STEM_W = 1.5
/** (Job 545) The stem: straight out of the card, its end before the edge, its start kept this far inside the card. */
export const STEM_OUT = 8
export const STEM_BEFORE = 6
export const STEM_INSET = 12
/** (Job 545, A1) The anchor: radius (key event and picture card, other), its white rim. */
export const DOT_R = Object.freeze({ big: 6, image: 6, other: 4.5 })
export const DOT_RIM = 1.5
/** (Job 545) The mark of an anchor whose neighbour is closer than TIGHT_PX screen px: its size, its white rim. */
export const TIGHT_PX = 12
export const TICK_W = 3
export const TICK_LEN = 8
export const TICK_RIM = 1
/** (Job 545) A selected anchor: the main colour, a ring of SEL_RING at SEL_GAP from the point. */
export const SEL_FILL = '#00679e'
export const SEL_RING = 2
export const SEL_GAP = 5
/** (Job 545) The white ground of a name or label under the line: its padding. */
export const PLATE_PAD = 3
/** The symbol in a card's first row: its size, and the date's x from the card's left edge. */
export const ICON_SIZE = 16
export const DATE_X = 34
/**
 * (Job 547, round 6b step 6) A compact card (a card in a dense spot, 140 × 64): its padding, its symbol's size and
 * top, its title's size, line height and top (up to two lines).
 */
export const COMPACT_PAD = 10
export const COMPACT_ICON = 14
export const COMPACT_ICON_Y = 9
export const COMPACT_TITLE = 13
export const COMPACT_LINE = 15
export const COMPACT_TITLE_Y = 26
/** A period: its band's radius, the gap of its name under the line, the bracket's width and the height of its ends. */
export const BAND_RADIUS = 6
/** (Job 545) The name of a period under its band lies in the first row under the years (chronoFrame.js BRACKET_Y). */
export const NAME_BELOW = BRACKET_Y
export const BRACKET_W = 2
export const BRACKET_END = 8
export const BADGE_H = 20
/** (Job 551) Below CARD_STEP (screen px): an anchor's radius, a stem's width, a name's or bracket's text size. */
export const LABEL_DOT_R = 3.5
export const LABEL_STEM_W = 1.5
export const ZOOM_NAME_SIZE = 11

/**
 * @param {string} hex #rrggbb
 * @param {number} a alpha 0..1
 * @return {string} rgba()
 */
function alpha(hex, a) {
	const n = parseInt(String(hex).slice(1, 7), 16)
	return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

/**
 * @param {object} ctx builder context
 * @param {object} attrs text attributes
 * @return {object} a Konva.Text of the chronology (cut with "…")
 */
function text(ctx, attrs) {
	return new ctx.Text({ ...SHAPE_BASE, fontFamily: FONT_FAMILY, wrap: 'none', ellipsis: true, lineHeight: 1.2, ...attrs })
}

/**
 * Traces a rectangle with rounded corners (top only when top is true).
 *
 * @param {object} c canvas context
 * @param {number} x left
 * @param {number} y top
 * @param {number} w width
 * @param {number} h height
 * @param {number} r radius
 * @param {boolean} [top] only the upper corners rounded
 */
export function traceCard(c, x, y, w, h, r, top = false) {
	const rr = Math.max(0, Math.min(r, w / 2, h / 2))
	const rb = top ? 0 : rr
	c.beginPath()
	c.moveTo(x + rr, y)
	c.lineTo(x + w - rr, y)
	if (rr > 0) c.arcTo(x + w, y, x + w, y + rr, rr)
	c.lineTo(x + w, y + h - rb)
	if (rb > 0) c.arcTo(x + w, y + h, x + w - rb, y + h, rb)
	c.lineTo(x + rb, y + h)
	if (rb > 0) c.arcTo(x, y + h, x, y + h - rb, rb)
	c.lineTo(x, y + rr)
	if (rr > 0) c.arcTo(x, y, x + rr, y, rr)
	c.closePath()
}

/**
 * @param {object} view an event's view
 * @return {{x: number, y: number}[]} the stem's points from the card to the point on the line
 */
export function stemPoints(view) {
	const { card, point, below } = view
	const anchor = view.anchor ?? point
	const s = below ? 1 : -1
	const ay = below ? card.y : card.y + card.h
	// (job 547) a point's text moved away from its point gets the slanted stem of a card
	if (view.ek === 'point' && point.x >= card.x && point.x <= card.x + card.w) return [{ x: point.x, y: ay }, { x: anchor.x, y: anchor.y }]
	const ax = Math.max(card.x + STEM_INSET, Math.min(card.x + card.w - STEM_INSET, point.x))
	// (job 545) STEM_OUT straight out of the card, slanted to STEM_BEFORE before the edge, straight to the anchor;
	// a card nearer to the line than that (a box of before job 545) goes straight on
	const out = ay - s * STEM_OUT
	const before = anchor.y + s * STEM_BEFORE
	const pts = [{ x: ax, y: ay }]
	if ((before - out) * s < 0) pts.push({ x: ax, y: out }, { x: anchor.x, y: before })
	pts.push({ x: anchor.x, y: anchor.y })
	return pts
}

/**
 * @param {object} view an event's view
 * @return {number} the radius of its anchor (A1)
 */
export function dotRadius(view) {
	return view.ek === 'big' ? DOT_R.big : view.ek === 'image' ? DOT_R.image : DOT_R.other
}

/**
 * (Job 545) Traces an event's anchor: the point (its rim r larger) or, tight, the mark from the edge outwards.
 *
 * @param {object} c canvas context
 * @param {object} view the event's view
 * @param {boolean} tight the mark instead of the point
 * @param {number} rim how much larger than the point or mark
 */
function traceAnchor(c, view, tight, rim) {
	const a = anchorOf(view, view.state)
	const k = a.k
	c.beginPath()
	if (tight) {
		const y0 = a.below ? a.y : a.y - TICK_LEN * k
		c.rect(a.x - (TICK_W / 2 + rim) * k, y0 - rim * k, (TICK_W + 2 * rim) * k, (TICK_LEN + 2 * rim) * k)
	} else c.arc(a.x, a.y, a.r + rim * k, 0, Math.PI * 2)
}

/**
 * (Job 551) An event's anchor at its zoom step: at the card step where its view puts it; at the label step in
 * screen size on the edge of the line or band on the side of its label.
 *
 * @param {object} view the event's view
 * @param {{step?: string, s?: number}} [st] its zoom state
 * @return {{x: number, y: number, r: number, below: boolean, k: number}} in its box; k the world units of a screen px
 *   (1 at the card step)
 */
export function anchorOf(view, st = {}) {
	const a = view.anchor ?? view.point
	if (st?.step !== 'label' || !(st.s > 0)) return { x: a.x, y: a.y, r: dotRadius(view), below: view.below, k: 1 }
	const k = 1 / st.s
	const edge = view.edge ?? ANCHOR_EDGE
	const line = view.below ? a.y - edge : a.y + edge
	const lab = view.frame?.labels?.(st.s)?.get(view.id)
	const below = lab ? !lab.up : view.below
	const e = edge === ANCHOR_BAND_EDGE ? halfBand(st.s, 'label') : Math.max(ANCHOR_EDGE, 1.5 * k)
	return { x: a.x, y: below ? line + e : line - e, r: LABEL_DOT_R * k, below, k, lab }
}

/**
 * @param {object} view an event's view
 * @param {number} scale the camera scale it is drawn at
 * @return {boolean} (job 545) its anchor is a mark: its nearest neighbour closer than TIGHT_PX screen px, not a key
 *   event or picture card
 */
export function anchorTight(view, scale) {
	return view.ek !== 'big' && view.ek !== 'image' && Number.isFinite(view.gap) && view.gap * scale < TIGHT_PX
}

/**
 * Builds the parts of an event or period into entry (entry.parts.chrono).
 *
 * @param {object} ctx builder context
 * @param {object} entry node entry (root, labels, parts)
 * @param {{w: number, h: number}} abs its box
 * @param {object} view its view (chronoView.js)
 */
export function buildChronoParts(ctx, entry, abs, view) {
	const p = { texts: [], cardParts: [], dot: null, flat: [], badge: [] }
	const add = (node, label = false) => {
		;(label && entry.labels ? entry.labels : entry.root).add(node)
		return node
	}
	if (view.kind === 'chEvent') buildEvent(ctx, p, add, view)
	else buildPeriod(ctx, p, add, abs, view)
	entry.parts.chrono = p
	applyChronoLevel(entry)
}

/**
 * @param {object} ctx builder context
 * @param {object} p the parts
 * @param {Function} add adds a node
 * @param {object} view the event's view
 */
function buildEvent(ctx, p, add, view) {
	const { card } = view
	const big = view.ek === 'big'
	const stem = add(new ctx.Shape({
		...SHAPE_BASE,
		stroke: view.strong,
		strokeWidth: STEM_W,
		sceneFunc: (c, shape) => {
			const pts = stemPoints(view)
			c.beginPath()
			c.moveTo(pts[0].x, pts[0].y)
			for (const q of pts.slice(1)) c.lineTo(q.x, q.y)
			c.strokeShape(shape)
		},
	}))
	p.cardParts.push(stem)
	if (view.ek !== 'point' && card.w > 0 && card.h > 0) {
		p.cardParts.push(add(new ctx.Shape({
			...SHAPE_BASE,
			sceneFunc: (c) => {
				c.save()
				c.translate(card.x, card.y)
				paintShade(c, card.w, card.h, 0)
				c.restore()
			},
		})))
		p.cardParts.push(add(new ctx.Shape({
			...SHAPE_BASE,
			fill: big ? view.light : '#ffffff',
			stroke: alpha(view.strong, big ? BIG_EDGE_ALPHA : CARD_EDGE_ALPHA),
			strokeWidth: 1,
			sceneFunc: (c, shape) => {
				traceCard(c, card.x, card.y, card.w, card.h, CARD_RADIUS)
				c.fillStrokeShape(shape)
				const img = view.ph > 0 ? imageFor(view.pic) : null
				if (img) {
					// the whole picture over the card's width, its top corners rounded
					c.save()
					traceCard(c, card.x, card.y, card.w, view.ph, CARD_RADIUS, true)
					c.clip()
					c.drawImage(img, card.x, card.y, card.w, view.ph)
					c.restore()
				}
			},
		})))
		const compact = view.compact === true
		// (job 560) a key event's text on its tone: white on the category "Black", as in the vertical view
		const ink = big ? bigCardInk(view.light) : PLAN_INK
		const pad = compact ? COMPACT_PAD : CARD_PAD
		const isz = compact ? COMPACT_ICON : ICON_SIZE
		const ty = card.y + view.ph + (compact ? COMPACT_ICON_Y : CARD_PAD)
		p.cardParts.push(add(new ctx.Shape({
			...SHAPE_BASE,
			fill: big && ink === '#ffffff' ? ink : view.strong,
			sceneFunc: (c, shape) => {
				c.beginPath()
				// (job 530) its symbol (Phosphor, 16 on the 24 grid), else the circle
				const cmds = view.icon ? iconCommands(ICON_KINDS[view.icon]) : null
				if (cmds) traceCommands(c, cmds, isz / 24, isz / 24, card.x + pad, ty)
				else c.arc(card.x + pad + isz / 2, ty + isz / 2, isz / 2 - 2, 0, Math.PI * 2)
				c.fillShape(shape)
			},
		})))
		const iw = positive(card.w - 2 * pad)
		const dx = compact ? pad + isz + 6 : DATE_X
		p.texts.push(add(text(ctx, {
			x: card.x + dx, y: ty, width: positive(card.w - dx - pad), height: isz, verticalAlign: 'middle',
			text: view.date, fontSize: 12, fontStyle: big ? 'bold' : 'normal', fill: big ? ink : PLAN_MUTED,
		})))
		if (big) {
			p.texts.push(add(text(ctx, { x: card.x + CARD_PAD, y: ty + 22, width: iw, height: 27, text: view.title, fontSize: 22, fontStyle: 'bold', fill: ink })))
			if (view.rest !== '') {
				p.texts.push(add(text(ctx, { x: card.x + CARD_PAD, y: ty + 52, width: iw, height: 34, wrap: 'word', lineHeight: 1.3, text: view.rest, fontSize: 13, fill: ink })))
			}
		} else if (compact) {
			// (job 547) the title of a compact card: 13 bold, up to two lines
			p.texts.push(add(text(ctx, {
				x: card.x + pad, y: card.y + COMPACT_TITLE_Y, width: iw, height: 2 * COMPACT_LINE, wrap: 'word', lineHeight: COMPACT_LINE / COMPACT_TITLE,
				text: view.title, fontSize: COMPACT_TITLE, fontStyle: 'bold', fill: PLAN_INK,
			})))
		} else {
			const lines = view.ek === 'image' ? 1 : 2
			p.texts.push(add(text(ctx, {
				x: card.x + CARD_PAD, y: ty + 22, width: iw, height: lines * 18, wrap: lines > 1 ? 'word' : 'none', text: view.title, fontSize: 15, fontStyle: 'bold', fill: PLAN_INK,
			})))
		}
	} else if (view.ek === 'point') {
		const x = card.x + POINT_DX + 2
		const w = positive(card.w - POINT_DX - 2)
		p.texts.push(add(text(ctx, { x, y: card.y + 3, width: w, height: 16, text: view.title, fontSize: 13, fontStyle: 'bold', fill: PLAN_INK })))
		p.texts.push(add(text(ctx, { x, y: card.y + 20, width: w, height: 15, text: view.date, fontSize: 12, fill: PLAN_MUTED })))
	}
	// (round 1) the point in the labels above every item: a period's band created after the event must not cover it;
	// (job 545, A1) a filled point with a white rim on the edge, a mark while tight, the main colour and a ring selected
	p.state = { tight: false, selected: false, step: 'card', s: 1 }
	const sv = Object.create(view, { state: { get: () => p.state } })
	// (job 551) the label of the label step with its stem (in the chronology's coordinates, less the box)
	p.zoom = add(new ctx.Shape({ ...SHAPE_BASE, name: 'knorke-ch-label', sceneFunc: (c) => paintLabel(c, view, p.state) }))
	p.dot = add(new ctx.Shape({
		...SHAPE_BASE,
		sceneFunc: (c) => {
			const { tight, selected } = p.state
			traceAnchor(c, sv, tight, tight ? TICK_RIM : DOT_RIM)
			c.setAttr('fillStyle', '#ffffff')
			c.fill()
			traceAnchor(c, sv, tight, 0)
			c.setAttr('fillStyle', selected ? SEL_FILL : view.strong)
			c.fill()
			if (selected && !tight) {
				const a = anchorOf(view, p.state)
				c.beginPath()
				c.arc(a.x, a.y, a.r + SEL_GAP * a.k, 0, Math.PI * 2)
				c.setAttr('strokeStyle', SEL_FILL)
				c.setAttr('lineWidth', SEL_RING * a.k)
				c.stroke()
			}
		},
	}), true)
}

/**
 * (Job 551) Paints an event's label at the label step: its stem (LABEL_STEM_W, STEM_OUT out of the label, slanted to
 * STEM_BEFORE before the edge, then to the anchor), the white ground, the picture's preview, the title (bold) and the
 * date, all in screen size.
 *
 * @param {object} c canvas context
 * @param {object} view the event's view
 * @param {{step: string, s: number, selected: boolean}} st its zoom state
 */
export function paintLabel(c, view, st) {
	if (st.step !== 'label') return
	const a = anchorOf(view, st)
	const lab = a.lab
	if (!lab) return
	const k = a.k
	const x = lab.x - (view.box?.x ?? 0)
	const y = lab.y - (view.box?.y ?? 0)
	const sg = lab.up ? -1 : 1
	const ey = lab.up ? y + lab.h : y
	const ax = Math.max(x + STEM_INSET * k, Math.min(x + lab.w - STEM_INSET * k, a.x))
	c.beginPath()
	c.moveTo(ax, ey)
	const out = ey - sg * STEM_OUT * k
	const before = a.y + sg * STEM_BEFORE * k
	if ((out - before) * sg > 0) {
		c.lineTo(ax, out)
		c.lineTo(a.x, before)
	}
	c.lineTo(a.x, a.y)
	c.setAttr('strokeStyle', st.selected ? SEL_FILL : view.strong)
	c.setAttr('lineWidth', LABEL_STEM_W * k)
	c.stroke()
	c.setAttr('fillStyle', '#ffffff')
	c.fillRect(x, y, lab.w, lab.h)
	let tx = x + 4 * k
	if (lab.pic) {
		const img = imageFor(view.pic)
		const ih = LABEL_PIC_H * k
		const ratio = img && img.width > 0 && img.height > 0 ? img.width / img.height : view.ph > 0 && view.card?.w > 0 ? view.card.w / view.ph : 1.5
		if (img) c.drawImage(img, tx, y + 2 * k, Math.min(LABEL_PIC_W * k, ih * ratio), ih)
		tx += LABEL_PIC_DX * k
	}
	c.setAttr('textBaseline', 'middle')
	c.setAttr('textAlign', 'left')
	c.setAttr('font', 'bold ' + LABEL_TITLE * k + 'px ' + FONT_FAMILY)
	c.setAttr('fillStyle', st.selected ? SEL_FILL : PLAN_INK)
	c.fillText(lab.title, tx, y + 9 * k)
	c.setAttr('font', LABEL_DATE * k + 'px ' + FONT_FAMILY)
	c.setAttr('fillStyle', PLAN_MUTED)
	c.fillText(lab.date, tx, y + 23 * k)
}

/**
 * (Job 551) A text in screen size on a white ground (PLATE_PAD) with its middle at y.
 *
 * @param {object} c canvas context
 * @param {string} text the text
 * @param {number} x its left edge (align left) or middle (center)
 * @param {number} y its middle
 * @param {number} size its size (screen px)
 * @param {number} k world units of a screen px
 * @param {{bold?: boolean, colour: string, align?: string, ground?: boolean}} o how
 */
export function plateText(c, text, x, y, size, k, o) {
	const w = (o.bold ? boldLineWidth(text, size) : lineWidth(text, size)) * k
	const x0 = o.align === 'center' ? x - w / 2 : x
	if (o.ground !== false) {
		c.setAttr('fillStyle', '#ffffff')
		c.fillRect(x0 - PLATE_PAD * k, y - size * 0.62 * k, w + 2 * PLATE_PAD * k, size * 1.24 * k)
	}
	c.setAttr('textBaseline', 'middle')
	c.setAttr('textAlign', 'left')
	c.setAttr('font', (o.bold ? 'bold ' : '') + size * k + 'px ' + FONT_FAMILY)
	c.setAttr('fillStyle', o.colour)
	c.fillText(text, x0, y)
	return w
}

/**
 * (Job 567) Where a period's name lies in its band on the line: at its start (pad) while that is in view, else at
 * the left edge of the visible part (left + pad), never beyond the band's end (w − pad − nameW).
 *
 * @param {number|null} left the left edge of the visible part, in the band's coordinates (null: no view, an export)
 * @param {number} w the band's width
 * @param {number} nameW the name's width
 * @param {number} pad the padding on both sides
 * @return {number} the name's left edge in the band
 */
export function nameX(left, w, nameW, pad) {
	const hi = w - pad - nameW
	if (!Number.isFinite(left) || !(hi > pad)) return pad
	return Math.max(pad, Math.min(hi, left + pad))
}

/**
 * (Job 567) The left edge of the visible part of the view (ctx.viewLeft, absolute px) in a node's coordinates.
 *
 * @param {object} ctx builder context
 * @param {object} node the Konva node being drawn
 * @return {number|null} null without a view (an export) or without a transform
 */
export function viewLeftIn(ctx, node) {
	const L = typeof ctx?.viewLeft === 'function' ? ctx.viewLeft() : null
	if (!Number.isFinite(L) || typeof node?.getAbsoluteTransform !== 'function') return null
	const x = node.getAbsoluteTransform().copy().invert().point({ x: L, y: 0 }).x
	return Number.isFinite(x) ? x : null
}

/**
 * (Job 551) Paints a period below CARD_STEP: on the line its band (at least BAND_MIN screen px high) with its name
 * inside (ZOOM_NAME_SIZE bold white, when it fits with BAND_PAD screen px on both sides) or under it in the first row
 * (on a white ground in its strong tone); a bracket in its row under the years (chronoZoom.js rowsBelow), its line
 * and ends BRACKET_W screen px, "name · dates" in screen size on a white ground.
 *
 * @param {object} c canvas context
 * @param {object} view the period's view
 * @param {{w: number, h: number}} box its box
 * @param {{step: string, s: number}} st its zoom state
 * @param {number|null} [left] (job 567) the left edge of the visible part in the box (viewLeftIn): the name inside
 *   the band stays in view
 */
export function paintPeriod(c, view, box, st, left = null) {
	if (st.step === 'card') return
	const k = 1 / st.s
	const R = rowsBelow(st.step, st.s)
	const ly = Number.isFinite(view.ly) ? view.ly : box.h / 2
	const w = box.w
	// (round 1) the frame's bottom edge in the box: a row under the line only while it lies inside the frame
	const bottom = Number.isFinite(view.frame?.H) && Number.isFinite(view.frame?.lineY) ? view.frame.H - view.frame.lineY + ly : Infinity
	const fits = (yy, size) => yy + (size * 0.62 + 2) * k <= bottom
	if (!view.bracket) {
		const hb = halfBand(st.s, st.step)
		traceCard(c, 0, ly - hb, w, 2 * hb, BAND_RADIUS * k)
		c.setAttr('fillStyle', view.strong)
		c.fill()
		if (view.name === '') return
		const nw = boldLineWidth(view.name, ZOOM_NAME_SIZE)
		if ((nw + 2 * BAND_PAD) * k < w) {
			plateText(c, view.name, nameX(left, w, nw * k, BAND_PAD * k), ly, ZOOM_NAME_SIZE, k, { bold: true, colour: '#ffffff', ground: false })
		} else if (fits(ly + R.b1, ZOOM_NAME_SIZE)) plateText(c, view.name, 0, ly + R.b1, ZOOM_NAME_SIZE, k, { bold: true, colour: view.strong })
		return
	}
	const level = Math.max(0, view.level ?? 0)
	const yy = ly + (level === 0 ? R.b1 : R.b2 + (level - 1) * (R.b2 - R.b1))
	const size = st.step === 'over' ? 10 : ZOOM_NAME_SIZE
	if (!fits(yy, size)) return
	c.beginPath()
	c.rect(0, yy - BRACKET_W / 2 * k, w, BRACKET_W * k)
	c.rect(0, yy - (BRACKET_END - BRACKET_W / 2) * k, BRACKET_W * k, BRACKET_END * k)
	c.rect(w - BRACKET_W * k, yy - (BRACKET_END - BRACKET_W / 2) * k, BRACKET_W * k, BRACKET_END * k)
	c.setAttr('fillStyle', view.strong)
	c.fill()
	const label = view.name !== '' ? view.name + ' · ' + view.range : view.range
	plateText(c, label, w / 2, yy, size, k, { bold: true, colour: view.strong, align: 'center' })
}

/**
 * @param {object} ctx builder context
 * @param {object} p the parts
 * @param {Function} add adds a node
 * @param {{w: number, h: number}} abs the box
 * @param {object} view the period's view
 */
function buildPeriod(ctx, p, add, abs, view) {
	const w = abs.w
	const h = abs.h
	// (job 551) below CARD_STEP: the band or bracket in screen size
	p.state = { step: 'card', s: 1 }
	p.zoom = add(new ctx.Shape({ ...SHAPE_BASE, name: 'knorke-ch-period-zoom', sceneFunc: (c, shape) => paintPeriod(c, view, { w, h }, p.state, view.bracket ? null : viewLeftIn(ctx, shape)) }), view.bracket)
	if (!view.bracket) {
		p.flat.push(add(new ctx.Shape({
			...SHAPE_BASE,
			fill: view.strong,
			sceneFunc: (c, shape) => {
				traceCard(c, 0, 0, w, h, BAND_RADIUS)
				c.fillShape(shape)
			},
		})))
		if (view.name !== '') {
			if (view.inside) {
				// (job 567) the name stays at the left edge of the visible part of its band (nameX)
				const nw = boldLineWidth(view.name, BAND_NAME_SIZE)
				p.texts.push(add(text(ctx, {
					x: BAND_PAD, y: 0, width: positive(w - 2 * BAND_PAD), height: positive(h), verticalAlign: 'middle', text: view.name, fontSize: BAND_NAME_SIZE, fontStyle: 'bold', fill: '#ffffff',
					sceneFunc(c, node) {
						const dx = nameX(viewLeftIn(ctx, node.getParent?.() ?? null), w, nw, BAND_PAD) - BAND_PAD
						if (dx > 0) c.translate(dx, 0)
						node._sceneFunc(c)
					},
				})))
			} else {
				// (job 545) in the first row under the years, from the band's start, on a white ground over the stems
				const nw = Math.min(positive(view.room), boldLineWidth(view.name, 13) + 4)
				p.badge.push(add(new ctx.Rect({ ...SHAPE_BASE, x: -PLATE_PAD, y: h / 2 + NAME_BELOW - 8 - PLATE_PAD, width: nw + 2 * PLATE_PAD, height: 16 + 2 * PLATE_PAD, fill: '#ffffff', cornerRadius: 2 }), true))
				p.texts.push(add(text(ctx, { x: 0, y: h / 2 + NAME_BELOW - 9, width: positive(view.room), height: 18, verticalAlign: 'middle', text: view.name, fontSize: 13, fontStyle: 'bold', fill: view.strong }), true))
			}
		}
		return
	}
	const my = h / 2
	p.flat.push(add(new ctx.Shape({
		...SHAPE_BASE,
		fill: view.strong,
		sceneFunc: (c, shape) => {
			c.beginPath()
			c.rect(0, my - BRACKET_W / 2, w, BRACKET_W)
			c.rect(0, my - BRACKET_END + BRACKET_W / 2, BRACKET_W, BRACKET_END)
			c.rect(w - BRACKET_W, my - BRACKET_END + BRACKET_W / 2, BRACKET_W, BRACKET_END)
			c.fillShape(shape)
		},
	})))
	const label = view.name !== '' ? view.name + ' · ' + view.range : view.range
	const bw = Math.min(label.length * 8 + 16, Math.max(w, 60))
	const bx = w / 2 - bw / 2
	p.badge.push(add(new ctx.Rect({ ...SHAPE_BASE, x: bx, y: my - BADGE_H / 2, width: bw, height: BADGE_H, fill: '#ffffff', cornerRadius: 4 }), true))
	p.texts.push(add(text(ctx, { x: bx + 8, y: my - BADGE_H / 2, width: positive(bw - 16), height: BADGE_H, verticalAlign: 'middle', align: 'center', text: label, fontSize: 13, fontStyle: 'bold', fill: view.strong }), true))
}

/**
 * @param {number} level an entry's level
 * @return {number} the scale it stands for (1 at level 0)
 */
export function levelScale(level) {
	return level >= ZOOM_LEVEL_BASE ? (level - ZOOM_LEVEL_BASE) / 1000 : 1
}

/**
 * The zoom rule and the open editor on the parts of an event or period.
 *
 * @param {object} entry node entry (lod: its level, textHidden, view, parts.chrono)
 */
export function applyChronoLevel(entry) {
	const p = entry.parts.chrono
	if (!p) return
	const view = entry.view
	const scale = levelScale(entry.lod)
	// (job 551) the zoom steps: cards, labels, overview
	const step = zoomStep(scale)
	const card = step === 'card'
	const size = (t) => (t.getAttr ? t.getAttr('fontSize') : t.attrs.fontSize)
	p.state.step = step
	p.state.s = scale
	p.zoom?.visible(!card && (view.kind !== 'chEvent' || step === 'label'))
	if (view.kind === 'chEvent') {
		for (const n of p.cardParts) n.visible(card)
		for (const t of p.texts) t.visible(card && !entry.textHidden && shownAt(entry.lod, size(t)))
		p.dot.visible(step !== 'over')
		// (job 545) a mark while its neighbour is closer than TIGHT_PX on the screen
		p.state.tight = step !== 'over' && anchorTight(view, scale)
		return
	}
	for (const n of p.flat) n.visible(card)
	for (const t of p.texts) t.visible(card && !entry.textHidden && shownAt(entry.lod, size(t)))
	for (const b of p.badge) b.visible(card && shownAt(entry.lod, 13))
}

/**
 * (Job 545) The anchor of an event the own user selects: the main colour with a ring (renderer, as a frame's tab).
 *
 * @param {object} entry node entry
 * @param {boolean} on selected
 * @return {boolean} true when it changed
 */
export function setChronoSelected(entry, on) {
	const p = entry.parts?.chrono
	if (!p?.state || p.dot === null || p.state.selected === on) return false
	p.state.selected = on
	return true
}


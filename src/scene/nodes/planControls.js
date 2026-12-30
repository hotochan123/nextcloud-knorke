/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Job 526, design round 6 step 2) The controls of a project plan while the
 * board is edited, painted by ONE Konva.Shape in the uiGroup (never in an
 * export), and the ghost of a bar or milestone about to be made:
 * - "+ Row": a footer FOOT_H high (world units) right below the plan, FOOT_W
 *   wide (at most the plan's width): a plus 16 and "Row" Arial 14 bold in the
 *   main colour, on hover a FOOT_HOVER pill; only while its text is readable
 *   (timeFormat.js readable)
 * - the unit button: in the axis row of the head column, right-aligned
 *   CHIP_INSET_PX inside its right edge, CHIP_H_PX high (screen px), radius 8,
 *   CHIP_FILL, the unit's name Arial 13 bold and a caret; only where the head
 *   column on the screen holds it plus 2·CHIP_INSET_PX
 * - the ghost (planGhostShape): the main colour at GHOST_FILL_OPACITY, a dashed
 *   GHOST_DASH border of GHOST_STROKE_PX (screen px), radius 8; a bar's ghost
 *   carries a "+" circle of GHOST_PLUS_PX (screen px) at x + min(w/2, 24)
 * - (job 533, A7) the pen's offer: the ghost's "+" circle is GHOST_PLUS_PEN_PX,
 *   and the button "Bar here" stands centred OFFER_GAP_PX above the ghost:
 *   OFFER_H_PX high, a plus and the text Arial OFFER_FONT_PX bold, white on the
 *   main colour (offerPill, paintOfferPill; chronoControls.js uses both too)
 * Locked plans get none. Pure planning (planControls, planControlAt) and
 * painting (paintPlanControls, paintPlanGhost).
 */
import { colTop, isTimeline, laneHeadW } from '../../model/lanes.js'
import { isLocked } from '../../model/locks.js'
import { SHAPE_BASE } from './common.js'
import { roundedRect } from './locks.js'
import { boldLineWidth } from '../../model/text.js'
import { readable } from '../../model/timeFormat.js'
import { FONT_FAMILY } from '../../model/tokens.js'
import { planEditTexts } from '../../model/planEdit.js'
import { typeInfo } from '../../model/registry.js'

export const FOOT_H = 44
export const FOOT_W = 140
export const FOOT_FONT = 14
export const FOOT_PLUS = 16
export const FOOT_HOVER = '#e3eff6'
export const CHIP_H_PX = 32
export const CHIP_FONT_PX = 13
export const CHIP_INSET_PX = 8
export const CHIP_FILL = '#ededeb'
export const CHIP_INK = '#191b1d'
export const GHOST_FILL_OPACITY = 0.07
export const GHOST_STROKE_PX = 1.5
export const GHOST_DASH = Object.freeze([5, 4])
export const GHOST_PLUS_PX = 24
/** (job 533) the pen's sizes (screen px): the ghost's "+" circle, the offered buttons */
export const GHOST_PLUS_PEN_PX = 32
export const OFFER_H_PX = 44
export const OFFER_FONT_PX = 14
export const OFFER_PAD_PX = 16
export const OFFER_ICON_PX = 16
export const OFFER_GAP_PX = 10

/**
 * (job 533) A button the pen is offered on the canvas, in screen size.
 *
 * @param {string} label its text
 * @param {number} cx world x of its centre
 * @param {number} y world y of its bottom (below: of its top)
 * @param {number} scale camera scale
 * @param {boolean} [below] y is its top
 * @return {{x: number, y: number, w: number, h: number, label: string, px: number}} its world box
 */
export function offerPill(label, cx, y, scale, below = false) {
	const px = 1 / (Number.isFinite(scale) && scale > 0 ? scale : 1)
	const w = (boldLineWidth(label, OFFER_FONT_PX) + OFFER_ICON_PX + 8 + 2 * OFFER_PAD_PX) * px
	const h = OFFER_H_PX * px
	return { x: cx - w / 2, y: below ? y : y - h, w, h, label, px }
}

/**
 * @param {{x: number, y: number, w: number, h: number}} box the ghost of the offered bar
 * @param {string} label "Bar here" (translated)
 * @param {number} scale camera scale
 * @return {object} the button over the ghost (offerPill)
 */
export function planOfferPill(box, label, scale) {
	const s = Number.isFinite(scale) && scale > 0 ? scale : 1
	return offerPill(label, box.x + box.w / 2, box.y - OFFER_GAP_PX / s, s)
}

/**
 * @param {object} c Konva context
 * @param {object} p offerPill
 * @param {string} color the main colour
 * @param {boolean} solid filled in the main colour (else CHIP_FILL with dark text)
 */
export function paintOfferPill(c, p, color, solid) {
	const px = p.px
	roundedRect(c, p.x, p.y, p.w, p.h, p.h / 2)
	c.fillStyle = solid ? color : CHIP_FILL
	c.fill()
	const ink = solid ? '#ffffff' : CHIP_INK
	c.strokeStyle = ink
	plus(c, p.x + (OFFER_PAD_PX + OFFER_ICON_PX / 2) * px, p.y + p.h / 2, OFFER_ICON_PX * 0.75 * px, 2 * px)
	c.fillStyle = ink
	c.font = 'bold ' + OFFER_FONT_PX * px + 'px ' + FONT_FAMILY
	c.textBaseline = 'middle'
	c.textAlign = 'left'
	c.fillText(p.label, p.x + (OFFER_PAD_PX + OFFER_ICON_PX + 8) * px, p.y + p.h / 2)
}

/**
 * @param {string} unit day, week, month or quarter
 * @return {string} its name (translated)
 */
export function unitName(unit) {
	const u = planEditTexts().units
	return u[unit] ?? u.week
}

/**
 * @param {object} model SceneModel (get, abs)
 * @param {Iterable<string>} ids the items in view
 * @param {number} scale camera scale
 * @return {Array<{id: string, foot: (object|null), chip: (object|null)}>} per unlocked, unrotated plan its footer
 *   and unit button (world boxes; chip.label its text, chip.px world units per screen px)
 */
export function planControls(model, ids, scale) {
	const out = []
	const s = Number.isFinite(scale) && scale > 0 ? scale : 1
	for (const id of ids) {
		const it = model.get(id)
		if (!isTimeline(it) || isLocked(it)) continue
		const a = model.abs(id)
		if (!a || a.r) continue
		const head = laneHeadW(it, a.w)
		const top = colTop(it, a.h)
		const foot = readable(FOOT_FONT, s) ? { x: a.x, y: a.y + a.h, w: Math.min(FOOT_W, a.w), h: FOOT_H } : null
		const label = unitName(it.data.tl.unit)
		const cw = boldLineWidth(label, CHIP_FONT_PX) + 40
		const chip = head * s >= cw + 2 * CHIP_INSET_PX
			? { x: a.x + head - (CHIP_INSET_PX + cw) / s, y: a.y + top / 2 - CHIP_H_PX / 2 / s, w: cw / s, h: CHIP_H_PX / s, label, px: 1 / s }
			: null
		// (round 3) an item lying there wins: the control is neither drawn nor hit (a note right below the plan);
		// (round 5) not the plan's own ancestors nor a container that only encloses the control (a frame around
		// the plan: its inside is empty canvas, the control stays)
		const up = new Set()
		for (let p = it.parent; typeof p === 'string' && !up.has(p); p = model.get(p)?.parent) up.add(p)
		const encloses = (x, b) => {
			if (!typeInfo(model.get(x)?.t).container) return false
			const e = model.abs(x)
			return !!e && !e.r && e.x <= b.x && e.y <= b.y && e.x + e.w >= b.x + b.w && e.y + e.h >= b.y + b.h
		}
		// (job 658) nor drawn on a newer frame that covers it
		const free = (b) => b !== null && !model.hiddenAt?.(id, b.x + b.w / 2, b.y + b.h / 2) && !(model.queryRect?.(b, 'intersect') ?? []).some((x) => x !== id && !up.has(x) && !encloses(x, b))
		const f = free(foot) ? foot : null
		const c = free(chip) ? chip : null
		if (f !== null || c !== null) out.push({ id, foot: f, chip: c })
	}
	return out
}

/**
 * @param {object|null} b a box
 * @param {{x: number, y: number}} w world point
 * @param {number} min the least width and height of the hit area (world units; the box grows about its centre)
 * @return {boolean} w lies in it
 */
function inBox(b, w, min) {
	if (b === null) return false
	const gx = Math.max(0, (min - b.w) / 2)
	const gy = Math.max(0, (min - b.h) / 2)
	return w.x >= b.x - gx && w.x <= b.x + b.w + gx && w.y >= b.y - gy && w.y <= b.y + b.h + gy
}

/**
 * @param {Array<{id: string, foot: (object|null), chip: (object|null)}>} list planControls
 * @param {{x: number, y: number}} w world point
 * @param {number} [min] (round 2) the least width and height of a hit area in world units (a finger or pen: 44 screen px)
 * @return {{id: string, part: 'foot'|'chip'}|null} the control under it (the last one listed wins)
 */
export function planControlAt(list, w, min = 0) {
	for (let i = list.length - 1; i >= 0; i--) {
		const c = list[i]
		if (inBox(c.chip, w, min)) return { id: c.id, part: 'chip' }
		if (inBox(c.foot, w, min)) return { id: c.id, part: 'foot' }
	}
	return null
}

/**
 * @param {object} c Konva context
 * @param {number} cx centre x
 * @param {number} cy centre y
 * @param {number} size the plus' length
 * @param {number} lw line width
 */
function plus(c, cx, cy, size, lw) {
	c.beginPath()
	c.moveTo(cx - size / 2, cy)
	c.lineTo(cx + size / 2, cy)
	c.moveTo(cx, cy - size / 2)
	c.lineTo(cx, cy + size / 2)
	c.lineWidth = lw
	c.lineCap = 'round'
	c.stroke()
}

/**
 * Paints the footers and unit buttons (world units, the camera transform on the context).
 *
 * @param {object} c Konva context
 * @param {Array<object>} list planControls
 * @param {{color: string, hover: ({id: string, part: string}|null)}} o the main colour, the control under the mouse
 * @return {number} how many plans got controls
 */
export function paintPlanControls(c, list, o) {
	for (const p of list) {
		const f = p.foot
		if (f !== null) {
			if (o.hover?.id === p.id && o.hover.part === 'foot') {
				roundedRect(c, f.x + 4, f.y + 4, f.w - 8, f.h - 8, 8)
				c.fillStyle = FOOT_HOVER
				c.fill()
			}
			c.strokeStyle = o.color
			plus(c, f.x + 14 + FOOT_PLUS / 2, f.y + f.h / 2, FOOT_PLUS * 0.75, 2)
			c.fillStyle = o.color
			c.font = 'bold ' + FOOT_FONT + 'px ' + FONT_FAMILY
			c.textBaseline = 'middle'
			c.textAlign = 'left'
			c.fillText(planEditTexts().row, f.x + 36, f.y + f.h / 2)
		}
		const ch = p.chip
		if (ch !== null) {
			const px = ch.px
			const hover = o.hover?.id === p.id && o.hover.part === 'chip'
			roundedRect(c, ch.x, ch.y, ch.w, ch.h, 8 * px)
			c.fillStyle = hover ? o.color : CHIP_FILL
			c.fill()
			const ink = hover ? '#ffffff' : CHIP_INK
			c.fillStyle = ink
			c.font = 'bold ' + CHIP_FONT_PX * px + 'px ' + FONT_FAMILY
			c.textBaseline = 'middle'
			c.textAlign = 'left'
			c.fillText(ch.label, ch.x + 12 * px, ch.y + ch.h / 2)
			// the caret (14 screen px box)
			const cx = ch.x + ch.w - 17 * px
			const cy = ch.y + ch.h / 2
			c.beginPath()
			c.moveTo(cx - 4 * px, cy - 2 * px)
			c.lineTo(cx + 4 * px, cy - 2 * px)
			c.lineTo(cx, cy + 3 * px)
			c.closePath()
			c.fill()
		}
	}
	return list.length
}

/**
 * Paints the ghost of a bar or milestone (world units, the camera transform on the context).
 *
 * @param {object} c Konva context
 * @param {{kind: 'bar'|'ms', box: {x: number, y: number, w: number, h: number}, plus?: boolean, pen?: boolean, offer?: string}} g the ghost
 *   (job 533: pen a "+" of GHOST_PLUS_PEN_PX, offer the text of the button over it)
 * @param {number} scale camera scale
 * @param {string} color the main colour
 */
export function paintPlanGhost(c, g, scale, color) {
	const px = 1 / (Number.isFinite(scale) && scale > 0 ? scale : 1)
	const b = g.box
	c.save()
	if (g.kind === 'ms') {
		c.beginPath()
		c.moveTo(b.x + b.w / 2, b.y)
		c.lineTo(b.x + b.w, b.y + b.h / 2)
		c.lineTo(b.x + b.w / 2, b.y + b.h)
		c.lineTo(b.x, b.y + b.h / 2)
		c.closePath()
	} else {
		roundedRect(c, b.x, b.y, b.w, b.h, 8)
	}
	c.globalAlpha = GHOST_FILL_OPACITY
	c.fillStyle = color
	c.fill()
	c.globalAlpha = 1
	c.setLineDash(GHOST_DASH.map((v) => v * px))
	c.lineWidth = GHOST_STROKE_PX * px
	c.strokeStyle = color
	c.stroke()
	c.setLineDash([])
	if (g.kind === 'bar' && g.plus !== false) {
		const r = (g.pen ? GHOST_PLUS_PEN_PX : GHOST_PLUS_PX) / 2 * px
		const cx = b.x + Math.min(b.w / 2, 24)
		const cy = b.y + b.h / 2
		c.beginPath()
		c.arc(cx, cy, r, 0, Math.PI * 2)
		c.fillStyle = color
		c.fill()
		c.strokeStyle = '#ffffff'
		plus(c, cx, cy, r, 2 * px)
	}
	// (job 533) the pen's offer: the button "Bar here" over the ghost
	if (g.kind === 'bar' && typeof g.offer === 'string') paintOfferPill(c, planOfferPill(b, g.offer, scale), color, true)
	c.restore()
}

/**
 * @param {{Shape: Function}} ctx builder context
 * @param {(context: object) => void} paint paints into the Konva context
 * @return {object} Konva.Shape without hit graph (the plans' controls, or a ghost)
 */
export function buildPlanShape(ctx, paint) {
	const node = new ctx.Shape({
		...SHAPE_BASE,
		sceneFunc: (context) => paint(context),
	})
	node.transformsEnabled('position')
	return node
}

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Job 530, design round 6 step 4) What using a chronology shows while the
 * board is edited, painted by ONE Konva.Shape in the uiGroup (never in an
 * export; ChronoController.state):
 * - plus: a circle of GHOST_PLUS_PX (screen px) in the main colour with a
 *   white "+" on the line
 * - ghost: the period being drawn: its bracket in the main colour (job 626)
 * - badges: dark plates (the date badge of job 523: TIME_BADGE_FILL, 28
 *   high, radius 8, Arial 13 bold white, screen size), above (8 over the
 *   circle) or below (24 under the line) their point
 * - ends: the pills "‹ earlier" and "later ›" (CHIP_FILL, Arial 13 bold,
 *   screen size; hovered or pressed: the main colour, white), (job 631)
 *   outside of them "shorten" (fitLeft, fitRight)
 * - field: (job 645) the picture field on the card of the selected event
 *   while a file is dragged: the card tinted and outlined dashed in the main
 *   colour (its corner radius), "Drop a picture here" (Arial 13, #5c5f63)
 *   on a white plate with a rim in its middle while readable
 * - (job 533) dot: the pen's spot on the line, a white circle of DOT_R_PX with
 *   a DOT_STROKE_PX ring in the main colour; offer: the buttons "Event · date"
 *   (filled) above and "Period from here" (light) below it (offerChronoPills)
 */
import { BRACKET_END, BRACKET_W, CARD_RADIUS, bracketPath } from './chronoParts.js'
import { roundedRect } from './locks.js'
import { CHIP_FILL, CHIP_INK, GHOST_DASH, GHOST_FILL_OPACITY, GHOST_PLUS_PX, GHOST_STROKE_PX, offerPill, paintOfferPill } from './planControls.js'
import { END_FONT_PX, END_PAD_PX } from '../../model/chronoEdit.js'
import { chronoTexts } from '../../model/chrono.js'
import { FONT_FAMILY, TIME_BADGE_FILL, TIME_BADGE_FONT_PX, TIME_BADGE_H_PX, TIME_BADGE_PAD_X_PX, TIME_BADGE_RADIUS_PX, TIME_BADGE_TEXT } from '../../model/tokens.js'

/** (job 533) the pen's dot on the line (screen px) */
export const DOT_R_PX = 8
export const DOT_STROKE_PX = 2
/** (job 533) the bottom of "Event" above the line, the top of "Period" below it (screen px) */
export const OFFER_ABOVE_PX = 26
export const OFFER_BELOW_PX = 30

/**
 * (job 533) The two buttons of the pen's offer on the line of a chronology.
 *
 * @param {{x: number, lineY: number, event: string, period: string}} o the offer (ChronoController.state.offer)
 * @param {number} scale camera scale
 * @return {{event: object, period: object}} their world boxes (offerPill)
 */
export function offerChronoPills(o, scale) {
	const s = Number.isFinite(scale) && scale > 0 ? scale : 1
	return {
		event: offerPill(o.event, o.x, o.lineY - OFFER_ABOVE_PX / s, s),
		period: offerPill(o.period, o.x, o.lineY + OFFER_BELOW_PX / s, s, true),
	}
}

/**
 * @param {object} c Konva context
 * @param {{text: string, x: number, y: number, above: boolean}} b the badge
 * @param {number} px world units per screen px
 */
function badge(c, b, px) {
	c.font = 'bold ' + TIME_BADGE_FONT_PX * px + 'px ' + FONT_FAMILY
	const w = c.measureText(b.text).width + 2 * TIME_BADGE_PAD_X_PX * px
	const h = TIME_BADGE_H_PX * px
	const y = b.above ? b.y - (GHOST_PLUS_PX / 2 + 8) * px - h : b.y + 24 * px
	roundedRect(c, b.x - w / 2, y, w, h, TIME_BADGE_RADIUS_PX * px)
	c.fillStyle = TIME_BADGE_FILL
	c.fill()
	c.fillStyle = TIME_BADGE_TEXT
	c.textBaseline = 'middle'
	c.textAlign = 'center'
	c.fillText(b.text, b.x, y + h / 2)
}

/**
 * Paints the state (world units, the camera transform on the context).
 *
 * @param {object} c Konva context
 * @param {object|null} st ChronoController.state
 * @param {number} scale camera scale
 * @param {string} color the main colour
 */
export function paintChronoUi(c, st, scale, color) {
	if (!st) return
	const px = 1 / (Number.isFinite(scale) && scale > 0 ? scale : 1)
	c.save()
	if (st.field) {
		const f = st.field
		roundedRect(c, f.x, f.y, f.w, f.h, CARD_RADIUS)
		c.globalAlpha = GHOST_FILL_OPACITY
		c.fillStyle = color
		c.fill()
		c.globalAlpha = 1
		c.setLineDash(GHOST_DASH.map((v) => v * px))
		c.lineWidth = GHOST_STROKE_PX * px
		c.strokeStyle = color
		c.stroke()
		c.setLineDash([])
		if (f.text) {
			// (job 645) on the card its text lies below: the hint gets a plate of its own (O4)
			c.font = '13px ' + FONT_FAMILY
			const max = Math.max(0, f.w - 16)
			const tw = Math.min(max, c.measureText(chronoTexts().drop).width)
			const pw = Math.min(f.w - 4, tw + 16)
			const ph = Math.min(f.h - 4, 26)
			roundedRect(c, f.x + (f.w - pw) / 2, f.y + (f.h - ph) / 2, pw, ph, Math.min(8, ph / 2))
			c.fillStyle = '#ffffff'
			c.fill()
			c.lineWidth = px
			c.strokeStyle = color
			c.stroke()
			c.fillStyle = '#5c5f63'
			c.textBaseline = 'middle'
			c.textAlign = 'center'
			c.fillText(chronoTexts().drop, f.x + f.w / 2, f.y + f.h / 2, max)
		}
	}
	if (st.ghost) {
		const g = st.ghost
		const k = Math.max(1, px)
		c.fillStyle = color
		bracketPath(c, g.x, g.y, g.w, BRACKET_W * k, BRACKET_END * k)
	}
	if (st.plus) {
		const r = GHOST_PLUS_PX / 2 * px
		c.beginPath()
		c.arc(st.plus.x, st.plus.y, r, 0, Math.PI * 2)
		c.fillStyle = color
		c.fill()
		c.beginPath()
		c.moveTo(st.plus.x - r / 2, st.plus.y)
		c.lineTo(st.plus.x + r / 2, st.plus.y)
		c.moveTo(st.plus.x, st.plus.y - r / 2)
		c.lineTo(st.plus.x, st.plus.y + r / 2)
		c.lineWidth = 2 * px
		c.lineCap = 'round'
		c.strokeStyle = '#ffffff'
		c.stroke()
	}
	if (st.ends) {
		for (const side of ['left', 'right', 'fitLeft', 'fitRight']) {
			const b = st.ends[side]
			if (!b) continue
			const on = st.ends.hover === side || st.ends.pressed === side
			roundedRect(c, b.x, b.y, b.w, b.h, 8 * px)
			c.fillStyle = on ? color : CHIP_FILL
			c.fill()
			c.fillStyle = on ? '#ffffff' : CHIP_INK
			c.font = 'bold ' + END_FONT_PX * px + 'px ' + FONT_FAMILY
			c.textBaseline = 'middle'
			c.textAlign = 'left'
			c.fillText(b.label, b.x + END_PAD_PX * px, b.y + b.h / 2)
		}
	}
	if (st.dot) {
		c.beginPath()
		c.arc(st.dot.x, st.dot.y, DOT_R_PX * px, 0, Math.PI * 2)
		c.fillStyle = '#ffffff'
		c.fill()
		c.lineWidth = DOT_STROKE_PX * px
		c.strokeStyle = color
		c.stroke()
	}
	if (st.offer) {
		const p = offerChronoPills(st.offer, scale)
		paintOfferPill(c, p.event, color, true)
		paintOfferPill(c, p.period, color, false)
	}
	for (const b of st.badges ?? []) badge(c, b, px)
	c.restore()
}

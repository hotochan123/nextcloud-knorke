/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Job 523, design round 6 step 0) Two building blocks of the project plan
 * and the chronology, in screen size at every zoom:
 * - the date badge (0c): a dark plate (TIME_BADGE_FILL, radius
 *   TIME_BADGE_RADIUS_PX, TIME_BADGE_H_PX high) with white bold text of
 *   TIME_BADGE_FONT_PX, centred above the object, its bottom
 *   TIME_BADGE_GAP_PX above the selection outline; below the object when it
 *   would leave the top of the view. The renderer's uiGroup holds it (name
 *   knorke-time-badge), the group scaled by 1 / scale like the size label
 *   (snapLabel.js). Plain text, never markup; it is no control.
 * - the ghost (0d) of a bar or an event to be made: its box in world units,
 *   filled in the main colour at TIME_GHOST_FILL_OPACITY, a dashed border
 *   (TIME_GHOST_DASH_PX, TIME_GHOST_STROKE_PX, both screen px) and in its
 *   middle a "+" circle of TIME_GHOST_PLUS_PX (a pen: TIME_GHOST_PLUS_PEN_PX)
 *   screen px. Steps 2 and 4 of the design show it.
 */
import {
	FONT_FAMILY, SELECTION_GAP_PX, SELECTION_STROKE_PX, TIME_BADGE_FILL, TIME_BADGE_FONT_PX, TIME_BADGE_GAP_PX,
	TIME_BADGE_H_PX, TIME_BADGE_PAD_X_PX, TIME_BADGE_RADIUS_PX, TIME_BADGE_TEXT, TIME_GHOST_COLOR, TIME_GHOST_DASH_PX,
	TIME_GHOST_FILL_OPACITY, TIME_GHOST_PLUS_PEN_PX, TIME_GHOST_PLUS_PX, TIME_GHOST_RADIUS, TIME_GHOST_STROKE_PX,
} from '../../model/tokens.js'
import { SHAPE_BASE } from './common.js'

/**
 * @typedef {{text: string, x: number, top: number, bottom: number, stay?: boolean}} TimeBadge
 *   the badge's text, the centre x and the top and bottom of its object (world); (job 657) stay: where it would lie
 *   above the top of the view, it lies just inside it, over its object (a source on its picture), not below it
 */

/** (Job 539) The least distance of the badge from the sides of the free view (screen px). */
export const TIME_BADGE_EDGE_PX = 8

/** The badge's distance from its object's edge (screen px): the selection outline, then the gap. */
export const TIME_BADGE_OFFSET_PX = SELECTION_GAP_PX + SELECTION_STROKE_PX + TIME_BADGE_GAP_PX

const scaleOf = (scale) => (Number.isFinite(scale) && scale > 0 ? scale : 1)

/**
 * @param {object} ctx builder context ({Group, Rect, Text})
 * @return {object} the badge's Konva group (plate, text), not yet placed
 */
export function buildTimeBadge(ctx) {
	const group = new ctx.Group({ name: 'knorke-time-badge', listening: false })
	group.add(new ctx.Rect({ ...SHAPE_BASE, fill: TIME_BADGE_FILL, cornerRadius: TIME_BADGE_RADIUS_PX, height: TIME_BADGE_H_PX }))
	group.add(new ctx.Text({
		...SHAPE_BASE,
		x: TIME_BADGE_PAD_X_PX,
		y: (TIME_BADGE_H_PX - TIME_BADGE_FONT_PX) / 2,
		fontSize: TIME_BADGE_FONT_PX,
		fontFamily: FONT_FAMILY,
		fontStyle: 'bold',
		fill: TIME_BADGE_TEXT,
		lineHeight: 1,
		wrap: 'none',
	}))
	return group
}

/**
 * The top-left corner of the badge (world).
 *
 * @param {TimeBadge} badge the badge
 * @param {number} textW width of its text (screen px)
 * @param {number} scale camera scale (not finite or ≤ 0: 1)
 * @param {number} [viewTop] the top of the view (world); above it the badge goes below its object
 * @param {{left: number, right: number}|null} [view] (job 539) the free width of the view (world, without the bars at
 *   its sides): the badge stays inside it (TIME_BADGE_EDGE_PX from each side), the left side first when it is narrower
 * @return {{x: number, y: number, w: number, h: number}} x, y in world units; w, h its size in screen px
 */
export function timeBadgePos(badge, textW, scale, viewTop = -Infinity, view = null) {
	const s = scaleOf(scale)
	const w = textW + 2 * TIME_BADGE_PAD_X_PX
	const h = TIME_BADGE_H_PX
	let y = badge.top - (TIME_BADGE_OFFSET_PX + h) / s
	// (job 657) a badge that stays lies just below the top of the view while its object reaches below it
	if (y < viewTop) y = badge.stay === true && viewTop + h / s <= badge.bottom ? viewTop : badge.bottom + TIME_BADGE_OFFSET_PX / s
	let x = badge.x - w / 2 / s
	if (view && Number.isFinite(view.left) && Number.isFinite(view.right)) {
		x = Math.max(view.left + TIME_BADGE_EDGE_PX / s, Math.min(x, view.right - (w + TIME_BADGE_EDGE_PX) / s))
	}
	return { x, y, w, h }
}

/**
 * Sets the text of a badge group and places it for the scale.
 *
 * @param {object} group the badge's group (buildTimeBadge)
 * @param {TimeBadge} badge the badge
 * @param {number} scale camera scale
 * @param {number} [viewTop] the top of the view (world)
 * @param {{left: number, right: number}|null} [view] (job 539) the free width of the view (world), see timeBadgePos
 */
export function placeTimeBadge(group, badge, scale, viewTop = -Infinity, view = null) {
	const s = scaleOf(scale)
	const [rect, text] = group.getChildren()
	if (text.text() !== badge.text) text.text(badge.text)
	const p = timeBadgePos(badge, text.width(), s, viewTop, view)
	rect.setAttrs({ width: p.w, height: p.h })
	group.setAttrs({ x: p.x, y: p.y, scaleX: 1 / s, scaleY: 1 / s })
}

/**
 * The ghost of a bar or event to be made.
 *
 * @param {object} ctx builder context ({Group, Rect, Shape})
 * @param {{x?: number, y?: number, w: number, h: number, scale: number, color?: string, pen?: boolean}} o its box
 *   (world), the camera scale, the main colour (default TIME_GHOST_COLOR), a pen hovers
 * @return {object} the ghost's Konva group (name knorke-time-ghost)
 */
export function buildGhost(ctx, o) {
	const s = scaleOf(o.scale)
	const color = typeof o.color === 'string' && o.color !== '' ? o.color : TIME_GHOST_COLOR
	const w = Math.max(0, o.w)
	const h = Math.max(0, o.h)
	const group = new ctx.Group({ name: 'knorke-time-ghost', listening: false, x: o.x ?? 0, y: o.y ?? 0 })
	group.add(new ctx.Rect({
		...SHAPE_BASE,
		width: w,
		height: h,
		cornerRadius: Math.min(TIME_GHOST_RADIUS, w / 2, h / 2),
		fill: color,
		opacity: TIME_GHOST_FILL_OPACITY,
	}))
	group.add(new ctx.Rect({
		...SHAPE_BASE,
		width: w,
		height: h,
		cornerRadius: Math.min(TIME_GHOST_RADIUS, w / 2, h / 2),
		stroke: color,
		strokeWidth: TIME_GHOST_STROKE_PX / s,
		dash: TIME_GHOST_DASH_PX.map((v) => v / s),
	}))
	const r = (o.pen ? TIME_GHOST_PLUS_PEN_PX : TIME_GHOST_PLUS_PX) / 2 / s
	group.add(new ctx.Shape({
		...SHAPE_BASE,
		fill: color,
		radius: r,
		sceneFunc: (c, shape) => {
			c.beginPath()
			c.arc(w / 2, h / 2, r, 0, Math.PI * 2)
			c.closePath()
			c.fillShape(shape)
		},
	}))
	// the "+": two white strokes of half the circle's diameter, 2 screen px wide
	group.add(new ctx.Shape({
		...SHAPE_BASE,
		stroke: '#ffffff',
		strokeWidth: 2 / s,
		lineCap: 'round',
		sceneFunc: (c, shape) => {
			c.beginPath()
			c.moveTo(w / 2 - r / 2, h / 2)
			c.lineTo(w / 2 + r / 2, h / 2)
			c.moveTo(w / 2, h / 2 - r / 2)
			c.lineTo(w / 2, h / 2 + r / 2)
			c.strokeShape(shape)
		},
	}))
	return group
}

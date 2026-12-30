/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Job 540, design round 6b step 2, R3) The zones at the edge of a project
 * plan while one of its bars or milestones is dragged (model/planZones.js):
 * one Konva group in the renderer's uiGroup (name knorke-plan-zones, not
 * listening), one dashed area per zone in world units with strokes, dashes,
 * the "+" circle and the labels in screen px (divided by the scale). The
 * right zone carries a "+" circle and its label turned by 90°, the left and
 * the lower one a pill with their label. The zone under the pointer is
 * filled stronger with a wider border. Never part of an export (the exports
 * draw the items, not the uiGroup).
 */
import {
	FONT_FAMILY, PLAN_ZONE_COLOR, PLAN_ZONE_DASH_PX, PLAN_ZONE_FILL_OPACITY, PLAN_ZONE_FONT_PX, PLAN_ZONE_HOT_OPACITY, PLAN_ZONE_HOT_STROKE_PX,
	PLAN_ZONE_PILL_H_PX, PLAN_ZONE_PLUS_PX, PLAN_ZONE_RADIUS_PX, PLAN_ZONE_STROKE_PX,
} from '../../model/tokens.js'
import { SHAPE_BASE } from './common.js'

/**
 * @typedef {{side: string, x: number, y: number, w: number, h: number, hot: boolean, label: string, upright?: boolean}} PlanZone
 *   a zone (world box), under the pointer, its label; (job 627) upright: "+" and the label turned, as side 'end' has them
 */

const scaleOf = (s) => (Number.isFinite(s) && s > 0 ? s : 1)

/**
 * @param {object} ctx builder context ({Group, Rect, Text, Shape})
 * @param {{scale: number, zones: PlanZone[]}} spec the zones and the camera scale
 * @return {object} the zones' Konva group
 */
export function buildPlanZones(ctx, spec) {
	const s = scaleOf(spec.scale)
	const group = new ctx.Group({ name: 'knorke-plan-zones', listening: false })
	for (const z of spec.zones) {
		const upright = z.side === 'end' || z.upright === true
		const w = Math.max(0, z.w)
		const h = Math.max(0, z.h)
		const r = Math.min(PLAN_ZONE_RADIUS_PX / s, w / 2, h / 2)
		const g = new ctx.Group({ name: 'knorke-plan-zone', x: z.x, y: z.y, listening: false })
		g.setAttr('side', z.side)
		g.setAttr('hot', z.hot === true)
		g.add(new ctx.Rect({ ...SHAPE_BASE, width: w, height: h, cornerRadius: r, fill: PLAN_ZONE_COLOR, opacity: z.hot ? PLAN_ZONE_HOT_OPACITY : PLAN_ZONE_FILL_OPACITY }))
		g.add(new ctx.Rect({
			...SHAPE_BASE,
			width: w,
			height: h,
			cornerRadius: r,
			stroke: PLAN_ZONE_COLOR,
			strokeWidth: (z.hot ? PLAN_ZONE_HOT_STROKE_PX : PLAN_ZONE_STROKE_PX) / s,
			dash: PLAN_ZONE_DASH_PX.map((v) => v / s),
		}))
		// the label in screen px: a group scaled by 1 / scale around the zone's centre (end) or its middle (pill)
		const label = new ctx.Group({ x: w / 2, y: upright ? Math.min(h / 2, 24 / s) : h / 2, scaleX: 1 / s, scaleY: 1 / s })
		const text = new ctx.Text({
			...SHAPE_BASE,
			text: z.label,
			fontSize: PLAN_ZONE_FONT_PX,
			fontFamily: FONT_FAMILY,
			fontStyle: 'bold',
			fill: PLAN_ZONE_COLOR,
			lineHeight: 1,
			wrap: 'none',
		})
		const tw = text.width()
		if (upright) {
			const pr = PLAN_ZONE_PLUS_PX / 2
			label.add(new ctx.Shape({
				...SHAPE_BASE,
				fill: PLAN_ZONE_COLOR,
				sceneFunc: (c, shape) => {
					c.beginPath()
					c.arc(0, 0, pr, 0, Math.PI * 2)
					c.closePath()
					c.fillShape(shape)
				},
			}))
			label.add(new ctx.Shape({
				...SHAPE_BASE,
				stroke: '#ffffff',
				strokeWidth: 2,
				lineCap: 'round',
				sceneFunc: (c, shape) => {
					c.beginPath()
					c.moveTo(-pr / 2, 0)
					c.lineTo(pr / 2, 0)
					c.moveTo(0, -pr / 2)
					c.lineTo(0, pr / 2)
					c.strokeShape(shape)
				},
			}))
			// the label across, below the "+": turned by 90°, read from top to bottom
			text.setAttrs({ x: PLAN_ZONE_FONT_PX / 2, y: pr + 8, rotation: 90 })
			label.add(text)
		} else {
			const pw = tw + 2 * 12
			const ph = PLAN_ZONE_PILL_H_PX
			label.add(new ctx.Rect({ ...SHAPE_BASE, x: -pw / 2, y: -ph / 2, width: pw, height: ph, cornerRadius: ph / 2, fill: '#ffffff', stroke: PLAN_ZONE_COLOR, strokeWidth: 1.5 }))
			text.setAttrs({ x: -tw / 2, y: -PLAN_ZONE_FONT_PX / 2 })
			label.add(text)
		}
		g.add(label)
		group.add(g)
	}
	return group
}

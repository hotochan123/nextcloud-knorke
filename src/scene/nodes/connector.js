/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Connector node (SPEC-M1 §3.10, §6.3 "Knoten", LOD table). Unlike the box
 * types it has no place(): the root Group stays at (0, 0) with
 * transformsEnabled('position') and the parts draw the ROUTED geometry of the
 * model (SceneModel.routeOf: ConnGeom + estimated label box) in world
 * coordinates. The renderer passes that route where other specs get the
 * absolute box, and calls place(ctx, entry, item, route) whenever the route
 * or the item changes (spec.routed).
 *
 * - line: ONE Konva.Shape whose sceneFunc strokes the path (moveTo/lineTo, or
 *   bezierCurveTo for 'curved'; job 261: an elbow route bends with arcTo,
 *   radius CONNECTOR_CORNER, at most half of the shorter neighbouring piece) with style.stroke, style.strokeWidth (world
 *   units) and the dash pattern of style.dash, then draws the caps SOLID
 *   (setLineDash([]): the dash never runs over a cap). Caps (job 261,
 *   design round 3 V6: length L = capSize = 6 + 4·√strokeWidth, half breadth
 *   CAP_BREADTH·L on each side) point along ConnGeom.start/end.angle (bezier:
 *   end − last control point, like Konva's Arrow): 'arrow' an open chevron,
 *   'triangle' filled, 'diamond' filled and 2·L long, 'dot' a filled circle
 *   of radius 0.4·L centred L/2 behind the tip; the line ends at the base of
 *   a filled cap (capCut), no gap; (job 204) 'circleOpen' (radius 0.375·L)
 *   and 'triangleOpen' are only stroked (the open tips of a BPMN message
 *   flow), the line ends at their back
 *   (job 782) between two items of a project plan nothing of it is drawn in
 *   the boxes of the texts it runs through (route.plan.gaps, planView.js):
 *   it lies above the plan's labels
 * - label (LOD 0 only, when data.label is set): (job 261) a pill on the
 *   estimated label box (CONNECTOR_LABEL_FILL, 1 unit CONNECTOR_LABEL_EDGE,
 *   radius half its height, at most CONNECTOR_LABEL_RADIUS) and a centred Konva.Text in it, laid out at the
 *   box width with automatic height and no ellipsis, so Konva never cuts it
 *   (finding S-1b-01); settleLabelText centres it in the box
 * Every field is read through fieldValue (rule 18: missing or unknown values
 * draw as the §3.10 defaults: straight, #1a1a1a, 2, solid, no caps).
 *
 * Job 363: the label parts are children of entry.labels, not of the root;
 * the renderer draws every label group above all items of its layer (and
 * the exports after all items), so a later line never covers a label.
 *
 * LOD 1: line and caps, no label (the label parts are destroyed, not hidden:
 * no visible() setter on re-entry, lab gate "Herausnehmen"); visible() is
 * only used while the label editor hides the label.
 */
import { fieldValue } from '../../model/registry.js'
import { CAP_BREADTH, capSize } from '../../model/connectors.js'
import {
	CONNECTOR_CORNER, CONNECTOR_LABEL_EDGE, CONNECTOR_LABEL_FILL, CONNECTOR_LABEL_FONT_SIZE, CONNECTOR_LABEL_PAD, CONNECTOR_LABEL_PAD_X,
	CONNECTOR_LABEL_RADIUS, FONT_FAMILY, LINE_HEIGHT, TEXT_COLOR, shownLine,
} from '../../model/tokens.js'
import { SHAPE_BASE, makeGroup, positive, str } from './common.js'
import { dashFor } from './shape.js'
import { iconCommands } from '../../model/shapes.js'
import { traceCommands } from '../../model/svgPath.js'
import { WARN_SIZE } from '../../model/planView.js'
import { shownAt, zoomLevel } from '../../model/timeFormat.js'
import { flatAt } from './planParts.js'

/** (Job 524) The colour of a dependency whose successor starts too early (coral, strong). */
export const CONFLICT_COLOR = '#c43e45'

/**
 * (Job 524) sceneFunc of a conflict's warning sign: the symbol "warning"
 * (shapes.js iconWarning, its 24 grid) WARN_SIZE wide, centred on the node's origin.
 *
 * @param {object} ctx Konva context
 * @param {object} shape the sign node
 */
function drawWarn(ctx, shape) {
	const cmds = iconCommands('iconWarning')
	if (!cmds) return
	const s = WARN_SIZE / 24
	ctx.beginPath()
	traceCommands(ctx, cmds, s, s, -WARN_SIZE / 2, -WARN_SIZE / 2)
	ctx.setAttr('fillStyle', shape.fill())
	ctx.fill()
}

/**
 * @param {object|null} route its route ((job 524) with the plan view: route.plan)
 * @return {object} (job 524) the attributes of the warning sign: at route.plan.warn while the dependency is in conflict
 */
function warnAttrs(route) {
	const w = route?.plan?.conflict === true ? route.plan.warn : null
	return { x: w ? w.x : 0, y: w ? w.y : 0, visible: w !== null }
}

/**
 * @param {object} entry node entry
 * @param {object|null} route its route
 */
function placeWarn(entry, route) {
	// (job 524) only with the text of LOD 0, like the label
	entry.parts.warn?.setAttrs({ ...warnAttrs(route), visible: entry.lod === 0 && warnAttrs(route).visible })
}

/** The caps drawCap draws (ENUMS.caps but none; an unknown cap draws nothing). */
const CAPS_DRAWN = new Set(['arrow', 'triangle', 'diamond', 'dot', 'circleOpen', 'triangleOpen'])

/**
 * How far the line ends before a cap's tip: (job 261) at the base of a filled
 * cap, at the back of an open one, no gap.
 *
 * @param {string} cap cap name
 * @param {number} size capSize (the cap's length L)
 * @param {number} sw stroke width
 * @return {number}
 */
export function capCut(cap, size, sw) {
	switch (cap) {
	case 'arrow': return sw / 2
	case 'triangle': return size
	case 'diamond': return size * 2
	case 'dot': return size * 0.9
	// job 204: the open tips end the line at their back
	case 'circleOpen': return size * 0.875
	case 'triangleOpen': return size
	default: return 0
	}
}

/**
 * Path points with both ends pulled back along their cap directions (a
 * polyline end moves along its last segment, a bezier end moves with its
 * control point, which keeps the tangent).
 *
 * @param {number[]} pts route points
 * @param {boolean} bezier [p0, c1, c2, p1]
 * @param {number} cutStart pull-back at the start
 * @param {number} cutEnd pull-back at the end
 * @param {number} a0 start cap angle (away from the line)
 * @param {number} a1 end cap angle
 * @return {number[]} a new list
 */
export function shortened(pts, bezier, cutStart, cutEnd, a0, a1) {
	const p = pts.slice()
	const n = p.length
	if (bezier && n === 8) {
		if (cutStart > 0) {
			const dx = Math.cos(a0) * cutStart
			const dy = Math.sin(a0) * cutStart
			p[0] -= dx
			p[1] -= dy
			p[2] -= dx
			p[3] -= dy
		}
		if (cutEnd > 0) {
			const dx = Math.cos(a1) * cutEnd
			const dy = Math.sin(a1) * cutEnd
			p[6] -= dx
			p[7] -= dy
			p[4] -= dx
			p[5] -= dy
		}
		return p
	}
	const pull = (i, j, cut) => {
		// move point i towards point j by cut (at most to 1 % of the segment)
		const dx = p[j] - p[i]
		const dy = p[j + 1] - p[i + 1]
		const len = Math.hypot(dx, dy)
		if (!(len > 0) || !(cut > 0)) return
		const t = Math.min(cut, len * 0.99) / len
		p[i] += dx * t
		p[i + 1] += dy * t
	}
	if (n >= 4) {
		pull(0, 2, cutStart)
		pull(n - 2, n - 4, cutEnd)
	}
	return p
}

/**
 * Traces and fills/strokes one cap at (x, y) pointing along `angle`.
 *
 * @param {object} ctx canvas (Konva) context
 * @param {string} cap cap name
 * @param {number} x tip x
 * @param {number} y tip y
 * @param {number} angle direction away from the line (radians)
 * @param {number} size capSize
 * @param {number} sw stroke width
 * @param {string} color stroke color
 */
export function drawCap(ctx, cap, x, y, angle, size, sw, color) {
	if (!CAPS_DRAWN.has(cap)) return
	const ux = Math.cos(angle)
	const uy = Math.sin(angle)
	const vx = -uy
	const vy = ux
	const b = size * CAP_BREADTH
	// (job 261) the base of the tip, L behind it
	const bx = x - ux * size
	const by = y - uy * size
	ctx.beginPath()
	if (cap === 'dot' || cap === 'circleOpen') {
		// job 261: centred L/2 behind the tip
		const r = size * (cap === 'dot' ? 0.4 : 0.375)
		const cx = x - ux * size / 2
		const cy = y - uy * size / 2
		ctx.moveTo(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r)
		ctx.arc(cx, cy, r, angle, angle + Math.PI * 2, false)
	} else if (cap === 'diamond') {
		ctx.moveTo(x, y)
		ctx.lineTo(bx + vx * b, by + vy * b)
		ctx.lineTo(x - ux * size * 2, y - uy * size * 2)
		ctx.lineTo(bx - vx * b, by - vy * b)
		ctx.closePath()
	} else if (cap === 'arrow') {
		ctx.moveTo(bx + vx * b, by + vy * b)
		ctx.lineTo(x, y)
		ctx.lineTo(bx - vx * b, by - vy * b)
	} else {
		ctx.moveTo(x, y)
		ctx.lineTo(bx + vx * b, by + vy * b)
		ctx.lineTo(bx - vx * b, by - vy * b)
		ctx.closePath()
	}
	if (cap === 'arrow') {
		ctx.setAttr('strokeStyle', color)
		ctx.setAttr('lineWidth', sw)
		ctx.setAttr('lineCap', 'round')
		ctx.setAttr('lineJoin', 'round')
		ctx.stroke()
	} else if (cap === 'circleOpen' || cap === 'triangleOpen') {
		ctx.setAttr('strokeStyle', color)
		ctx.setAttr('lineWidth', sw)
		ctx.setAttr('lineCap', 'butt')
		ctx.setAttr('lineJoin', 'miter')
		ctx.stroke()
	} else {
		ctx.setAttr('fillStyle', color)
		ctx.fill()
	}
}

/**
 * (Job 261) Traces a polyline (after moveTo of its first point) with each
 * inner point rounded by arcTo: radius `corner`, at most half of the
 * shorter of its two pieces (a piece of length 0 gives a sharp corner).
 *
 * @param {object} ctx canvas (Konva) context
 * @param {number[]} p flat points
 * @param {number} corner largest radius
 */
export function traceRounded(ctx, p, corner) {
	const n = p.length
	for (let i = 2; i + 3 < n; i += 2) {
		const r = Math.min(corner, Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]) / 2, Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]) / 2)
		if (r > 0) ctx.arcTo(p[i], p[i + 1], p[i + 2], p[i + 3], r)
		else ctx.lineTo(p[i], p[i + 1])
	}
	if (n >= 4) ctx.lineTo(p[n - 2], p[n - 1])
}

/**
 * (Job 782) Clips away the boxes of the texts a line runs through. On the stage a text too small to be drawn at the
 * camera's scale leaves no gap (planParts.js applyPlanLevel); an export (no layer) draws every text.
 *
 * @param {object} ctx Konva context
 * @param {object} shape the line node
 * @param {number[]} pts its points
 * @param {number} pad how far the drawing reaches beyond the points
 */
function clipGaps(ctx, shape, pts, pad) {
	const level = shape.getLayer() ? zoomLevel(shape.getAbsoluteScale().x) : 0
	if (flatAt(level)) return
	const xs = pts.filter((v, i) => i % 2 === 0)
	const ys = pts.filter((v, i) => i % 2 === 1)
	const x = Math.min(...xs) - pad
	const y = Math.min(...ys) - pad
	const w = Math.max(...xs) + pad - x
	const h = Math.max(...ys) + pad - y
	for (const g of shape.getAttr('gaps')) {
		if (!shownAt(level, g.size)) continue
		// one clip per box: two that overlap would cancel each other out in one
		ctx.beginPath()
		ctx.rect(x, y, w, h)
		ctx.rect(g.x, g.y, g.w, g.h)
		ctx.clip('evenodd')
	}
}

/**
 * sceneFunc of the line node: path (dashed per style), then the caps solid.
 * Everything comes from the node's attributes, so an update is a setAttrs.
 *
 * @param {object} ctx Konva context
 * @param {object} shape the Konva.Shape
 */
export function drawConnector(ctx, shape) {
	const pts = shape.getAttr('pts')
	if (!Array.isArray(pts) || pts.length < 4) return
	if (!shape.getAttr('gaps')) {
		drawLine(ctx, shape, pts)
		return
	}
	ctx.save()
	clipGaps(ctx, shape, pts, 2 * capSize(shape.strokeWidth()))
	drawLine(ctx, shape, pts)
	ctx.restore()
}

/**
 * @param {object} ctx Konva context
 * @param {object} shape the line node
 * @param {number[]} pts its points
 */
function drawLine(ctx, shape, pts) {
	const sw = shape.strokeWidth()
	const size = capSize(sw)
	const sc = shape.getAttr('startCap')
	const ec = shape.getAttr('endCap')
	const a0 = shape.getAttr('startAngle')
	const a1 = shape.getAttr('endAngle')
	const bezier = shape.getAttr('bezier') === true
	const p = shortened(pts, bezier, capCut(sc, size, sw), capCut(ec, size, sw), a0, a1)
	ctx.beginPath()
	ctx.moveTo(p[0], p[1])
	if (bezier && p.length === 8) {
		ctx.bezierCurveTo(p[2], p[3], p[4], p[5], p[6], p[7])
	} else if (shape.getAttr('rounded') === true) {
		traceRounded(ctx, p, CONNECTOR_CORNER)
	} else {
		for (let i = 2; i + 1 < p.length; i += 2) ctx.lineTo(p[i], p[i + 1])
	}
	ctx.strokeShape(shape)
	if (sc === 'none' && ec === 'none') return
	ctx.setLineDash([])
	const color = shape.stroke()
	const n = pts.length
	drawCap(ctx, sc, pts[0], pts[1], a0, size, sw, color)
	drawCap(ctx, ec, pts[n - 2], pts[n - 1], a1, size, sw, color)
}

/**
 * Attributes of the line node for an item and its route (no route: an
 * empty path, nothing drawn).
 *
 * @param {object} item connector WireItem
 * @param {{geom:object}|null} route SceneModel.routeOf
 * @return {object}
 */
export function lineAttrs(item, route) {
	const sw = fieldValue(item, 'style.strokeWidth')
	const dashName = fieldValue(item, 'style.dash')
	const dash = dashFor(dashName, sw)
	const g = route?.geom ?? null
	return {
		pts: g ? g.points : [],
		bezier: g?.kind === 'bezier',
		// job 261: elbow bends are rounded
		rounded: fieldValue(item, 'data.route') === 'elbow',
		startAngle: g ? g.start.angle : 0,
		endAngle: g ? g.end.angle : 0,
		startCap: fieldValue(item, 'style.startCap'),
		endCap: fieldValue(item, 'style.endCap'),
		stroke: shownLine(fieldValue(item, 'style.stroke')),
		strokeWidth: sw,
		dash: dash ?? [],
		dashEnabled: dash !== null,
		lineCap: dashName === 'dotted' ? 'round' : 'butt',
		lineJoin: 'round',
		gaps: route?.plan?.gaps ?? null,
		// (job 524) a dependency whose successor starts too early: coral and dashed (drawn only, the stored style stays)
		...(route?.plan?.conflict === true ? { stroke: CONFLICT_COLOR, dash: dashFor('dashed', sw), dashEnabled: true, lineCap: 'butt' } : {}),
	}
}

/**
 * @param {object} item connector WireItem
 * @param {{label:object}} route route with a label box
 * @return {{bg:object, text:object}} attributes of the label parts (the text
 *   has a width but NO height: a fixed height makes Konva drop lines)
 */
export function labelAttrs(item, route) {
	const l = route.label
	const pad = CONNECTOR_LABEL_PAD
	const padX = CONNECTOR_LABEL_PAD_X
	return {
		bg: { x: l.x, y: l.y, width: l.w, height: l.h, cornerRadius: Math.min(l.h / 2, CONNECTOR_LABEL_RADIUS) },
		text: {
			x: l.x + padX,
			y: l.y + pad,
			width: positive(l.w - 2 * padX),
			text: str(fieldValue(item, 'data.label')),
		},
	}
}

/**
 * @param {unknown} s text
 * @return {number} its characters without whitespace
 */
function inkChars(s) {
	return typeof s === 'string' ? s.replace(/\s+/g, '').length : 0
}

/**
 * Safety net under the estimated label box (finding S-1b-01). labelBox is an
 * upper bound for Arial/Liberation Sans, emoji and CJK fonts, so Konva lays
 * the label out at the box width in at most box.lines lines. Should a
 * platform font still be wider, an extra line just overflows the box (no
 * fixed height, no ellipsis); and when Konva drops text because a single
 * grapheme is wider than the whole line (its layout keeps fewer characters
 * than the label has), the text falls back to its natural width (one line
 * per paragraph). Either way the text is centred in the box in both axes.
 *
 * @param {object} t the label Konva.Text (attributes from labelAttrs set)
 * @param {{x:number, y:number, w:number, h:number}} l label box
 */
export function settleLabelText(t, l) {
	const kept = Array.isArray(t.textArr) ? t.textArr.reduce((n, row) => n + inkChars(row.text), 0) : null
	if (kept !== null && kept < inkChars(t.getAttr('text'))) {
		t.setAttrs({ width: undefined })
	}
	t.setAttrs({ x: l.x + (l.w - t.width()) / 2, y: l.y + (l.h - t.height()) / 2 })
}

/**
 * @param {object} ctx builder context
 * @param {object} entry node entry
 * @param {object} item connector WireItem
 * @param {object} route route with a label box
 */
function addLabel(ctx, entry, item, route) {
	const a = labelAttrs(item, route)
	const bg = new ctx.Rect({
		...SHAPE_BASE,
		...a.bg,
		fill: CONNECTOR_LABEL_FILL,
		stroke: CONNECTOR_LABEL_EDGE,
		strokeWidth: 1,
		visible: !entry.textHidden,
	})
	bg.transformsEnabled('position')
	const text = new ctx.Text({
		...SHAPE_BASE,
		...a.text,
		fontSize: CONNECTOR_LABEL_FONT_SIZE,
		fontFamily: FONT_FAMILY,
		fill: TEXT_COLOR,
		align: 'center',
		wrap: 'word',
		ellipsis: false,
		lineHeight: LINE_HEIGHT,
		visible: !entry.textHidden,
	})
	text.transformsEnabled('position')
	settleLabelText(text, route.label)
	// job 363: the label parts live in entry.labels, which the renderer draws above every item
	entry.labels.add(bg, text)
	entry.parts.bg = bg
	entry.parts.text = text
}

/** @param {object} entry node entry: its label parts go */
function removeLabel(entry) {
	entry.parts.bg?.destroy()
	entry.parts.text?.destroy()
	entry.parts.bg = null
	entry.parts.text = null
}

export const connector = {
	/** Draws the model's route instead of a box (the renderer passes routeOf, calls place). */
	routed: true,

	/**
	 * @param {object} ctx builder context ({Group, Rect, Text, Shape, Line, shadows})
	 * @param {object} item connector WireItem
	 * @param {{geom:object, label:(object|null)}|null} route SceneModel.routeOf
	 * @param {0|1} lod level of detail
	 * @param {boolean} [textHidden] the label is being edited
	 * @return {object} entry
	 */
	build(ctx, item, route, lod, textHidden = false) {
		const root = makeGroup(ctx)
		root.transformsEnabled('position')
		const line = new ctx.Shape({
			...SHAPE_BASE,
			...lineAttrs(item, route),
			sceneFunc: drawConnector,
			shadowForStrokeEnabled: false,
		})
		line.transformsEnabled('position')
		root.add(line)
		// (job 524) the warning sign of a dependency in conflict
		const wa = warnAttrs(route)
		const warn = new ctx.Shape({ ...SHAPE_BASE, ...wa, visible: lod === 0 && wa.visible, fill: CONFLICT_COLOR, sceneFunc: drawWarn })
		root.add(warn)
		// job 363: the label group (world coordinates, at (0, 0) like the root)
		const labels = makeGroup(ctx)
		labels.transformsEnabled('position')
		const entry = { root, labels, parts: { line, warn, bg: null, text: null }, lod, transforms: 'position', textHidden }
		if (lod === 0 && route?.label) addLabel(ctx, entry, item, route)
		return entry
	},

	/**
	 * @param {object} ctx builder context
	 * @param {object} entry node entry
	 * @param {object} item connector WireItem (new state)
	 * @param {object|null} route its route
	 * @param {Set<string>} fields changed fields
	 * @return {boolean} true = rebuild
	 */
	update(ctx, entry, item, route, fields) {
		if (fields.has('type')) {
			return true
		}
		connector.place(ctx, entry, item, route)
		return false
	},

	/**
	 * Re-draws the route: line attributes, label parts (LOD 0 with a label).
	 *
	 * @param {object} ctx builder context
	 * @param {object} entry node entry
	 * @param {object} item connector WireItem
	 * @param {object|null} route its route
	 */
	place(ctx, entry, item, route) {
		entry.parts.line.setAttrs(lineAttrs(item, route))
		placeWarn(entry, route)
		if (entry.lod === 0 && route?.label) {
			if (entry.parts.text) {
				const a = labelAttrs(item, route)
				entry.parts.bg.setAttrs(a.bg)
				entry.parts.text.setAttrs(a.text)
				settleLabelText(entry.parts.text, route.label)
			} else {
				addLabel(ctx, entry, item, route)
			}
		} else if (entry.parts.text) {
			removeLabel(entry)
		}
	},

	/**
	 * @param {object} ctx builder context
	 * @param {object} entry node entry
	 * @param {object} item connector WireItem
	 * @param {object|null} route its route
	 * @param {0|1} lod new level of detail
	 */
	setLod(ctx, entry, item, route, lod) {
		entry.lod = lod
		connector.place(ctx, entry, item, route)
	},

	/**
	 * @param {object} entry node entry
	 * @param {boolean} hidden true while the label editor is open
	 */
	setTextHidden(entry, hidden) {
		entry.textHidden = hidden
		entry.parts.bg?.visible(!hidden)
		entry.parts.text?.visible(!hidden)
	},
}

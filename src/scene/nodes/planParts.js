/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Job 524, design round 6 Z1) The parts of a bar and a milestone of a
 * project plan, drawn from its view (model/planView.js), which the renderer
 * passes as abs.plan; nodes/shape.js builds them instead of the shape's own
 * text. Coordinates are the shape's (top left of its box).
 *
 * - bar: the body in its view's light tone with a PLAN_BAR_STROKE border in
 *   the strong tone, the progress as the strong tone at PROGRESS_OPACITY
 *   from the left (within the outline), and its name and dates: inside the
 *   bar, beside it (in the label group, above every item), only the name in
 *   SHORT_SIZE inside, or none (view.mode); (job 589) a text inside takes
 *   view.inner (its start and width) when a milestone's diamond lies on the bar
 * - milestone: its name and date beside the diamond (label group), right or
 *   left (view.side), (job 586) with view.under instead "name · date" in
 *   one line under its bar (label group), and with view.line the dashed line across all rows, (job 781) broken where
 *   it would run through a text that shows (view.line.gaps);
 *   (job 542) with view.flag instead "name · date" white on a dark flag at
 *   the top of the axis (label group)
 * - (job 619) with view.ground (a dependency's line runs through its label)
 *   a ground in the plan's fill under the texts of its label group: above
 *   every line, so the line passes behind the text
 *
 * The zoom rule (applyPlanLevel): each text while readable at the entry's
 * level (timeFormat.js shownAt); below FLAT_SIZE at TITLE_MIN_SCREEN_PX only
 * surfaces: no border, progress or text, no line.
 */
import { BAR_DATE_SIZE, BAR_NAME_SIZE, BAR_PAD, BESIDE_GAP, FLAG_PAD, FLAG_SIZE, MS_GAP, SHORT_PAD, SHORT_SIZE, UNDER_SIZE } from '../../model/planView.js'
import { TITLE_MIN_SCREEN_PX, shownAt } from '../../model/timeFormat.js'
import { FONT_FAMILY } from '../../model/tokens.js'
import { SHAPE_BASE, positive } from './common.js'
import { setMark, uncutText } from '../exportUncut.js'

/** Ink and muted text of the plan, the border of a bar, the opacity of its progress. */
export const PLAN_INK = '#191b1d'
export const PLAN_MUTED = '#5c5f63'
export const PLAN_BAR_STROKE = 1.5
export const PROGRESS_OPACITY = 0.32
/** (Job 619) The corner radius of the ground under a label a dependency runs through. */
export const GROUND_RADIUS = 2
/** A bar's corner radius. */
export const PLAN_BAR_RADIUS = 8
/** The size whose readability at TITLE_MIN_SCREEN_PX keeps more than surfaces (the frame title's). */
export const FLAT_SIZE = 22
/** The line of a milestone across all rows: dash, width. */
export const ALL_ROWS_DASH = Object.freeze([6, 5])
export const ALL_ROWS_STROKE = 1.5

/**
 * @param {number} level an entry's level
 * @return {boolean} only surfaces are drawn at that level
 */
export function flatAt(level) {
	return level !== 0 && !shownAt(level, FLAT_SIZE, TITLE_MIN_SCREEN_PX)
}

/**
 * Traces the part of a bar w × h (radius r) from its left edge to pw.
 *
 * @param {object} c canvas context
 * @param {number} w width
 * @param {number} h height
 * @param {number} r corner radius
 * @param {number} pw the part's width
 */
export function traceProgress(c, w, h, r, pw) {
	const p = Math.max(0, Math.min(w, pw))
	const rl = Math.max(0, Math.min(r, p, h / 2))
	const rr = Math.max(0, Math.min(r - (w - p), h / 2))
	c.beginPath()
	c.moveTo(rl, 0)
	c.lineTo(p - rr, 0)
	if (rr > 0) c.arcTo(p, 0, p, rr, rr)
	c.lineTo(p, h - rr)
	if (rr > 0) c.arcTo(p, h, p - rr, h, rr)
	c.lineTo(rl, h)
	if (rl > 0) c.arcTo(0, h, 0, h - rl, rl)
	c.lineTo(0, rl)
	if (rl > 0) c.arcTo(0, 0, rl, 0, rl)
	c.closePath()
}

/**
 * @param {object} view a bar's view
 * @param {{w: number, h: number}} abs its box
 * @return {object} the attributes of its body (nodes/shape.js bodyAttrs replaced)
 */
export function planBodyAttrs(view, abs) {
	return {
		fill: view.light, fillEnabled: true, stroke: view.strong, strokeWidth: PLAN_BAR_STROKE, strokeEnabled: true,
		dash: [], dashEnabled: false, lineCap: 'butt', lineJoin: 'round', markColor: view.strong, width: abs.w, height: abs.h,
	}
}

/**
 * @param {object} ctx builder context
 * @param {object} attrs text attributes
 * @return {object} a Konva.Text of the plan (one line, cut with "…"); (job 635) in scope of an export with uncut texts
 *   (exportUncut.js uncutText: with ctx.uncut wrapped, never cut)
 */
function text(ctx, attrs) {
	return new ctx.Text({ ...SHAPE_BASE, ...uncutText(ctx, { fontFamily: FONT_FAMILY, wrap: 'none', ellipsis: true, lineHeight: 1.2, ...attrs }) })
}

/**
 * Builds the parts of a bar or milestone into entry (entry.parts.plan) and
 * its label group.
 *
 * @param {object} ctx builder context
 * @param {object} entry node entry (root, labels, parts)
 * @param {{w: number, h: number}} abs its box
 * @param {object} view its view (planView.js)
 */
export function buildPlanParts(ctx, entry, abs, view) {
	const w = abs.w
	const h = abs.h
	const p = { texts: [], strokes: [], line: null, gaps: [], progress: null, flag: [], ground: null }
	const into = (node, label) => {
		;(label && entry.labels ? entry.labels : entry.root).add(node)
		return node
	}
	if (view.ground && entry.labels) {
		// (job 619) under the texts of the label: the line of a dependency runs behind it
		const g = view.ground
		p.ground = into(new ctx.Rect({ ...SHAPE_BASE, x: g.x - abs.x, y: g.y - abs.y, width: positive(g.w), height: positive(g.h), cornerRadius: GROUND_RADIUS, fill: g.fill }), true)
	}
	if (view.kind === 'tlBar') {
		if (view.progress > 0) {
			const r = Math.min(PLAN_BAR_RADIUS, h / 2, w / 2)
			p.progress = into(new ctx.Shape({
				...SHAPE_BASE,
				fill: view.strong,
				opacity: PROGRESS_OPACITY,
				sceneFunc: (c, shape) => {
					traceProgress(c, w, h, r, w * view.progress / 100)
					c.fillShape(shape)
				},
			}), false)
		}
		const top = h / 2 - 17
		// (job 589) a text inside ends before a diamond on the bar
		const pad = view.mode === 'short' ? SHORT_PAD : BAR_PAD
		const ix = view.inner ? view.inner.x : pad
		const iw = positive(view.inner ? view.inner.w : w - 2 * pad)
		if (view.mode === 'inside') {
			p.texts.push(into(text(ctx, { x: ix, y: top, width: iw, height: 17, text: view.name, fontSize: BAR_NAME_SIZE, fontStyle: 'bold', fill: PLAN_INK }), false))
			p.texts.push(into(text(ctx, { x: ix, y: h / 2 + 2, width: iw, height: 15, text: view.dates, fontSize: BAR_DATE_SIZE, fill: PLAN_INK }), false))
		} else if (view.mode === 'beside') {
			p.texts.push(into(text(ctx, { x: w + BESIDE_GAP, y: top, width: positive(view.room), height: 17, text: view.name, fontSize: BAR_NAME_SIZE, fontStyle: 'bold', fill: PLAN_INK }), true))
			p.texts.push(into(text(ctx, { x: w + BESIDE_GAP, y: h / 2 + 2, width: positive(view.room), height: 15, text: view.dates, fontSize: BAR_DATE_SIZE, fill: PLAN_MUTED }), true))
		} else if (view.mode === 'short') {
			p.texts.push(into(text(ctx, { x: ix, y: 0, width: iw, height: positive(h), verticalAlign: 'middle', text: view.name, fontSize: SHORT_SIZE, fontStyle: 'bold', fill: PLAN_INK }), false))
		}
	} else {
		if (view.line) {
			const y0 = view.line.top - abs.y
			const y1 = view.line.bottom - abs.y
			p.line = into(new ctx.Shape({
				...SHAPE_BASE,
				stroke: PLAN_INK,
				strokeWidth: ALL_ROWS_STROKE,
				dash: [...ALL_ROWS_DASH],
				dashEnabled: true,
				sceneFunc: (c, shape) => {
					c.beginPath()
					// (job 781) p.gaps: those of the texts readable at the entry's level
					let y = y0
					for (const g of p.gaps) {
						if (g.y0 - abs.y > y) {
							c.moveTo(w / 2, y)
							c.lineTo(w / 2, g.y0 - abs.y)
						}
						y = Math.max(y, g.y1 - abs.y)
					}
					if (y < y1) {
						c.moveTo(w / 2, y)
						c.lineTo(w / 2, y1)
					}
					c.strokeShape(shape)
				},
			}), true)
		}
		if (view.flag) {
			// (job 542) "name · date" as a dark flag at the top of the axis, above every item (label group)
			const f = view.flag
			const fx = f.x - abs.x
			const fy = f.y - abs.y
			p.flag.push(into(new ctx.Rect({ ...SHAPE_BASE, x: fx, y: fy, width: f.w, height: f.h, cornerRadius: f.h / 2, fill: PLAN_INK }), true))
			p.flag.push(into(text(ctx, { x: fx + FLAG_PAD, y: fy, width: positive(f.w - 2 * FLAG_PAD), height: f.h, verticalAlign: 'middle', text: f.text, fontSize: FLAG_SIZE, fontStyle: 'bold', fill: '#ffffff' }), true))
		}
		if (view.under) {
			// (job 586) no room beside the diamond: "name · date" in one line under (or above) its bar
			const u = view.under
			p.texts.push(into(text(ctx, { x: u.x - abs.x, y: u.y - abs.y, width: positive(u.w), height: u.h, verticalAlign: 'middle', text: u.text, fontSize: UNDER_SIZE, fontStyle: 'bold', fill: PLAN_INK }), true))
		}
		const left = view.side === 'left'
		const x = left ? -MS_GAP - view.room : w + MS_GAP
		const align = left ? 'right' : 'left'
		if (view.room > 0) {
			p.texts.push(into(text(ctx, { x, y: h / 2 - 17, width: positive(view.room), height: 17, align, text: view.name, fontSize: BAR_NAME_SIZE, fontStyle: 'bold', fill: PLAN_INK }), true))
			p.texts.push(into(text(ctx, { x, y: h / 2 + 2, width: positive(view.room), height: 15, align, text: view.date, fontSize: BAR_DATE_SIZE, fill: PLAN_MUTED }), true))
		}
	}
	// (job 635) a bar or milestone that shows its name nowhere counts as cut in an export
	const named = view.kind === 'tlBar' ? view.name !== '' && view.mode === 'none' : (view.name !== '' || view.date !== '') && !view.flag && !view.under && !(view.room > 0)
	if (named) setMark(entry.root, 'uncutCut', true)
	p.allGaps = view.line?.gaps ?? []
	entry.parts.plan = p
	applyPlanLevel(entry)
}

/**
 * The zoom rule and the open editor on the parts of a bar or milestone.
 *
 * @param {object} entry node entry (lod: its level, textHidden, parts.plan, parts.body)
 */
export function applyPlanLevel(entry) {
	const p = entry.parts.plan
	if (!p) return
	const flat = flatAt(entry.lod)
	const size = (t) => (t.getAttr ? t.getAttr('fontSize') : t.attrs.fontSize)
	let any = false
	for (const t of p.texts) {
		const on = !flat && !entry.textHidden && shownAt(entry.lod, size(t))
		t.visible(on)
		any = any || on
	}
	// (job 619) the ground goes with its texts
	p.ground?.visible(any)
	p.progress?.visible(!flat)
	p.line?.visible(!flat)
	p.gaps = (p.allGaps ?? []).filter((g) => shownAt(entry.lod, g.size))
	// (job 542) the flag: like the line, and only while its text is readable
	for (const n of p.flag ?? []) n.visible(!flat && shownAt(entry.lod, FLAG_SIZE))
	// a bar's border: only surfaces when flat
	if (entry.parts.body && entry.view?.kind === 'tlBar') entry.parts.body.setAttrs({ strokeEnabled: !flat })
}

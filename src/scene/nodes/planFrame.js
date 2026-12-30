/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Job 524, design round 6 Z1) The frame of a project plan of the Z1 grid
 * (data.tl.v 2, model/timeline.js), in the frame's coordinates (top left of
 * its box), and the flag of today of every plan.
 *
 * - axis (TL_Z1_AXIS_H): the top line (centre AXIS_TOP_Y) names the months
 *   (long name, with the year at the first one and in January) of a day or
 *   week axis, the years of a month or quarter axis, each only where its
 *   piece is at least TOP_MIN_W wide; the unit line (centre AXIS_UNIT_Y): a
 *   week's first day left and its ISO week right, a day's number centred, a
 *   month's short name, "Q1"–"Q4"
 * - lines, all 1 screen px over axis and rows: the start of each piece of
 *   the top line STRONG_LINE at STRONG_OPACITY from the top, every other unit
 *   border HAIR at UNIT_OPACITY from UNIT_LINE_Y; HAIR between the rows,
 *   under the axis and right of the head column
 * - head column: per row a dot (DOT_R, the row's strong tone, model/planView.js
 *   rowColor) and its name (ROW_NAME_SIZE bold, up to two lines, "…")
 * - the rows tinted in their light tone at TINT_OPACITY, shown only when
 *   only surfaces are drawn (planParts.js flatAt)
 * - today (both grids): the line (TL_TODAY, 2 screen px) up to TODAY_STEM
 *   above the frame and a flag (FLAG_H high, radius FLAG_H / 2, bold
 *   FLAG_SIZE white) centred on it, its bottom TODAY_STEM above the frame,
 *   above the tab when it would cross it
 * - (job 607) a label of the axis the line of today would run through lies on a
 *   ground in the axis' colour above the line (todayPlate, addAxisLabel)
 */
import { colTop, laneBands, laneHeadW } from '../../model/lanes.js'
import { AXIS_UNIT_Y, isoWeek, planAxis as axisOfPlan, unitTexts } from '../../model/planAxis.js'
import { FLAG_H, FLAG_SIZE, planTexts, rowColor } from '../../model/planView.js'
import { boldLineWidth, lineWidth } from '../../model/text.js'
import { dateLanguage } from '../../model/timeFormat.js'
import { TL_UNIT_W, dayOf, unitStartDay, unitsAt } from '../../model/timeline.js'
import { axisOf } from '../../model/timelineFrame.js'
import { naturalHeight, uncutText } from '../exportUncut.js'
import { FONT_FAMILY, FRAME_TITLE_BAND, TL_TODAY, shownColor } from '../../model/tokens.js'
import { PLATE_PAD } from './chronoParts.js'
import { SHAPE_BASE, positive } from './common.js'
import { wrapBold } from './emptyHints.js'
import { PLAN_INK, PLAN_MUTED } from './planParts.js'

export const AXIS_TOP_Y = 16
/** (Job 637) A month's name keeps FLAG_GAP from a flag of a milestone across all rows; with less than MONTH_MIN left it is left out. */
export const FLAG_GAP = 8
export const MONTH_MIN = 36
export const UNIT_LINE_Y = 30
export const STRONG_LINE = '#6f6f6d'
export const STRONG_OPACITY = 0.45
export const HAIR = '#e0e0dd'
export const UNIT_OPACITY = 0.75
export const DOT_R = 5
export const DOT_X = 20
export const NAME_X = 34
export const ROW_NAME_SIZE = 15
export const TINT_OPACITY = 0.45
export const TODAY_STEM = 6
export { AXIS_UNIT_Y, isoWeek }

/**
 * (Job 607) The ground of an axis label the line of today would run through: the box of its drawn text (by its
 * alignment and padding, at most the label's width) with PLATE_PAD around, kept between min and max.
 *
 * @param {number|null} today x of the line of today (2 px wide), null: none
 * @param {{x: number, y: number, width: number, height: number, text: string, fontSize: number, fontStyle?: string,
 *   align?: string, padding?: number}} a the attributes of the label's text
 * @param {number} min the axis' left edge (the head column)
 * @param {number} max its right edge
 * @return {{x: number, y: number, width: number, height: number}|null} null: the line misses the label
 */
export function todayPlate(today, a, min, max) {
	if (today === null) return null
	const pad = a.padding ?? 0
	const room = positive(a.width - 2 * pad)
	const tw = Math.min(room, (a.fontStyle === 'bold' ? boldLineWidth : lineWidth)(a.text, a.fontSize) + 2)
	const x = a.x + pad + (a.align === 'right' ? room - tw : a.align === 'center' ? (room - tw) / 2 : 0)
	const x0 = Math.max(min, x - PLATE_PAD)
	const x1 = Math.min(max, x + tw + PLATE_PAD)
	if (today + 1 <= x0 || today - 1 >= x1) return null
	const size = a.fontSize
	return { x: x0, y: a.y + a.height / 2 - size * 0.62 - PLATE_PAD / 2, width: x1 - x0, height: size * 1.24 + PLATE_PAD }
}

/**
 * (Job 607) Adds a label of a plan's axis (both grids) to group and small: its text, and when the line of today
 * would run through it a ground under it (todayPlate) that carries the text's font size for the zoom rule
 * (frame.js applySmall), so the ground hides with its text.
 *
 * @param {object} ctx builder context
 * @param {object} group the frame's lanes (the line of today is in it already)
 * @param {object[]} small the axis texts
 * @param {object} attrs the text's attributes
 * @param {{today: number|null, fill: string, min: number, max: number}} g the line of today, the axis' colour and edges
 */
export function addAxisLabel(ctx, group, small, attrs, g) {
	const p = todayPlate(g.today, attrs, g.min, g.max)
	const t = new ctx.Text(attrs)
	const nodes = p !== null ? [new ctx.Rect({ ...SHAPE_BASE, ...p, fill: g.fill, cornerRadius: 2, fontSize: attrs.fontSize }), t] : [t]
	group.add(...nodes)
	small.push(...nodes)
}


/**
 * planAxis (model/planAxis.js) with the texts of the running app.
 *
 * @param {{start: string, unit: string}} tl data.tl (checked)
 * @param {number} hw the head column (x of unit 0)
 * @param {number} w the frame's width
 * @param {{lang?: string, week?: string}} [o] language and the text of a week ("W{n}")
 * @return {object} model/planAxis.js planAxis
 */
export function planAxis(tl, hw, w, o = {}) {
	return axisOfPlan(tl, hw, w, { lang: o.lang, week: o.week ?? planTexts().week })
}

/**
 * @param {string} text a row's name
 * @param {number} hw the head column
 * @return {object} the attributes of its text, without its place and height
 */
function rowNameAttrs(text, hw) {
	return { width: positive(hw - NAME_X - 12), text, fontSize: ROW_NAME_SIZE, fontStyle: 'bold', fontFamily: FONT_FAMILY, lineHeight: 1.2 }
}

/**
 * (Job 774) How high the rows of a plan are at least so that their whole names stand in them (an export with uncut texts).
 *
 * @param {Function} Text Konva.Text
 * @param {object} item the plan
 * @return {Map<string, number>} by the row's key
 */
export function wholeNameRows(Text, item) {
	const hw = laneHeadW(item, item.w)
	return new Map(laneBands(item, item.h).map((b) => [b.key, Math.ceil(naturalHeight(Text, rowNameAttrs(b.title, hw))) + 12]))
}

/**
 * Builds the axis, head column, row lines and tints of a Z1 plan into group.
 *
 * @param {object} ctx builder context
 * @param {object} group the clipped group of the frame's lanes
 * @param {object} item the plan
 * @param {number} w width
 * @param {number} H height
 * @param {boolean|string} textHidden the key of the row whose editor is open
 * @return {{titles: Map<string, object>, small: object[], tints: object[]}} the row names, the axis texts, the tints
 */
export function buildPlanFrame(ctx, group, item, w, H, textHidden) {
	const hw = laneHeadW(item, w)
	const top = colTop(item, H)
	const bands = laneBands(item, H)
	const tints = bands.map((b, i) => {
		const r = new ctx.Rect({ ...SHAPE_BASE, x: 0, y: b.y, width: positive(w), height: positive(b.h), fill: rowColor(i).light, opacity: TINT_OPACITY, visible: false })
		group.add(r)
		return r
	})
	const lines = (stroke, opacity, segs) => {
		if (segs.length === 0) return
		group.add(new ctx.Shape({
			...SHAPE_BASE,
			stroke,
			strokeWidth: 1,
			strokeScaleEnabled: false,
			opacity,
			sceneFunc: (c, shape) => {
				c.beginPath()
				for (const s of segs) {
					c.moveTo(s[0], s[1])
					c.lineTo(s[2], s[3])
				}
				c.strokeShape(shape)
			},
		}))
	}
	const ax = planAxis(item.data.tl, hw, w)
	lines(HAIR, UNIT_OPACITY, ax.lines.map((x) => [x, UNIT_LINE_Y, x, H]))
	lines(HAIR, 1, [[0, top, w, top], [hw, 0, hw, H], ...bands.slice(1).map((b) => [0, b.y, w, b.y])])
	lines(STRONG_LINE, STRONG_OPACITY, ax.tops.slice(1).filter((t) => t.x0 > hw && t.x0 < w).map((t) => [t.x0, 0, t.x0, H]))
	// the line of today through axis and rows (2 screen px)
	const today = axisOf(item, { x: 0, y: 0, w, h: H }).today
	if (today !== null) {
		group.add(new ctx.Shape({
			...SHAPE_BASE,
			stroke: TL_TODAY,
			strokeWidth: 2,
			strokeScaleEnabled: false,
			sceneFunc: (c, shape) => {
				c.beginPath()
				c.moveTo(today, 0)
				c.lineTo(today, H)
				c.strokeShape(shape)
			},
		}))
	}
	const small = []
	// (job 607) a label the line of today would run through: on a ground in the frame's fill, above the line
	const fill = shownColor(item.style?.fill)
	const ground = { today, fill: typeof fill === 'string' && /^#[0-9a-f]{6}$/.test(fill) ? fill : '#ffffff', min: hw, max: w }
	const label = (attrs) => addAxisLabel(ctx, group, small, { ...SHAPE_BASE, fontFamily: FONT_FAMILY, wrap: 'none', ellipsis: true, verticalAlign: 'middle', lineHeight: 1.2, fill: PLAN_INK, ...attrs }, ground)
	// (job 637) a month's name keeps clear of the flags of milestones across all rows: after a flag where it fits, else
	// cut before it, else left out
	const flags = ctx.plans?.(item.id)?.flags ?? []
	for (const t of ax.tops) {
		if (t.text === null) continue
		let x = t.x0 + 10
		let x1 = t.x1 - 4
		const tw = boldLineWidth(t.text, 14)
		for (const [f0, f1] of flags) {
			if (f1 + FLAG_GAP <= x || f0 - FLAG_GAP >= x + Math.min(tw, x1 - x)) continue
			if (f1 + FLAG_GAP + tw <= x1) x = f1 + FLAG_GAP
			else x1 = Math.min(x1, f0 - FLAG_GAP)
		}
		if (x1 - x >= MONTH_MIN) label({ x, y: AXIS_TOP_Y - 10, width: positive(x1 - x), height: 20, text: t.text, fontSize: 14, fontStyle: 'bold' })
	}
	for (const u of ax.units) {
		for (const x of unitTexts(u, w)) label({ x: x.x, y: AXIS_UNIT_Y - 10, width: positive(x.width), height: 20, text: x.text, fontSize: x.size, align: x.align, ...(x.week ? { fill: PLAN_MUTED } : {}) })
	}
	const titles = new Map()
	bands.forEach((b, i) => {
		const cy = b.y + b.h / 2
		group.add(new ctx.Shape({
			...SHAPE_BASE,
			fill: rowColor(i).strong,
			sceneFunc: (c, shape) => {
				c.beginPath()
				c.arc(DOT_X, cy, DOT_R, 0, Math.PI * 2)
				c.closePath()
				c.fillShape(shape)
			},
		}))
		const lh = ROW_NAME_SIZE * 1.2
		const h = Math.min(2 * lh, Math.max(lh, b.h - 12))
		// (job 774) an export with uncut texts shows the whole name
		const name = uncutText(ctx, { ...rowNameAttrs(b.title, hw), height: positive(h) })
		const t = new ctx.Text({
			...SHAPE_BASE,
			ellipsis: true,
			wrap: 'word',
			...name,
			x: NAME_X,
			y: cy - name.height / 2,
			fill: PLAN_INK,
			verticalAlign: 'middle',
			visible: textHidden !== b.key,
		})
		group.add(t)
		titles.set(b.key, t)
	})
	return { titles, small, tints }
}

/**
 * (Job 774) Where the editor of a row's name lies: on the name as buildPlanFrame draws it, level, as wide as the head
 * column leaves it and as high as its text wrapped there, pad around it.
 *
 * @param {object} item the plan
 * @param {number} w its width
 * @param {{y: number, h: number}} band the row (laneBands)
 * @param {string} text the text being typed
 * @param {number} pad the editor's padding
 * @return {{x: number, y: number, w: number, h: number}} world units from the plan's corner
 */
export function rowNameBox(item, w, band, text, pad) {
	const tw = positive(laneHeadW(item, w) - NAME_X - 12)
	const lines = String(text ?? '').split('\n').reduce((n, l) => n + Math.max(1, wrapBold(l, ROW_NAME_SIZE, tw).length), 0)
	const h = lines * ROW_NAME_SIZE * 1.2
	return { x: NAME_X - pad, y: band.y + band.h / 2 - h / 2 - pad, w: tw + 2 * pad, h: h + 2 * pad }
}

/**
 * The flag of today of a plan (both grids): where it stands, or none.
 *
 * @param {object} item the plan
 * @param {number} w width
 * @param {number} H height
 * @param {number} tabW the width of its tab (0: none)
 * @param {string} [today] the local date of today
 * @param {string} [text] the flag's text
 * @return {{x: number, y: number, w: number, line: number, text: string, stem: boolean}|null} x, y: its top left;
 *   line: x of today; stem: a stem down to the frame (not over the tab)
 */
export function todayFlag(item, w, H, tabW, today = undefined, text = planTexts().today) {
	const ax = axisOf(item, { x: 0, y: 0, w, h: H }, today)
	if (ax.today === null || dayOf(item.data.tl.start) === null) return null
	const fw = boldLineWidth(text, FLAG_SIZE) + 16
	const x = ax.today - fw / 2
	// over the tab when it would cross it
	const over = tabW > 0 && x < tabW + 4
	const y = over ? -FRAME_TITLE_BAND - TODAY_STEM - FLAG_H : -TODAY_STEM - FLAG_H
	return { x, y, w: fw, line: ax.today, text, stem: !over }
}

/**
 * Builds the flag of today and its stem (outside the frame's clip).
 *
 * @param {object} ctx builder context
 * @param {{x: number, y: number, w: number, line: number, text: string}} f todayFlag
 * @return {object} its group
 */
export function buildTodayFlag(ctx, f) {
	const g = new ctx.Group({ listening: false })
	// the stem from the flag to the frame (none over the tab: it would cross the title)
	if (f.stem) g.add(new ctx.Shape({
		...SHAPE_BASE,
		stroke: TL_TODAY,
		strokeWidth: 2,
		strokeScaleEnabled: false,
		sceneFunc: (c, shape) => {
			c.beginPath()
			c.moveTo(f.line, f.y + FLAG_H)
			c.lineTo(f.line, 0)
			c.strokeShape(shape)
		},
	}))
	g.add(new ctx.Rect({ ...SHAPE_BASE, x: f.x, y: f.y, width: f.w, height: FLAG_H, cornerRadius: FLAG_H / 2, fill: TL_TODAY }))
	g.add(new ctx.Text({
		...SHAPE_BASE, x: f.x, y: f.y, width: f.w, height: FLAG_H, text: f.text, fontSize: FLAG_SIZE, fontStyle: 'bold', fontFamily: FONT_FAMILY,
		fill: '#ffffff', align: 'center', verticalAlign: 'middle', wrap: 'none',
	}))
	return g
}

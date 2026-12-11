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
import { DAY } from '../../model/chrono.js'
import { colTop, laneBands, laneHeadW } from '../../model/lanes.js'
import { FLAG_H, FLAG_SIZE, planTexts, rowColor } from '../../model/planView.js'
import { boldLineWidth, lineWidth } from '../../model/text.js'
import { dateLanguage } from '../../model/timeFormat.js'
import { TL_UNIT_W, dayOf, unitStartDay, unitsAt } from '../../model/timeline.js'
import { axisOf } from '../../model/timelineFrame.js'
import { FONT_FAMILY, FRAME_TITLE_BAND, TL_TODAY, shownColor } from '../../model/tokens.js'
import { PLATE_PAD } from './chronoParts.js'
import { SHAPE_BASE, positive } from './common.js'
import { PLAN_INK, PLAN_MUTED } from './planParts.js'

export const AXIS_TOP_Y = 16
export const AXIS_UNIT_Y = 46
export const UNIT_LINE_Y = 30
export const TOP_MIN_W = 48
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
 * @param {string|undefined} lang language
 * @param {object} o Intl options
 * @return {{format: function(Date): string}} a UTC format of that language (English when unknown)
 */
function fmt(lang, o) {
	try {
		return new Intl.DateTimeFormat(lang, { ...o, timeZone: 'UTC' })
	} catch (e) {
		return new Intl.DateTimeFormat('en', { ...o, timeZone: 'UTC' })
	}
}

/**
 * @param {number} n UTC day number
 * @return {number} its ISO week number
 */
export function isoWeek(n) {
	const wd = (((n + 3) % 7) + 7) % 7
	const th = n - wd + 3
	const y = new Date(th * DAY).getUTCFullYear()
	return 1 + Math.floor((th - Math.round(Date.UTC(y, 0, 1) / DAY)) / 7)
}

/**
 * The axis of a Z1 plan: the pieces of its top line and the labels of its units.
 *
 * @param {{start: string, unit: string}} tl data.tl (checked)
 * @param {number} hw the head column (x of unit 0)
 * @param {number} w the frame's width
 * @param {{lang?: string, week?: string}} [o] language and the text of a week ("W{n}")
 * @return {{tops: Array<{x0: number, x1: number, text: string|null}>, units: Array<{x: number, left: string, right: string,
 *   center: boolean, size: number}>, lines: number[]}} lines: the unit borders that are no piece's start
 */
export function planAxis(tl, hw, w, o = {}) {
	const lang = o.lang ?? dateLanguage()
	const week = o.week ?? planTexts().week
	const n = Math.max(0, Math.min(5000, Math.ceil((w - hw) / TL_UNIT_W)))
	const xAt = (d) => hw + TL_UNIT_W * unitsAt(tl, d)
	const byYear = tl.unit === 'month' || tl.unit === 'quarter'
	const first = unitStartDay(tl, 0)
	const last = unitStartDay(tl, n)
	// the starts of the pieces: months, or years
	const starts = []
	const d0 = new Date(first * DAY)
	let y = d0.getUTCFullYear()
	let m = byYear ? 0 : d0.getUTCMonth()
	starts.push(first)
	for (;;) {
		if (byYear) y++
		else if (++m > 11) {
			m = 0
			y++
		}
		const s = Math.round(Date.UTC(y, m, 1) / DAY)
		if (s >= last) break
		if (s > first) starts.push(s)
	}
	const longM = fmt(lang, { month: 'long' })
	const longMY = fmt(lang, { month: 'long', year: 'numeric' })
	const yearF = fmt(lang, { year: 'numeric' })
	const tops = starts.map((s, i) => {
		const x0 = Math.max(hw, xAt(s))
		const x1 = i + 1 < starts.length ? xAt(starts[i + 1]) : w
		const d = new Date(s * DAY)
		const text = byYear ? yearF.format(d) : (i === 0 || d.getUTCMonth() === 0 ? longMY : longM).format(d)
		return { x0, x1: Math.min(w, x1), start: s, text: x1 - x0 >= TOP_MIN_W ? text : null }
	})
	// the day as the language writes it before a month ("4." in German, "4" in English)
	const dmF = fmt(lang, { day: 'numeric', month: 'numeric' })
	const dayF = {
		format: (d) => {
			const p = dmF.formatToParts(d)
			const i = p.findIndex((x) => x.type === 'day')
			return p[i].value + (p[i + 1]?.type === 'literal' && p[i + 1].value === '.' ? '.' : '')
		},
	}
	const monthF = fmt(lang, { month: 'short' })
	const units = []
	const strong = new Set(tops.slice(1).map((t) => Math.round(t.x0 * 100)))
	const lines = []
	for (let i = 0; i < n; i++) {
		const s = unitStartDay(tl, i)
		const x = hw + i * TL_UNIT_W
		if (i > 0 && !strong.has(Math.round(x * 100))) lines.push(x)
		const d = new Date(s * DAY)
		if (tl.unit === 'week') units.push({ x, left: dayF.format(d), right: week.replace('{n}', String(isoWeek(s))), center: false, size: 13 })
		else if (tl.unit === 'day') units.push({ x, left: dayF.format(d), right: '', center: true, size: 12 })
		else if (tl.unit === 'quarter') units.push({ x, left: 'Q' + (Math.floor(d.getUTCMonth() / 3) + 1), right: '', center: false, size: 13 })
		else units.push({ x, left: monthF.format(d), right: '', center: false, size: 13 })
	}
	return { tops, units, lines }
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
	for (const t of ax.tops) {
		if (t.text === null) continue
		label({ x: t.x0 + 10, y: AXIS_TOP_Y - 10, width: positive(t.x1 - t.x0 - 14), height: 20, text: t.text, fontSize: 14, fontStyle: 'bold' })
	}
	for (const u of ax.units) {
		const room = Math.min(TL_UNIT_W, w - u.x)
		if (room <= 0) break
		if (u.center) {
			label({ x: u.x, y: AXIS_UNIT_Y - 10, width: positive(room), height: 20, text: u.left, fontSize: u.size, align: 'center' })
			continue
		}
		label({ x: u.x + 8, y: AXIS_UNIT_Y - 10, width: positive(room - 16), height: 20, text: u.left, fontSize: u.size })
		if (u.right !== '' && room >= TL_UNIT_W) label({ x: u.x + 8, y: AXIS_UNIT_Y - 10, width: positive(room - 16), height: 20, text: u.right, fontSize: 11, fill: PLAN_MUTED, align: 'right' })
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
		const t = new ctx.Text({
			...SHAPE_BASE,
			x: NAME_X,
			y: cy - h / 2,
			width: positive(hw - NAME_X - 12),
			height: positive(h),
			text: b.title,
			fontSize: ROW_NAME_SIZE,
			fontStyle: 'bold',
			fontFamily: FONT_FAMILY,
			fill: PLAN_INK,
			lineHeight: 1.2,
			wrap: 'word',
			ellipsis: true,
			verticalAlign: 'middle',
			visible: textHidden !== b.key,
		})
		group.add(t)
		titles.set(b.key, t)
	})
	return { titles, small, tints }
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

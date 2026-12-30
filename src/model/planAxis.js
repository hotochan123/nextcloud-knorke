/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * The axis of a project plan (job 524, design round 6 Z1): the pieces of its top line (months or years), the labels
 * of its units and where they stand. Drawn by scene/nodes/planFrame.js; (job 781) planView.js asks for the units'
 * texts, so the line of a milestone across all rows leaves them free.
 */
import { DAY } from './chrono.js'
import { lineWidth } from './text.js'
import { dateLanguage } from './timeFormat.js'
import { TL_UNIT_W, unitStartDay, unitsAt } from './timeline.js'

/** Centre of the line of the units (px below the plan's top), the least width of a named piece of the top line. */
export const AXIS_UNIT_Y = 46
export const TOP_MIN_W = 48
/** The size of a week's number. */
const WEEK_SIZE = 11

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
	const week = o.week ?? 'W{n}'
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
 * (Job 781) The texts of one unit of the axis and the boxes they are drawn in (one line, middle AXIS_UNIT_Y).
 *
 * @param {{x: number, left: string, right: string, center: boolean, size: number}} u a unit of planAxis
 * @param {number} w the frame's width
 * @return {Array<{x: number, width: number, text: string, size: number, align: string, week?: true}>} week: the muted number of a week
 */
export function unitTexts(u, w) {
	const room = Math.min(TL_UNIT_W, w - u.x)
	if (!(room > 0)) return []
	if (u.center) return [{ x: u.x, width: room, text: u.left, size: u.size, align: 'center' }]
	const at = { x: u.x + 8, width: Math.max(0, room - 16) }
	const out = [{ ...at, text: u.left, size: u.size, align: 'left' }]
	if (u.right !== '' && room >= TL_UNIT_W) out.push({ ...at, text: u.right, size: WEEK_SIZE, align: 'right', week: true })
	return out
}

/**
 * (Job 781) The texts of the unit line as far as they are drawn.
 *
 * @param {Array<object>} units planAxis
 * @param {number} w the frame's width
 * @return {Array<{x0: number, x1: number, size: number}>} from the plan's left edge
 */
export function unitSpans(units, w) {
	return units.flatMap((u) => unitTexts(u, w)).map((t) => {
		const tw = Math.min(t.width, lineWidth(t.text, t.size) + 2)
		const x0 = t.x + (t.align === 'right' ? t.width - tw : t.align === 'center' ? (t.width - tw) / 2 : 0)
		return { x0, x1: x0 + tw, size: t.size }
	})
}

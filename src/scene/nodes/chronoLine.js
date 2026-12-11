/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Job 601) The line of a chronology, out of frame.js: what the frame of a
 * chronology draws itself, beside the parts of its events and periods
 * (chronoParts.js). buildChrono builds the line with its future area, its
 * magnifiers, marks, labels of the years, the line of today and the legend;
 * paintZoom paints its parts below CARD_STEP in screen size; applyChronoZoom
 * sets the zoom step on them. Never imports frame.js, which builds on this.
 */
import { chLabel, chronoTexts, lineEnd, localToday, padOf, refX, ticks, xOf, yearsText } from '../../model/chrono.js'
import { catsOf, chronoMetrics, legendShown, lineOfData, lineYOf } from '../../model/chronoFrame.js'
import { halfBand, lineAt, rowsBelow, zoomAxis, zoomStep } from '../../model/chronoZoom.js'
import { lineWidth } from '../../model/planView.js'
import { boldLineWidth } from '../../model/text.js'
import { dateLanguage, shownAt } from '../../model/timeFormat.js'
import { CH_LINE, CH_TODAY, FONT_FAMILY, PALETTE } from '../../model/tokens.js'
import { PLATE_PAD, levelScale, plateText, traceCard } from './chronoParts.js'
import { SHAPE_BASE, makeGroup, positive } from './common.js'
import { flatAt } from './planParts.js'

/** (Job 509) About the width of a character of a chronology's labels (12 px). */
const CH_CHAR_W = 7
/** (Job 528, design round 6 C1) The line's width, ink and muted text, the future area's tint and the line's dash there. */
export const CH_LINE_W = 6
export const CH_INK = '#191b1d'
export const CH_MUTED = '#5c5f63'
export const CH_FUTURE_FILL = '#e0e0dd'
export const CH_FUTURE_ALPHA = 0.7
export const CH_FUTURE_DASH = Object.freeze([8, 6])
/** (Job 549, round 6b "Lupe: Fläche, Grenzen") A magnifier: its area, name, borders (with the gap around the band) and break sign. */
export const LENS_FILL = '#e0e0dd'
export const LENS_ALPHA = 0.42
export const LENS_NAME_SIZE = 12
export const LENS_NAME_BOTTOM = 12
export const LENS_BORDER = '#6f6f6d'
export const LENS_BORDER_ALPHA = 0.7
export const LENS_DASH = Object.freeze([4, 4])
export const LENS_BORDER_TOP = 22
export const LENS_GAP = 14 + 8
export const LENS_BREAK_Y = 14
export const LENS_BREAK_BOX = 16
/** (Job 620) The label of a squeezed gap: its size, its middle above the line, the room beside the gap it may take at a small zoom. */
export const GAP_TEXT_SIZE = 12
export const GAP_TEXT_Y = 32
export const GAP_TEXT_ROOM = 160
/** (Job 528) The marks under the line: their start and length; the labels' sizes (minor, major). */
export const TICK_Y = 16
export const TICK_LEN = 5
export const TICK_SIZE = 12
export const TICK_MAJOR_SIZE = 13
/** (Job 528) The legend: middle of its row, its right margin, a point's radius, the text's size, the step after a name. */
export const LEGEND_Y = 28
export const LEGEND_RIGHT = 20
export const LEGEND_DOT = 6
export const LEGEND_SIZE = 13
export const LEGEND_STEP = 34
/** (Job 551) Below CARD_STEP (screen px): the axis labels' size, a magnifier's name's size and middle. */
export const ZOOM_AXIS_SIZE = 11
export const ZOOM_LENS_SIZE = 11
export const ZOOM_LENS_Y = 14

/**
 * (Job 509) The line of a chronology at half its height with its ticks and
 * their labels below it and the line of today (CH_TODAY) over the frame's
 * height where it lies on the line. (Job 513) A logarithmic line with a
 * future area (data.ch.fw): the area right of the reference tinted with
 * "Future" at its top, the reference at its left edge, its ticks "in {n}
 * years".
 *
 * (Job 528, design round 6 C1) The line CH_LINE_W thick in CH_LINE from its
 * margin to its margin (dashed CH_FUTURE_DASH in the future area, which is
 * tinted CH_FUTURE_FILL at CH_FUTURE_ALPHA); at each label a mark of 1 screen
 * px from TICK_Y to TICK_Y + TICK_LEN under the line in CH_MUTED; the labels
 * with their middle at the years' y (chronoFrame.js chronoMetrics: lower for
 * more than one level of brackets), a major one (a decade, a January, a
 * month's first) TICK_MAJOR_SIZE bold in CH_INK, the others TICK_SIZE in
 * CH_MUTED; logarithmic each power of ten as its number (yearsText) bold.
 * The legend (two categories or more): right at the top, LEGEND_Y, a point
 * and the name of each. (Job 551) Below CARD_STEP its zoom part (paintZoom):
 * the axis, the magnifiers' names and borders in screen size and, below
 * LABEL_STEP, the overview.
 *
 * @param {object} ctx builder context
 * @param {object} item the chronology
 * @param {number} w width
 * @param {number} H height
 * @param {string} [today] the local date of today
 * @param {Array<object>} [small] collects the texts that follow the zoom rule
 * @param {object|null} [view] (job 528) its view (chronoView.js), null: without its children
 * @param {object} [out] (job 528) collects the parts the zoom shows or hides (ticks, legend, counts)
 * @return {object} the group
 */
export function buildChrono(ctx, item, w, H, today = localToday(), small = [], view = null, out = {}) {
	const group = makeGroup(ctx)
	const v = view ?? bareChronoView(item, H)
	// (job 551) what the zoom steps hide below CARD_STEP, the line's parts (applyChronoZoom)
	out.cardOnly = []
	out.cardTexts = []
	out.lines = []
	out.marks = []
	// (job 549) the line with its magnifiers (chronoViews), else as stored
	const ch = v.line ?? lineOfData(item.data)
	// (job 564) the line may lie off the middle (data.chLine)
	const y = Number.isFinite(v.lineY) ? v.lineY : H / 2
	const pad = v.pad
	const tk = ticks(ch, w, today)
	const tx0 = chronoTexts()
	const rx = refX(ch, w)
	// (job 550) an even or "lens" line ends before the room its cards take (lineEnd)
	const end = lineEnd(ch, w)
	if (rx < end) {
		group.add(new ctx.Rect({
			...SHAPE_BASE,
			x: Math.max(0, rx), y: 0, width: positive(end - Math.max(0, rx)), height: positive(H),
			fill: CH_FUTURE_FILL, opacity: CH_FUTURE_ALPHA,
		}))
		const future = new ctx.Text({
			...SHAPE_BASE,
			x: Math.max(0, rx) + 8, y: 8, width: positive(end - Math.max(0, rx) - 16), height: 18,
			text: tx0.future, fontSize: 12, fontStyle: 'bold', fontFamily: FONT_FAMILY, fill: CH_MUTED, wrap: 'none', ellipsis: true,
		})
		group.add(future)
		small.push(future)
	}
	// (job 549) each magnifier: its grey area over the whole height, its name at the bottom
	out.lenses = []
	for (const l of v.lenses ?? []) {
		const x0 = Math.max(0, Math.min(w, l.x0))
		const x1 = Math.max(0, Math.min(w, l.x1))
		if (!(x1 > x0)) continue
		group.add(new ctx.Rect({ ...SHAPE_BASE, x: x0, y: 2, width: positive(x1 - x0), height: positive(H - 4), fill: LENS_FILL, opacity: LENS_ALPHA, name: 'knorke-lens' }))
		const text = tx0Lens(l.k)
		const tw = boldLineWidth(text, LENS_NAME_SIZE)
		if (tw + 16 < x1 - x0) {
			const name = new ctx.Text({
				...SHAPE_BASE,
				x: x0, y: H - LENS_NAME_BOTTOM - 9, width: positive(x1 - x0), height: 18, verticalAlign: 'middle', align: 'center',
				text, fontSize: LENS_NAME_SIZE, fontStyle: 'bold', fontFamily: FONT_FAMILY, fill: CH_MUTED, wrap: 'none',
			})
			group.add(name)
			small.push(name)
			out.lenses.push(name)
			out.cardTexts.push(name)
		}
	}
	const lensEdges = (v.lenses ?? []).flatMap((l) => [l.x0, l.x1]).filter((x) => Number.isFinite(x) && x >= 0 && x <= w)
	if (lensEdges.length > 0) {
		// the borders: 1 screen px, dashed, with a gap around the line and its band (nothing lies on the band)
		const borders = new ctx.Shape({
			...SHAPE_BASE,
			stroke: LENS_BORDER,
			opacity: LENS_BORDER_ALPHA,
			strokeWidth: 1,
			strokeScaleEnabled: false,
			dash: [...LENS_DASH],
			dashEnabled: true,
			name: 'knorke-lens-border',
			sceneFunc: (c, shape) => {
				c.beginPath()
				for (const x of lensEdges) {
					c.moveTo(x, LENS_BORDER_TOP)
					c.lineTo(x, y - LENS_GAP)
					c.moveTo(x, y + LENS_GAP)
					c.lineTo(x, H - 4)
				}
				c.strokeShape(shape)
			},
		})
		group.add(borders)
		out.cardOnly.push(borders)
		// the break sign "//" on a white square at the top
		for (const x of lensEdges) {
			const box = new ctx.Rect({ ...SHAPE_BASE, x: x - LENS_BREAK_BOX / 2, y: LENS_BREAK_Y - LENS_BREAK_BOX / 2, width: LENS_BREAK_BOX, height: LENS_BREAK_BOX, fill: '#ffffff' })
			group.add(box)
			out.cardOnly.push(box)
			const sign = new ctx.Shape({
				...SHAPE_BASE,
				stroke: CH_INK,
				strokeWidth: 1.5,
				name: 'knorke-lens-break',
				sceneFunc: (c, shape) => {
					c.beginPath()
					c.moveTo(x - 6, LENS_BREAK_Y + 6)
					c.lineTo(x - 1, LENS_BREAK_Y - 6)
					c.moveTo(x + 1, LENS_BREAK_Y + 6)
					c.lineTo(x + 6, LENS_BREAK_Y - 6)
					c.strokeShape(shape)
				},
			})
			group.add(sign)
			out.cardOnly.push(sign)
		}
	}
	// (job 620) each squeezed gap: dashed borders as a magnifier's (no grey area), its label over the line; the
	// break sign "//" on the line comes after the line
	out.gaps = []
	const gapList = (v.gaps ?? []).filter((g) => Number.isFinite(g.x0) && g.x1 > g.x0 && g.x0 >= 0 && g.x1 <= w)
	if (gapList.length > 0) {
		const gapBorders = new ctx.Shape({
			...SHAPE_BASE,
			stroke: LENS_BORDER,
			opacity: LENS_BORDER_ALPHA,
			strokeWidth: 1,
			strokeScaleEnabled: false,
			dash: [...LENS_DASH],
			dashEnabled: true,
			name: 'knorke-gap-border',
			sceneFunc: (c, shape) => {
				c.beginPath()
				for (const g of gapList) {
					for (const x of [g.x0, g.x1]) {
						c.moveTo(x, LENS_BORDER_TOP)
						c.lineTo(x, y - LENS_GAP)
						c.moveTo(x, y + LENS_GAP)
						c.lineTo(x, H - 4)
					}
				}
				c.strokeShape(shape)
			},
		})
		group.add(gapBorders)
		out.cardOnly.push(gapBorders)
		for (const g of gapList) {
			const tw = lineWidth(g.text, GAP_TEXT_SIZE) + 4
			// on a white ground: the borders never run through it
			const plate = new ctx.Rect({ ...SHAPE_BASE, x: (g.x0 + g.x1) / 2 - tw / 2 - PLATE_PAD, y: y - GAP_TEXT_Y - 9, width: positive(tw + 2 * PLATE_PAD), height: 18, fill: '#ffffff', cornerRadius: 2, name: 'knorke-gap-plate' })
			group.add(plate)
			out.cardOnly.push(plate)
			const text = new ctx.Text({
				...SHAPE_BASE,
				x: (g.x0 + g.x1) / 2 - tw / 2, y: y - GAP_TEXT_Y - 9, width: positive(tw), height: 18, verticalAlign: 'middle', align: 'center',
				text: g.text, fontSize: GAP_TEXT_SIZE, fontFamily: FONT_FAMILY, fill: CH_MUTED, wrap: 'none', name: 'knorke-gap-text',
			})
			group.add(text)
			small.push(text)
			out.gaps.push(text)
			out.cardTexts.push(text)
		}
	}
	const solidEnd = Math.min(rx, end)
	const solid = new ctx.Shape({
		...SHAPE_BASE,
		stroke: CH_LINE,
		strokeWidth: CH_LINE_W,
		sceneFunc: (c, shape) => {
			c.beginPath()
			c.moveTo(pad, y)
			c.lineTo(Math.max(pad, solidEnd), y)
			c.strokeShape(shape)
		},
	})
	group.add(solid)
	out.lines.push(solid)
	if (rx < end) {
		const future = new ctx.Shape({
			...SHAPE_BASE,
			stroke: CH_LINE,
			strokeWidth: CH_LINE_W,
			dash: [...CH_FUTURE_DASH],
			dashEnabled: true,
			sceneFunc: (c, shape) => {
				c.beginPath()
				c.moveTo(rx, y)
				c.lineTo(end, y)
				c.strokeShape(shape)
			},
		})
		group.add(future)
		out.lines.push(future)
	}
	// (job 620) the break sign "//" of each squeezed gap on a white square on the line
	for (const g of gapList) {
		const mx = (g.x0 + g.x1) / 2
		const box = new ctx.Rect({ ...SHAPE_BASE, x: mx - LENS_BREAK_BOX / 2, y: y - LENS_BREAK_BOX / 2, width: LENS_BREAK_BOX, height: LENS_BREAK_BOX, fill: '#ffffff' })
		group.add(box)
		out.cardOnly.push(box)
		const sign = new ctx.Shape({
			...SHAPE_BASE,
			stroke: CH_INK,
			strokeWidth: 1.5,
			name: 'knorke-gap-break',
			sceneFunc: (c, shape) => {
				c.beginPath()
				c.moveTo(mx - 6, y + 6)
				c.lineTo(mx - 1, y - 6)
				c.moveTo(mx + 1, y + 6)
				c.lineTo(mx + 6, y - 6)
				c.strokeShape(shape)
			},
		})
		group.add(sign)
		out.cardOnly.push(sign)
	}
	// (job 523, zoom rule) the marks are axis lines: 1 screen px
	out.ticks = new ctx.Shape({
		...SHAPE_BASE,
		stroke: CH_MUTED,
		strokeWidth: 1,
		strokeScaleEnabled: false,
		sceneFunc: (c, shape) => {
			c.beginPath()
			for (const k of tk) {
				c.moveTo(k.x, y + TICK_Y)
				c.lineTo(k.x, y + TICK_Y + TICK_LEN)
			}
			c.strokeShape(shape)
		},
	})
	group.add(out.ticks)
	const ly = y + v.metrics.yearY
	// (job 545, round 6b) the labels of the years on a white ground in the frame's label group (entry.labels, drawn
	// above every item): the stems of the events run under them
	out.labels = makeGroup(ctx)
	const label = (x, text, align, width, major) => {
		const size = major ? TICK_MAJOR_SIZE : TICK_SIZE
		const tw = Math.min(positive(width), (major ? boldLineWidth(text, size) : lineWidth(text, size)) + 2)
		const px = align === 'right' ? x + width - tw : align === 'center' ? x + width / 2 - tw / 2 : x
		// the zoom rule reads the size of the group (applySmall)
		const g = new ctx.Group({ listening: false, fontSize: size })
		g.add(new ctx.Rect({ ...SHAPE_BASE, x: px - PLATE_PAD, y: ly - size * 0.62 - PLATE_PAD / 2, width: tw + 2 * PLATE_PAD, height: size * 1.24 + PLATE_PAD, fill: '#ffffff', cornerRadius: 2 }))
		g.add(new ctx.Text({
			...SHAPE_BASE,
			x, y: ly - 9, width: positive(width), height: 18, verticalAlign: 'middle',
			text, fontSize: size, fontStyle: major ? 'bold' : 'normal', fontFamily: FONT_FAMILY,
			fill: major ? CH_INK : CH_MUTED, align, wrap: 'none', ellipsis: true,
		}))
		out.labels.add(g)
		small.push(g)
		out.cardTexts.push(g)
	}
	// the labels stay inside the line: the first one starts at its margin, the last one ends at w − margin; on a
	// logarithmic line none runs into the reference at its right end, rx (about CH_CHAR_W per character); right of
	// it (job 513) the labels of the years ahead, none running into the reference or the next one
	const ref = ch.scale === 'log' ? chLabel(ch.ref ?? today) : ''
	const stop = ref === '' ? end : rx - ref.length * CH_CHAR_W - 8
	let ahead = rx + 8
	const placed = []
	for (const k of tk) {
		const log = k.k !== undefined
		const text = !log
			? (k.text ?? chLabel(k.date))
			: k.future
				? (k.k === 0 ? tx0.ahead1 : tx0.aheads.replace('{n}', yearsText(Math.pow(10, k.k))))
				: yearsText(Math.pow(10, k.k))
		const major = log ? !k.future : k.major === true
		const tw = Math.min(w, text.length * (major ? CH_CHAR_W + 1 : CH_CHAR_W) + 4)
		const left = Math.max(0, Math.min(w - tw, k.x - tw / 2))
		if (k.future) {
			if (left < ahead) continue
			ahead = left + tw + 8
		} else if ((ref !== '' && left + tw > stop) || placed.some((p) => left < p.r + 4 && left + tw + 4 > p.l)) continue
		placed.push({ l: left, r: left + tw })
		label(left, text, 'center', tw, major)
	}
	// (job 551) a logarithmic line's marks for the axis in screen size (chronoZoom.js zoomAxis)
	if (ch.scale === 'log') {
		for (const k of tk) {
			const text = k.future ? (k.k === 0 ? tx0.ahead1 : tx0.aheads.replace('{n}', yearsText(Math.pow(10, k.k)))) : yearsText(Math.pow(10, k.k))
			out.marks.push({ x: k.x, text, major: !k.future })
		}
	}
	if (ref !== '') label(Math.max(0, rx - 164), ref, 'right', Math.min(160, Math.max(0, rx)), true)
	const tx = xOf(ch, today, w, today)
	if (Number.isFinite(tx) && tx >= 0 && tx <= w) {
		group.add(new ctx.Shape({
			...SHAPE_BASE,
			stroke: CH_TODAY,
			strokeWidth: 2,
			strokeScaleEnabled: false,
			sceneFunc: (c, shape) => {
				c.beginPath()
				c.moveTo(tx, 0)
				c.lineTo(tx, H)
				c.strokeShape(shape)
			},
		}))
	}
	// (job 528) the legend: right at the top, from two categories on
	out.legend = []
	if (v.legend) {
		const items = v.cats.map((c) => ({ c, tw: Math.ceil(lineWidth(c.name, LEGEND_SIZE)) }))
		let x = w - LEGEND_RIGHT - items.reduce((t, i) => t + i.tw + LEGEND_STEP, 0) + LEGEND_STEP - 18
		for (const { c, tw } of items) {
			const cx = x
			const dot = new ctx.Shape({
				...SHAPE_BASE,
				fill: c.strong,
				sceneFunc: (cc, shape) => {
					cc.beginPath()
					cc.arc(cx + LEGEND_DOT, LEGEND_Y, LEGEND_DOT, 0, Math.PI * 2)
					cc.fillShape(shape)
				},
			})
			group.add(dot)
			out.legend.push(dot)
			const t = new ctx.Text({
				...SHAPE_BASE,
				x: cx + 18, y: LEGEND_Y - 9, width: positive(tw + 4), height: 18, verticalAlign: 'middle',
				text: c.name, fontSize: LEGEND_SIZE, fontFamily: FONT_FAMILY, fill: CH_INK, wrap: 'none', ellipsis: true,
			})
			group.add(t)
			out.legend.push(t)
			x += tw + LEGEND_STEP
		}
	}
	// (job 551) below CARD_STEP: the axis, the magnifiers and the overview in screen size (applyChronoZoom sets the step)
	out.view = v
	out.step = 'card'
	out.scale = 1
	out.line = ch
	out.w = w
	out.H = H
	out.today = today
	out.axis = new Map()
	// the magnifiers' borders under the items (the labels lie over them), the rest over the stems
	out.zoomBack = new ctx.Shape({ ...SHAPE_BASE, name: 'knorke-ch-zoom-back', sceneFunc: (c) => paintZoom(c, out, true) })
	group.add(out.zoomBack)
	out.zoom = new ctx.Shape({ ...SHAPE_BASE, name: 'knorke-ch-zoom', sceneFunc: (c) => paintZoom(c, out, false) })
	out.labels.add(out.zoom)
	return group
}

/**
 * @param {number} k a magnifier's stretch
 * @return {string} (job 549) its name ("Magnifier · 6× stretched")
 */
function tx0Lens(k) {
	return chronoTexts().lens.replace('{k}', String(k))
}

/**
 * (Job 528) The view of a chronology without its children (a builder used
 * without the renderer's view): its line, margin, categories, no points.
 *
 * @param {object} item the chronology
 * @param {number} H its height
 * @return {object} like chronoView.js chronoViews' view of a chronology
 */
function bareChronoView(item, H) {
	const ch = item.data.ch
	const cats = catsOf(ch).map((c) => ({ ...c, ...(PALETTE.find((p) => p.key === c.color) ?? { light: '#e0e0dd', strong: '#6f6f6d' }) }))
	return { kind: 'chrono', lineY: lineYOf(item.data, H), pad: padOf(ch), metrics: chronoMetrics(0), cats, legend: legendShown(ch), points: [], labels: () => new Map(), overview: null }
}

/**
 * @param {object} o the chronology's zoom parts (buildChrono out)
 * @param {number} s the scale
 * @return {Array<{x: number, text: string, major: boolean}>} (job 551) the axis in screen size at s, kept per zoom level
 */
function axisAt(o, s) {
	const key = Math.round(s * 1000)
	if (!o.axis.has(key)) {
		if (o.axis.size > 64) o.axis.clear()
		o.axis.set(key, zoomAxis(o.line, o.w, key / 1000, o.today, dateLanguage(), o.marks))
	}
	return o.axis.get(key)
}

/**
 * (Job 551, round 6b step 9) Paints a chronology's own parts below CARD_STEP, all in screen size (k world units per
 * screen px): each magnifier's borders (dashed 4/4, 1 px, with the gap of half the band + 8 around the line) and its
 * break sign, at the label step its name at the top; the axis (chronoZoom.js zoomAxis: a mark and the label on a white
 * ground in the row of the years); below LABEL_STEP the overview (chronoZoom.js overviewLayout): the strip of density,
 * the stems and the row of names and signs, each magnifier's short name in the row of the years. The borders, break
 * signs and names of the magnifiers lie under the items (back), the rest over them; a break sign that would touch a
 * name or sign of the overview is left out.
 *
 * @param {object} c canvas context
 * @param {object} o the chronology's zoom parts (buildChrono out)
 * @param {boolean} back the part under the items
 */
function paintZoom(c, o, back) {
	const step = o.step
	if (step === 'card' || !(o.scale > 0)) return
	const s = o.scale
	const k = 1 / s
	const v = o.view
	const y = Number.isFinite(v?.lineY) ? v.lineY : o.H / 2
	const hb = halfBand(s, step)
	const R = rowsBelow(step, s)
	const taken = []
	// (round 1) the row of the years only while it lies inside the frame
	const yearsIn = y + R.yr + (ZOOM_AXIS_SIZE * 0.62 + 2) * k <= o.H
	const ov = step === 'over' && typeof v.overview === 'function' ? v.overview(s) : null
	for (const l of v.lenses ?? []) {
		const x0 = Math.max(0, Math.min(o.w, l.x0))
		const x1 = Math.max(0, Math.min(o.w, l.x1))
		if (!(x1 > x0)) continue
		if (step === 'over' && yearsIn) {
			const t = chronoTexts().lensShort.replace('{k}', String(l.k))
			const tw = (boldLineWidth(t, ZOOM_LENS_SIZE)) * k
			taken.push({ l: x0 + 6 * k, r: x0 + 6 * k + tw })
			if (!back) plateText(c, t, x0 + 6 * k, y + R.yr, ZOOM_LENS_SIZE, k, { bold: true, colour: CH_INK })
		}
		if (!back) continue
		if (step === 'label') {
			const t = tx0Lens(l.k)
			if ((boldLineWidth(t, ZOOM_LENS_SIZE) + 16) * k < x1 - x0) plateText(c, t, (x0 + x1) / 2, ZOOM_LENS_Y * k, ZOOM_LENS_SIZE, k, { bold: true, colour: CH_MUTED, align: 'center', ground: false })
		}
		for (const x of [x0, x1]) {
			c.save()
			c.setLineDash([4 * k, 4 * k])
			c.setAttr('strokeStyle', 'rgba(111,111,109,0.7)')
			c.setAttr('lineWidth', k)
			c.beginPath()
			c.moveTo(x, LENS_BORDER_TOP * k)
			c.lineTo(x, y - hb - 8 * k)
			c.moveTo(x, y + hb + 8 * k)
			c.lineTo(x, o.H - 4 * k)
			c.stroke()
			c.restore()
			const by = LENS_BREAK_Y * k
			if (ov?.items.some((it) => it.x < x + 10 * k && it.x + it.w > x - 10 * k && it.y < by + 10 * k && it.y + it.h > by - 10 * k)) continue
			c.setAttr('fillStyle', '#ffffff')
			c.fillRect(x - 8 * k, (LENS_BREAK_Y - 8) * k, 16 * k, 16 * k)
			c.beginPath()
			c.moveTo(x - 6 * k, (LENS_BREAK_Y + 6) * k)
			c.lineTo(x - k, (LENS_BREAK_Y - 6) * k)
			c.moveTo(x + k, (LENS_BREAK_Y + 6) * k)
			c.lineTo(x + 6 * k, (LENS_BREAK_Y - 6) * k)
			c.setAttr('strokeStyle', CH_INK)
			c.setAttr('lineWidth', 1.5 * k)
			c.stroke()
		}
	}
	// (job 620) the squeezed gaps: their borders under the items, the break sign on the line and, at the label step
	// while it has room (the gap and what stays true to scale beside it), the label over the band
	for (const g of v.gaps ?? []) {
		if (!(Number.isFinite(g.x0) && g.x1 > g.x0 && g.x0 >= 0 && g.x1 <= o.w)) continue
		const mx = (g.x0 + g.x1) / 2
		if (back) {
			c.save()
			c.setLineDash([4 * k, 4 * k])
			c.setAttr('strokeStyle', 'rgba(111,111,109,0.7)')
			c.setAttr('lineWidth', k)
			c.beginPath()
			for (const x of [g.x0, g.x1]) {
				c.moveTo(x, LENS_BORDER_TOP * k)
				c.lineTo(x, y - hb - 8 * k)
				c.moveTo(x, y + hb + 8 * k)
				c.lineTo(x, o.H - 4 * k)
			}
			c.stroke()
			c.restore()
			continue
		}
		// the sign as wide as the gap allows on the screen (at least half its size)
		const q = Math.max(0.5 * k, Math.min(k, (g.x1 - g.x0) / 20))
		c.setAttr('fillStyle', '#ffffff')
		c.fillRect(mx - 8 * q, y - Math.max(hb, 8 * q), 16 * q, 2 * Math.max(hb, 8 * q))
		c.beginPath()
		c.moveTo(mx - 6 * q, y + 6 * q)
		c.lineTo(mx - q, y - 6 * q)
		c.moveTo(mx + q, y + 6 * q)
		c.lineTo(mx + 6 * q, y - 6 * q)
		c.setAttr('strokeStyle', CH_INK)
		c.setAttr('lineWidth', 1.5 * q)
		c.stroke()
		if (step === 'label' && lineWidth(g.text, ZOOM_LENS_SIZE) * k <= g.x1 - g.x0 + GAP_TEXT_ROOM) {
			plateText(c, g.text, mx, y - hb - 12 * k, ZOOM_LENS_SIZE, k, { colour: CH_MUTED, align: 'center' })
		}
	}
	if (back) return
	// the axis: a mark under the band, the label in the row of the years
	for (const t of yearsIn ? axisAt(o, s) : []) {
		const tw = (t.major ? boldLineWidth(t.text, ZOOM_AXIS_SIZE) : lineWidth(t.text, ZOOM_AXIS_SIZE)) * k
		if (taken.some((q) => t.x - tw / 2 < q.r + 8 * k && t.x + tw / 2 > q.l - 8 * k)) continue
		c.setAttr('fillStyle', CH_MUTED)
		c.fillRect(t.x - 0.5 * k, y + hb + 2 * k, k, (t.major ? 7 : 5) * k)
		plateText(c, t.text, t.x, y + R.yr, ZOOM_AXIS_SIZE, k, { bold: t.major, colour: t.major ? CH_INK : CH_MUTED, align: 'center' })
	}
	if (!ov) return
	// the strip: a stack of boxes per class, from STRIP_GAP over the band upwards
	for (const b of ov.bins) {
		let yy = y - hb - ov.gap * k
		const bw = Math.max(k, b.x1 - b.x0 - k)
		for (const col of b.boxes) {
			yy -= ov.bh * k
			c.setAttr('fillStyle', col)
			c.fillRect(b.x0 + 0.5 * k, yy, bw, ov.bh * k)
			yy -= k
		}
	}
	for (const it of ov.items) {
		const ax = Math.max(it.x + 4 * k, Math.min(it.x + it.w - 4 * k, it.tx))
		c.beginPath()
		c.moveTo(ax, it.y + it.h)
		c.lineTo(ax, it.y + it.h + 4 * k)
		c.lineTo(it.tx, ov.top - 2 * k)
		c.setAttr('strokeStyle', it.colour)
		c.setAttr('lineWidth', k)
		c.stroke()
		if (it.kind === 'sign') {
			traceCard(c, it.x, it.y, it.w, it.h, it.h / 2)
			c.setAttr('fillStyle', CH_INK)
			c.fill()
			plateText(c, it.text, it.x + it.w / 2, it.y + it.h / 2, 12, k, { bold: true, colour: '#ffffff', align: 'center', ground: false })
		} else plateText(c, it.text, it.x + 4 * k, it.y + it.h / 2, 12, k, { bold: true, colour: CH_INK })
	}
}

/**
 * (Job 528) The zoom rule on a chronology's own parts: marks, legend; (job 551) below CARD_STEP the parts of the card
 * step (marks, labels of the years, the magnifiers' names and borders) give way to the zoom part (paintZoom), the line
 * at least LINE_MIN screen px thick.
 *
 * @param {object} entry node entry
 */
export function applyChronoZoom(entry) {
	const o = entry.parts.chronoOut
	if (!o) return
	const flat = flatAt(entry.lod)
	const scale = levelScale(entry.lod)
	const step = zoomStep(scale)
	const card = step === 'card'
	o.ticks?.visible(card && !flat)
	// (job 600) the legend as a whole: its dots only together with their names
	const legend = !flat && shownAt(entry.lod, LEGEND_SIZE)
	for (const n of o.legend ?? []) n.visible(legend)
	o.step = step
	o.scale = scale
	// the texts of the card step follow applySmall there
	if (!card) for (const n of o.cardTexts ?? []) n.visible(false)
	for (const n of o.cardOnly ?? []) n.visible(card)
	for (const n of o.lines ?? []) n.strokeWidth?.(lineAt(scale, CH_LINE_W, step))
	o.zoom?.visible(!card)
	o.zoomBack?.visible(!card)
}

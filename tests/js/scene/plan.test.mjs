/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 524 (project plan, step 1: the drawing Z1), the nodes:
 * - AK4 the axis of a Z1 plan (planAxis, the frame node): months and the
 *   year, the unit line with the ISO week, the lines (1 screen px)
 * - AK5 a bar from its view: body, progress, its texts inside / beside / short
 * - AK7 a milestone's texts and its line across all rows
 * - AK8 a connector in conflict: coral, dashed, the warning sign
 * - AK9 the flag of today: centred on the line, above the tab when it would cross it
 * - AK10 the zoom rule: only surfaces when flat, texts by size; the badge on
 *   hover over a bar without text
 */
import { test, describe, afterEach, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { callsOf, setupScene } from './sceneHarness.mjs'
import { frame as frameSpec } from '../../../src/scene/nodes/frame.js'
import { shape as shapeSpec } from '../../../src/scene/nodes/shape.js'
import { CONFLICT_COLOR, connector as connSpec, lineAttrs } from '../../../src/scene/nodes/connector.js'
import { HAIR, STRONG_LINE, STRONG_OPACITY, UNIT_OPACITY, isoWeek, planAxis, todayFlag } from '../../../src/scene/nodes/planFrame.js'
import { PROGRESS_OPACITY, flatAt } from '../../../src/scene/nodes/planParts.js'
import { dateLanguage, setDateLanguage, zoomLevel } from '../../../src/model/timeFormat.js'
import { TL_UNIT_W, dayOf } from '../../../src/model/timeline.js'
import { FLAG_H, setPlanTexts } from '../../../src/model/planView.js'
import { FRAME_TITLE_BAND } from '../../../src/model/tokens.js'

class Node {
	constructor(a = {}) {
		this.attrs = { ...a }
		this.kids = []
	}

	setAttrs(a) { Object.assign(this.attrs, a) }
	getAttr(k) { return this.attrs[k] }
	visible(v) { this.attrs.visible = v }
	transformsEnabled() {}
	add(...k) { this.kids.push(...k) }
	destroy() {}
	hasChildren() { return this.kids.length > 0 }
	text(v) { if (v !== undefined) this.attrs.text = v; return this.attrs.text }
	fontSize() { return this.attrs.fontSize }
	position(p) { if (p) Object.assign(this.attrs, p) }
	rotation(r) { if (r !== undefined) this.attrs.rotation = r }
	offset(o) { if (o) this.attrs.offset = o }
	x(v) { if (v !== undefined) this.attrs.x = v; return this.attrs.x }
	y(v) { if (v !== undefined) this.attrs.y = v; return this.attrs.y }
}
const ctx = { Group: class extends Node {}, Rect: class extends Node {}, Text: class extends Node {}, Shape: class extends Node {}, Line: class extends Node {}, measureTitle: (t) => 12 * String(t).length }
const all = (n) => [n, ...n.kids.flatMap(all)]
const texts = (n) => all(n).filter((k) => typeof k.attrs.text === 'string')
const shown = (n) => texts(n).filter((t) => t.attrs.visible !== false).map((t) => t.attrs.text)

const F = '01JPN00000000000000000000F'
const L = (i) => 'l0000000' + i

/** A Z1 plan at (100, 100): head 176, 16 weeks from 2027-01-04, the axis 64, two rows of 80. */
const plan = (o = {}, tl = { start: '2027-01-04', unit: 'week', v: 2 }) => ({
	id: F, t: 'frame', x: 100, y: 100, w: 176 + 16 * TL_UNIT_W, h: 64 + 160, r: 0, z: 'a0', parent: null,
	data: { title: 'Website-Relaunch', lanes: { [L(1)]: { o: 'i0', h: 80, t: 'Konzept' }, [L(2)]: { o: 'i1', h: 80, t: 'Design' } }, tl },
	style: { fill: '#ffffff' },
	...o,
})
const ABS = { x: 100, y: 100, w: 176 + 16 * TL_UNIT_W, h: 224, r: 0 }

let lang
beforeEach(() => {
	lang = dateLanguage()
	setDateLanguage('de')
	setPlanTexts({ today: 'Heute', week: 'KW {n}' })
})
afterEach(() => {
	setDateLanguage(lang)
	setPlanTexts({ today: 'Today', week: 'W{n}' })
})

/** The segments [x0, y0, x1, y1] a line shape strokes. */
function segs(s) {
	const out = []
	let p = null
	s.attrs.sceneFunc({ beginPath() {}, moveTo: (x, y) => { p = [x, y] }, lineTo: (x, y) => out.push([...p, x, y]), strokeShape() {}, fillShape() {}, closePath() {}, arc() {} }, s)
	return out
}

describe('job 524 AK4: the axis of a Z1 plan', () => {
	test('planAxis: months with the year at the first and in January; the day and the ISO week of each week', () => {
		const tl = { start: '2027-01-04', unit: 'week', v: 2 }
		const a = planAxis(tl, 176, 176 + 16 * 80, { lang: 'de', week: 'KW {n}' })
		assert.deepEqual(a.tops.map((t) => t.text), ['Januar 2027', 'Februar', 'März', 'April'])
		assert.equal(a.tops[1].x0, 176 + 80 * 4, 'February begins on unit 4 (1 Feb is a Monday)')
		assert.equal(a.tops[2].x0, 176 + 80 * 8)
		assert.deepEqual([a.units[0].left, a.units[0].right, a.units[1].right], ['4.', 'KW 1', 'KW 2'])
		const en = planAxis(tl, 176, 176 + 16 * 80, { lang: 'en', week: 'W{n}' })
		assert.deepEqual([en.units[0].left, en.units[0].right, en.tops[0].text], ['4', 'W1', 'January 2027'])
		// a month starting inside a week: its line at its exact day
		const mid = planAxis({ start: '2026-11-30', unit: 'week' }, 176, 176 + 8 * 80, { lang: 'de' })
		assert.equal(mid.tops[1].x0, 176 + 80 * 1 / 7, '1 Dec is a Tuesday')
		assert.equal(isoWeek(dayOf('2027-01-04')), 1)
		assert.equal(isoWeek(dayOf('2026-12-28')), 53)
	})

	test('month and quarter: years on top, the month and Q1–Q4 below; a piece under 48 has no name', () => {
		const m = planAxis({ start: '2026-11-30', unit: 'month' }, 176, 176 + 6 * 80, { lang: 'de' })
		assert.deepEqual(m.tops.map((t) => t.text), ['2026', '2027'])
		assert.deepEqual(m.units.map((u) => u.left), ['Nov', 'Dez', 'Jan', 'Feb', 'Mär', 'Apr'])
		const q = planAxis({ start: '2026-11-30', unit: 'quarter' }, 176, 176 + 6 * 80, { lang: 'en' })
		assert.deepEqual(q.units.map((u) => u.left), ['Q4', 'Q1', 'Q2', 'Q3', 'Q4', 'Q1'])
		assert.deepEqual(q.tops.map((t) => t.text), ['2026', '2027', '2028'])
		const d = planAxis({ start: '2027-01-29', unit: 'day' }, 176, 176 + 6 * 80, { lang: 'de' })
		assert.equal(d.tops[0].text, 'Januar 2027')
		assert.deepEqual(d.units.map((u) => [u.left, u.center]).slice(0, 4), [['29.', true], ['30.', true], ['31.', true], ['1.', true]])
		const tight = planAxis({ start: '2027-01-04', unit: 'week' }, 176, 176 + 4 * 80 + 30, { lang: 'de' })
		assert.deepEqual(tight.tops.map((t) => t.text), ['Januar 2027', null], 'February: 30 wide, no name')
	})

	test('the frame node: labels, head column, the lines 1 screen px in their tones', () => {
		const e = frameSpec.build(ctx, plan(), ABS, 0, false)
		const t = shown(e.parts.lanes)
		for (const s of ['Januar 2027', 'Februar', '4.', 'KW 1', 'KW 16', 'Konzept', 'Design']) assert.ok(t.includes(s), s)
		const lines = all(e.parts.lanes).filter((k) => k.attrs.stroke && k.attrs.sceneFunc)
		for (const l of lines.filter((k) => k.attrs.stroke !== '#c43e45')) assert.deepEqual([l.attrs.strokeWidth, l.attrs.strokeScaleEnabled], [1, false])
		const strong = lines.find((k) => k.attrs.stroke === STRONG_LINE)
		assert.equal(strong.attrs.opacity, STRONG_OPACITY)
		const xs = segs(strong).map((s) => s[0])
		assert.deepEqual(xs.slice(0, 2), [176 + 320, 176 + 640], 'Feb 1 and Mar 1 are Mondays')
		assert.ok(Math.abs(xs[2] - (176 + 80 * (12 + 3 / 7))) < 1e-9, 'Apr 1, a Thursday, at its exact day')
		const unit = lines.find((k) => k.attrs.stroke === HAIR && k.attrs.opacity === UNIT_OPACITY)
		assert.equal(segs(unit).length, 15 - 2, 'every unit border but Feb 1 and Mar 1 (Apr 1 is no unit border)')
		assert.equal(segs(unit)[0][1], 30, 'from y 30')
		// the head: a dot in the row's strong tone, the name 15 bold
		const dots = all(e.parts.lanes).filter((k) => k.attrs.fill === '#0275a9' || k.attrs.fill === '#087c77')
		assert.equal(dots.length, 2)
		const name = texts(e.parts.lanes).find((k) => k.attrs.text === 'Konzept')
		assert.deepEqual([name.attrs.x, name.attrs.fontSize, name.attrs.fontStyle, name.attrs.wrap], [34, 15, 'bold', 'word'])
		assert.equal(name.attrs.height, 36, 'two lines')
	})
})

/** A bar's view (planView.js) */
const barView = (o = {}) => ({ plan: F, kind: 'tlBar', name: 'Wireframes', dates: '18. Jan. – 5. Feb. · 60 %', progress: 60, mode: 'inside', room: 0, light: '#8fe7e1', strong: '#087c77', from: 0, last: 0, ...o })
const barItem = { id: 'B', t: 'shape', x: 0, y: 0, w: 240, h: 48, r: 0, z: 'i1', parent: F, data: { kind: 'tlBar', text: 'Wireframes', progress: 60 }, style: { fill: '#a2d9fe', stroke: '#0275a9', strokeWidth: 1 } }
const BOX = { x: 600, y: 300, w: 240, h: 48, r: 0 }

describe('job 524 AK5: a bar', () => {
	test('body in the view\'s tones, the progress at 32 % over 60 % of the width', () => {
		const e = shapeSpec.build(ctx, barItem, { ...BOX, plan: barView() }, 0, false)
		assert.deepEqual([e.parts.body.attrs.fill, e.parts.body.attrs.stroke, e.parts.body.attrs.strokeWidth], ['#8fe7e1', '#087c77', 1.5])
		const p = e.parts.plan.progress
		assert.deepEqual([p.attrs.fill, p.attrs.opacity], ['#087c77', PROGRESS_OPACITY])
		const xs = []
		p.attrs.sceneFunc({ beginPath() {}, moveTo: (x) => xs.push(x), lineTo: (x) => xs.push(x), arcTo() {}, closePath() {}, fillShape() {} }, p)
		assert.equal(Math.max(...xs), 0.6 * 240)
		assert.deepEqual(shown(e.root).slice(-2), ['Wireframes', '18. Jan. – 5. Feb. · 60 %'])
		assert.equal(e.parts.text, null, 'not the shape\'s own text')
	})

	test('beside (label group, cut to its room, dates muted), short (12 bold inside), none', () => {
		const b = shapeSpec.build(ctx, barItem, { ...BOX, w: 80, plan: barView({ mode: 'beside', room: 150 }) }, 0, false)
		const [n, d] = texts(b.labels)
		assert.deepEqual([n.attrs.x, n.attrs.width, d.attrs.fill], [80 + 10, 150, '#5c5f63'])
		const s = shapeSpec.build(ctx, barItem, { ...BOX, w: 60, plan: barView({ mode: 'short' }) }, 0, false)
		assert.deepEqual(texts(s.root).map((t) => [t.attrs.fontSize, t.attrs.fontStyle, t.attrs.width]), [[12, 'bold', 44]])
		const z = shapeSpec.build(ctx, barItem, { ...BOX, w: 40, plan: barView({ mode: 'none' }) }, 0, false)
		assert.deepEqual(texts(z.root).concat(texts(z.labels)), [])
	})

	test('a bar outside a plan keeps the shape\'s own text', () => {
		const e = shapeSpec.build(ctx, barItem, BOX, 0, false)
		assert.equal(e.parts.plan, undefined)
		assert.ok(e.parts.text)
	})
})

describe('job 524 AK7: a milestone', () => {
	const msItem = { id: 'M', t: 'shape', x: 0, y: 0, w: 22, h: 22, r: 0, z: 'i2', parent: F, data: { kind: 'tlMilestone', text: 'Go-live', allRows: 'on' }, style: { fill: '#191b1d', stroke: '#ffffff', strokeWidth: 2 } }
	const view = (o) => ({ plan: F, kind: 'tlMilestone', name: 'Go-live', date: '23. Apr.', side: 'right', room: 70, ...o })
	test('name and date right of it, or left aligned right; the dashed line across all rows', () => {
		const e = shapeSpec.build(ctx, msItem, { x: 500, y: 300, w: 22, h: 22, r: 0, plan: view({ line: { top: 164, bottom: 324 } }) }, 0, false)
		const [n, d] = texts(e.labels)
		assert.deepEqual([n.attrs.text, n.attrs.x, n.attrs.fontSize, d.attrs.text, d.attrs.fontSize, d.attrs.fill], ['Go-live', 30, 14, '23. Apr.', 12, '#5c5f63'])
		const line = e.parts.plan.line
		assert.deepEqual([line.attrs.dash, line.attrs.strokeWidth, line.attrs.stroke], [[6, 5], 1.5, '#191b1d'])
		assert.deepEqual(segs(line), [[11, 164 - 300, 11, 324 - 300]])
		const l = shapeSpec.build(ctx, msItem, { x: 500, y: 300, w: 22, h: 22, r: 0, plan: view({ side: 'left' }) }, 0, false)
		assert.deepEqual([texts(l.labels)[0].attrs.x, texts(l.labels)[0].attrs.align], [-8 - 70, 'right'])
		assert.equal(l.parts.plan.line, null)
	})
})

describe('job 524 AK8: a connector in conflict', () => {
	const c = { id: 'C', t: 'connector', x: 0, y: 0, w: 0, h: 0, r: 0, z: 'k1', parent: null, data: { start: { item: 'A' }, end: { item: 'B' }, route: 'elbow' }, style: {} }
	const route = { geom: { kind: 'elbow', points: [0, 0, 50, 0, 50, 40, 100, 40], start: { angle: 0 }, end: { angle: 0 } }, label: null }
	test('coral and dashed with the sign; without a conflict as stored', () => {
		const plain = lineAttrs(c, route)
		assert.notEqual(plain.stroke, CONFLICT_COLOR)
		assert.equal(plain.dashEnabled, false)
		const bad = lineAttrs(c, { ...route, plan: { conflict: true, warn: { x: 76, y: 20 } } })
		assert.deepEqual([bad.stroke, bad.dashEnabled, bad.dash.length > 0], [CONFLICT_COLOR, true, true])
		const e = connSpec.build(ctx, c, { ...route, plan: { conflict: true, warn: { x: 76, y: 20 } } }, 0, false)
		assert.deepEqual([e.parts.warn.attrs.x, e.parts.warn.attrs.y, e.parts.warn.attrs.visible, e.parts.warn.attrs.fill], [76, 20, true, CONFLICT_COLOR])
		// the conflict goes: place() takes the sign away
		connSpec.place(ctx, e, c, route)
		assert.equal(e.parts.warn.attrs.visible, false)
		assert.notEqual(e.parts.line.attrs.stroke, CONFLICT_COLOR)
		// LOD 1: no sign
		const e1 = connSpec.build(ctx, c, { ...route, plan: { conflict: true, warn: { x: 76, y: 20 } } }, 1, false)
		assert.equal(e1.parts.warn.attrs.visible, false)
	})
})

describe('job 524 AK9: the flag of today', () => {
	test('centred on the line, its bottom 6 above the frame; above the tab when it would cross it; none off the axis', () => {
		const p = plan()
		const f = todayFlag(p, ABS.w, ABS.h, 120, '2027-02-01', 'Heute')
		const x = 176 + 80 * 4 + 80 / 14
		assert.ok(Math.abs(f.line - x) < 1e-9)
		assert.ok(Math.abs(f.x + f.w / 2 - x) < 1e-9)
		assert.deepEqual([f.y, f.stem], [-6 - FLAG_H, true])
		const over = todayFlag(p, ABS.w, ABS.h, 600, '2027-02-01', 'Heute')
		assert.deepEqual([over.y, over.stem], [-FRAME_TITLE_BAND - 6 - FLAG_H, false])
		assert.equal(todayFlag(p, ABS.w, ABS.h, 120, '2028-02-01', 'Heute'), null)
		// a plan of the old grid has it too
		const old = plan({}, { start: '2027-01-04', unit: 'week' })
		assert.ok(Math.abs(todayFlag(old, ABS.w, ABS.h, 120, '2027-02-01', 'Heute').line - (48 + 80 * 4 + 80 / 14)) < 1e-9)
	})
})

describe('job 524 AK10: the zoom rule', () => {
	test('flat below 5/22: rows tinted, bars without border, progress and text; texts by size', () => {
		assert.equal(flatAt(0), false)
		assert.equal(flatAt(zoomLevel(0.1)), true)
		assert.equal(flatAt(zoomLevel(0.25)), false)
		const e10 = frameSpec.build(ctx, plan(), ABS, zoomLevel(0.1), false)
		assert.ok(e10.parts.tints.length === 2 && e10.parts.tints.every((r) => r.attrs.visible === true))
		assert.deepEqual(shown(e10.parts.lanes), [])
		const e25 = frameSpec.build(ctx, plan(), ABS, zoomLevel(0.25), false)
		assert.ok(e25.parts.tints.every((r) => r.attrs.visible === false))
		assert.deepEqual(shown(e25.parts.lanes), [], 'no text under 7 px')
		assert.equal(frameSpec.levelOf(plan(), 0, 0.64), 0)
		assert.equal(frameSpec.levelOf(plan(), 0, 0.6), zoomLevel(0.6), 'the ISO week (11) at 6.6 px')
		const b10 = shapeSpec.build(ctx, barItem, { ...BOX, plan: barView() }, zoomLevel(0.1), false)
		assert.equal(b10.parts.body.attrs.strokeEnabled, false)
		assert.equal(b10.parts.plan.progress.attrs.visible, false)
		assert.deepEqual(shown(b10.root), [])
		const b55 = shapeSpec.build(ctx, barItem, { ...BOX, plan: barView() }, zoomLevel(0.55), false)
		assert.deepEqual(shown(b55.root), ['Wireframes'], 'the name (14) at 7.7 px, the dates (12) at 6.6 px not')
		shapeSpec.setLod(ctx, b55, barItem, BOX, 0)
		assert.equal(shown(b55.root).length, 2)
		shapeSpec.setTextHidden(b55, true)
		assert.deepEqual(shown(b55.root), [], 'the open editor hides them')
	})
})

describe('job 524 AK10: the badge on hover over a bar without text', () => {
	let h = null
	afterEach(() => {
		h?.restore()
		h = null
	})
	test('"name · dates" over a bar too short for text; none over a bar with its text inside', () => {
		const p = plan({ x: 0, y: 0 })
		const tiny = { id: '01JPN0000000000000000000T1', t: 'shape', x: 176 + 80 * 2, y: 64 + 16, w: 40, h: 48, r: 0, z: 'i1', parent: F, data: { kind: 'tlBar', text: 'Kickoff' }, style: {} }
		const next = { id: '01JPN0000000000000000000T2', t: 'shape', x: 176 + 80 * 2 + 44, y: 64 + 16, w: 400, h: 48, r: 0, z: 'i2', parent: F, data: { kind: 'tlBar', text: 'Build' }, style: {} }
		h = setupScene([p, tiny, next])
		h.frame()
		h.pointer('pointermove', 176 + 160 + 20, 64 + 40)
		h.frame()
		const last = callsOf('setTimeBadge').at(-1)?.[0]
		assert.ok(last, 'a badge')
		assert.match(last.text, /^Kickoff · /)
		assert.equal(last.x, 176 + 160 + 20)
		h.pointer('pointermove', 176 + 160 + 44 + 200, 64 + 40)
		h.frame()
		assert.equal(callsOf('setTimeBadge').at(-1)[0], null, 'the bar shows its text')
	})
})

describe('job 542 AK5: the flag of a milestone across all rows', () => {
	const msItem = { id: 'M', t: 'shape', x: 0, y: 0, w: 22, h: 22, r: 0, z: 'i2', parent: F, data: { kind: 'tlMilestone', text: 'Go-live', allRows: 'on' }, style: { fill: '#191b1d', stroke: '#ffffff', strokeWidth: 2 } }
	const view = { plan: F, kind: 'tlMilestone', name: 'Go-live', date: '25. März', side: 'right', room: 0, line: { top: 126, bottom: 400 }, flag: { x: 450, y: 105, w: 120, h: 20, text: 'Go-live · 25. März' } }
	test('a dark flag 20 high, radius 10, white bold 12 in the label group; no text beside the diamond; the line below it', () => {
		const e = shapeSpec.build(ctx, msItem, { x: 500, y: 300, w: 22, h: 22, r: 0, plan: view }, 0, false)
		const rect = all(e.labels).find((k) => k instanceof ctx.Rect)
		assert.deepEqual([rect.attrs.x, rect.attrs.y, rect.attrs.width, rect.attrs.height, rect.attrs.cornerRadius, rect.attrs.fill], [450 - 500, 105 - 300, 120, 20, 10, '#191b1d'])
		const ts = texts(e.labels)
		assert.deepEqual(ts.map((t) => [t.attrs.text, t.attrs.fontSize, t.attrs.fontStyle, t.attrs.fill, t.attrs.x, t.attrs.width]), [['Go-live · 25. März', 12, 'bold', '#ffffff', 450 - 500 + 10, 100]])
		assert.deepEqual(texts(e.root), [], 'nothing beside the diamond')
		assert.deepEqual(segs(e.parts.plan.line), [[11, 126 - 300, 11, 400 - 300]])
		assert.ok(e.parts.plan.flag.every((n) => n.attrs.visible !== false))
	})

	test('only surfaces when flat: no flag, no line', () => {
		const e = shapeSpec.build(ctx, msItem, { x: 500, y: 300, w: 22, h: 22, r: 0, plan: view }, 1, false)
		assert.ok(e.parts.plan.flag.length === 2 && e.parts.plan.flag.every((n) => n.attrs.visible === false))
		assert.equal(e.parts.plan.line.attrs.visible, false)
	})
})

describe('job 589 AK6: a bar\'s text inside ends before a diamond on it', () => {
	const at = (e) => texts(e.root).map((t) => [t.attrs.text, t.attrs.x, t.attrs.width])
	test('inside: the name and the dates take view.inner, without it the padding as before', () => {
		const cut = shapeSpec.build(ctx, barItem, { ...BOX, plan: barView({ inner: { x: 12, w: 150 } }) }, 0, false)
		assert.deepEqual(at(cut), [['Wireframes', 12, 150], ['18. Jan. – 5. Feb. · 60 %', 12, 150]])
		const behind = shapeSpec.build(ctx, barItem, { ...BOX, plan: barView({ inner: { x: 30, w: 198 } }) }, 0, false)
		assert.deepEqual(at(behind), [['Wireframes', 30, 198], ['18. Jan. – 5. Feb. · 60 %', 30, 198]])
		const plain = shapeSpec.build(ctx, barItem, { ...BOX, plan: barView() }, 0, false)
		assert.deepEqual(at(plain), [['Wireframes', 12, 240 - 24], ['18. Jan. – 5. Feb. · 60 %', 12, 240 - 24]])
	})
	test('short: the name takes view.inner, without it 8 each side as before', () => {
		const box = { ...BOX, w: 80 }
		const cut = shapeSpec.build(ctx, barItem, { ...box, plan: barView({ mode: 'short', inner: { x: 8, w: 28 } }) }, 0, false)
		assert.deepEqual(at(cut), [['Wireframes', 8, 28]])
		assert.equal(texts(cut.root)[0].attrs.ellipsis, true, 'cut with "…"')
		const plain = shapeSpec.build(ctx, barItem, { ...box, plan: barView({ mode: 'short' }) }, 0, false)
		assert.deepEqual(at(plain), [['Wireframes', 8, 80 - 16]])
	})
})

describe('job 586 AK5: the line of a milestone without room beside its diamond', () => {
	const msItem = { id: 'M', t: 'shape', x: 0, y: 0, w: 22, h: 22, r: 0, z: 'i2', parent: F, data: { kind: 'tlMilestone', text: 'Abnahme' }, style: { fill: '#191b1d', stroke: '#ffffff', strokeWidth: 2 } }
	const view = { plan: F, kind: 'tlMilestone', name: 'Abnahme', date: '12. Feb.', side: 'right', room: 0, under: { x: 450, y: 325, w: 118, h: 15, text: 'Abnahme · 12. Feb.' } }
	const abs = { x: 500, y: 289, w: 22, h: 22, r: 0, plan: view }
	test('one bold line of 12 in the label group where the view puts it, nothing beside the diamond', () => {
		const e = shapeSpec.build(ctx, msItem, abs, 0, false)
		const ts = texts(e.labels)
		assert.deepEqual(ts.map((t) => [t.attrs.text, t.attrs.fontSize, t.attrs.fontStyle, t.attrs.x, t.attrs.y, t.attrs.width, t.attrs.height]), [['Abnahme · 12. Feb.', 12, 'bold', 450 - 500, 325 - 289, 118, 15]])
		assert.deepEqual(texts(e.root), [])
		assert.ok(ts[0].attrs.visible !== false)
		assert.deepEqual(e.parts.plan.texts, ts, 'under the zoom rule')
	})

	test('hidden when flat and while its text is edited', () => {
		const flat = shapeSpec.build(ctx, msItem, abs, 1, false)
		assert.ok(texts(flat.labels).length === 1 && texts(flat.labels).every((t) => t.attrs.visible === false))
		const edited = shapeSpec.build(ctx, msItem, abs, 0, true)
		assert.ok(texts(edited.labels).every((t) => t.attrs.visible === false))
	})
})

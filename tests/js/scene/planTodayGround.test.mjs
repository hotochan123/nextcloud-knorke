/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Job 607: a label of a project plan's axis the line of today would run
 * through lies on a ground in the axis' colour above the line.
 * - AK1 the month of the screenshot S10b on white, after the line
 * - AK2 only the labels the line hits; none when today is off the axis
 * - AK3 the unit line: the day left, the week right, a centred day, a month,
 *   a quarter; none in the gap between day and week (todayPlate)
 * - AK4 a recoloured plan: the ground in the frame's shown fill
 * - AK5 the old grid: the ground in the head tone, after the line
 * - AK6 the zoom rule hides the ground with its text
 */
import { afterEach, beforeEach, describe, mock, test } from 'node:test'
import assert from 'node:assert/strict'

import { frame as frameSpec } from '../../../src/scene/nodes/frame.js'
import { PLATE_PAD } from '../../../src/scene/nodes/chronoParts.js'
import { todayPlate } from '../../../src/scene/nodes/planFrame.js'
import { boldLineWidth, lineWidth } from '../../../src/model/text.js'
import { dateLanguage, setDateLanguage, zoomLevel } from '../../../src/model/timeFormat.js'
import { TL_UNIT_W } from '../../../src/model/timeline.js'
import { setPlanTexts } from '../../../src/model/planView.js'
import { TL_TODAY, laneTones } from '../../../src/model/tokens.js'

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
}
class Rect extends Node {}
class Text extends Node {}
const ctx = { Group: class extends Node {}, Rect, Text, Shape: class extends Node {}, Line: class extends Node {}, measureTitle: (t) => 12 * String(t).length }

const HW = 176
const W = HW + 8 * TL_UNIT_W
const ABS = { x: 100, y: 100, w: W, h: 224, r: 0 }
/** A Z1 plan: head 176, 8 units from 2026-12-07 (a Monday), two rows. */
const plan = (tl = {}, o = {}) => ({
	id: '01JPN00000000000000000000F', t: 'frame', x: 100, y: 100, w: W, h: 224, r: 0, z: 'a0', parent: null,
	data: { title: 'Plan', lanes: { l00000001: { o: 'i0', h: 80, t: 'A' }, l00000002: { o: 'i1', h: 80, t: 'B' } }, tl: { start: '2026-12-07', unit: 'week', v: 2, ...tl } },
	style: { fill: '#ffffff' },
	...o,
})
/** The grounds of the built frame: {node, rect, text (the label after it), at (its place in the lanes), line (the line of today's place)}. */
function grounds(e) {
	const kids = e.parts.lanes.kids
	const line = kids.findIndex((k) => k.attrs.stroke === TL_TODAY)
	return kids.map((k, at) => ({ k, at })).filter(({ k }) => k instanceof Rect && k.attrs.cornerRadius === 2 && k.attrs.fontSize !== undefined)
		.map(({ k, at }) => ({ node: k, rect: k.attrs, label: kids[at + 1], text: kids[at + 1].attrs, at, line }))
}
const build = (item, lod = 0) => frameSpec.build(ctx, item, ABS, lod, false)
const at = (iso) => mock.timers.enable({ apis: ['Date'], now: new Date(iso + 'T12:00:00') })

let lang
beforeEach(() => {
	lang = dateLanguage()
	setDateLanguage('en')
	setPlanTexts({ today: 'Today', week: 'W{n}' })
})
afterEach(() => {
	mock.timers.reset()
	setDateLanguage(lang)
})

describe('job 607: axis labels above the line of today', () => {
	test('AK1: the month the line runs through lies on white, drawn after the line (S10b)', () => {
		at('2026-12-09')
		// the line stands at the middle of the day
		const today = HW + TL_UNIT_W * 2.5 / 7
		const g = grounds(build(plan()))
		assert.equal(g.length, 1)
		assert.ok(g[0].label instanceof Text)
		assert.equal(g[0].text.text, 'December 2026')
		assert.equal(g[0].rect.fill, '#ffffff')
		assert.ok(g[0].rect.x <= today - 1 && g[0].rect.x + g[0].rect.width >= today + 1, 'covers the line')
		assert.ok(g[0].line >= 0 && g[0].at > g[0].line, 'after the line')
		// around the text: the pad left of its x, the bold width right; over the middle of its row
		assert.equal(g[0].rect.x, HW + 10 - PLATE_PAD)
		assert.equal(g[0].rect.width, boldLineWidth('December 2026', 14) + 2 + 2 * PLATE_PAD)
		assert.ok(Math.abs(g[0].rect.y + g[0].rect.height / 2 - 16) < 1, 'centred on the top line of the axis')
		assert.equal(g[0].rect.height, 14 * 1.24 + PLATE_PAD)
	})

	test('AK2: no ground where the line misses every label, none when today is off the axis', () => {
		// Thursday of the third week: right of the month's name, between "21" and "W52"
		at('2026-12-24')
		const e = build(plan())
		assert.equal(grounds(e).length, 0)
		assert.ok(e.parts.lanes.kids.some((k) => k.attrs.stroke === TL_TODAY), 'the line is there')
		assert.ok(e.parts.small.length >= 8 * 2 && e.parts.small.every((n) => n instanceof Text), 'the labels only')
		// Wednesday of the first week: only the month, every other label plain
		mock.timers.reset()
		at('2026-12-09')
		const hit = build(plan())
		assert.equal(hit.parts.small.filter((n) => !(n instanceof Text)).length, 1)
		assert.equal(hit.parts.small.length, e.parts.small.length + 1)
		mock.timers.reset()
		at('2028-06-01')
		assert.equal(grounds(build(plan())).length, 0)
		assert.equal(build(plan()).parts.lanes.kids.some((k) => k.attrs.stroke === TL_TODAY), false)
	})

	test('AK3: the unit line by its alignment (todayPlate)', () => {
		const left = { x: HW + 8, y: 36, width: 64, height: 20, text: '7', fontSize: 13 }
		const right = { ...left, text: 'W50', fontSize: 11, align: 'right' }
		const lw = lineWidth('7', 13) + 2
		const rw = lineWidth('W50', 11) + 2
		// the day at the left
		assert.deepEqual(todayPlate(HW + 10, left, HW, W), { x: HW + 8 - PLATE_PAD, y: 46 - 13 * 0.62 - PLATE_PAD / 2, width: lw + 2 * PLATE_PAD, height: 13 * 1.24 + PLATE_PAD })
		assert.equal(todayPlate(HW + 10, right, HW, W), null)
		// the week at the right
		const p = todayPlate(HW + 70, right, HW, W)
		assert.deepEqual([p.x, p.width], [HW + 72 - rw - PLATE_PAD, rw + 2 * PLATE_PAD])
		assert.equal(todayPlate(HW + 70, left, HW, W), null)
		// the gap between them: neither
		const gap = HW + 8 + lw + PLATE_PAD + 1
		assert.ok(gap + 1 < HW + 72 - rw - PLATE_PAD, 'there is a gap')
		assert.equal(todayPlate(gap, left, HW, W), null)
		assert.equal(todayPlate(gap, right, HW, W), null)
		// the edges: the line is 2 wide
		assert.notEqual(todayPlate(HW + 8 + lw + PLATE_PAD + 0.5, left, HW, W), null)
		assert.equal(todayPlate(HW + 8 - PLATE_PAD - 1, { ...left, x: HW + 88 }, HW, W), null)
		// a centred day
		const day = { x: HW + 80, y: 36, width: 80, height: 20, text: '12', fontSize: 12, align: 'center' }
		const dw = lineWidth('12', 12) + 2
		assert.deepEqual([todayPlate(HW + 120, day, HW, W).x, todayPlate(HW + 120, day, HW, W).width], [HW + 120 - dw / 2 - PLATE_PAD, dw + 2 * PLATE_PAD])
		assert.equal(todayPlate(HW + 84, day, HW, W), null)
		// a month, a quarter
		assert.notEqual(todayPlate(HW + 12, { ...left, text: 'Dec' }, HW, W), null)
		assert.notEqual(todayPlate(HW + 12, { ...left, text: 'Q4' }, HW, W), null)
		// no line
		assert.equal(todayPlate(null, left, HW, W), null)
		// a cut label is no wider than its room, and the ground stays in the axis
		const cut = todayPlate(W - 20, { x: W - 38, y: 6, width: 34, height: 20, text: 'September 2027', fontSize: 14, fontStyle: 'bold' }, HW, W)
		assert.deepEqual([cut.x, cut.x + cut.width], [W - 38 - PLATE_PAD, W - 4 + PLATE_PAD])
		assert.equal(todayPlate(HW + 1, { ...left, x: HW }, HW, W).x, HW, 'not into the head column')
		const edge = todayPlate(W - 1, { ...left, x: W - 10, width: 10, text: 'Dec' }, HW, W)
		assert.equal(edge.x + edge.width, W, 'not past the frame')
		// a padded label (the old grid)
		assert.equal(todayPlate(60, { x: 48, y: 0, width: 80, height: 32, text: 'Dec 2026', fontSize: 12, fontStyle: 'bold', padding: 6 }, 48, 400).x, 54 - PLATE_PAD)
	})

	test('AK3: in the built frame the day, the month and the quarter of the unit line', () => {
		// Monday: the line half a day into the week, on the edge of the day's ground; the month starts further right
		at('2026-12-07')
		assert.deepEqual(grounds(build(plan())).map((g) => g.text.text), ['7'])
		// a day axis: the line stands in the middle of the day, on its centred number
		mock.timers.reset()
		at('2026-12-08')
		assert.ok(grounds(build(plan({ unit: 'day' }))).some((g) => g.text.text === '8' && g.text.align === 'center'))
		mock.timers.reset()
		at('2027-01-06')
		const m2 = grounds(build(plan({ unit: 'month', start: '2026-12-01' })))
		assert.deepEqual(m2.map((g) => g.text.text).sort(), ['2027', 'Jan'], 'both lines of the axis')
		mock.timers.reset()
		at('2027-01-12')
		const q = grounds(build(plan({ unit: 'quarter', start: '2026-10-01' })))
		assert.ok(q.some((g) => g.text.text === 'Q1'))
	})

	test('AK4: a recoloured plan: the ground in the frame\'s shown fill', () => {
		at('2026-12-09')
		const g = grounds(build(plan({}, { style: { fill: '#A2D9FE' } })))
		assert.equal(g.length, 1)
		assert.equal(g[0].rect.fill, '#a2d9fe')
		assert.equal(grounds(build(plan({}, { style: {} })))[0].rect.fill, '#ffffff', 'no fill: white')
	})

	test('AK5: the old grid: the ground in the head tone, after the line', () => {
		at('2026-12-08')
		const old = plan({ v: undefined })
		delete old.data.tl.v
		const g = grounds(build(old))
		assert.ok(g.length >= 1)
		for (const x of g) {
			assert.equal(x.rect.fill, laneTones('#ffffff').head)
			assert.ok(x.line >= 0 && x.at > x.line, 'after the line')
		}
		// off the axis: every label a plain text
		mock.timers.reset()
		at('2028-06-01')
		assert.equal(grounds(build(old)).length, 0)
	})

	test('AK6: the zoom rule hides the ground with its text', () => {
		at('2026-12-09')
		const item = plan()
		const e = build(item, zoomLevel(0.3))
		const g = grounds(e)
		assert.equal(g.length, 1)
		assert.equal(g[0].rect.fontSize, 14)
		assert.deepEqual([g[0].rect.visible, g[0].text.visible], [false, false], '14 × 0.3 is not readable')
		frameSpec.setLod(ctx, e, item, ABS, 0)
		assert.deepEqual([g[0].rect.visible, g[0].text.visible], [true, true])
	})
})

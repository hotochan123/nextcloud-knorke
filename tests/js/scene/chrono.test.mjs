/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 509 (chronology), AK4 (scene):
 * - stats().chronos (lineY, today on and off the line, logarithmic)
 * - the node: the line with its ticks and labels, the line of today
 * - one dragged event moves along the line only, live on the rounded date;
 *   two events and a note drag freely
 * - a period's handle moves one end onto a date (TransformController)
 * - the handles: a chronology only at the end that grows, an event none
 * - a right click inside a chronology opens its menu
 */
import { test, describe, afterEach, mock } from 'node:test'
import { LONG_PRESS_MS } from '../../../src/scene/GestureController.js'
import assert from 'node:assert/strict'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { localToday } from '../../../src/model/chrono.js'
import { TransformController } from '../../../src/scene/TransformController.js'
import { frame as frameSpec } from '../../../src/scene/nodes/frame.js'
import { CH_LINE, CH_TODAY } from '../../../src/model/tokens.js'
// job 528: the future area light grey at 70 %
const CH_FUTURE_OPACITY = 0.7
import { dispatch } from './fakeDom.mjs'
import { setupScene } from './sceneHarness.mjs'

const F = '01JA00000000000000000000F1'
const A = '01JA00000000000000000000E1'
const B = '01JA00000000000000000000E2'
const P = '01JA00000000000000000000P1'
const N = '01JA00000000000000000000N1'
const YEAR = new Date().getFullYear()

/** A chronology at (100, 100): 12 years of 80 from 2016, 360 high (the line at world y 280). */
function chrono(o = {}, ch = { start: '2016', unit: 'year', scale: 'even' }) {
	return { id: F, t: 'frame', x: 100, y: 100, w: 960, h: 360, r: 0, z: 'a0', parent: null, data: { title: 'History', ch }, style: { fill: '#ffffff' }, ...o }
}

/** An event of 2018 (x 2 · 80) above the line. */
function event(id, x = 160 - 80, at = '2018', o = {}) {
	return { id, t: 'shape', x, y: 60, w: 160, h: 120, r: 0, z: 'i' + id.at(-1), parent: F, data: { kind: 'chEvent', at, side: 'above', text: 'x' }, style: {}, ...o }
}

let h = null
afterEach(() => {
	h?.restore()
	h = null
})

function setup(items) {
	h = setupScene(items)
	h.frame()
	return h
}

const absX = (id) => h.model.abs(id).x

describe('job 509 AK4: stats().chronos and the node', () => {
	test('stats().chronos: lineY, the counts, today on and off the line', () => {
		setup([chrono(), event(A), { ...event(B), data: { kind: 'chPeriod', from: '2017', to: '2019' }, h: 20 }])
		const s = h.scene.stats().chronos
		assert.equal(s.length, 1)
		assert.deepEqual({ ...s[0], today: undefined, anchors: undefined }, { id: F, unit: 'year', scale: 'even', start: '2016', ref: null, lineY: 280, today: undefined, events: 1, periods: 1, fw: 0, refX: 960, lineEnd: 960, anchors: undefined, lenses: [] })
		// (job 545) the anchor of each event (world): here on the band of the period, 14 over the line's middle
		assert.deepEqual(s[0].anchors.map((a) => [a.id, a.y]), [[A, 280 - 14]])
		assert.ok(Math.abs(s[0].today - (YEAR - 2016) * 80) < 80, 'today in its year')
		h.restore()
		setup([chrono({}, { start: '1900', unit: 'year', scale: 'even' })])
		assert.equal(h.scene.stats().chronos[0].today, null, 'off the line')
		h.restore()
		setup([chrono({}, { start: '2016', unit: 'year', scale: 'log' })])
		assert.equal(h.scene.stats().chronos[0].today, 960, 'logarithmic: today at the right end')
		h.restore()
		// (job 564) the line off the middle (data.chLine, laid for this height); laid for another one: the middle
		setup([chrono({ h: 300, data: { title: 'History', ch: { start: '2016', unit: 'year', scale: 'even' }, chLine: { y: 200, h: 300 } } })])
		assert.equal(h.scene.stats().chronos[0].lineY, 100 + 200)
		h.restore()
		setup([chrono({ h: 360, data: { title: 'History', ch: { start: '2016', unit: 'year', scale: 'even' }, chLine: { y: 200, h: 300 } } })])
		assert.equal(h.scene.stats().chronos[0].lineY, 280)
	})

	test('node: the line with a tick per unit, labels below, the line of today', () => {
		class Node {
			constructor(a = {}) {
				this.attrs = { ...a }
				this.kids = []
			}

			setAttrs(a) { Object.assign(this.attrs, a) }
			visible(v) { this.attrs.visible = v }
			transformsEnabled() {}
			add(...k) { this.kids.push(...k) }
			destroy() {}
		}
		const ctx = { Group: class extends Node {}, Rect: class extends Node {}, Text: class extends Node {}, Shape: class extends Node {} }
		const e = frameSpec.build(ctx, chrono({}, { start: String(YEAR - 5), unit: 'year', scale: 'even' }), { x: 100, y: 100, w: 960, h: 360, r: 0 }, 0, false)
		const kids = e.parts.chrono.kids
		// job 523: the line and its ticks (axis lines: 1 screen px) are two shapes; (job 528) the line 6 thick (world),
		// the marks 5 long from 16 under it in the muted ink
		const line = kids.find((k) => k.attrs.stroke === CH_LINE && k.attrs.sceneFunc)
		const tickShape = kids.find((k) => k.attrs.stroke === '#5c5f63' && k.attrs.sceneFunc)
		const xs = []
		line.attrs.sceneFunc({ beginPath() {}, moveTo: (x, y) => xs.push([x, y]), lineTo: (x, y) => xs.push([x, y]), strokeShape() {} })
		assert.deepEqual(xs, [[0, 180], [960, 180]], 'the line at half the height, no margin before version 2')
		assert.deepEqual([line.attrs.strokeWidth, line.attrs.strokeScaleEnabled], [6, undefined])
		const ts = []
		tickShape.attrs.sceneFunc({ beginPath() {}, moveTo: (x, y) => ts.push([x, y]), lineTo: (x, y) => ts.push([x, y]), strokeShape() {} })
		assert.equal(ts.length, 26, '13 marks (0 to 12 units)')
		assert.deepEqual(ts.slice(0, 2), [[0, 196], [0, 201]])
		assert.deepEqual([tickShape.attrs.strokeWidth, tickShape.attrs.strokeScaleEnabled], [1, false])
		assert.ok(kids.find((k) => k.attrs.stroke === CH_TODAY), 'the line of today')
		// (job 545) the labels of the years in the frame's label group, each on its white ground
		const labels = e.labels.kids.flatMap((g) => g.kids).filter((k) => typeof k.attrs.text === 'string')
		assert.ok(e.labels.kids.filter((g) => g.className === 'Group').every((g) => g.kids[0].attrs.fill === '#ffffff'), 'the white ground first')
		assert.deepEqual(labels.slice(0, 3).map((l) => l.attrs.text), [String(YEAR - 5), String(YEAR - 4), String(YEAR - 3)])
		// round 1: every label inside the line, none over the next one
		const inLine = labels.every((l) => l.attrs.x >= 0 && l.attrs.x + l.attrs.width <= 960)
		assert.ok(inLine, 'labels inside 0–960')
		const sorted = [...labels].sort((p, q) => p.attrs.x - q.attrs.x)
		for (let i = 1; i < sorted.length; i++) assert.ok(sorted[i].attrs.x >= sorted[i - 1].attrs.x + sorted[i - 1].attrs.width - 1e-9, sorted[i].attrs.text)
		// round 2: a day, week and month line as well
		for (const unit of ['day', 'week', 'month']) {
			const d = frameSpec.build(ctx, chrono({}, { start: '2016-01-01', unit, scale: 'even' }), { x: 100, y: 100, w: 960, h: 360, r: 0 }, 0, false)
			const ls = d.labels.kids.flatMap((g) => g.kids).filter((k) => typeof k.attrs.text === 'string').sort((p, q) => p.attrs.x - q.attrs.x)
			for (let i = 1; i < ls.length; i++) assert.ok(ls[i].attrs.x >= ls[i - 1].attrs.x + ls[i - 1].attrs.width - 1e-9, unit + ' ' + ls[i].attrs.text)
			assert.ok(ls.every((l) => l.attrs.x + l.attrs.width <= 960 && l.attrs.text.length * 7 + 4 <= l.attrs.width + 1e-9), unit + ': every label whole')
		}
		const log = frameSpec.build(ctx, chrono({}, { start: '2016', unit: 'year', scale: 'log', ref: '2026' }), { x: 100, y: 100, w: 1280, h: 360, r: 0 }, 0, false)
		const kidsOf = (e) => [...e.parts.chrono.kids, ...e.labels.kids.flatMap((g) => g.kids)]
		const lk = kidsOf(log).filter((k) => typeof k.attrs.text === 'string')
		const texts = lk.map((k) => k.attrs.text)
		// job 528: the powers of ten as numbers
		assert.deepEqual(texts.slice(0, 3), ['1', '10', '100'])
		assert.equal(texts.at(-1), '2026', 'the reference at the right end')
		const refLeft = 1280 - '2026'.length * 7 - 8
		for (const k of lk.slice(0, -1)) assert.ok(k.attrs.x + k.attrs.width <= refLeft, k.attrs.text)
		assert.equal(log.parts.chrono.kids.filter((k) => k.attrs.opacity === CH_FUTURE_OPACITY).length, 0, 'job 513: no future area without fw')
		// job 513: a future area of 400: tinted from the reference to the end, "Future" at its top, the reference left of it
		const fut = frameSpec.build(ctx, chrono({}, { start: '2016', unit: 'year', scale: 'log', ref: '2026', fw: 400 }), { x: 100, y: 100, w: 1680, h: 360, r: 0 }, 0, false)
		const fk = kidsOf(fut)
		const tint = fk.find((k) => k.attrs.opacity === CH_FUTURE_OPACITY)
		assert.deepEqual([tint.attrs.x, tint.attrs.width, tint.attrs.height, tint.attrs.fill], [1280, 400, 360, '#e0e0dd'])
		const ft = fk.filter((k) => typeof k.attrs.text === 'string')
		const name = ft.find((k) => k.attrs.text === 'Future')
		assert.ok(name && name.attrs.x >= 1280 && name.attrs.y < 180, 'the name at the top of the area')
		const ref = ft.find((k) => k.attrs.text === '2026')
		assert.equal(ref.attrs.x + ref.attrs.width, 1280 - 4, 'the reference ends at the area')
		const ahead = ft.filter((k) => /^in /.test(k.attrs.text)).sort((p, q) => p.attrs.x - q.attrs.x)
		assert.deepEqual(ahead.map((k) => k.attrs.text), ['in 1 year', 'in 10 years', 'in 100 years'])
		for (let i = 1; i < ahead.length; i++) assert.ok(ahead[i].attrs.x >= ahead[i - 1].attrs.x + ahead[i - 1].attrs.width, 'no label over the next one')
		assert.ok(ahead.every((k) => k.attrs.x >= 1280 && k.attrs.x + k.attrs.width <= 1680))
		for (const k of ft.filter((x) => x.attrs.y > 180 && x !== ref && !/^in /.test(x.attrs.text))) assert.ok(k.attrs.x + k.attrs.width <= 1280 - 28 - 8 + 1e-9, k.attrs.text)
	})
})

describe('job 509 AK4: dragging along the line', () => {
	test('one event: along the line only, live on the rounded year; the intent keeps y', () => {
		setup([chrono(), event(A)])
		// the card of A: world x 180–340, y 160–232
		assert.equal(absX(A), 180)
		h.pointer('pointerdown', 260, 200)
		h.pointer('pointermove', 260 + 115, 200 + 40)
		h.frame()
		assert.equal(absX(A), 100 + 3 * 80 - 80, 'live on 2019 (2018 + 1.44 rounded)')
		assert.equal(h.model.abs(A).y, 160, 'y stays')
		h.pointer('pointerup', 260 + 115, 200 + 40)
		const m = h.intents('move')
		assert.equal(m.length, 1)
		assert.equal(m[0].dx, 80)
		assert.equal(m[0].dy, 0)
	})

	test('two events and a note drag freely', () => {
		setup([chrono(), event(A), event(B, 400, '2023'), { id: N, t: 'sticky', x: 700, y: 250, w: 60, h: 60, r: 0, z: 'i9', parent: F, data: { text: 'n' }, style: {} }])
		h.scene.setSelection([A, B])
		h.frame()
		h.pointer('pointerdown', 260, 200)
		h.pointer('pointermove', 260 + 113, 200 + 9)
		h.frame()
		assert.equal(absX(A), 180 + 113, 'two events')
		h.pointer('pointerup', 260 + 113, 200 + 9)
		h.scene.setSelection([])
		h.frame()
		h.pointer('pointerdown', 830, 380)
		h.pointer('pointermove', 830 + 113, 380)
		h.frame()
		assert.equal(absX(N), 800 + 113, 'a note')
		h.pointer('pointerup', 830 + 113, 380)
	})

	test('a period\'s handle moves only that end onto a year; its height stays', () => {
		const m = new SceneModel()
		m.load([chrono(), { id: P, t: 'shape', x: 80, y: 170, w: 160, h: 20, r: 0, z: 'i1', parent: F, data: { kind: 'chPeriod', from: '2017', to: '2019' }, style: {} }])
		const xf = new TransformController(m)
		assert.ok(xf.begin([P], 'br', { x: 340, y: 290 }))
		let r = xf.step({ x: 340 + 100, y: 330 })
		assert.deepEqual([r.boxes.get(P).x, r.boxes.get(P).w, r.boxes.get(P).h], [180, 240, 20], 'to 2020 (+1.25 rounded)')
		r = xf.step({ x: 340 - 400, y: 290 })
		assert.deepEqual([r.boxes.get(P).x, r.boxes.get(P).w], [180, 10], 'never before from')
		xf.end()
	})
})

describe('job 509 AK4: handles and the menu', () => {
	test('a chronology has no corner handles (job 530: its ends are pills); its event none, its period no rotation', () => {
		setup([chrono(), event(A), { id: P, t: 'shape', x: 80, y: 170, w: 160, h: 20, r: 0, z: 'i1', parent: F, data: { kind: 'chPeriod', from: '2017', to: '2019' }, style: {} }])
		h.scene.setSelection([F])
		h.frame()
		assert.deepEqual(h.scene.handles().map((x) => x.name).filter((n) => n.length === 2).sort(), [])
		h.scene.setSelection([A])
		h.frame()
		assert.deepEqual(h.scene.handles().map((x) => x.name).filter((n) => ['tl', 'tr', 'br', 'bl', 'rot'].includes(n)), [])
		h.scene.setSelection([P])
		h.frame()
		assert.ok(!h.scene.handles().some((x) => x.name === 'rot'))
		h.restore()
		setup([chrono({}, { start: '2016', unit: 'year', scale: 'log' })])
		h.scene.setSelection([F])
		h.frame()
		assert.deepEqual(h.scene.handles().map((x) => x.name).filter((n) => n.length === 2).sort(), [])
	})

	test('a right click inside a chronology opens its menu', () => {
		setup([chrono()])
		h.pointer('pointerdown', 600, 400, { button: 2 })
		dispatch(h.container, 'contextmenu', { clientX: 600, clientY: 400, button: 2, pointerId: 1, pointerType: 'mouse' })
		h.pointer('pointerup', 600, 400, { button: 2 })
		assert.equal(h.intents('contextMenu').at(-1).id, F)
		assert.deepEqual(h.scene.getSelection(), [F])
	})

	test('round 2: a finger held inside a chronology opens its menu (it becomes the selection); outside none', () => {
		mock.timers.enable({ apis: ['setTimeout'] })
		try {
			setup([chrono(), event(A)])
			const touch = (type, x, y, id = 7) => h.pointer(type, x, y, { pointerType: 'touch', pointerId: id })
			touch('pointerdown', 800, 400)
			mock.timers.tick(LONG_PRESS_MS)
			touch('pointerup', 800, 400)
			assert.deepEqual(h.intents('contextMenu').at(-1), { type: 'contextMenu', id: F, at: [800, 400] })
			assert.deepEqual(h.scene.getSelection(), [F])
			const n = h.intents('contextMenu').length
			touch('pointerdown', 1500, 400, 9)
			mock.timers.tick(LONG_PRESS_MS)
			touch('pointerup', 1500, 400, 9)
			assert.equal(h.intents('contextMenu').length, n, 'outside: no menu')
		} finally {
			mock.timers.reset()
		}
	})

	test('localToday is the local calendar date', () => {
		assert.match(localToday(), /^\d{4}-\d{2}-\d{2}$/)
	})
})

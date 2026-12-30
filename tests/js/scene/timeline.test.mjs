/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 291 (timeline), AK4 (scene):
 * - stats().timelines (x0, units, today in and off the axis, a month axis)
 * - the axis of the node: unit lines, labels, the line of today
 * - one dragged bar snaps live and at the release to a unit line, a
 *   milestone to the middle of a unit; two bars, a note and a bar off the
 *   timeline do not snap (x)
 * - a bar's handle snaps its edge, at least one unit (TransformController)
 * - a timeline has no left handles
 * - a right click in an empty row opens the timeline's menu with its row
 */
import { test, describe, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { localToday } from '../../../src/model/timeline.js'
import { TransformController } from '../../../src/scene/TransformController.js'
import { frame as frameSpec } from '../../../src/scene/nodes/frame.js'
import { TL_TODAY } from '../../../src/model/tokens.js'
import { dispatch } from './fakeDom.mjs'
import { setupScene } from './sceneHarness.mjs'
import { LONG_PRESS_MS } from '../../../src/scene/GestureController.js'

const F = '01JA00000000000000000000F1'
const A = '01JA00000000000000000000B1'
const B = '01JA00000000000000000000B2'
const N = '01JA00000000000000000000N1'
const L1 = 'l00000001'
const L2 = 'l00000002'
const L3 = 'l00000003'

/** A timeline at (100, 100): head 48, 12 units of 80 (x0 = 148), the axis 56, rows of 100. */
function tl(o = {}, tlData = { start: '2026-11-02', unit: 'week' }) {
	return {
		id: F, t: 'frame', x: 100, y: 100, w: 1008, h: 356, r: 0, z: 'a0', parent: null,
		data: { title: 'Plan', lanes: { [L1]: { o: 'i0', h: 100, t: 'Design' }, [L2]: { o: 'i1', h: 100, t: 'Build' }, [L3]: { o: 'i2', h: 100 } }, tl: tlData },
		style: { fill: '#ffffff' },
		...o,
	}
}

/** A bar (or milestone) in the timeline at relative (x, y). */
function bar(id, x, y, kind = 'tlBar', o = {}) {
	const s = kind === 'tlBar' ? { w: 160, h: 40 } : { w: 32, h: 32 }
	return { id, t: 'shape', x, y, ...s, r: 0, z: 'i' + id.at(-1), parent: F, data: { kind, text: 'x' }, style: {}, ...o }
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

describe('job 291 AK4: stats().timelines and the node', () => {
	test('stats().timelines: every timeline; a plain frame with lanes none', () => {
		const plain = tl({ id: '01JA00000000000000000000F2', x: 3000 })
		delete plain.data.tl
		setup([tl(), plain])
		const s = h.scene.stats().timelines
		assert.equal(s.length, 1)
		assert.deepEqual({ ...s[0], today: undefined }, { id: F, start: '2026-11-02', unit: 'week', x0: 148, units: 12, today: undefined })
		h.restore()
		// today on the axis: a day axis that starts today
		setup([tl({}, { start: localToday(), unit: 'day' })])
		assert.equal(h.scene.stats().timelines[0].today, 48 + 40)
		h.restore()
		setup([tl({}, { start: '1990-01-01', unit: 'month' })])
		assert.equal(h.scene.stats().timelines[0].today, null, 'off the axis')
	})

	test('node: the axis in the head tone, a line per unit, labels, the line of today', () => {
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
		const e = frameSpec.build(ctx, tl({}, { start: localToday(), unit: 'week' }), { x: 100, y: 100, w: 1008, h: 356, r: 0 }, 0, false)
		const kids = e.parts.lanes.kids
		const axis = kids.find((k) => k.attrs.x === 48 && k.attrs.y === 0 && k.attrs.height === 56 && k.attrs.fill)
		assert.ok(axis, 'the axis')
		const shapes = kids.filter((k) => k.attrs.sceneFunc)
		const xs = (s) => {
			const out = []
			s.attrs.sceneFunc({ beginPath() {}, moveTo: (x) => out.push(x), lineTo() {}, strokeShape() {} })
			return out
		}
		const grid = shapes.find((s) => xs(s).length === 11)
		assert.deepEqual(xs(grid), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => 48 + i * 80))
		const today = shapes.find((s) => s.attrs.stroke === TL_TODAY)
		assert.ok(today, 'the line of today')
		assert.equal(today.attrs.strokeWidth, 2)
		const labels = kids.filter((k) => k.constructor.name === 'Text' || (typeof k.attrs.text === 'string' && k.attrs.padding === 6))
		assert.equal(labels.filter((t) => t.attrs.padding === 6 && t.attrs.y > 0).length, 12, 'a label under every unit')
	})
})

describe('job 291 AK4: snapping', () => {
	test('one bar dragged snaps live and at the release to a unit line; y stays free', () => {
		setup([tl(), bar(A, 48 + 80, 86)])
		assert.equal(absX(A), 228)
		h.pointer('pointerdown', 300, 200)
		h.pointer('pointermove', 300 + 115, 200 + 7)
		h.frame()
		assert.equal(absX(A), 148 + 2 * 80, 'live on the line')
		h.pointer('pointerup', 300 + 115, 200 + 7)
		const m = h.intents('move')
		assert.equal(m.length, 1)
		assert.equal(m[0].dx, 80)
		assert.equal(m[0].dy, 7)
	})

	test('a milestone snaps its centre to the middle of a unit', () => {
		setup([tl(), bar(A, 48 + 40 - 16, 170, 'tlMilestone')])
		h.pointer('pointerdown', 148 + 40, 100 + 186)
		h.pointer('pointermove', 148 + 40 + 95, 100 + 186)
		h.frame()
		assert.equal(absX(A) + 16, 148 + 80 + 40)
		h.pointer('pointerup', 148 + 40 + 95, 100 + 186)
		assert.equal(h.intents('move')[0].dx, 80)
	})

	test('two bars, a note, a bar dragged off the timeline: no unit snap', () => {
		setup([tl(), bar(A, 48 + 80, 86), bar(B, 48 + 80, 186), { id: N, t: 'sticky', x: 600, y: 70, w: 60, h: 60, r: 0, z: 'i9', parent: F, data: { text: 'n' }, style: {} }])
		h.scene.setSelection([A, B])
		h.frame()
		h.pointer('pointerdown', 300, 200)
		h.pointer('pointermove', 300 + 113, 200)
		h.frame()
		assert.notEqual((absX(A) - 148) % 80, 0, 'two bars')
		h.pointer('pointerup', 300 + 113, 200)
		h.scene.setSelection([])
		h.frame()
		const nx = absX(N)
		h.pointer('pointerdown', nx + 30, 200)
		h.pointer('pointermove', nx + 30 + 113, 200)
		h.frame()
		assert.notEqual((absX(N) - 148) % 80, 0, 'a note')
		h.pointer('pointerup', nx + 30 + 113, 200)
	})

	test('a bar\'s handle snaps the moving edge, at least one unit; a rect does not', () => {
		const m = new SceneModel()
		m.load([tl(), bar(A, 48 + 80, 86), { ...bar(B, 48 + 80, 186), data: { kind: 'rect', text: '' } }])
		const xf = new TransformController(m)
		assert.ok(xf.begin([A], 'br', { x: 388, y: 226 }))
		let r = xf.step({ x: 388 + 37, y: 226 })
		assert.deepEqual([r.boxes.get(A).x, r.boxes.get(A).w], [228, 160], '+37: the nearer line')
		r = xf.step({ x: 388 + 50, y: 226 })
		assert.deepEqual([r.boxes.get(A).x, r.boxes.get(A).w], [228, 240])
		r = xf.step({ x: 388 - 150, y: 226 })
		assert.deepEqual([r.boxes.get(A).x, r.boxes.get(A).w], [228, 80], 'one unit at least')
		xf.end()
		assert.ok(xf.begin([A], 'bl', { x: 228, y: 226 }))
		r = xf.step({ x: 228 - 50, y: 226 })
		assert.deepEqual([r.boxes.get(A).x, r.boxes.get(A).w], [148, 240])
		xf.end()
		assert.ok(xf.begin([B], 'br', { x: 388, y: 326 }))
		r = xf.step({ x: 388 + 37, y: 326 })
		assert.equal(r.boxes.get(B).w, 197)
		xf.end()
	})
})

describe('job 291 AK4: handles and the menu', () => {
	test('a selected timeline has no left handles', () => {
		setup([tl()])
		h.scene.setSelection([F])
		h.frame()
		const names = h.scene.handles().map((x) => x.name)
		assert.ok(names.includes('br') && names.includes('tr'))
		assert.ok(!names.includes('tl') && !names.includes('bl'))
	})

	test('a right click in an empty row opens the timeline\'s menu with that row; the canvas outside none', () => {
		setup([tl()])
		h.pointer('pointerdown', 600, 300, { button: 2 })
		dispatch(h.container, 'contextmenu', { clientX: 600, clientY: 300, button: 2, pointerId: 1, pointerType: 'mouse' })
		h.pointer('pointerup', 600, 300, { button: 2 })
		assert.deepEqual(h.intents('contextMenu').at(-1), { type: 'contextMenu', id: F, at: [600, 300], cell: L2 })
		assert.deepEqual(h.scene.getSelection(), [F])
		h.pointer('pointerdown', 2000, 300, { button: 2 })
		dispatch(h.container, 'contextmenu', { clientX: 2000, clientY: 300, button: 2, pointerId: 1, pointerType: 'mouse' })
		h.pointer('pointerup', 2000, 300, { button: 2 })
		assert.equal(h.intents('contextMenu').at(-1).id, null)
	})
})

describe('job 291 round 2: a finger held in an empty row of the selected timeline', () => {
	test('held LONG_PRESS_MS: the menu intent with that row; not selected or moved: nothing', () => {
		mock.timers.enable({ apis: ['setTimeout'] })
		try {
			setup([tl(), bar(A, 48 + 80, 86)])
			const touch = (type, x, y, id = 7) => h.pointer(type, x, y, { pointerType: 'touch', pointerId: id })
			touch('pointerdown', 600, 300)
			mock.timers.tick(LONG_PRESS_MS)
			touch('pointerup', 600, 300)
			assert.equal(h.intents('contextMenu').length, 0, 'not selected: no menu')
			h.scene.setSelection([F])
			h.frame()
			touch('pointerdown', 600, 300, 8)
			mock.timers.tick(LONG_PRESS_MS)
			assert.deepEqual(h.intents('contextMenu').at(-1), { type: 'contextMenu', id: F, at: [600, 300], cell: L2 })
			touch('pointerup', 600, 300, 8)
			assert.deepEqual(h.scene.getSelection(), [F])
			touch('pointerdown', 600, 300, 9)
			touch('pointermove', 660, 300, 9)
			mock.timers.tick(LONG_PRESS_MS)
			touch('pointerup', 660, 300, 9)
			assert.equal(h.intents('contextMenu').length, 1, 'a moved finger: no menu')
		} finally {
			mock.timers.reset()
		}
	})
})

describe('job 774 F45: an empty plan takes a held finger without a selection', () => {
	test('its hint says to hold: the menu opens there, the plan is selected', () => {
		mock.timers.enable({ apis: ['setTimeout'] })
		try {
			setup([tl()])
			h.pointer('pointerdown', 600, 300, { pointerType: 'touch', pointerId: 7 })
			mock.timers.tick(LONG_PRESS_MS)
			h.pointer('pointerup', 600, 300, { pointerType: 'touch', pointerId: 7 })
			assert.deepEqual(h.intents('contextMenu').at(-1), { type: 'contextMenu', id: F, at: [600, 300], cell: L2 })
			assert.deepEqual(h.scene.getSelection(), [F])
		} finally {
			mock.timers.reset()
		}
	})
})

describe('job 291 round 3: a pen on a selected bar takes the bar, not its handles', () => {
	// (job 533, A7) a finger no longer drags a bar: it pans (planPen.test.mjs)
	for (const type of ['pen']) test(type + ' at 75 %: drags the selected bar from its middle: it moves and snaps, no connector, no resize', () => {
		setup([tl(), bar(A, 48 + 80, 86)])
		h.scene.setCamera({ x: 0, y: 0, scale: 0.75 })
		h.scene.setSelection([A])
		h.frame()
		const touch = (t, x, y) => h.pointer(t, x * 0.75, y * 0.75, { pointerType: type, pointerId: 5 })
		// the middle of the bar (228 + 80, 186 + 20): at 75 % within reach of its "+" handles above and below
		touch('pointerdown', 308, 206)
		touch('pointermove', 330, 206)
		touch('pointermove', 308 + 115, 206)
		h.frame()
		touch('pointerup', 308 + 115, 206)
		const m = h.intents('move')
		assert.equal(m.length, 1)
		assert.equal(m[0].dx, 80, 'snapped to the next unit line')
		assert.deepEqual(h.intents('connect'), [])
		assert.deepEqual(h.intents('transform'), [])
		assert.deepEqual(h.intents('create'), [])
	})
})

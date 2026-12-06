/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 367: the label of a symbol, BPMN event or gateway slides along
 * its side until it is free (data.labelShift, shapes.js labelPlace and
 * labelShifts, model/labelSide.js pickLabelPlace).
 * - AK1 the slid box per side; unslid and an old belowRight as in job 365; the steps
 * - AK2 the user's example: a boundary event on the bottom of a task with its
 *   connector leaving downward gets a free place
 * - AK4 hysteresis of a slid place; every side unslid before any slid place;
 *   a pinned side only slides; nothing free keeps the place
 * - AK5 an old belowRight draws as before and stays while it is free
 */
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { labelCollides, labelHull, labelSideFixes, pickLabelPlace, segmentInRect } from '../../../src/model/labelSide.js'
import { SceneModel, shapeLabelOf } from '../../../src/model/SceneModel.js'
import { LABEL_SIDES, labelShifts, symbolLabelBox } from '../../../src/model/shapes.js'
import { SYMBOL_LABEL_GAP } from '../../../src/model/tokens.js'

const E = '01JA0000000000000000000001'
const T = '01JA0000000000000000000002'
const R = '01JA0000000000000000000003'
const C = '01JA0000000000000000000004'
const GAP = SYMBOL_LABEL_GAP
const event = (data = {}) => ({ id: E, t: 'shape', x: 60, y: 62, w: 36, h: 36, r: 0, z: 'a5', parent: null, data: { kind: 'bpmnIntermediate', text: 'Betrag falsch', ...data }, style: {} })
const task = { id: T, t: 'shape', x: 0, y: 0, w: 120, h: 80, r: 0, z: 'a1', parent: null, data: { kind: 'bpmnTask', text: 'Rechnung prüfen' }, style: {} }
const below = { id: R, t: 'shape', x: 48, y: 300, w: 60, h: 40, r: 0, z: 'a2', parent: null, data: { kind: 'rect', text: '' }, style: {} }
const down = { id: C, t: 'connector', x: 0, y: 0, w: 0, h: 0, r: 0, z: 'b1', parent: null, data: { start: { item: E, ax: 0.5, ay: 1 }, end: { item: R, ax: 0.5, ay: 0 }, route: 'straight' }, style: {} }
function modelOf(items) {
	const m = new SceneModel()
	m.load(structuredClone(items))
	return m
}
/** @return {boolean} the label of E where it stands now meets the task box or the connector */
function meetsTaskOrLine(m) {
	const it = m.get(E)
	const h = labelHull(it, m.abs(E), it.data.labelSide, it.data.labelShift ?? null)
	const overTask = h[0] < 120 && h[2] > 0 && h[1] < 80 && h[3] > 0
	const p = m.geometryOf(C).points
	return overTask || segmentInRect(p[0], p[1], p[2], p[3], h)
}

describe('AK1 the slid box', () => {
	const at = (side, shift) => symbolLabelBox('bpmnExclusive', 'Genehmigt?', null, 50, 50, side, shift)
	test('no slide and 0 are job 365 bit for bit, on every side', () => {
		for (const s of LABEL_SIDES) {
			assert.deepEqual(at(s, null), symbolLabelBox('bpmnExclusive', 'Genehmigt?', null, 50, 50, s), s)
			assert.deepEqual(at(s, 0), at(s, null), s)
		}
	})
	test('below and above slide in x, left and right in y', () => {
		for (const s of ['below', 'above']) {
			assert.equal(at(s, 17).x, at(s, null).x + 17)
			assert.equal(at(s, -9).y, at(s, null).y)
		}
		for (const s of ['left', 'right']) {
			assert.equal(at(s, 17).y, at(s, null).y + 17)
			assert.equal(at(s, -9).x, at(s, null).x)
		}
	})
	test('an old belowRight without a slide is the box of job 365; with one it is below, slid', () => {
		const b = at('belowRight', null)
		assert.deepEqual([b.x, b.y], [25 + GAP, 50 + GAP])
		assert.deepEqual(at('belowRight', 12), at('below', 12))
	})
	test('labelShifts: steps of (extent + G) / 4, +d, −d … ±4d, rounded', () => {
		const l = at('below', null)
		const d = (l.w + GAP) / 4
		assert.deepEqual(labelShifts('below', l.w, l.h), [1, 2, 3, 4].flatMap((k) => [Math.round(k * d), -Math.round(k * d)]))
		const dy = (l.h + GAP) / 4
		assert.deepEqual(labelShifts('left', l.w, l.h), [1, 2, 3, 4].flatMap((k) => [Math.round(k * dy), -Math.round(k * dy)]))
		assert.ok(!labelShifts('left', 0, 0).includes(0))
	})
	test('LABEL_SIDES has no belowRight any more', () => {
		assert.deepEqual([...LABEL_SIDES], ['below', 'above', 'right', 'left'])
	})
})

describe('AK2 the user\'s example: a boundary event on the bottom of a task', () => {
	test('no unslid place is free; the choice finds a free slid one that meets neither the task nor the line', () => {
		const m = modelOf([task, event(), below, down])
		for (const s of LABEL_SIDES) assert.equal(labelCollides(m, E, s), true, s)
		const p = pickLabelPlace(m, E)
		assert.ok(p, 'a place is found')
		assert.notEqual(p.shift, 0)
		assert.equal(labelCollides(m, E, p.side, p.shift), false)
		const fix = labelSideFixes(m, [E])
		assert.equal(fix.ops.length, 1)
		const m2 = modelOf([task, event({ ...(p.side !== 'below' ? { labelSide: p.side } : {}), labelShift: p.shift }), below, down])
		assert.equal(meetsTaskOrLine(m2), false)
	})
	test('pinned left: the side stays left, the label slides down below the task box, left of the event', () => {
		const m = modelOf([task, event({ labelSide: 'left', labelPin: 'on' }), below, down])
		const p = pickLabelPlace(m, E)
		assert.equal(p.side, 'left')
		assert.ok(p.shift > 0, 'down')
		const it = { ...m.get(E), data: { ...m.get(E).data, labelShift: p.shift } }
		const h = labelHull(it, m.abs(E), 'left', p.shift)
		assert.ok(h[1] >= 80, 'below the task box')
		assert.ok(h[2] <= 60, 'left of the event')
		assert.deepEqual(labelSideFixes(m, [E]).ops, [{ o: 'patch', id: E, p: { 'data.labelShift': p.shift } }])
	})
})

describe('AK4 order and hysteresis', () => {
	test('every side unslid comes before any slid place', () => {
		// below taken by the exit, above taken by the task: right unslid is free, though below slid would be too
		const t = { ...task, x: 30, y: -200, h: 190 }
		const m = modelOf([t, { ...event(), x: 60, y: 0 }, below, down])
		const p = pickLabelPlace(m, E)
		assert.equal(p.shift, 0)
		assert.equal(p.side, 'right')
	})
	test('a free slid place stays, even when the unslid one is free', () => {
		const m = modelOf([event({ labelShift: 30 })])
		assert.equal(labelCollides(m, E, 'below'), false)
		assert.equal(pickLabelPlace(m, E), null)
		assert.deepEqual(labelSideFixes(m, [E]).ops, [])
	})
	test('a taken slid place gives way; the patch takes the slide away, the inverse brings it back', () => {
		const m = modelOf([task, event({ labelSide: 'above', labelShift: 10 }), { ...event(), id: R, x: 60, y: 300 }])
		const fix = labelSideFixes(m, [E])
		assert.equal(fix.ops.length, 1)
		assert.deepEqual(fix.inverse[0].p, Object.fromEntries(Object.keys(fix.ops[0].p).map((k) => [k, { 'data.labelSide': 'above', 'data.labelShift': 10 }[k]])))
	})
	test('pinned: no place on its side free keeps the place; the side is never patched', () => {
		const big = { ...below, x: -400, y: -400, w: 900, h: 900 }
		const m = modelOf([big, event({ labelSide: 'right', labelPin: 'on' })])
		assert.equal(pickLabelPlace(m, E), null)
		assert.deepEqual(labelSideFixes(m, [E]).ops, [])
	})
})

describe('AK5 an old belowRight', () => {
	test('it draws as in job 365 and stays while free', () => {
		const m = modelOf([event({ labelSide: 'belowRight' })])
		const l = shapeLabelOf(m.get(E), m.abs(E))
		assert.deepEqual([l.x, l.y], [18 + GAP, 36 + GAP])
		assert.equal(pickLabelPlace(m, E), null)
		assert.deepEqual(labelSideFixes(m, [E]).ops, [])
	})
	test('a centred exit does not take it (it stands right of the line)', () => {
		const m = modelOf([event({ labelSide: 'belowRight' }), below, down])
		assert.equal(labelCollides(m, E, 'belowRight'), false)
		assert.equal(pickLabelPlace(m, E), null)
	})
})

test('E111 measures with the label "Betrag falsch" 97 wide, one line (dev/e2e/scenarios/labelside.mjs LW_E)', () => {
	const l = symbolLabelBox('bpmnIntermediate', 'Betrag falsch', null, 36, 36)
	assert.deepEqual([l.w, l.lines], [97, 1])
})

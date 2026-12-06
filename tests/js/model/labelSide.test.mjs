/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 365: the label of a symbol, BPMN event or gateway moves to a
 * free side (model/labelSide.js, shapes.js labelPlace).
 * - AK1 symbolLabelBox per side; below and a missing/unknown side as before
 * - AK2 an own connector docking at the bottom (and the top) takes that side
 * - AK3 the order below, above, right, left (job 367: then slid places); boxes of other items,
 *   connector lines and connector labels collide; nothing free keeps the side
 * - AK4 hysteresis: a free current side stays (pickLabelSide, labelSideFixes)
 * - AK5 a pinned side is never changed (job 367: it only slides); actions.setLabelSide pins and unpins;
 *   the context bar offers "Label" for labelled shapes only
 * - risk: a turned gateway uses its turned label
 */
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { setLabelSide } from '../../../src/board/actions.js'
import { contextSections } from '../../../src/components/contextbar.js'
import { dockSides, labelCandidates, labelCollides, labelHull, labelSideFixes, pickLabelPlace, pickLabelSide, segmentInRect } from '../../../src/model/labelSide.js'
import { SceneModel, shapeLabelOf } from '../../../src/model/SceneModel.js'
import { LABEL_SIDES, symbolLabelBox } from '../../../src/model/shapes.js'
import { SYMBOL_LABEL_GAP } from '../../../src/model/tokens.js'

const G = '01JA0000000000000000000001'
const id = (n) => '01JA00000000000000000000' + String(n).padStart(2, '0')
const gw = (o = {}) => ({
	id: G, t: 'shape', x: 0, y: 0, w: 50, h: 50, r: 0, z: 'a5', parent: null,
	data: { kind: 'bpmnExclusive', text: 'Genehmigt?', ...(o.data ?? {}) }, style: {}, ...o, ...(o.data ? { data: { kind: 'bpmnExclusive', text: 'Genehmigt?', ...o.data } } : {}),
})
const rect = (n, x, y, w, h) => ({ id: id(n), t: 'shape', x, y, w, h, r: 0, z: 'a' + n, parent: null, data: { kind: 'rect', text: '' }, style: {} })
const conn = (n, start, end, o = {}) => ({ id: id(n), t: 'connector', x: 0, y: 0, w: 0, h: 0, r: 0, z: 'b' + n, parent: null, data: { start, end, route: 'straight', ...(o.data ?? {}) }, style: {} })
function modelOf(items) {
	const m = new SceneModel()
	m.load(structuredClone(items))
	return m
}
/** @return {number[]} [x0, y0, x1, y1] of the gateway's label on a side, world units */
const hull = (side, g = gw()) => labelHull(g, g, side)

describe('AK1 symbolLabelBox per side', () => {
	test('below and a missing or unknown side are the label of job 211, bit for bit', () => {
		const old = symbolLabelBox('bpmnExclusive', 'Genehmigt?', null, 50, 50)
		assert.deepEqual(symbolLabelBox('bpmnExclusive', 'Genehmigt?', null, 50, 50, 'below'), old)
		assert.deepEqual(symbolLabelBox('bpmnExclusive', 'Genehmigt?', null, 50, 50, 'top'), old)
		assert.deepEqual(symbolLabelBox('bpmnExclusive', 'Genehmigt?', null, 50, 50, undefined), old)
		assert.equal(old.x, (50 - old.w) / 2)
		assert.equal(old.y, 50 + SYMBOL_LABEL_GAP)
		assert.deepEqual(shapeLabelOf(gw({ data: { labelSide: 'nonsense' } }), gw()), old)
	})
	test('above, right, left, belowRight', () => {
		const b = symbolLabelBox('bpmnExclusive', 'Genehmigt?', null, 50, 50)
		const at = (s) => symbolLabelBox('bpmnExclusive', 'Genehmigt?', null, 50, 50, s)
		assert.deepEqual([at('above').x, at('above').y], [(50 - b.w) / 2, -SYMBOL_LABEL_GAP - b.h])
		assert.deepEqual([at('right').x, at('right').y], [50 + SYMBOL_LABEL_GAP, (50 - b.h) / 2])
		assert.deepEqual([at('left').x, at('left').y], [-SYMBOL_LABEL_GAP - b.w, (50 - b.h) / 2])
		assert.deepEqual([at('belowRight').x, at('belowRight').y], [25 + SYMBOL_LABEL_GAP, 50 + SYMBOL_LABEL_GAP])
		for (const s of LABEL_SIDES) assert.equal(at(s).w, b.w)
	})
	test('shapeLabelOf reads data.labelSide; the index box holds the label where it stands', () => {
		const m = modelOf([gw({ data: { labelSide: 'above' } })])
		const l = shapeLabelOf(m.get(G), m.abs(G))
		assert.ok(l.y < 0)
		assert.ok(m.bboxOf(G).minY <= l.y + 1e-9)
		assert.equal(m.hitTest(25, l.y + l.h / 2), G)
	})
})

describe('AK2 own docking side', () => {
	test('a connector leaving the bottom centre takes below, not belowRight; the label goes above', () => {
		const m = modelOf([gw(), rect(2, 0, 300, 50, 50), conn(3, { item: G, ax: 0.5, ay: 1 }, { item: id(2), ax: 0.5, ay: 0 })])
		const d = dockSides(m, G)
		assert.ok(d.has('bottom'))
		assert.equal(labelCollides(m, G, 'below'), true)
		assert.equal(labelCollides(m, G, 'belowRight'), false)
		assert.equal(pickLabelSide(m, G), 'above')
	})
	test('connectors at the bottom and the top: right', () => {
		const m = modelOf([gw(), rect(2, 0, 300, 50, 50), rect(4, 0, -300, 50, 50),
			conn(3, { item: G, ax: 0.5, ay: 1 }, { item: id(2), ax: 0.5, ay: 0 }),
			conn(5, { item: id(4), ax: 0.5, ay: 1 }, { item: G, ax: 0.5, ay: 0 })])
		assert.equal(pickLabelSide(m, G), 'right')
	})
	test('a bottom dock right of the middle takes the old belowRight too (job 367: within its span)', () => {
		const m = modelOf([gw(), rect(2, 300, 300, 50, 50), conn(3, { item: G, ax: 0.8, ay: 1 }, { item: id(2), ax: 0.5, ay: 0 })])
		assert.ok(dockSides(m, G).has('bottom'))
		assert.equal(labelCollides(m, G, 'belowRight'), true)
	})
})

describe('AK3 order of the places and what collides', () => {
	test('a shape below and one above: right', () => {
		const b = hull('below')
		const a = hull('above')
		const m = modelOf([gw(), rect(2, b[0], b[1] + 2, b[2] - b[0], 20), rect(4, a[0], a[1] - 10, a[2] - a[0], 12)])
		assert.equal(pickLabelSide(m, G), 'right')
	})
	test('below, above, right and left taken, the old belowRight place free: a slid place (job 367)', () => {
		const b = hull('below')
		const a = hull('above')
		const r = hull('right')
		const l = hull('left')
		const br = hull('belowRight')
		const m = modelOf([gw(),
			// below-left of the box only: it meets below, not belowRight
			rect(2, b[0] - 10, b[1] + 2, br[0] - b[0] + 8, 12),
			rect(4, a[0], a[1], 20, 10), rect(6, r[0] + 2, r[1], 20, 10), rect(8, l[0], l[1], 20, 10)])
		assert.equal(labelCollides(m, G, 'belowRight'), false)
		const p = pickLabelPlace(m, G)
		assert.notEqual(p.shift, 0)
		assert.equal(labelCollides(m, G, p.side, p.shift), false)
	})
	test('every place taken: the current side stays', () => {
		const m = modelOf([gw({ data: { labelSide: 'left' } }), rect(2, -400, -400, 850, 850)])
		for (const s of LABEL_SIDES) assert.equal(labelCollides(m, G, s), true, s)
		assert.equal(pickLabelSide(m, G), 'left')
		assert.deepEqual(labelSideFixes(m, [G]).ops, [])
	})
	test('a connector line through the place collides, one touching its edge does not', () => {
		const b = hull('below')
		const y = (b[1] + b[3]) / 2
		const m = modelOf([gw(), conn(2, { x: -300, y }, { x: 300, y })])
		assert.equal(labelCollides(m, G, 'below'), true)
		assert.equal(pickLabelSide(m, G), 'above')
		assert.equal(segmentInRect(-10, b[1], 100, b[1], b), false, 'along the edge only touches')
		assert.equal(segmentInRect(-10, y, 100, y, b), true)
	})
	test('a connector label over the place collides (its line elsewhere)', () => {
		const b = hull('below')
		const y = (b[1] + b[3]) / 2
		// a short line left of the label, its long label reaching into it
		const m = modelOf([gw(), conn(2, { x: b[0] - 80, y }, { x: b[0] - 78, y }, { data: { label: 'a rather long connector label' } })])
		const lb = m.routeOf(id(2)).label
		assert.ok(lb.x + lb.w > b[0], 'the label reaches the place')
		assert.equal(labelCollides(m, G, 'below'), true)
	})
	test('a frame around the gateway is no obstacle', () => {
		const f = { id: id(9), t: 'frame', x: -500, y: -500, w: 1000, h: 1000, r: 0, z: 'a0', parent: null, data: { title: 'F' }, style: {} }
		const m = modelOf([f, gw()])
		assert.equal(pickLabelSide(m, G), 'below')
	})
})

describe('AK4 hysteresis', () => {
	test('a free current side stays, even when below is free again', () => {
		const m = modelOf([gw({ data: { labelSide: 'above' } })])
		assert.equal(pickLabelSide(m, G), 'above')
		assert.deepEqual(labelSideFixes(m, [G]).ops, [])
	})
	test('a taken side gives way: patch and inverse; below is written as no field', () => {
		const a = hull('above')
		const m = modelOf([gw({ data: { labelSide: 'above' } }), rect(2, a[0], a[1], 20, 10)])
		assert.deepEqual(labelSideFixes(m, [G]), {
			ops: [{ o: 'patch', id: G, p: { 'data.labelSide': null } }],
			inverse: [{ o: 'patch', id: G, p: { 'data.labelSide': 'above' } }],
		})
	})
	test('labelCandidates: the edited shape, the ends of an edited connector, a labelled shape a moved item meets', () => {
		const b = hull('below')
		const m = modelOf([gw(), rect(2, 0, 300, 50, 50), rect(4, b[0], b[1], 30, 10),
			conn(3, { item: G, ax: 0.5, ay: 1 }, { item: id(2), ax: 0.5, ay: 0 })])
		assert.deepEqual(labelCandidates(m, [id(3)]), [G])
		assert.deepEqual(labelCandidates(m, [id(4)]), [G])
		assert.deepEqual(labelCandidates(m, [id(2)], []), [G], 'via its connector')
		assert.deepEqual(labelCandidates(modelOf([gw(), rect(4, 900, 900, 10, 10)]), [id(4)]), [])
	})
})

describe('AK5 a side chosen by hand', () => {
	test('a pinned side is never changed (job 367: the label only slides along it)', () => {
		const a = hull('above')
		const m = modelOf([gw({ data: { labelSide: 'above', labelPin: 'on' } }), rect(2, a[0], a[1], 20, 10)])
		assert.deepEqual(labelCandidates(m, [G, id(2)]), [G])
		const fix = labelSideFixes(m, [G])
		assert.equal(fix.ops.length, 1)
		assert.deepEqual(Object.keys(fix.ops[0].p), ['data.labelShift'])
		assert.deepEqual(fix.inverse[0].p, { 'data.labelShift': null })
	})
	test('actions.setLabelSide pins a side, below as no field; auto takes the pin; other items send nothing', () => {
		const m = modelOf([gw({ data: { labelSide: 'right' } }), rect(2, 0, 300, 50, 50)])
		assert.deepEqual(setLabelSide(m, [G, id(2)], 'left'), {
			ops: [{ o: 'patch', id: G, p: { 'data.labelSide': 'left', 'data.labelPin': 'on' } }],
			inverse: [{ o: 'patch', id: G, p: { 'data.labelSide': 'right', 'data.labelPin': null } }],
		})
		assert.deepEqual(setLabelSide(m, [G], 'below').ops, [{ o: 'patch', id: G, p: { 'data.labelSide': null, 'data.labelPin': 'on' } }])
		assert.deepEqual(setLabelSide(m, [G], 'auto').ops, [], 'nothing pinned')
		const p = modelOf([gw({ data: { labelSide: 'left', labelPin: 'on' } })])
		assert.deepEqual(setLabelSide(p, [G], 'auto'), {
			ops: [{ o: 'patch', id: G, p: { 'data.labelPin': null } }],
			inverse: [{ o: 'patch', id: G, p: { 'data.labelPin': 'on' } }],
		})
		assert.deepEqual(setLabelSide(m, [G], 'top').ops, [])
	})
	test('the context bar offers "Label" for labelled shapes only', () => {
		const fields = ['data.kind', 'data.text', 'style.textColor', 'data.labelSide', 'data.labelPin']
		const types = new Set(['shape'])
		assert.deepEqual(contextSections({ count: 1, types, fields, labelled: true }).labelSide, ['below', 'above', 'left', 'right', 'auto'])
		assert.equal(contextSections({ count: 1, types, fields, labelled: false }).labelSide, null)
	})
})

describe('risk: a turned gateway', () => {
	test('turned by 90°, the label below stands left of it in the world; a line there collides', () => {
		const g = gw({ r: 90 })
		const h = labelHull(g, g, 'below')
		assert.ok(h[2] <= 0 + 1e-6, 'left of the box')
		const y = 25
		const m = modelOf([g, conn(2, { x: (h[0] + h[2]) / 2, y: -300 }, { x: (h[0] + h[2]) / 2, y: 300 })])
		assert.equal(labelCollides(m, G, 'below'), true)
		assert.equal(modelOf([g]).hitTest((h[0] + h[2]) / 2, y), G, 'a point on the turned label hits the gateway')
	})
})

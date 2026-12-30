/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 591: a dependency routes around the text beside the bar it leaves
 * - AK1–AK3 the pure route (connectors.js, option `beside`): a stub of LABEL_STUB, vertical first,
 *   under the label when the end lies level with it, a label that reaches up to the end
 * - AK5, AK6 the model: the route of a dependency, a bar renamed, a neighbour moved, a bar that
 *   leaves its plan; after each change the route equals the one of a model loaded fresh
 * - AK7 the view: view.label of a bar with its text beside it
 * - risks: a remote drag preview, many dependencies while a bar is dragged
 */
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { assertFast } from '../timeLimit.mjs'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { ELBOW_STUB, LABEL_STUB, routeConnector } from '../../../src/model/connectors.js'
import { BESIDE_GAP, LABEL_CLEAR, planViews } from '../../../src/model/planView.js'
import { TL_UNIT_W } from '../../../src/model/timeline.js'

const F = '01JPV0000000000000000000F1'
const id = (n) => '01JPV00000000000000000' + String(n).padStart(4, '0')
const end = (box, ep) => ({ box, ep, point: null })
const IA = id(901)
const IB = id(902)

/**
 * @param {number[]} pts flat orthogonal points
 * @param {number[]} r [x0, y0, x1, y1]
 * @return {boolean} a segment runs through the open rectangle
 */
function crossesRect(pts, r) {
	for (let i = 0; i + 3 < pts.length; i += 2) {
		const [x0, y0, x1, y1] = pts.slice(i, i + 4)
		if (y0 === y1) {
			if (y0 > r[1] && y0 < r[3] && Math.max(x0, x1) > r[0] && Math.min(x0, x1) < r[2]) return true
		} else if (x0 > r[0] && x0 < r[2] && Math.max(y0, y1) > r[1] && Math.min(y0, y1) < r[3]) return true
	}
	return false
}

/** @return {boolean} every segment is axis-parallel and none turns back into the one before */
function orthogonal(pts) {
	let px = 0
	let py = 0
	for (let i = 0; i + 3 < pts.length; i += 2) {
		const dx = Math.sign(pts[i + 2] - pts[i])
		const dy = Math.sign(pts[i + 3] - pts[i + 1])
		if (dx !== 0 && dy !== 0) return false
		if ((dx !== 0 || dy !== 0) && dx === -px && dy === -py) return false
		px = dx
		py = dy
	}
	return true
}

describe('job 591 AK1–AK3: the elbow route with a label beside the start', () => {
	const A = { x: 0, y: 0, w: 100, h: 48, r: 0 }
	// the label right of A: from 10 right of it, 34 high around its middle, widened by 3
	const label = (w) => [107, 4, 110 + w + 3, 44]
	const route = (B, w = 120, o = {}) => routeConnector(end(A, { item: IA }), end(B, { item: IB }), 'elbow', { beside: label(w), ...o }).points

	test('AK1: the end below right: a stub of 5, down in the gap before the label, into the end', () => {
		const B = { x: 160, y: 80, w: 100, h: 48, r: 0 }
		const pts = route(B, 40)
		assert.deepEqual(pts, [100, 24, 100 + LABEL_STUB, 24, 100 + LABEL_STUB, 104, 160, 104])
		assert.equal(crossesRect(pts, label(40)), false)
	})

	test('AK2: the end far to the right, one row down: vertical first, not along the label', () => {
		const B = { x: 600, y: 80, w: 100, h: 48, r: 0 }
		const plain = routeConnector(end(A, { item: IA }), end(B, { item: IB }), 'elbow').points
		assert.equal(crossesRect(plain, label(120)), true, 'without the option the route runs along the label')
		const pts = route(B)
		assert.deepEqual(pts, [100, 24, 105, 24, 105, 104, 600, 104])
	})

	test('AK3: the end level with the start, the label between them: under the label and into the end from the left', () => {
		const B = { x: 300, y: 0, w: 100, h: 48, r: 0 }
		const pts = route(B)
		assert.deepEqual(pts, [100, 24, 105, 24, 105, 44, 300 - ELBOW_STUB, 44, 300 - ELBOW_STUB, 24, 300, 24])
		assert.equal(crossesRect(pts, label(120)), false)
	})

	test('AK3: a label that reaches up to 8 before the end: the way up runs right of it', () => {
		const B = { x: 300, y: 0, w: 100, h: 48, r: 0 }
		// the widened label ends at 292
		const r = label(179)
		assert.equal(r[2], 292)
		const pts = route(B, 179)
		assert.equal(crossesRect(pts, r), false)
		assert.equal(orthogonal(pts), true)
		assert.deepEqual(pts.slice(-4), [292, 24, 300, 24], 'the end is entered from the left')
		// 6 before the end (the least room planView.js leaves): still free
		const tight = label(181)
		const p2 = route(B, 181)
		assert.equal(crossesRect(p2, tight), false)
		assert.equal(orthogonal(p2), true)
	})

	test('the end left of the start\'s right edge (a conflict): the route turns after 5 and keeps out of the label and of the start', () => {
		const B = { x: 20, y: 80, w: 100, h: 48, r: 0 }
		const pts = routeConnector(end(A, { item: IA, ax: 1, ay: 0.5 }), end(B, { item: IB, ax: 0, ay: 0.5 }), 'elbow', { beside: label(120) }).points
		assert.deepEqual(pts.slice(0, 4), [100, 24, 105, 24])
		assert.equal(crossesRect(pts, label(120)), false)
		assert.equal(crossesRect(pts, [0, 0, 100, 48]), false)
		assert.equal(orthogonal(pts), true)
	})

	test('a start that does not leave to the right keeps its stub; another item on the way is still passed', () => {
		const B = { x: 0, y: 300, w: 100, h: 48, r: 0 }
		const down = routeConnector(end(A, { item: IA }), end(B, { item: IB }), 'elbow', { beside: label(120) }).points
		assert.deepEqual(down, routeConnector(end(A, { item: IA }), end(B, { item: IB }), 'elbow').points)
		const C = { x: 600, y: 80, w: 100, h: 48, r: 0 }
		const block = [300, 60, 400, 160]
		const pts = routeConnector(end(A, { item: IA }), end(C, { item: IB }), 'elbow', { beside: label(120), obstacles: [block] }).points
		assert.equal(crossesRect(pts, block), false)
		assert.equal(crossesRect(pts, label(120)), false)
		assert.equal(orthogonal(pts), true)
	})

	test('AK4: without the option, or with one that is no rectangle, the route is the old one', () => {
		const B = { x: 600, y: 80, w: 100, h: 48, r: 0 }
		const plain = routeConnector(end(A, { item: IA }), end(B, { item: IB }), 'elbow').points
		for (const beside of [null, undefined, [1, 2, 3], [0, 0, NaN, 4], 'x']) {
			assert.deepEqual(routeConnector(end(A, { item: IA }), end(B, { item: IB }), 'elbow', { beside }).points, plain)
		}
		assert.notDeepEqual(routeConnector(end(A, { item: IA }), end(B, { item: IB }), 'elbow', { beside: [107, 4, 233, 44] }).points, plain)
	})
})

// ---------------------------------------------------------------- the model

/** A Z1 plan at (1000, 500): head 176, 16 weeks, the axis 64, rows of 80. */
function plan(rows = 4) {
	const lanes = {}
	for (let i = 0; i < rows; i++) lanes['l0000000' + (i + 1)] = { o: 'i' + i, h: 80, t: 'Row ' + i }
	return {
		id: F, t: 'frame', x: 1000, y: 500, w: 176 + 16 * TL_UNIT_W, h: 64 + 80 * rows, r: 0, z: 'a0', parent: null,
		data: { title: 'Plan', lanes, tl: { start: '2027-01-04', unit: 'week', v: 2 } }, style: { fill: '#ffffff' },
	}
}
let n = 0
/** A bar from unit u0, `units` wide, in row i. */
const bar = (text, u0, units, row) => ({
	id: id(++n), t: 'shape', x: 176 + u0 * TL_UNIT_W, y: 64 + 80 * row + 16, w: units * TL_UNIT_W, h: 48, r: 0, z: 'i' + String(n).padStart(3, '0'), parent: F,
	data: { kind: 'tlBar', text }, style: { fill: '#a2d9fe', stroke: '#0275a9', strokeWidth: 1 },
})
const dep = (a, b, route = 'elbow') => ({
	id: id(++n), t: 'connector', x: 0, y: 0, w: 0, h: 0, r: 0, z: 'k' + String(n).padStart(3, '0'), parent: null,
	data: { start: { item: a }, end: { item: b }, route }, style: { strokeWidth: 2 },
})
const load = (items) => {
	const m = new SceneModel()
	m.load(items)
	return m
}
const pointsOf = (m, c) => m.routeOf(c).geom.points
/** The route of connector c in a model loaded fresh with the items of m. */
const fresh = (m, c) => pointsOf(load([...m.ids()].map((i) => m.get(i))), c)
const LONG = 'Frontend-Umsetzung mit allem'

describe('job 591 AK7: the view of a bar with its text beside it', () => {
	test('view.label is the box of its two lines, widened by LABEL_CLEAR; a bar with its text inside has none', () => {
		n = 0
		const a = bar(LONG, 1, 1, 0)
		const wide = bar('Kurz', 1, 6, 1)
		const d = dep(a.id, wide.id)
		const v = planViews(load([plan(), a, wide, d]), F)
		const va = v.items.get(a.id)
		assert.equal(va.mode, 'beside')
		const right = 1000 + a.x + a.w
		const cy = 500 + a.y + 24
		assert.equal(va.label[0], right + BESIDE_GAP - LABEL_CLEAR)
		assert.equal(va.label[1], cy - 17 - LABEL_CLEAR)
		assert.equal(va.label[3], cy + 17 + LABEL_CLEAR)
		assert.ok(va.label[2] > va.label[0] + 60 && va.label[2] <= right + BESIDE_GAP + va.room + LABEL_CLEAR)
		assert.equal(v.items.get(wide.id).mode, 'inside')
		assert.equal(v.items.get(wide.id).label, undefined)
		assert.deepEqual([...v.beside], [[d.id, va.label]])
	})
})

describe('job 591 AK5, AK6: the model routes a dependency around the text beside its bar', () => {
	/** A (row 0, one week, a long name: beside), B (row 1), the dependency A → B. */
	function scene(nameA = LONG, wA = 1) {
		n = 0
		const a = bar(nameA, 1, wA, 0)
		const b = bar('Nutzertests', 8, 4, 1)
		const d = dep(a.id, b.id)
		return { a, b, d, items: [plan(), a, b, d] }
	}

	test('AK5: beside: a stub of 5 and no segment through the label, also to an end far right; inside: the old route', () => {
		const s = scene()
		const m = load(s.items)
		const label = planViews(m, F).items.get(s.a.id).label
		const right = 1000 + s.a.x + s.a.w
		const pts = pointsOf(m, s.d.id)
		assert.deepEqual(pts, [right, 540 + 64, right + LABEL_STUB, 540 + 64, right + LABEL_STUB, 620 + 64, 1000 + s.b.x, 620 + 64])
		assert.equal(crossesRect(pts, label), false)
		// a wide bar holds its text: as before
		const w = scene('Kurz', 4)
		const mw = load(w.items)
		assert.equal(planViews(mw, F).items.get(w.a.id).mode, 'inside')
		const pw = pointsOf(mw, w.d.id)
		assert.deepEqual(pw, routeConnector({ box: mw.abs(w.a.id), ep: { item: w.a.id }, point: null }, { box: mw.abs(w.b.id), ep: { item: w.b.id }, point: null }, 'elbow', { obstacles: mw.obstaclesFor([w.a.id, w.b.id]) }).points)
	})

	test('a successor in the same row behind the label: the line runs under the text', () => {
		n = 0
		const a = bar(LONG, 1, 1, 0)
		const b = bar('Danach', 9, 3, 0)
		const d = dep(a.id, b.id)
		const m = load([plan(), a, b, d])
		const label = planViews(m, F).items.get(a.id).label
		const pts = pointsOf(m, d.id)
		assert.equal(crossesRect(pts, label), false)
		assert.equal(pts[2], 1000 + a.x + a.w + LABEL_STUB)
		assert.ok(pts.includes(label[3]), 'a run along the lower edge of the widened label')
		assert.deepEqual(pts.slice(-2), [1000 + b.x, 500 + b.y + 24])
	})

	test('a straight or curved dependency and a connector that is no dependency keep their routes', () => {
		for (const route of ['straight', 'curved']) {
			n = 0
			const a = bar(LONG, 1, 1, 0)
			const b = bar('Nutzertests', 8, 4, 1)
			const d = dep(a.id, b.id, route)
			const m = load([plan(), a, b, d])
			const end = (it) => ({ box: m.abs(it.id), ep: { item: it.id }, point: null })
			assert.deepEqual(pointsOf(m, d.id), routeConnector(end(a), end(b), route).points, route)
		}
		// from the bar's top anchor: no dependency
		n = 0
		const a = bar(LONG, 1, 1, 0)
		const b = bar('Nutzertests', 8, 4, 1)
		const d = dep(a.id, b.id)
		d.data.start = { item: a.id, ax: 0.5, ay: 0 }
		const m = load([plan(), a, b, d])
		assert.equal(planViews(m, F).beside.size, 0)
		assert.equal(pointsOf(m, d.id)[3], 500 + a.y - ELBOW_STUB, 'a stub of 20 upwards')
	})

	test('AK6: renaming the bar so the name fits inside, and back: the route follows, is reported, and equals a fresh model\'s', () => {
		// two weeks: 'Kurz' fits inside (with its dates), the long name does not
		const s = scene(LONG, 2)
		const m = load(s.items)
		const right = 1000 + s.a.x + s.a.w
		assert.equal(pointsOf(m, s.d.id)[2], right + LABEL_STUB)
		const short = { ...s.a, data: { ...s.a.data, text: 'Kurz' } }
		const sum = m.apply({ upserts: [short] })
		assert.equal(planViews(m, F).items.get(s.a.id).mode, 'inside')
		assert.equal(sum.geometry.has(s.d.id), true)
		assert.notEqual(pointsOf(m, s.d.id)[2], right + LABEL_STUB)
		assert.deepEqual(pointsOf(m, s.d.id), fresh(m, s.d.id))
		const back = m.apply({ upserts: [s.a] })
		assert.equal(back.geometry.has(s.d.id), true)
		assert.equal(pointsOf(m, s.d.id)[2], right + LABEL_STUB)
		assert.deepEqual(pointsOf(m, s.d.id), fresh(m, s.d.id))
		// a change that leaves the label alone reports nothing
		const same = m.apply({ upserts: [{ ...s.b, data: { ...s.b.data, text: 'Tests' } }] })
		assert.equal(same.geometry.has(s.d.id), false)
	})

	test('a neighbour of the row moves next to the bar (no room beside it any more), and away again', () => {
		n = 0
		const a = bar(LONG, 1, 1, 0)
		const near = bar('Nachbar', 10, 2, 0)
		const b = bar('Nutzertests', 8, 4, 1)
		const d = dep(a.id, b.id)
		const m = load([plan(), a, near, b, d])
		const right = 1000 + a.x + a.w
		assert.equal(pointsOf(m, d.id)[2], right + LABEL_STUB)
		// right behind the bar: the name has no room beside it
		const close = { ...near, x: a.x + a.w + 30 }
		const sum = m.apply({ upserts: [close] })
		assert.notEqual(planViews(m, F).items.get(a.id).mode, 'beside')
		assert.equal(sum.geometry.has(d.id), true)
		assert.deepEqual(pointsOf(m, d.id), fresh(m, d.id))
		assert.equal(pointsOf(m, d.id)[2] > right + LABEL_STUB, true)
		// dragged away locally (no stored change yet): beside again
		const geo = m.moveLocal([near.id], near.x - close.x, 0)
		assert.equal(geo.has(d.id), true)
		assert.equal(pointsOf(m, d.id)[2], right + LABEL_STUB)
		assert.deepEqual(pointsOf(m, d.id), fresh(m, d.id))
		// the neighbour removed: beside again
		m.apply({ removes: [near.id] })
		assert.equal(pointsOf(m, d.id)[2], right + LABEL_STUB)
		assert.deepEqual(pointsOf(m, d.id), fresh(m, d.id))
	})

	test('a bar that leaves its plan at the same place loses the short stub; the plan removed too', () => {
		const s = scene()
		const m = load(s.items)
		const out = { ...s.a, parent: null, x: 1000 + s.a.x, y: 500 + s.a.y }
		const sum = m.apply({ upserts: [out] })
		assert.equal(sum.geometry.has(s.d.id), true)
		assert.notEqual(pointsOf(m, s.d.id)[2], out.x + out.w + LABEL_STUB)
		assert.deepEqual(pointsOf(m, s.d.id), fresh(m, s.d.id))
		const s2 = scene()
		const m2 = load(s2.items)
		m2.apply({ removes: [F] })
		assert.deepEqual(pointsOf(m2, s2.d.id), fresh(m2, s2.d.id))
	})

	test('risk: a bar shown at a remote drag preview routes from the preview box without the label; an end held locally too', () => {
		const s = scene()
		const m = load(s.items)
		const abs = m.abs(s.a.id)
		m.setBoxResolver((i) => (i === s.a.id ? { ...abs, x: abs.x + 40 } : null))
		assert.doesNotThrow(() => m.reroute([s.a.id]))
		assert.notEqual(pointsOf(m, s.d.id)[2], abs.x + 40 + abs.w + LABEL_STUB)
		m.setBoxResolver(null)
		m.reroute([s.a.id])
		assert.equal(pointsOf(m, s.d.id)[2], abs.x + abs.w + LABEL_STUB)
		m.setEndsLocal(new Map([[s.d.id, { end: { x: 3000, y: 900 } }]]))
		assert.notEqual(pointsOf(m, s.d.id)[2], abs.x + abs.w + LABEL_STUB)
		m.clearLocal()
		assert.deepEqual(pointsOf(m, s.d.id), fresh(m, s.d.id))
	})

	test('risk: dragging a bar in a plan with 50 dependencies stays fast, and only changed routes are reported', () => {
		n = 0
		const items = [plan(26)]
		const deps = []
		for (let i = 0; i < 25; i++) {
			const a = bar(LONG + ' ' + i, 1, 1, i)
			const b = bar('B' + i, 9, 2, i)
			const c = bar('C' + i, 12, 2, i + 1 < 26 ? i + 1 : i)
			items.push(a, b, c)
			deps.push(dep(a.id, b.id), dep(b.id, c.id))
		}
		const last = items[items.length - 1]
		// each try drags in a freshly loaded plan
		const { m, reported } = assertFast(2000, (m) => {
			let reported = 0
			for (let i = 1; i <= 100; i++) reported += m.moveLocal([last.id], 1, 0).size
			return { m, reported }
		}, { setup: () => load([...items, ...deps]), label: '100 drag steps' }).result
		assert.ok(reported <= 200, 'only the dragged bar\'s own dependency routes anew: ' + reported)
		m.clearLocal()
		for (const d of deps) assert.deepEqual(pointsOf(m, d.id), fresh(m, d.id))
	})
})

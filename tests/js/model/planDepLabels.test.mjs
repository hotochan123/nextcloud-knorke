/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 619: a dependency keeps out of every label of its plan
 * - AK1–AK4 the pure route (connectors.js, options `labels` and `besideEnd`): a label on the way, a
 *   label that ends just before the end, an end entered from the right, labels without a free way
 * - AK5 without the options the route is the old one
 * - AK6 the view: `labels` of a plan (bars, milestones right, left, under a bar, flag)
 * - AK7, AK8 the model: the route of a dependency past another bar's and a milestone's label; a label
 *   renamed or moved; after each change the route equals the one of a model loaded fresh
 * - AK9 the view: `ground` of a label a dependency's line runs through
 * - AK11 a plan with 60 labels and 50 dependencies
 * - risks: a successor right behind its row neighbour's text, auto ends to a bar on the left
 */
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { assertFast } from '../timeLimit.mjs'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { websiteRelaunch } from '../../../dev/e2e/fixtures/boards6b.mjs'
import { ELBOW_STUB, LABEL_DETOUR, LABEL_STUB, routeConnector } from '../../../src/model/connectors.js'
import { GROUND_PAD, LABEL_CLEAR, lineCrosses, planViews } from '../../../src/model/planView.js'
import { TL_UNIT_W } from '../../../src/model/timeline.js'

const F = '01JPW0000000000000000000F1'
const id = (n) => '01JPW00000000000000000' + String(n).padStart(4, '0')
const end = (box, ep) => ({ box, ep, point: null })
const IA = id(901)
const IB = id(902)

/** @return {boolean} every segment is axis-parallel and none turns back into the one before */
function orthogonal(pts) {
	let px = 0
	let py = 0
	for (let i = 0; i + 3 < pts.length; i += 2) {
		const dx = Math.sign(pts[i + 2] - pts[i])
		const dy = Math.sign(pts[i + 3] - pts[i + 1])
		if (dx !== 0 && dy !== 0) return false
		if ((dx !== 0 || dy !== 0) && dx === -px && dy === -py) return false
		if (dx !== 0 || dy !== 0) {
			px = dx
			py = dy
		}
	}
	return true
}

describe('job 619 AK1–AK5: the elbow route with labels to keep out of', () => {
	const A = { x: 0, y: 0, w: 100, h: 48, r: 0 }
	const route = (B, o = {}, epA = { item: IA }, epB = { item: IB }) => routeConnector(end(A, epA), end(B, epB), 'elbow', o).points

	test('AK1: a label across the way: the route runs around it; without the option through it', () => {
		const B = { x: 600, y: 200, w: 100, h: 48, r: 0 }
		const plain = route(B)
		// across the vertical and the horizontal part of the plain route
		for (const L of [[300, 100, 420, 140], [plain[2] - 30, 90, plain[2] + 60, 130], [400, 204, 520, 244]]) {
			assert.equal(lineCrosses(plain, L), true, 'the plain route runs through ' + L)
			const pts = route(B, { labels: [L] })
			assert.equal(lineCrosses(pts, L), false, 'through ' + L + ': ' + pts)
			assert.equal(orthogonal(pts), true)
			assert.deepEqual([pts[0], pts[1], ...pts.slice(-2)], [plain[0], plain[1], ...plain.slice(-2)])
			// with the other items as obstacles too
			const block = [200, 300, 260, 360]
			const both = route(B, { labels: [L], obstacles: [block] })
			assert.equal(lineCrosses(both, L), false)
			assert.equal(orthogonal(both), true)
		}
	})

	test('AK2: a label that ends 3 to 19 before an end entered from the left: the last bend lies at its right edge', () => {
		const B = { x: 600, y: 200, w: 100, h: 48, r: 0 }
		for (const gap of [3, 6, 12, 19]) {
			const L = [400, 204, 600 - gap, 244]
			const pts = route(B, { labels: [L] }, { item: IA }, { item: IB, ax: 0, ay: 0.5 })
			assert.deepEqual(pts.slice(-4), [600 - gap, 224, 600, 224], 'gap ' + gap + ': ' + pts)
			assert.equal(lineCrosses(pts, L), false)
			assert.equal(orthogonal(pts), true)
		}
		// not level with the end and off the way: the route stays
		const eps = [{ item: IA }, { item: IB, ax: 0, ay: 0.5 }]
		assert.deepEqual(route(B, { labels: [[400, 300, 594, 340]] }, ...eps), route(B, {}, ...eps))
		// further away than the stub: around it, the stub not shortened to its edge
		const far = route(B, { labels: [[400, 204, 570, 244]] }, ...eps)
		assert.equal(lineCrosses(far, [400, 204, 570, 244]), false)
		assert.ok(far.at(-4) >= 570 && far.at(-4) <= 600 - ELBOW_STUB, String(far))
	})

	test('AK3: an end entered from the right with its text beside it: a stub of 5, the label stays free', () => {
		const B = { x: -400, y: 200, w: 100, h: 48, r: 0 }
		const L = [-300 + 7, 204, -300 + 150, 244]
		const eps = [{ item: IA, ax: 0, ay: 0.5 }, { item: IB, ax: 1, ay: 0.5 }]
		const plain = route(B, {}, ...eps)
		assert.equal(lineCrosses(plain, L), true, 'the plain route runs through the label')
		const pts = route(B, { besideEnd: L, labels: [L] }, ...eps)
		assert.deepEqual(pts.slice(-4), [-300 + LABEL_STUB, 224, -300, 224])
		assert.equal(lineCrosses(pts, L), false, String(pts))
		assert.equal(lineCrosses(pts, [-400, 200, -300, 248]), false, 'not through the end box')
		assert.equal(orthogonal(pts), true)
	})

	test('AK4: labels all around the end: the route is still orthogonal and reaches the end', () => {
		const B = { x: 600, y: 200, w: 100, h: 48, r: 0 }
		const ring = [[540, 100, 760, 160], [540, 290, 760, 350], [500, 100, 545, 350], [755, 100, 800, 350]]
		const pts = route(B, { labels: ring })
		assert.equal(orthogonal(pts), true)
		assert.deepEqual(pts.slice(0, 2), [100, 24])
		assert.deepEqual(pts.slice(-2), [600, 224])
		// values that are no rectangles are ignored
		assert.deepEqual(route(B, { labels: [null, [1, 2], 'x', [0, 0, NaN, 1]] }), route(B))
		assert.deepEqual(route(B, { labels: 'x', besideEnd: 7 }), route(B))
	})

	test('no long way round: a label that only a detour of more than LABEL_DETOUR avoids is run through', () => {
		const B = { x: 130, y: 200, w: 100, h: 48, r: 0 }
		const plain = route(B)
		const len = (pts) => pts.reduce((n, v, i) => (i >= 2 ? n + Math.abs(v - pts[i - 2]) : n), 0)
		// a short step aside is taken
		const small = [95, 100, 200, 140]
		const aside = route(B, { labels: [small] })
		assert.equal(lineCrosses(plain, small), true)
		assert.equal(lineCrosses(aside, small), false, String(aside))
		assert.ok(len(aside) <= len(plain) + LABEL_DETOUR)
		// a wall of text between the rows: the route stays as it is without labels
		const wall = [-300, 100, 500, 140]
		assert.deepEqual(route(B, { labels: [wall] }), plain)
		assert.deepEqual(route(B, { labels: [wall], obstacles: [] }), route(B, { obstacles: [] }))
	})

	test('AK5: labels that the route does not meet leave it as it was', () => {
		const B = { x: 600, y: 200, w: 100, h: 48, r: 0 }
		const away = [[300, 400, 420, 440], [-200, 0, -100, 40]]
		assert.deepEqual(route(B, { labels: away }), route(B))
		assert.deepEqual(route(B, { labels: away, obstacles: [] }), route(B, { obstacles: [] }))
		const g = routeConnector(end(A, { item: IA }), end(B, { item: IB }), 'elbow', { labels: away })
		assert.equal(g.reach.length, 4)
		assert.equal(routeConnector(end(A, { item: IA }), end(B, { item: IB }), 'elbow').reach, undefined)
	})
})

// ---------------------------------------------------------------- the model

/** A Z1 plan at (1000, 500): head 176, 16 weeks, the axis 64, rows of 80. */
function plan(rows = 4, units = 16, o = {}) {
	const lanes = {}
	for (let i = 0; i < rows; i++) lanes['l' + String(i + 1).padStart(8, '0')] = { o: 'i' + String.fromCharCode(97 + Math.floor(i / 5)) + (1 + i % 5), h: 80, t: 'Row ' + i }
	return {
		id: F, t: 'frame', x: 1000, y: 500, w: 176 + units * TL_UNIT_W, h: 64 + 80 * rows, r: 0, z: 'a0', parent: null,
		data: { title: 'Plan', lanes, tl: { start: '2027-01-04', unit: 'week', v: 2 } }, style: { fill: '#ffffff' }, ...o,
	}
}
let n = 0
/** A bar from unit u0, `units` wide, in row i. */
const bar = (text, u0, units, row) => ({
	id: id(++n), t: 'shape', x: 176 + u0 * TL_UNIT_W, y: 64 + 80 * row + 16, w: units * TL_UNIT_W, h: 48, r: 0, z: 'i' + String(n).padStart(3, '0'), parent: F,
	data: { kind: 'tlBar', text }, style: { fill: '#a2d9fe', stroke: '#0275a9', strokeWidth: 1 },
})
/** A milestone with its centre at unit u (may be a fraction) in row i. */
const ms = (text, u, row, data = {}) => ({
	id: id(++n), t: 'shape', x: 176 + u * TL_UNIT_W - 11, y: 64 + 80 * row + 29, w: 22, h: 22, r: 0, z: 'm' + String(n).padStart(3, '0'), parent: F,
	data: { kind: 'tlMilestone', text, ...data }, style: {},
})
const dep = (a, b, route = 'elbow', o = {}) => ({
	id: id(++n), t: 'connector', x: 0, y: 0, w: 0, h: 0, r: 0, z: 'k' + String(n).padStart(3, '0'), parent: null,
	data: { start: { item: a }, end: { item: b }, route, ...o }, style: { strokeWidth: 2 },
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
const rects = (m) => planViews(m, F).labels.map((l) => l.rect)
/** No inner part of the route of c runs through a label of the plan. */
const free = (m, c) => rects(m).every((r) => !lineCrosses(pointsOf(m, c), r))

describe('job 619 AK6: the labels of a plan', () => {
	test('one box for a bar with its text beside it, a milestone with its text right, left, under a bar, and a flag; none for a text inside', () => {
		n = 0
		const beside = bar(LONG, 1, 1, 0)
		const inside = bar('Kurz', 8, 6, 0)
		const right = ms('Abnahme', 3, 1)
		// no room right of it (the plan ends), room left
		const left = ms('Übergabe an alle', 15.8, 2)
		const host = bar('Ein Balken mit Namen', 2, 6, 3)
		const under = ms('Zwischenstand', 5, 3)
		const flag = ms('Go-live', 12, 1, { allRows: 'on' })
		const v = planViews(load([plan(), beside, inside, right, left, host, under, flag]), F)
		const of = (it) => v.labels.filter((l) => l.id === it.id)
		assert.deepEqual(of(beside).map((l) => l.rect), [v.items.get(beside.id).label])
		assert.equal(of(inside).length, 0)
		assert.equal(of(host).length, 0)
		const vr = v.items.get(right.id)
		assert.equal(vr.side, 'right')
		const c = 1000 + right.x + 11
		const cy = 500 + right.y + 11
		assert.deepEqual(of(right).map((l) => l.rect), [[c + 11 + 8 - LABEL_CLEAR, cy - 17 - LABEL_CLEAR, c + 11 + 8 + vr.room + LABEL_CLEAR, cy + 17 + LABEL_CLEAR]])
		const vl = v.items.get(left.id)
		assert.equal(vl.side, 'left')
		const cl = 1000 + left.x + 11
		assert.equal(of(left)[0].rect[2], cl - 11 - 8 + LABEL_CLEAR)
		assert.equal(of(left)[0].rect[0], cl - 11 - 8 - vl.room - LABEL_CLEAR)
		const u = v.items.get(under.id).under
		assert.ok(u, 'the milestone on a bar has its line under it')
		assert.deepEqual(of(under).map((l) => l.rect), [[u.x - LABEL_CLEAR, u.y - LABEL_CLEAR, u.x + u.w + LABEL_CLEAR, u.y + u.h + LABEL_CLEAR]])
		const f = v.items.get(flag.id).flag
		assert.deepEqual(of(flag), [{ id: flag.id, rect: [f.x - LABEL_CLEAR, f.y - LABEL_CLEAR, f.x + f.w + LABEL_CLEAR, f.y + f.h + LABEL_CLEAR], flag: true }])
		assert.equal(v.labels.length, 5)
	})
})

describe('job 619 AK7, AK8: the model routes a dependency around every label of its plan', () => {
	/** A (row 0) → B (row 2, further right); in row 1 `mid` with its label on the way down. */
	function scene(mid) {
		n = 0
		const a = bar(LONG, 1, 1, 0)
		const b = bar('Nutzertests', 8, 4, 2)
		const c = mid()
		const d = dep(a.id, b.id)
		return { a, b, c, d, items: [plan(), a, b, c, d] }
	}
	const withBar = () => bar('Ein langer Name daneben', 0, 1, 1)
	const withMs = () => ms('Abnahme des Entwurfs', 1.2, 1)

	test('AK7: another bar\'s text on the way: no part of the route runs through a label', () => {
		const s = scene(withBar)
		const m = load(s.items)
		const lc = planViews(m, F).items.get(s.c.id).label
		const x = 1000 + s.a.x + s.a.w + LABEL_STUB
		assert.ok(lc[0] < x && lc[2] > x, 'the text of C lies under the way down')
		const pts = pointsOf(m, s.d.id)
		assert.equal(free(m, s.d.id), true, String(pts))
		assert.equal(orthogonal(pts), true)
		assert.deepEqual(pts.slice(0, 4), [1000 + s.a.x + s.a.w, 564 + 40, x, 564 + 40])
		assert.deepEqual(pts.slice(-2), [1000 + s.b.x, 564 + 160 + 40])
		// without C the route is the one of job 591
		const plain = load(s.items.filter((i) => i !== s.c))
		assert.deepEqual(pointsOf(plain, s.d.id), [x - LABEL_STUB, 604, x, 604, x, 764, 1000 + s.b.x, 764])
	})

	test('AK7: a milestone\'s text on the way', () => {
		const s = scene(withMs)
		const m = load(s.items)
		const v = planViews(m, F)
		const lm = v.labels.find((l) => l.id === s.c.id).rect
		const x = 1000 + s.a.x + s.a.w + LABEL_STUB
		assert.ok(lm[0] < x && lm[2] > x, 'the text of the milestone lies under the way down')
		assert.equal(free(m, s.d.id), true, String(pointsOf(m, s.d.id)))
		assert.equal(orthogonal(pointsOf(m, s.d.id)), true)
	})

	test('AK8: the bar on the way renamed (its name fits inside, and back) and moved (out of the way, and back): the route follows and equals a fresh model\'s', () => {
		const s = scene(withBar)
		const m = load(s.items)
		const around = pointsOf(m, s.d.id)
		const x = 1000 + s.a.x + s.a.w + LABEL_STUB
		const direct = [x - LABEL_STUB, 604, x, 604, x, 764, 1000 + s.b.x, 764]
		const step = (item, want, what) => {
			const sum = m.apply({ upserts: [item] })
			assert.equal(sum.geometry.has(s.d.id), true, what + ': the dependency is reported')
			if (want) assert.deepEqual(pointsOf(m, s.d.id), want, what)
			assert.deepEqual(pointsOf(m, s.d.id), fresh(m, s.d.id), what + ': as loaded fresh')
		}
		assert.notDeepEqual(around, direct)
		// a short name on a wider bar stands inside: no label any more (the bar itself is in the way now)
		step({ ...s.c, w: 6 * TL_UNIT_W, data: { ...s.c.data, text: 'Kurz' } }, null, 'the name inside')
		assert.equal(planViews(m, F).items.get(s.c.id).mode, 'inside')
		assert.notDeepEqual(pointsOf(m, s.d.id), around)
		step(s.c, around, 'the long name again')
		step({ ...s.c, x: s.c.x + 10 * TL_UNIT_W }, direct, 'moved away')
		step(s.c, around, 'moved back')
		// removed and added
		const gone = m.apply({ removes: [s.c.id] })
		assert.equal(gone.geometry.has(s.d.id), true)
		assert.deepEqual(pointsOf(m, s.d.id), direct)
		step(s.c, around, 'added again')
	})

	test('a label elsewhere in the plan changes: the route stays and is not reported', () => {
		const s = scene(withBar)
		const far = bar('Weit weg mit langem Namen', 10, 1, 3)
		const m = load([...s.items, far])
		const before = pointsOf(m, s.d.id)
		const sum = m.apply({ upserts: [{ ...far, data: { ...far.data, text: 'Anders und auch lang genug' } }] })
		assert.equal(sum.geometry.has(s.d.id), false)
		assert.deepEqual(pointsOf(m, s.d.id), before)
		assert.deepEqual(before, fresh(m, s.d.id))
	})

	test('risk: a successor right behind the text of its row neighbour: down in the gap and in from the left', () => {
		n = 0
		const a = bar('Start', 1, 3, 0)
		// the neighbour's text fills the room up to B
		const prev = bar('Vorgänger mit sehr langem Namen, der abgeschnitten wird', 4, 1, 1)
		const b = bar('Nachfolger', 7, 3, 1)
		const d = dep(a.id, b.id, 'elbow', { start: { item: a.id, ax: 1, ay: 0.5 }, end: { item: b.id, ax: 0, ay: 0.5 } })
		const m = load([plan(), a, prev, b, d])
		const lp = planViews(m, F).items.get(prev.id).label
		const bx = 1000 + b.x
		assert.ok(bx - lp[2] < ELBOW_STUB && bx - lp[2] >= 3, 'the text ends ' + (bx - lp[2]) + ' before B')
		const pts = pointsOf(m, d.id)
		assert.equal(free(m, d.id), true, String(pts))
		assert.equal(orthogonal(pts), true)
		assert.deepEqual(pts.slice(-4), [lp[2], 564 + 80 + 40, bx, 564 + 80 + 40])
		assert.deepEqual(pts, fresh(m, d.id))
	})

	test('risk: auto ends to a bar on the left (a conflict): the line enters right of B before B\'s text', () => {
		n = 0
		const a = bar('Später', 10, 4, 0)
		const b = bar('Früher mit langem Namen', 2, 1, 2)
		const d = dep(a.id, b.id)
		const m = load([plan(), a, b, d])
		const v = planViews(m, F)
		assert.equal(v.deps.has(d.id), true)
		const pts = pointsOf(m, d.id)
		const lb = v.items.get(b.id).label
		assert.equal(lineCrosses(pts, lb), false, String(pts))
		assert.equal(orthogonal(pts), true)
		assert.deepEqual(pts, fresh(m, d.id))
	})

	test('risk: the bar on the way shown at a remote drag preview: no exception, the route is one', () => {
		const s = scene(withBar)
		const m = load(s.items)
		m.setBoxResolver((i) => (i === s.b.id ? { x: 1000 + s.b.x + 40, y: 500 + s.b.y, w: s.b.w, h: s.b.h } : null))
		m.apply({ upserts: [{ ...s.c, data: { ...s.c.data, text: 'Umbenannt beim Ziehen, lang' } }] })
		assert.equal(orthogonal(pointsOf(m, s.d.id)), true)
	})

	test('AK11: a plan with 60 labels and 50 dependencies loads fast, every route as loaded in another order', () => {
		n = 0
		const items = [plan(30, 24)]
		const deps = []
		const bars = []
		for (let i = 0; i < 30; i++) {
			const a = bar(LONG + ' ' + i, (i * 3) % 7, 1, i)
			const b = bar('Zweiter Balken ' + i, 10 + (i % 5), 1, i)
			bars.push(a, b)
		}
		for (let i = 0; i < 50; i++) deps.push(dep(bars[(i * 2) % 60].id, bars[(i * 2 + 7) % 60].id))
		const m = assertFast(2000, () => load([...items, ...bars, ...deps]), { label: 'loading' }).result
		assert.equal(planViews(m, F).labels.length, 60)
		let clean = 0
		for (const d of deps) {
			assert.equal(orthogonal(pointsOf(m, d.id)), true)
			if (free(m, d.id)) clean++
		}
		assert.ok(clean >= 40, clean + ' of 50 routes run free of every label')
		const other = load([...items, ...deps.slice().reverse(), ...bars.slice().reverse()])
		for (const d of deps) assert.deepEqual(pointsOf(other, d.id), pointsOf(m, d.id))
		// a bar dragged through the plan: every route still equals a fresh model's
		// each try drags in a freshly loaded plan
		const dm = assertFast(2000, (dm) => {
			for (let i = 1; i <= 40; i++) dm.moveLocal([bars[0].id], 8, 4)
			return dm
		}, { setup: () => load([...items, ...bars, ...deps]), label: '40 drag steps' }).result
		dm.clearLocal()
		for (const d of deps) assert.deepEqual(pointsOf(dm, d.id), fresh(dm, d.id))
	})
})

describe('job 619 AK9: the ground of a label a dependency runs through', () => {
	/** A (row 0) → B (row 2), a straight line; C's text lies on it. */
	function scene(route = 'straight', fill = '#ffffff') {
		n = 0
		const a = bar('Kurz', 1, 2, 0)
		const b = bar('Nutzertests', 9, 4, 2)
		const c = bar('Ein langer Name daneben', 5, 1, 1)
		const other = bar('Noch ein langer Name', 1, 1, 3)
		const d = dep(a.id, b.id, route, { start: { item: a.id, ax: 1, ay: 0.5 }, end: { item: b.id, ax: 0, ay: 0.5 } })
		return { a, b, c, d, other, items: [plan(4, 16, { style: { fill } }), a, b, c, other, d] }
	}

	test('AK9: a straight dependency through a text: its text box, wider by GROUND_PAD each side, in the plan\'s fill; gone with the dependency', () => {
		const s = scene()
		const m = load(s.items)
		const v = planViews(m, F)
		const vc = v.items.get(s.c.id)
		assert.equal(lineCrosses(m.routeOf(s.d.id).geom.hitPts, vc.label), true, 'the line runs through the text of C')
		assert.deepEqual(vc.ground, {
			x: vc.label[0] + LABEL_CLEAR - GROUND_PAD, y: vc.label[1] + LABEL_CLEAR,
			w: vc.label[2] - vc.label[0] - 2 * LABEL_CLEAR + 2 * GROUND_PAD, h: 34, fill: '#ffffff',
		})
		assert.equal(v.items.get(s.other.id).mode, 'beside')
		assert.equal(v.items.get(s.other.id).ground, undefined)
		m.apply({ removes: [s.d.id] })
		assert.equal(planViews(m, F).items.get(s.c.id).ground, undefined)
	})

	test('a curved dependency counts too; an elbow one finds its way and leaves no ground; a recoloured plan gives its fill', () => {
		const curved = load(scene('curved', '#fff2b3').items)
		const g = [...planViews(curved, F).items.values()].map((x) => x.ground).filter(Boolean)
		assert.ok(g.length >= 1)
		for (const x of g) assert.match(x.fill, /^#[0-9a-f]{6}$/)
		assert.notEqual(g[0].fill, '#ffffff')
		const s = scene('elbow')
		const m = load(s.items)
		assert.equal(free(m, s.d.id), true)
		assert.deepEqual([...planViews(m, F).items.values()].filter((x) => x.ground), [])
	})

	test('a milestone\'s line under its bar, crossed by a dependency that leaves the bar downwards', () => {
		n = 0
		const host = bar('Ein Balken mit Namen', 2, 6, 0)
		const m1 = ms('Zwischenstand', 5, 0)
		const b = bar('Unten', 4, 3, 2)
		const d = dep(host.id, b.id, 'straight')
		const m = load([plan(), host, m1, b, d])
		const v = planViews(m, F)
		const vm = v.items.get(m1.id)
		assert.ok(vm.under)
		assert.equal(lineCrosses(m.routeOf(d.id).geom.hitPts, v.labels.find((l) => l.id === m1.id).rect), true, 'the line runs through the line under the bar')
		assert.deepEqual(vm.ground, { x: vm.under.x - GROUND_PAD, y: vm.under.y, w: vm.under.w + 2 * GROUND_PAD, h: vm.under.h, fill: '#ffffff' })
	})

	test('the plan "Website-Relaunch": the dependency under "Design-Freigabe" goes straight down behind the line under the bar, which gets its ground', () => {
		const b = websiteRelaunch()
		const m = load(b.items)
		const named = (text) => b.items.find((i) => i.data?.text === text)
		const from = named('Visuelles Design')
		const d = b.items.find((i) => i.t === 'connector' && i.data.start.item === from.id)
		const pts = pointsOf(m, d.id)
		// no loop around its own bar: right 5, down, into the successor
		assert.equal(pts.length, 8, String(pts))
		assert.equal(pts[2], pts[0] + LABEL_STUB)
		const v = planViews(m, b.id)
		const vm = v.items.get(named('Design-Freigabe').id)
		assert.ok(vm.under && vm.ground, 'the line under the bar has a ground')
		assert.deepEqual([vm.ground.x, vm.ground.y, vm.ground.w, vm.ground.h], [vm.under.x - GROUND_PAD, vm.under.y, vm.under.w + 2 * GROUND_PAD, vm.under.h])
		// the bar's own text beside it is not crossed: no ground
		assert.equal(v.items.get(from.id).mode, 'beside')
		assert.equal(v.items.get(from.id).ground, undefined)
	})

	test('lineCrosses: a slanted line through a corner region, along an edge, and past it', () => {
		const r = [0, 0, 10, 10]
		assert.equal(lineCrosses([-5, 5, 15, 5], r), true)
		assert.equal(lineCrosses([-5, -5, 15, 15], r), true)
		assert.equal(lineCrosses([-5, 0, 15, 0], r), false, 'along the top edge')
		assert.equal(lineCrosses([10, -5, 10, 15], r), false, 'along the right edge')
		assert.equal(lineCrosses([-5, 4, -1, 4, -1, 20], r), false)
		assert.equal(lineCrosses([12, -2, 20, 6], r), false)
		assert.equal(lineCrosses([8, -4, 14, 2], r), false, 'past the corner')
		assert.equal(lineCrosses([8, -1, 11, 2], r), true, 'through the corner')
	})
})

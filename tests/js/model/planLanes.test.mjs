/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 541 (design round 6b step 3: lanes on overlap in a project plan), the pure part
 * (model/planLanes.js):
 * - AK1 the lanes of a row: one bar, 8–19 Mar on 1–19 Mar (the later one in lane 2), three at once, end on start,
 *   equal x by y then id
 * - AK2–AK4 the ops: a second lane makes the row 136 with the bars at +16 and +72, the plan 56 higher and the row
 *   below 56 lower; free again: 80; three lanes 192; a row of its own height
 * - AK5 the ops set only x, y (with the same parent), h and data.lanes.<key>.h; the fix is idempotent
 * - AK7 a locked child that would move: no fix; milestones take no lane; a frame with lanes but no plan: none
 */
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { LANE_PITCH, barLanes, laneFixOps, laneOf, planLaneLayout } from '../../../src/model/planLanes.js'
import { laneBands, previewLanes } from '../../../src/model/lanes.js'
import { applyPatch } from '../../../src/model/paths.js'

const F = '01JA00000000000000000000F1'
const B1 = '01JA00000000000000000000B1'
const B2 = '01JA00000000000000000000B2'
const B3 = '01JA00000000000000000000B3'
const M1 = '01JA00000000000000000000M1'
const N1 = '01JA00000000000000000000N1'
const L = ['l00000001', 'l00000002', 'l00000003']
const NAMES = ['Test', 'Launch', 'After']

/** A Z1 plan at (100, 100): head 176 (x0 276), axis 64, rows Test, Launch, After of 80 (y 164, 244, 324), 12 weeks. */
const plan = (o = {}, h = [80, 80, 80]) => ({
	id: F, t: 'frame', x: 100, y: 100, w: 176 + 12 * 80, h: 64 + h.reduce((s, x) => s + x, 0), r: 0, z: 'a0', parent: null,
	data: { title: 'Plan', lanes: Object.fromEntries(L.map((k, i) => [k, { o: 'i' + i, h: h[i], t: NAMES[i] }])), tl: { start: '2027-01-04', unit: 'week', v: 2 } },
	style: { fill: '#ffffff' }, ...o,
})
/** A bar (relative to the plan) of row r (0 first) at +16, from unit u, w units wide. */
const bar = (id, r, u, w, o = {}) => ({
	id, t: 'shape', x: 176 + u * 80, y: 64 + r * 80 + 16, w: w * 80, h: 48, r: 0, z: 'b' + id.at(-1), parent: F,
	data: { kind: 'tlBar', text: 'Bar ' + id.at(-1) }, style: {}, ...o,
})
const ms = (r, o = {}) => ({ id: M1, t: 'shape', x: 176 + 5 * 80 + 29, y: 64 + r * 80 + 29, w: 22, h: 22, r: 0, z: 'm1', parent: F, data: { kind: 'tlMilestone', text: 'Go' }, style: {}, ...o })
const note = (r, o = {}) => ({ id: N1, t: 'sticky', x: 176 + 9 * 80, y: 64 + r * 80 + 10, w: 60, h: 60, r: 0, z: 'n1', parent: F, data: { text: '' }, style: {}, ...o })

function load(items) {
	const m = new SceneModel()
	m.load(items)
	return m
}
/** A new model with the patches of ops applied to a copy of m's items. */
function applyOps(m, ops) {
	const items = new Map([...m.ids()].map((id) => [id, structuredClone(m.get(id))]))
	for (const op of ops) applyPatch(items.get(op.id), op.p)
	return load([...items.values()])
}
const heights = (m) => laneBands(m.get(F)).map((b) => b.h)
const relY = (m, id) => m.abs(id).y - m.abs(F).y

describe('job 541: lanes on overlap (model/planLanes.js)', () => {
	test('AK1 the lanes of a row: greedy by x, y, id; as many lanes as bars run at the same time', () => {
		assert.deepEqual(barLanes([]), { n: 0, lane: new Map() })
		assert.equal(barLanes([{ id: 'a', x: 0, w: 80, y: 0 }]).n, 1)
		// "Schulung Redaktion" 1–19 Mar and "Nutzertests" 8–19 Mar: the later one in lane 2
		const two = barLanes([{ id: 'nutzer', x: 100, w: 160, y: 0 }, { id: 'schulung', x: 0, w: 240, y: 0 }])
		assert.equal(two.n, 2)
		assert.equal(two.lane.get('schulung'), 0)
		assert.equal(two.lane.get('nutzer'), 1)
		// three at once
		assert.equal(barLanes([{ id: 'a', x: 0, w: 300, y: 0 }, { id: 'b', x: 50, w: 300, y: 0 }, { id: 'c', x: 100, w: 300, y: 0 }]).n, 3)
		// end on start (and an overlap of 0.01) is none
		assert.equal(barLanes([{ id: 'a', x: 0, w: 80, y: 0 }, { id: 'b', x: 80, w: 80, y: 0 }]).n, 1)
		assert.equal(barLanes([{ id: 'a', x: 0, w: 80.01, y: 0 }, { id: 'b', x: 80, w: 80, y: 0 }]).n, 1)
		// A–B, C overlaps only B: two lanes, C back in lane 1 after A
		const abc = barLanes([{ id: 'a', x: 0, w: 100, y: 0 }, { id: 'b', x: 50, w: 200, y: 0 }, { id: 'c', x: 100, w: 50, y: 0 }])
		assert.equal(abc.n, 2)
		assert.equal(abc.lane.get('c'), 0)
		// equal x: the one higher up first, then by id
		const eq = barLanes([{ id: 'z', x: 0, w: 80, y: 10 }, { id: 'y', x: 0, w: 80, y: 20 }])
		assert.equal(eq.lane.get('z'), 0)
		const id = barLanes([{ id: 'q', x: 0, w: 80, y: 0 }, { id: 'p', x: 0, w: 80, y: 0 }])
		assert.equal(id.lane.get('p'), 0)
	})

	test('AK2 a second lane: the row 136, the bars at +16 and +72, the plan 56 higher, the row below 56 lower', () => {
		// B1 1–19 Mar-like (units 2–5) in Launch, B2 dropped on it (units 3–4, y as the drop left it)
		const m = load([plan(), bar(B1, 1, 2, 3), bar(B2, 1, 3, 2, { y: 64 + 80 + 30 }), ms(2), note(2), bar(B3, 0, 0, 2)])
		const r = laneFixOps(m, F)
		const n = applyOps(m, r.ops)
		assert.deepEqual(heights(n), [80, 136, 80])
		assert.equal(n.get(F).h, 64 + 80 + 136 + 80)
		assert.equal(relY(n, B1), 64 + 80 + 16)
		assert.equal(relY(n, B2), 64 + 80 + 16 + LANE_PITCH)
		assert.equal(LANE_PITCH, 56)
		assert.equal(relY(n, M1), 64 + 2 * 80 + 29 + 56, 'the milestone below moves with its row')
		assert.equal(relY(n, N1), 64 + 2 * 80 + 10 + 56, 'and so does a note')
		assert.equal(relY(n, B3), 64 + 16, 'the row above stays')
		assert.equal(n.get(B2).x, m.get(B2).x, 'x stays')
		assert.deepEqual(laneOf(n, F, B2), { lane: 2, n: 2, title: 'Launch' })
		// the inverse restores everything
		const back = applyOps(n, r.inverse)
		for (const id of [F, B1, B2, B3, M1, N1]) assert.deepEqual(back.get(id), m.get(id), id)
		// idempotent: nothing more to do
		assert.equal(laneFixOps(n, F), null)
	})

	test('AK3 the lane gets free: the row 80 again, the bar left at +16, the plan 56 lower', () => {
		const m = load([plan({}, [80, 136, 80]), bar(B1, 1, 2, 3), bar(B2, 0, 8, 1), ms(2, { y: 64 + 80 + 136 + 29 })])
		const n = applyOps(m, laneFixOps(m, F).ops)
		assert.deepEqual(heights(n), [80, 80, 80])
		assert.equal(n.get(F).h, 64 + 240)
		assert.equal(relY(n, B1), 64 + 80 + 16)
		assert.equal(relY(n, M1), 64 + 2 * 80 + 29)
		assert.equal(laneFixOps(n, F), null)
	})

	test('AK4 three overlapping bars: three lanes, 192 high (+16, +72, +128)', () => {
		const m = load([plan(), bar(B1, 1, 2, 4), bar(B2, 1, 3, 3), bar(B3, 1, 4, 3)])
		const n = applyOps(m, laneFixOps(m, F).ops)
		assert.deepEqual(heights(n), [80, 192, 80])
		assert.deepEqual([B1, B2, B3].map((id) => relY(n, id) - (64 + 80)), [16, 72, 128])
		assert.equal(planLaneLayout(n, F).rows[1].n, 3)
	})

	test('AK4 a row of its own height: 120 grows to 136; 200 holds two lanes and keeps its height, the lanes centred', () => {
		const m = load([plan({}, [80, 120, 80]), bar(B1, 1, 2, 3), bar(B2, 1, 3, 2)])
		assert.deepEqual(heights(applyOps(m, laneFixOps(m, F).ops)), [80, 136, 80])
		const k = load([plan({}, [80, 200, 80]), bar(B1, 1, 2, 3), bar(B2, 1, 3, 2)])
		const n = applyOps(k, laneFixOps(k, F).ops)
		assert.deepEqual(heights(n), [80, 200, 80])
		// pad (200 − 104) / 2 = 48
		assert.deepEqual([relY(n, B1), relY(n, B2)], [64 + 80 + 48, 64 + 80 + 48 + 56])
		// a row of its own height with one lane: nothing moves
		const one = load([plan({}, [80, 200, 80]), bar(B1, 1, 2, 3, { y: 64 + 80 + 7 })])
		assert.equal(laneFixOps(one, F), null)
	})

	test('AK5 the ops set only x, y (same parent), h and data.lanes.<key>.h', () => {
		const m = load([plan(), bar(B1, 1, 2, 3), bar(B2, 1, 3, 2), ms(2)])
		const r = laneFixOps(m, F)
		for (const op of r.ops) {
			assert.equal(op.o, 'patch')
			for (const k of Object.keys(op.p)) {
				if (op.id === F) assert.ok(k === 'h' || /^data\.lanes\.l[0-9a-z]{8}\.h$/.test(k), k)
				else assert.ok(['x', 'y', 'parent'].includes(k), k)
			}
			if (op.id !== F) assert.equal(op.p.parent, F)
		}
	})

	test('AK7 a locked child that would move: no fix; milestones take no lane; a frame with lanes but no plan: none', () => {
		const locked = load([plan(), bar(B1, 1, 2, 3), bar(B2, 1, 3, 2), ms(2, { lock: { by: 'x', at: 1 } })])
		assert.equal(laneFixOps(locked, F), null)
		const lockedPlan = load([plan({ lock: { by: 'x', at: 1 } }), bar(B1, 1, 2, 3), bar(B2, 1, 3, 2)])
		assert.equal(laneFixOps(lockedPlan, F), null)
		// a milestone on a bar: still one lane, nothing to do
		const msOnBar = load([plan(), bar(B1, 2, 4, 3), ms(2)])
		assert.equal(laneFixOps(msOnBar, F), null)
		const swim = plan()
		delete swim.data.tl
		assert.equal(planLaneLayout(load([swim, bar(B1, 1, 2, 3), bar(B2, 1, 3, 2)]), F), null)
		assert.equal(laneFixOps(load([swim]), F), null)
	})

	test('the preview of the heights (lanes.js previewLanes {heights}): the rows and the frame', () => {
		const it = plan()
		const p = previewLanes(it, { heights: { [L[1]]: 136 } })
		assert.equal(p.h, it.h + 56)
		assert.deepEqual(laneBands(p).map((b) => b.h), [80, 136, 80])
		assert.equal(it.data.lanes[L[1]].h, 80, 'the item stays')
	})
})

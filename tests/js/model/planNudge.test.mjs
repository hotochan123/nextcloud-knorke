/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 578 (arrow keys keep bars in their project plan), the pure part (model/planEdit.js planNudge, planPart):
 * - AK1 ↑ ↓ one bar or milestone a row, stopping at the first and the last row
 * - AK2 several: each a row, none when one is in the first (last) row already
 * - AK3 ← → all one unit, none when one would leave the axis
 * - AK4 rows of different heights: the box lies whole in the new row
 * - Risiken: bars of two plans, a bar that lies outside the rows already, a rotated bar, a plan dragged along
 */
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { planNudge, planPart } from '../../../src/model/planEdit.js'

const F = '01JA00000000000000000000F1'
const G = '01JA00000000000000000000F2'
const B1 = '01JA00000000000000000000B1'
const B2 = '01JA00000000000000000000B2'
const M1 = '01JA00000000000000000000M1'
const N = '01JA00000000000000000000N1'
const L = ['l00000001', 'l00000002', 'l00000003']

/** A Z1 plan at (100, 100): head 176 (x0 = 276), axis 64, rows of the heights hs (y 164, …), twelve weeks of 80 (end 1236). */
const plan = (hs = [80, 80, 80], o = {}) => ({
	id: F, t: 'frame', x: 100, y: 100, w: 176 + 12 * 80, h: 64 + hs.reduce((s, v) => s + v, 0), r: 0, z: 'a0', parent: null,
	data: { title: 'Plan', lanes: Object.fromEntries(hs.map((h, i) => [L[i], { o: 'i' + i, h, t: 'Row ' + (i + 1) }])), tl: { start: '2027-01-04', unit: 'week', v: 2 } },
	style: { fill: '#ffffff' }, ...o,
})
/** A bar at relative (x, y), 48 high. */
const bar = (id, x, y, w = 160, o = {}) => ({ id, t: 'shape', x, y, w, h: 48, r: 0, z: 'b' + id.at(-1), parent: F, data: { kind: 'tlBar', text: id }, style: {}, ...o })
const ms = (id, x, y) => ({ id, t: 'shape', x, y, w: 22, h: 22, r: 0, z: 'm' + id.at(-1), parent: F, data: { kind: 'tlMilestone', text: 'Go' }, style: {} })
const note = { id: N, t: 'sticky', x: 2000, y: 0, w: 200, h: 200, r: 0, z: 'z1', parent: null, data: { text: 'n' }, style: {} }

function load(items) {
	const m = new SceneModel()
	m.load(items)
	return m
}
const dy = (m, ids, uy) => {
	const r = planNudge(m, ids, 0, uy)
	return r === null ? null : r.moves === null ? 'stop' : ids.filter((id) => r.moves.has(id)).map((id) => r.moves.get(id).dy)
}
const dx = (m, ids, ux) => {
	const r = planNudge(m, ids, ux, 0)
	return r === null ? null : r.moves === null ? 'stop' : ids.filter((id) => r.moves.has(id)).map((id) => r.moves.get(id).dx)
}

describe('job 578: arrow keys on bars and milestones of a plan (planNudge)', () => {
	test('AK1 ↑ ↓: a bar in row 2 of 3 goes a row; in the last (first) row nothing moves; a milestone alike', () => {
		const m = load([plan(), bar(B1, 176 + 80, 64 + 80 + 16), ms(M1, 176 + 29, 64 + 29)])
		assert.deepEqual(dy(m, [B1], 1), [80])
		assert.deepEqual(dy(m, [B1], -1), [-80])
		const low = load([plan(), bar(B1, 176 + 80, 64 + 160 + 16)])
		assert.equal(dy(low, [B1], 1), 'stop', 'the last row')
		const top = load([plan(), bar(B1, 176 + 80, 64 + 16)])
		assert.equal(dy(top, [B1], -1), 'stop', 'the first row')
		assert.deepEqual(dy(m, [M1], 1), [80], 'a milestone')
		assert.equal(dy(m, [M1], -1), 'stop')
	})

	test('AK2 several: each a row; one in the last (first) row stops them all', () => {
		const two = load([plan([80, 80]), bar(B1, 176, 64 + 16), bar(B2, 176 + 240, 64 + 80 + 16)])
		assert.equal(dy(two, [B1, B2], 1), 'stop')
		assert.equal(dy(two, [B1, B2], -1), 'stop')
		const three = load([plan(), bar(B1, 176, 64 + 16), bar(B2, 176 + 240, 64 + 80 + 16)])
		assert.deepEqual(dy(three, [B1, B2], 1), [80, 80])
		assert.equal(dy(three, [B1, B2], -1), 'stop')
	})

	test('AK3 ← →: all one unit; a bar ending at (or less than a unit before) the end of the plan stops them all, the start alike', () => {
		const m = load([plan(), bar(B1, 176 + 80, 64 + 16), bar(B2, 176 + 240, 64 + 80 + 16), ms(M1, 176 + 400 + 29, 64 + 29)])
		assert.deepEqual(dx(m, [B1, B2, M1], 1), [80, 80, 80])
		assert.deepEqual(dx(m, [B1, B2, M1], -1), [-80, -80, -80])
		const end = load([plan(), bar(B1, 176 + 80, 64 + 16), bar(B2, 176 + 10 * 80, 64 + 80 + 16), ms(M1, 176 + 29, 64 + 29)])
		assert.equal(dx(end, [B1, B2, M1], 1), 'stop', 'B2 ends at the end')
		const near = load([plan(), bar(B1, 176 + 80, 64 + 16), bar(B2, 176 + 10 * 80 - 30, 64 + 80 + 16)])
		assert.equal(dx(near, [B1, B2], 1), 'stop', 'no partial step')
		const start = load([plan(), bar(B1, 176, 64 + 16), bar(B2, 176 + 240, 64 + 80 + 16)])
		assert.equal(dx(start, [B1, B2], -1), 'stop')
		assert.deepEqual(dx(start, [B1, B2], 1), [80, 80])
		const stone = load([plan(), bar(B1, 176 + 240, 64 + 16), ms(M1, 176 + 29, 64 + 29)])
		assert.equal(dx(stone, [B1, M1], -1), 'stop', 'the milestone\'s centre would leave the axis')
	})

	test('AK4 rows of different heights: the box lies whole in the new row, its distance to the middle kept where it fits', () => {
		// row 1: 80 (164–244), row 2: 136 (244–380), row 3: 80 (380–460); a bar 40 below the middle of row 2
		const m = load([plan([80, 136, 80]), bar(B1, 176, 64 + 80 + 84)])
		const down = planNudge(m, [B1], 0, 1).moves.get(B1).dy
		assert.equal(100 + 64 + 80 + 84 + down, 380 + 32, 'kept in row 3: its bottom on the row\'s bottom')
		const up = planNudge(m, [B1], 0, -1).moves.get(B1).dy
		assert.equal(100 + 64 + 80 + 84 + up, 164 + 32, 'kept in row 1')
		const mid = load([plan([80, 136, 80]), bar(B1, 176, 64 + 16)])
		assert.equal(100 + 64 + 16 + planNudge(mid, [B1], 0, 1).moves.get(B1).dy, 244 + 44, 'from the middle to the middle')
	})

	test('other items take no shift; without a bar or milestone of a plan: null', () => {
		const m = load([plan(), bar(B1, 176 + 80, 64 + 16), note])
		const r = planNudge(m, [B1, N], 1, 0)
		assert.deepEqual([...r.moves.keys()], [B1])
		assert.equal(planNudge(m, [N], 1, 0), null)
		assert.equal(planNudge(m, [F], 0, 1), null, 'the plan itself')
		assert.equal(planPart(m, N), null)
		assert.equal(planPart(m, B1).g.it.id, F)
	})

	test('Risiken: two plans each by its own; a bar outside the rows comes back; a rotated bar or one outside a plan is no part', () => {
		const second = { ...plan([80, 80]), id: G, x: 100, y: 1000, z: 'a1' }
		const m = load([plan(), second, bar(B1, 176, 64 + 16), bar(B2, 176, 64 + 80 + 16, 160, { parent: G })])
		assert.equal(dy(m, [B1, B2], 1), 'stop', 'B2 is in the last row of its plan')
		assert.deepEqual(dy(m, [B1, B2], -1), 'stop', 'B1 is in the first row of its plan')
		assert.deepEqual(dx(m, [B1, B2], 1), [80, 80])
		// a child of the plan 500 below its rows and right of its end (the old bug)
		const out = load([plan(), bar(B1, 176 + 12 * 80 + 300, 64 + 240 + 500)])
		const up = planNudge(out, [B1], 0, -1).moves.get(B1).dy
		const y = 100 + 64 + 240 + 500 + up
		assert.ok(y >= 244 && y + 48 <= 324, 'into row 2: ' + y)
		assert.equal(dy(out, [B1], 1), 'stop')
		assert.equal(dx(out, [B1], 1), 'stop', 'not further out')
		assert.deepEqual(dx(out, [B1], -1), [-80], 'back toward the plan')
		const rot = load([plan(), bar(B1, 176, 64 + 16, 160, { r: 30 }), bar(B2, 500, 500, 160, { parent: null })])
		assert.equal(planNudge(rot, [B1, B2], 0, 1), null)
	})
})

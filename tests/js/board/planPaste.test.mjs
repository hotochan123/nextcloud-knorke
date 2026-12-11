/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 581: pasted and duplicated bars and milestones of a project plan.
 * - AK6: Ctrl+D on a bar lying on days: the copy on the same days in the same plan, the row takes two lanes; one undo
 * - AK7: a bar pasted at the pointer between two rows: on a unit line, on the axis, centred in a row
 * - AK8: Ctrl+D on a milestone: one unit to the right, a second copy one more
 * - AK9: a bar pasted on the free board lies where it was pasted
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as actions from '../../../src/board/actions.js'
import { LANE_PITCH } from '../../../src/model/planLanes.js'
import { ID } from './fakes.mjs'
import { open, sent, state } from './pasteHarness.mjs'

const F = ID('F1')
const B1 = ID('B1')
const M1 = ID('M1')
const L = ['l00000001', 'l00000002', 'l00000003']
const X0 = 176

/** A Z1 plan at (0, 0): head 176, axis 64, three rows of 80, 12 weeks from Monday 2030-01-07. */
const plan = (extra = {}) => ({
	id: F, t: 'frame', x: 0, y: 0, w: X0 + 12 * 80, h: 64 + 240, r: 0, z: 'a0', parent: null,
	data: { title: 'Plan', lanes: Object.fromEntries(L.map((k, i) => [k, { o: 'i' + i, h: 80, t: 'Row ' + (i + 1) }])), tl: { start: '2030-01-07', unit: 'week', v: 2 } },
	style: { fill: '#ffffff' }, group: null, lock: null, ...extra,
})
/** A bar of two weeks in row 1, centred in it. */
const bar = (extra = {}) => ({ id: B1, t: 'shape', x: X0 + 80, y: 64 + 16, w: 160, h: 48, r: 0, z: 'b1', parent: F, data: { kind: 'tlBar', text: 'Build' }, style: {}, group: null, lock: null, ...extra })
/** A milestone in the middle of unit 0, row 2. */
const ms = (extra = {}) => ({ id: M1, t: 'shape', x: X0 + 40 - 11, y: 64 + 80 + 29, w: 22, h: 22, r: 0, z: 'm1', parent: F, data: { kind: 'tlMilestone', text: 'Go' }, style: {}, group: null, lock: null, ...extra })
const one = (data, w, h) => ({ knorke: 1, board: 99, origin: [0, 0], tags: [], items: [{ id: ID('X1'), t: 'shape', x: 0, y: 0, w, h, r: 0, parent: null, data, style: {}, group: null }] })

test('AK6: Ctrl+D on a bar that lies on days: the copy on the same days in the same plan, the row takes two lanes; one undo takes it all back', async () => {
	// 30 right of a unit line: 20 aside would round to the next line and change its dates
	const h = await open([plan(), bar({ x: X0 + 80 + 30 })])
	const before = state(h)
	h.s.select([B1])
	h.s.duplicate()
	const ops = await sent(h, 0)
	const put = ops.find((o) => o.o === 'put')
	assert.deepEqual([put.p.parent, put.p.x, put.p.w], [F, X0 + 110, 160])
	const a = h.srv.live.get(B1)
	const b = h.srv.live.get(put.id)
	assert.equal(a.x, b.x)
	assert.equal(Math.abs(a.y - b.y), LANE_PITCH)
	// both in row 1, which grew by a lane
	assert.equal(h.srv.live.get(F).data.lanes[L[0]].h, 80 + LANE_PITCH)
	assert.ok(Math.max(a.y, b.y) + 48 <= 64 + 80 + LANE_PITCH)
	assert.deepEqual(h.s.selection, [put.id])
	assert.equal(h.s.undoStack.done.length, 1)
	h.s.undo()
	await sent(h, 0)
	assert.deepEqual(state(h), before)
})

test('AK7: a bar pasted at the pointer between two rows and beside a unit line: on a unit line of the axis, centred in a row', async () => {
	const h = await open([plan()])
	// the border of rows 1 and 2 (y 144), its left edge 25 right of unit 3
	const r = actions.pasteItems(h.model, one({ kind: 'tlBar', text: 'B' }, 160, 48), { at: { x: X0 + 3 * 80 + 25 + 80, y: 64 + 80 }, board: 7 })
	const p = r.ops[0].p
	assert.equal(p.parent, F)
	assert.equal((p.x - X0) % 80, 0)
	assert.ok(p.x >= X0 && p.x + p.w <= X0 + 12 * 80)
	assert.ok([0, 1, 2].some((k) => p.y === 64 + k * 80 + 16), 'centred in a row: ' + p.y)
	// past the end and below the last row: kept on the axis, in the last row
	const e = actions.pasteItems(h.model, one({ kind: 'tlBar', text: 'B' }, 160, 48), { at: { x: X0 + 12 * 80 - 20, y: 64 + 240 - 5 }, board: 7 }).ops[0].p
	assert.deepEqual([e.parent, e.x, e.y], [F, X0 + 10 * 80, 64 + 160 + 16])
})

test('AK8: Ctrl+D on a milestone: the copy one unit to the right in its row, a second copy of the original one more', async () => {
	const h = await open([plan(), ms()])
	h.s.select([M1])
	h.s.duplicate()
	const first = (await sent(h, 0)).find((o) => o.o === 'put')
	assert.deepEqual([first.p.parent, first.p.x, first.p.y], [F, X0 + 40 - 11 + 80, 64 + 80 + 29])
	const n = h.tr.calls.length
	h.s.select([M1])
	h.s.duplicate()
	const second = (await sent(h, n)).find((o) => o.o === 'put')
	assert.deepEqual([second.p.parent, second.p.x, second.p.y], [F, X0 + 40 - 11 + 160, 64 + 80 + 29])
	// two milestones pasted at once onto one spot part too
	const two = one({ kind: 'tlMilestone', text: 'a' }, 22, 22)
	two.items.push({ ...two.items[0], id: ID('X2') })
	const r = actions.pasteItems(h.model, two, { at: { x: X0 + 5 * 80 + 40, y: 64 + 40 }, board: 7 })
	assert.deepEqual(r.ops.map((o) => o.p.x), [X0 + 5 * 80 + 29, X0 + 6 * 80 + 29])
})

test('AK9: a bar pasted on the free board lies where it was pasted, as before', async () => {
	const h = await open([plan()])
	const p = actions.pasteItems(h.model, one({ kind: 'tlBar', text: 'B' }, 160, 48), { at: { x: 3000, y: 3000 }, board: 7 }).ops[0].p
	assert.deepEqual([p.parent, p.x, p.y], [null, 2920, 2976])
})

test('round 1: where the lanes cannot be laid (a locked bar below, a locked plan) the copy of a bar still shows: its days, its row, 20 lower (in the last part of a row: higher)', async () => {
	const locked = bar({ id: ID('B2'), y: 64 + 80 + 16, z: 'b2', lock: { by: 'x' } })
	for (const items of [[plan(), bar(), locked], [plan({ lock: { by: 'x' } }), bar()]]) {
		const h = await open(items)
		h.s.select([B1])
		h.s.duplicate()
		const ops = await sent(h, 0)
		assert.deepEqual(ops.map((o) => o.o), ['put'], 'no lane fix went out')
		const a = h.srv.live.get(B1)
		const b = h.srv.live.get(ops[0].id)
		assert.deepEqual([b.parent, b.x, b.w], [F, a.x, a.w])
		assert.equal(b.y, a.y + 20)
		assert.ok(b.y + 24 < 64 + 80, 'its centre in row 1')
	}
	// a bar low in the last row: the copy goes up, never out of the plan
	const low = await open([plan({ lock: { by: 'x' } }), bar({ y: 64 + 160 + 30 })])
	low.s.select([B1])
	low.s.duplicate()
	const put = (await sent(low, 0))[0]
	assert.deepEqual([put.p.x, put.p.y], [X0 + 80, 64 + 160 + 10])
})

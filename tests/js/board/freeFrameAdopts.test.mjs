/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 668: a frame made on the free board (not in a frame) with a click or tap of the frame tool
 * (frame, swimlanes, project plan, chronology), from the gallery "Insert" (root) or as a template takes in
 * the free notes, shapes and texts completely inside it, by the rule of a dragged frame and of an inner
 * frame since job 666 (groups only whole, bars and events stay, depth); one undo takes the frame and the
 * adoption back; what lies only partly inside stays free. Existing boards stay as they are.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createItem, pasteAdopts, pasteItems } from '../../../src/board/actions.js'
import { templatePayload } from '../../../src/board/templates.js'
import { planSetup } from '../../../src/model/startSetup.js'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { ID, frame, shape, sticky, textItem } from './fakes.mjs'

const F = ID('F1')
const N = '01JN0000000000000000000099'
const A = ID(1)
const B = ID(2)
const C = ID(3)
const D = ID(4)
const E = ID(5)
const P = ID('P1')
const AT = { x: 3000, y: 3000 }
const PLAN = { t: 'frame', at: AT, lanes: ['Row 1', 'Row 2', 'Row 3'], tl: { start: '2026-12-14', unit: 'week', v: 2 } }

function model(items) {
	const m = new SceneModel()
	m.load(items)
	return m
}

/** Applies puts, patches and removes to the model. */
function applyOps(m, ops) {
	for (const op of ops) {
		if (op.o === 'put') m.apply({ upserts: [{ id: op.id, t: op.t, ...op.p }], removes: [] })
		else if (op.o === 'remove') m.apply({ upserts: [], removes: [op.id] })
		else if (op.o === 'patch') m.apply({ upserts: [{ ...m.get(op.id), ...op.p }], removes: [] })
	}
}

/** The state of the items that matter: id → [parent, abs x, abs y]. */
function state(m, ids) {
	return Object.fromEntries(ids.filter((id) => m.has(id)).map((id) => [id, [m.get(id).parent ?? null, m.abs(id).x, m.abs(id).y]]))
}

/** The absolute box the intent's new frame gets on an empty board. */
function boxOf(intent) {
	const p = createItem(model([]), intent, () => 'probe', () => 0.5).ops[0].p
	return { x: p.x, y: p.y, w: p.w, h: p.h, parent: p.parent }
}

for (const [name, intent] of [
	['a plain frame', { t: 'frame', at: AT }],
	['swimlanes', { t: 'frame', at: AT, lanes: ['Lane 1', 'Lane 2', 'Lane 3'] }],
	['a project plan', PLAN],
	['a chronology', { t: 'frame', at: AT, ch: { start: '2016', unit: 'year', scale: 'lens', v: 2 } }],
	['a project plan from the gallery (root)', { ...PLAN, root: true }],
]) {
	test(`AK1/AK2 a click with the tool on the free board: ${name} takes in note, shape and text completely inside, a half inside note and a note of another frame stay`, () => {
		const b = boxOf(intent)
		assert.equal(b.parent, null, 'the new frame lies on the board')
		const mid = b.y + b.h / 2 - 20
		const m = model([
			frame(F, { x: b.x + b.w + 400, y: b.y, w: 400, h: 400, z: 'a1' }),
			sticky(A, { x: b.x + 20, y: mid, w: 40, h: 40, z: 'i1' }),
			shape(B, { x: b.x + 100, y: mid, w: 40, h: 40, z: 'i2' }),
			textItem(C, { x: b.x + 180, y: mid, w: 60, h: 28.8, z: 'i3' }),
			sticky(D, { x: b.x + b.w - 20, y: mid, w: 40, h: 40, z: 'i4' }),
			sticky(E, { x: 10, y: 10, w: 40, h: 40, parent: F, z: 'i5' }),
		])
		const r = createItem(m, intent, () => N, () => 0.5)
		assert.equal(r.ops[0].p.parent, null)
		const patches = r.ops.filter((o) => o.o === 'patch')
		assert.deepEqual(patches.map((o) => o.id).sort(), [A, B, C].sort())
		assert.ok(patches.every((o) => o.p.parent === N))
		const before = state(m, [A, B, C, D, E])
		applyOps(m, r.ops)
		const after = state(m, [A, B, C, D, E])
		for (const id of [A, B, C, D, E]) {
			assert.deepEqual(after[id].slice(1), before[id].slice(1), 'nothing moves on the screen')
		}
		assert.equal(after[D][0], null, 'half inside: stays free')
		assert.equal(after[E][0], F, 'a note of another frame stays there')
		// it travels with the new frame
		applyOps(m, [{ o: 'patch', id: N, p: { x: b.x + 500, y: b.y, parent: null } }])
		assert.equal(m.abs(A).x, before[A][1] + 500)
		assert.equal(m.abs(D).x, before[D][1])
	})
}

test('AK2 on the free board swimlanes and a project plan do not take in a free frame completely inside; a plain frame does', () => {
	const G = ID('G1')
	for (const [extra, takes] of [[{ lanes: ['L1', 'L2'] }, false], [{ lanes: PLAN.lanes, tl: PLAN.tl }, false], [{}, true]]) {
		const intent = { t: 'frame', at: AT, ...extra }
		const b = boxOf(intent)
		const m = model([frame(G, { x: b.x + 10, y: b.y + 10, w: 100, h: 100, z: 'a2' })])
		const r = createItem(m, intent, () => N, () => 0.5)
		assert.equal(r.ops.some((o) => o.o === 'patch' && o.id === G), takes, JSON.stringify(extra))
	}
})

test('AK3 a plan made by a click over free notes, its start card makes it 4 weeks: the notes no longer on it go back to the board at their place; undo again', () => {
	const b = boxOf(PLAN)
	const m = model([
		sticky(A, { x: b.x + 230, y: b.y + 60, w: 100, h: 100, z: 'i1' }),
		sticky(B, { x: b.x + b.w - 250, y: b.y + 60, z: 'i2' }),
	])
	const r = createItem(m, PLAN, () => N, () => 0.5)
	applyOps(m, r.ops)
	assert.deepEqual([A, B].map((id) => m.get(id).parent), [N, N], 'both taken in')
	const placed = state(m, [A, B])
	const s = planSetup(m, N, { start: '2026-12-14', unit: 'week', length: 4 })
	applyOps(m, s.ops)
	assert.ok(m.abs(N).w < b.w, 'the plan got narrower')
	const now = state(m, [A, B])
	assert.equal(now[A][0], N, 'A (on the plan) stays')
	assert.deepEqual(now[B], [null, placed[B][1], placed[B][2]], 'B goes back to the board, at its place')
	applyOps(m, s.inverse)
	assert.deepEqual(state(m, [A, B]), placed, 'undo: back on the plan')
})

test('AK4 Kanban inserted on the free board: a free note inside "To do" lies on it, one between two columns stays free, a note in a frame stays there; undo in one step', () => {
	const payload = templatePayload('kanban')
	const at = { x: 3000, y: 3000 }
	const ids = () => ((n) => () => '01JN0000000000000000000' + String(n++).padStart(3, '0'))(100)
	const probe = pasteItems(model([]), payload, { at, board: 1 }, ids())
	const roots = probe.ops.filter((o) => o.o === 'put' && o.t === 'frame' && probe.selectIds.includes(o.id))
	assert.equal(roots.length, 3)
	assert.ok(roots.every((o) => o.p.parent === null), 'the three columns lie on the board')
	const todo = roots.slice().sort((a, b) => a.p.x - b.p.x)[0]
	const m = model([
		sticky(A, { x: todo.p.x + 300, y: todo.p.y + 700, z: 'i1' }),
		sticky(B, { x: todo.p.x + todo.p.w + 10, y: todo.p.y + 700, w: 60, h: 60, z: 'i2' }),
		frame(F, { x: todo.p.x - 2000, y: todo.p.y, w: 400, h: 400, z: 'a1' }),
		sticky(C, { x: 10, y: 10, parent: F, z: 'i3' }),
	])
	const start = state(m, [A, B, C])
	const r = pasteAdopts(m, pasteItems(m, payload, { at, board: 1 }, ids()))
	const patches = r.ops.filter((o) => o.o === 'patch')
	assert.deepEqual(patches, [{ o: 'patch', id: A, p: { x: 300, y: 700, parent: todo.id } }])
	assert.deepEqual(r.inverse[0], { o: 'patch', id: A, p: { x: start[A][1], y: start[A][2], parent: null } }, 'its inverse runs before the removes')
	applyOps(m, r.ops)
	assert.deepEqual([m.get(A).parent, m.get(B).parent, m.get(C).parent], [todo.id, null, F])
	applyOps(m, r.inverse)
	assert.deepEqual(state(m, [A, B, C]), start)
	assert.equal(m.has(todo.id), false)
})

test('AK5 the rule of a dragged frame on the free board: a group half inside stays whole, a bar of a free plan stays, a free plan inside is not taken by swimlanes', () => {
	const b = boxOf({ t: 'frame', at: AT })
	const g = '01JN00000000000000000000G1'
	let m = model([
		sticky(A, { x: b.x + 20, y: b.y + 40, w: 60, h: 60, group: g, z: 'i1' }),
		sticky(B, { x: b.x + b.w + 50, y: b.y + 40, group: g, z: 'i2' }),
		sticky(C, { x: b.x + 300, y: b.y + 40, w: 60, h: 60, z: 'i3' }),
	])
	let r = createItem(m, { t: 'frame', at: AT }, () => N)
	assert.deepEqual(r.ops.filter((o) => o.o === 'patch').map((o) => o.id), [C], 'the group stays free')
	// a whole group inside is taken in as a whole
	m = model([
		sticky(A, { x: b.x + 20, y: b.y + 40, w: 60, h: 60, group: g, z: 'i1' }),
		sticky(B, { x: b.x + 120, y: b.y + 40, w: 60, h: 60, group: g, z: 'i2' }),
	])
	r = createItem(m, { t: 'frame', at: AT }, () => N)
	assert.deepEqual(r.ops.filter((o) => o.o === 'patch').map((o) => o.id).sort(), [A, B].sort())
	// a bar of a free project plan inside the new frame stays in its plan; the plan itself is taken by a plain frame
	const lanes = { l0000000a: { o: 'i1', h: 300 } }
	m = model([
		frame(P, { x: b.x + 10, y: b.y + 10, w: 400, h: 340, z: 'a2', data: { title: '', lanes, tl: { start: '2026-12-14', unit: 'week', v: 2 } } }),
		{ id: A, t: 'shape', x: 200, y: 80, w: 100, h: 40, r: 0, z: 'b1', parent: P, data: { kind: 'tlBar', text: 'Build' }, style: {}, group: null, lock: null },
	])
	r = createItem(m, { t: 'frame', at: AT }, () => N)
	assert.equal(r.ops.some((o) => o.o === 'patch' && o.id === A), false, 'the bar stays')
})

test('AK6 undo of a click on the free board: the frame goes, every note is free again at its place, in one step; redo again', () => {
	const b = boxOf({ t: 'frame', at: AT, lanes: ['L1', 'L2', 'L3'] })
	const m = model([sticky(A, { x: b.x + 20, y: b.y + 40 }), sticky(B, { x: b.x + 400, y: b.y + 100, z: 'i2' })])
	const start = state(m, [A, B])
	const r = createItem(m, { t: 'frame', at: AT, lanes: ['L1', 'L2', 'L3'] }, () => N, () => 0.5)
	assert.equal(r.inverse.at(-1).o, 'remove', 'the patches run before the remove')
	assert.equal(r.inverse.length, 3)
	applyOps(m, r.ops)
	assert.deepEqual([m.get(A).parent, m.get(B).parent], [N, N])
	applyOps(m, r.inverse)
	assert.equal(m.has(N), false)
	assert.deepEqual(state(m, [A, B]), start)
	applyOps(m, r.ops)
	assert.deepEqual([m.get(A).parent, m.get(B).parent], [N, N])
})

test('AK8 an existing board with free notes over a frame stays as it is: loading makes no op, only a new frame adopts', () => {
	const items = [frame(F, { x: 0, y: 0, w: 800, h: 600 }), sticky(A, { x: 100, y: 100, z: 'i1' })]
	const m = model(items)
	assert.equal(m.get(A).parent, null, 'loaded as it is: the note stays free over the frame')
	// only a new frame adopts: a new note takes in nothing
	const r = createItem(m, { t: 'sticky', at: { x: 3000, y: 3000 } }, () => N)
	assert.deepEqual(r.ops.map((o) => o.o), ['put'], 'a new note adopts nothing')
})

test('review round 1: a locked free note and a group with a locked member completely inside stay free (no patch the server would refuse, no "locked item skipped" on undo)', () => {
	const b = boxOf({ t: 'frame', at: AT })
	const g = '01JN00000000000000000000G3'
	const lock = { by: 'pidmoderator0001', name: 'Mo' }
	const m = model([
		sticky(A, { x: b.x + 20, y: b.y + 40, w: 60, h: 60, lock, z: 'i1' }),
		sticky(B, { x: b.x + 120, y: b.y + 40, w: 60, h: 60, group: g, z: 'i2' }),
		sticky(C, { x: b.x + 220, y: b.y + 40, w: 60, h: 60, group: g, lock, z: 'i3' }),
		sticky(D, { x: b.x + 320, y: b.y + 40, w: 60, h: 60, z: 'i4' }),
	])
	const r = createItem(m, { t: 'frame', at: AT }, () => N)
	assert.deepEqual(r.ops.filter((o) => o.o === 'patch').map((o) => o.id), [D], 'only the unlocked free note')
	assert.deepEqual(r.inverse.map((o) => o.id), [D, N])
})

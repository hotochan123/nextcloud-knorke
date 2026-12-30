/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 666: a new inner frame takes in the items of its outer frame that lie completely inside it,
 * also when made with a click of the tool (no dragged box) and as a template's frame (Kanban, …), by the
 * rule of a dragged frame (job 290: same parent, groups only whole, bars and events stay, depth); one
 * undo takes the frame and the adoption back. (Job 668: on the free board too, freeFrameAdopts.test.mjs.)
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { adoptInto, createItem, pasteAdopts, pasteItems } from '../../../src/board/actions.js'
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
const P = ID('P1')
const AT = { x: 3000, y: 3000 }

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

const outer = () => frame(F, { x: 0, y: 0, w: 6000, h: 6000, z: 'a1' })

/** The absolute box the intent's new frame gets in an outer frame F alone. */
function boxOf(intent) {
	const p = createItem(model([outer()]), intent, () => 'probe', () => 0.5).ops[0].p
	return { x: p.x, y: p.y, w: p.w, h: p.h, parent: p.parent }
}

for (const [name, intent] of [
	['a plain frame', { t: 'frame', at: AT }],
	['swimlanes', { t: 'frame', at: AT, lanes: ['Lane 1', 'Lane 2', 'Lane 3'] }],
	['a project plan', { t: 'frame', at: AT, lanes: ['Row 1', 'Row 2', 'Row 3'], tl: { start: '2026-12-14', unit: 'week', v: 2 } }],
]) {
	test(`AK1/AK2 a click with the tool in a frame: ${name} takes in note, shape and text completely inside, a half inside note stays`, () => {
		const b = boxOf(intent)
		assert.equal(b.parent, F, 'the new frame lies in F')
		const m = model([
			outer(),
			sticky(A, { x: b.x + 20, y: b.y + 40, parent: F, z: 'i1' }),
			shape(B, { x: b.x + b.w - 220, y: b.y + b.h - 140, parent: F, z: 'i2' }),
			textItem(C, { x: b.x + 250, y: b.y + 60, parent: F, z: 'i3' }),
			sticky(D, { x: b.x + b.w - 100, y: b.y + 40, parent: F, z: 'i4' }),
		])
		const r = createItem(m, intent, () => N, () => 0.5)
		const patches = r.ops.filter((o) => o.o === 'patch')
		assert.deepEqual(patches.map((o) => o.id).sort(), [A, B, C].sort())
		assert.ok(patches.every((o) => o.p.parent === N))
		assert.deepEqual(patches.find((o) => o.id === A).p, { x: 20, y: 40, parent: N })
		const before = state(m, [A, B, C, D])
		applyOps(m, r.ops)
		const after = state(m, [A, B, C, D])
		for (const id of [A, B, C, D]) {
			assert.deepEqual(after[id].slice(1), before[id].slice(1), 'nothing moves on the screen')
		}
		assert.equal(after[D][0], F, 'half inside: stays with the outer frame')
		// it travels with the new frame
		applyOps(m, [{ o: 'patch', id: N, p: { x: b.x + 500, y: b.y, parent: F } }])
		assert.equal(m.abs(A).x, before[A][1] + 500)
		assert.equal(m.abs(D).x, before[D][1])
	})
}

test('AK2 swimlanes and a project plan made by a click do not take in a frame of F; a plain frame does', () => {
	const G = ID('G1')
	for (const [lanes, takes] of [[['L1', 'L2'], false], [null, true]]) {
		const b = boxOf({ t: 'frame', at: AT, lanes })
		const m = model([outer(), frame(G, { x: b.x + 10, y: b.y + 10, w: 100, h: 100, parent: F, z: 'a2' })])
		const r = createItem(m, { t: 'frame', at: AT, lanes }, () => N, () => 0.5)
		assert.equal(r.ops.some((o) => o.o === 'patch' && o.id === G), takes)
	}
})

test('AK3 dragging out a frame in a frame takes in as before', () => {
	const m = model([outer(), sticky(A, { x: 100, y: 100, parent: F })])
	const r = createItem(m, { t: 'frame', rect: { x: 50, y: 50, w: 600, h: 600 } }, () => N)
	assert.deepEqual(r.ops.slice(1), [{ o: 'patch', id: A, p: { x: 50, y: 50, parent: N } }])
})

test('AK5 the rule of a moved frame: a group half inside stays whole, a bar of a plan in F stays, too deep takes in nothing', () => {
	const b = boxOf({ t: 'frame', at: AT })
	const g = '01JN00000000000000000000G1'
	let m = model([
		outer(),
		sticky(A, { x: b.x + 20, y: b.y + 40, parent: F, group: g, z: 'i1' }),
		sticky(B, { x: b.x + b.w + 50, y: b.y + 40, parent: F, group: g, z: 'i2' }),
		sticky(C, { x: b.x + 300, y: b.y + 40, parent: F, z: 'i3' }),
	])
	let r = createItem(m, { t: 'frame', at: AT }, () => N)
	assert.deepEqual(r.ops.filter((o) => o.o === 'patch').map((o) => o.id), [C], 'the group stays with F')
	// a bar of a project plan that lies in F stays in its plan
	const lanes = { l0000000a: { o: 'i1', h: 300 } }
	m = model([
		outer(),
		frame(P, { x: b.x + 10, y: b.y + 10, w: 400, h: 340, parent: F, z: 'a2', data: { title: '', lanes, tl: { start: '2026-12-14', unit: 'week', v: 2 } } }),
		{ id: A, t: 'shape', x: 200, y: 80, w: 100, h: 40, r: 0, z: 'b1', parent: P, data: { kind: 'tlBar', text: 'Build' }, style: {}, group: null, lock: null },
	])
	r = createItem(m, { t: 'frame', at: AT }, () => N)
	assert.equal(r.ops.some((o) => o.o === 'patch' && o.id === A), false)
	// depth: a note in the innermost of 7 nested frames; a new frame there would hold it 9 deep
	const items = []
	for (let i = 0; i < 7; i++) items.push(frame(ID('C' + i), { x: i === 0 ? 0 : 10, y: i === 0 ? 0 : 10, w: 6000 - 20 * i, h: 6000 - 20 * i, z: 'a' + i, parent: i === 0 ? null : ID('C' + (i - 1)) }))
	const inner = ID('C6')
	const deep = model([...items, frame(ID('C7'), { x: 2500, y: 2500, w: 1000, h: 1000, parent: inner, z: 'a8' }), sticky(D, { x: 10, y: 10, parent: ID('C7') })])
	const a = adoptInto(deep, N, { x: 2400, y: 2400, w: 1400, h: 1400 }, inner, false)
	assert.deepEqual(a.ops, [], 'C7 with its note would be 9 deep')
})

test('AK6 undo of a click in a frame: the frame goes, every note is back with F at its place, in one step; redo again', () => {
	const b = boxOf({ t: 'frame', at: AT, lanes: ['L1', 'L2', 'L3'] })
	const m = model([outer(), sticky(A, { x: b.x + 20, y: b.y + 40, parent: F }), sticky(B, { x: b.x + 400, y: b.y + 100, parent: F, z: 'i2' })])
	const start = state(m, [A, B])
	const r = createItem(m, { t: 'frame', at: AT, lanes: ['L1', 'L2', 'L3'] }, () => N, () => 0.5)
	assert.equal(r.inverse.at(-1).o, 'remove', 'the patches run before the remove')
	applyOps(m, r.ops)
	assert.equal(m.get(A).parent, N)
	applyOps(m, r.inverse)
	assert.equal(m.has(N), false)
	assert.deepEqual(state(m, [A, B]), start)
	applyOps(m, r.ops)
	assert.deepEqual([m.get(A).parent, m.get(B).parent], [N, N])
})

test('AK4 Kanban inserted in a big frame: a note of F inside "To do" lies on it, one between two columns stays with F', () => {
	const payload = templatePayload('kanban')
	const at = { x: 3000, y: 3000 }
	const probe = pasteItems(model([outer()]), payload, { at, board: 1 }, ((n) => () => '01JN0000000000000000000' + String(n++).padStart(3, '0'))(100))
	const roots = probe.ops.filter((o) => o.o === 'put' && o.t === 'frame' && probe.selectIds.includes(o.id))
	assert.equal(roots.length, 3)
	assert.ok(roots.every((o) => o.p.parent === F), 'the three columns lie in F')
	const todo = roots.slice().sort((a, b) => a.p.x - b.p.x)[0]
	const m = model([
		outer(),
		sticky(A, { x: todo.p.x + 300, y: todo.p.y + 700, parent: F, z: 'i1' }),
		sticky(B, { x: todo.p.x + todo.p.w + 10, y: todo.p.y + 700, w: 60, h: 60, parent: F, z: 'i2' }),
	])
	const start = state(m, [A, B])
	const r = pasteAdopts(m, pasteItems(m, payload, { at, board: 1 }, ((n) => () => '01JN0000000000000000000' + String(n++).padStart(3, '0'))(100)))
	const patches = r.ops.filter((o) => o.o === 'patch')
	assert.deepEqual(patches, [{ o: 'patch', id: A, p: { x: 300, y: 700, parent: todo.id } }])
	assert.deepEqual(r.inverse[0], { o: 'patch', id: A, p: { x: start[A][1], y: start[A][2], parent: F } }, 'its inverse runs before the removes')
	applyOps(m, r.ops)
	assert.deepEqual([m.get(A).parent, m.get(B).parent], [todo.id, F])
	applyOps(m, r.inverse)
	assert.deepEqual(state(m, [A, B]), start)
})

test('review round 1: a plan made by a click in F, its start card makes it 4 weeks: the notes no longer on it go back to F at their place; undo again', () => {
	const intent = { t: 'frame', at: AT, lanes: ['Row 1', 'Row 2', 'Row 3'], tl: { start: '2026-12-14', unit: 'week', v: 2 } }
	const b = boxOf(intent)
	const g = '01JN00000000000000000000G2'
	const m = model([
		outer(),
		sticky(A, { x: b.x + 230, y: b.y + 60, w: 100, h: 100, parent: F, z: 'i1' }),
		sticky(B, { x: b.x + b.w - 250, y: b.y + 60, parent: F, z: 'i2' }),
		sticky(C, { x: b.x + b.w - 120, y: b.y + 60, w: 100, h: 100, parent: F, group: g, z: 'i3' }),
		sticky(D, { x: b.x + 240, y: b.y + 170, w: 100, h: 100, parent: F, group: g, z: 'i4' }),
	])
	const r = createItem(m, intent, () => N, () => 0.5)
	applyOps(m, r.ops)
	assert.deepEqual([A, B, C, D].map((id) => m.get(id).parent), [N, N, N, N], 'all four taken in')
	const placed = state(m, [A, B, C, D])
	const s = planSetup(m, N, { start: '2026-12-14', unit: 'week', length: 4 })
	applyOps(m, s.ops)
	const a = m.abs(N)
	assert.ok(a.w < b.w, 'the plan got narrower')
	const now = state(m, [A, B, C, D])
	assert.equal(now[A][0], N, 'A (centre on the plan) stays')
	assert.equal(now[B][0], F, 'B (right of the plan now) goes back to F')
	assert.deepEqual(now[B].slice(1), placed[B].slice(1), 'at the same place')
	assert.equal(now[C][0], F, 'the group: its union centre lies right of the plan, both members go')
	assert.equal(now[D][0], F)
	applyOps(m, s.inverse)
	assert.deepEqual(state(m, [A, B, C, D]), placed, 'undo: back on the plan')
	assert.equal(m.abs(N).w, b.w)
})

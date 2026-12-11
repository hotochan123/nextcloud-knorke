/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 544: items of a project plan or a chronology stay in their
 * object (model/objectItems.js): "Frame around" frames the whole plan or
 * chronology (model/groups.js frameAroundPlan), no frame lies in a
 * chronology (model/nesting.js frameMayLieIn), adoption by a drawn or
 * transformed frame, paste and "Align" never put them into another frame,
 * and AI changes leave them alone (aiChangeBase.js isPart).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { copyPayload, createItem, frameAround, moveItems, pasteItems, transformItems } from '../../../src/board/actions.js'
import { containerFor } from '../../../src/board/actionsBase.js'
import { csvRowIds } from '../../../src/board/exportCsv.js'
import { alignItems } from '../../../src/board/arrangeActions.js'
import { isPart } from '../../../src/board/aiChangeBase.js'
import { FRAME_AROUND_MARGIN, frameAroundPlan } from '../../../src/model/groups.js'
import { frameMayLieIn } from '../../../src/model/nesting.js'
import { fitsOwner, ownerOf } from '../../../src/model/objectItems.js'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { ID } from './fakes.mjs'

const P = ID('P1')
const B1 = ID('B1')
const M1 = ID('M1')
const C = ID('C1')
const E1 = ID('E1')
const E2 = ID('E2')
const R1 = ID('R1')
const F = ID('F1')
const N = ID('N1')
const NEW = '01JN0000000000000000000099'
const L = ['l00000001', 'l00000002']
const base = { r: 0, style: {}, group: null, lock: null }

/** A Z1 plan at (0, 0), 12 weeks: 176 + 960 wide, axis 64 + two rows of 80. */
const plan = (extra = {}) => ({
	...base, id: P, t: 'frame', x: 0, y: 0, w: 1136, h: 224, z: 'a0', parent: null,
	data: { title: 'Plan', lanes: Object.fromEntries(L.map((k, i) => [k, { o: 'i' + i, h: 80, t: 'Row ' + (i + 1) }])), tl: { start: '2030-01-07', unit: 'week', v: 2 } },
	...extra,
})
const bar = (extra = {}) => ({ ...base, id: B1, t: 'shape', x: 256, y: 80, w: 160, h: 48, z: 'b1', parent: P, data: { kind: 'tlBar', text: 'Build' }, ...extra })
const ms = (extra = {}) => ({ ...base, id: M1, t: 'shape', x: 205, y: 173, w: 22, h: 22, z: 'b2', parent: P, data: { kind: 'tlMilestone', text: 'Go' }, ...extra })
/** A chronology at (0, 1000), 960 × 420. */
const chrono = (extra = {}) => ({
	...base, id: C, t: 'frame', x: 0, y: 1000, w: 960, h: 420, z: 'a1', parent: null,
	data: { title: 'Zeit', ch: { start: '1945', unit: 'year', scale: 'even', v: 2 } }, ...extra,
})
const ev = (id, x, extra = {}) => ({ ...base, id, t: 'shape', x, y: 60, w: 160, h: 72, z: 'c' + x, parent: C, data: { kind: 'chEvent', at: '1950', side: 'above', text: 'E' }, ...extra })
const period = (extra = {}) => ({ ...base, id: R1, t: 'shape', x: 300, y: 250, w: 200, h: 20, z: 'c9', parent: C, data: { kind: 'chPeriod', from: '1950', to: '1960', text: 'P' }, ...extra })
const plain = (extra = {}) => ({ ...base, id: F, t: 'frame', x: 2000, y: 0, w: 800, h: 600, z: 'a2', parent: null, data: { title: 'F' }, ...extra })
const note = (extra = {}) => ({ ...base, id: N, t: 'sticky', x: 1300, y: 20, w: 200, h: 200, z: 'n1', parent: null, data: { text: 'n' }, ...extra })

function model(items) {
	const m = new SceneModel()
	m.load(items)
	return m
}

test('ownerOf / fitsOwner: a bar or milestone belongs to its plan, an event or period to its chronology; a loose one and other items to nothing', () => {
	const m = model([plan(), bar(), ms(), chrono(), ev(E1, 100), period(), plain(), note(), bar({ id: ID('B9'), parent: F }), ev(ID('E9'), 10, { parent: null })])
	assert.equal(ownerOf(m, B1), P)
	assert.equal(ownerOf(m, M1), P)
	assert.equal(ownerOf(m, E1), C)
	assert.equal(ownerOf(m, R1), C)
	assert.equal(ownerOf(m, ID('B9')), null, 'a bar in a plain frame')
	assert.equal(ownerOf(m, ID('E9')), null, 'a loose event')
	assert.equal(ownerOf(m, N), null)
	assert.equal(ownerOf(m, P), null)
	assert.equal(fitsOwner(m.get(B1), m.get(C)), false)
	assert.equal(fitsOwner(m.get(E1), m.get(P)), false)
	assert.equal(fitsOwner(m.get(B1), m.get(F)), false)
	assert.equal(fitsOwner(m.get(N), m.get(F)), true)
})

test('AK1 Frame around a bar, a milestone, an event or a period: the whole plan or chronology is the framed frame, no item of it a mover', () => {
	const m = model([plan(), bar(), ms(), chrono(), ev(E1, 100), period()])
	const M = FRAME_AROUND_MARGIN
	for (const id of [B1, M1]) {
		const fp = frameAroundPlan(m, [id])
		assert.deepEqual(fp.frames, [P])
		assert.deepEqual(fp.movers, [P])
		assert.deepEqual(fp.box, { x: -M, y: -M, w: 1136 + 2 * M, h: 224 + 2 * M })
		assert.equal(fp.blocked, null)
	}
	for (const id of [E1, R1]) {
		const fp = frameAroundPlan(m, [id])
		assert.deepEqual(fp.frames, [C])
		assert.deepEqual(fp.movers, [C])
		assert.deepEqual(fp.box, { x: -M, y: 1000 - M, w: 960 + 2 * M, h: 420 + 2 * M })
	}
	assert.deepEqual(frameAroundPlan(m, [B1, M1]).movers, [P], 'two items of one plan: the plan once')
	// a locked plan blocks as before
	const lm = model([plan({ lock: { by: 'pidcarol00000001', name: 'Carol' } }), bar()])
	assert.equal(frameAroundPlan(lm, [B1]).blocked, 'locked')
})

test('AK2 frameAround on a bar and a note beside the plan: plan and note get the new frame, no bar is patched', () => {
	const m = model([plan(), bar(), ms(), note()])
	const r = frameAround(m, [B1, N], () => NEW)
	assert.equal(r.blocked, null)
	assert.equal(r.ops[0].o, 'put')
	assert.equal(r.ops[0].p.parent, null)
	const patched = r.ops.slice(1).map((op) => [op.id, op.p.parent])
	assert.deepEqual(patched.sort(), [[N, NEW], [P, NEW]].sort())
	assert.ok(!r.ops.some((op) => op.id === B1 || op.id === M1))
})

test('AK3 frameAround on two events of a chronology in a plain frame: the new frame lies in the plain frame, the chronology in the new frame', () => {
	const big = plain({ x: -100, y: 900, w: 1200, h: 700 })
	const m = model([big, chrono({ x: 100, y: 100, parent: F }), ev(E1, 100), ev(E2, 400)])
	const r = frameAround(m, [E1, E2], () => NEW)
	assert.equal(r.blocked, null)
	assert.equal(r.ops[0].p.parent, F)
	assert.deepEqual(r.ops.slice(1).map((op) => [op.id, op.p.parent]), [[C, NEW]])
	// without the plain frame: the new frame lies on the board, never in the chronology
	const m2 = model([chrono(), ev(E1, 100), ev(E2, 400)])
	const r2 = frameAround(m2, [E1, E2], () => NEW)
	assert.equal(r2.ops[0].p.parent, null)
	assert.deepEqual(r2.ops.slice(1).map((op) => [op.id, op.p.parent]), [[C, NEW]])
})

test('AK4 no frame lies in a chronology: frameMayLieIn false; a frame drawn inside one lies on the board and adopts no event', () => {
	const m = model([chrono(), ev(E1, 100), period()])
	assert.equal(frameMayLieIn(m, null, C), false)
	assert.equal(frameMayLieIn(m, null, P), false, 'unknown id')
	const pm = model([plain()])
	assert.equal(frameMayLieIn(pm, null, F), true, 'a plain frame still takes one')
	const r = createItem(m, { t: 'frame', at: { x: 0, y: 0 }, rect: { x: 50, y: 1040, w: 600, h: 300 } }, () => NEW)
	assert.equal(r.ops[0].p.parent, null)
	assert.equal(r.ops.length, 1, 'no adoption')
})

test('AK5 paste: a copied bar lands on the board over a plain frame, in a plan over a plan; a note still in the plain frame', () => {
	const m = model([plan(), bar(), plain(), note()])
	const pay = copyPayload(m, [B1])
	let n = 0
	const ids = () => ID('X' + (++n))
	const overFrame = pasteItems(m, pay, { at: { x: 2400, y: 300 } }, ids)
	assert.equal(overFrame.ops[0].p.parent, null)
	const overPlan = pasteItems(m, pay, { at: { x: 700, y: 150 } }, ids)
	assert.equal(overPlan.ops[0].p.parent, P)
	const notePay = copyPayload(m, [N])
	assert.equal(pasteItems(m, notePay, { at: { x: 2400, y: 300 } }, ids).ops[0].p.parent, F)
	// a chronology's event over a plan: the board
	const cm = model([plan(), chrono(), ev(E1, 100)])
	assert.equal(pasteItems(cm, copyPayload(cm, [E1]), { at: { x: 700, y: 150 } }, ids).ops[0].p.parent, null)
})

test('AK6 a frame of an old board that lies in a chronology and grows over an event adopts it not', () => {
	const inner = plain({ x: 500, y: 40, w: 100, h: 100, parent: C })
	const m = model([chrono(), inner, ev(E1, 100)])
	const before = new Map([[F, { x: 500, y: 1040, w: 100, h: 100, r: 0 }]])
	const after = new Map([[F, { x: 50, y: 1040, w: 550, h: 300, r: 0 }]])
	const r = transformItems(m, { ids: [F], before, after })
	assert.ok(!r.ops.some((op) => op.id === E1), JSON.stringify(r.ops))
})

test('AK7 Align left of a bar with a note in a plain frame: the bar keeps its plan', () => {
	const m = model([plan({ x: 3000 }), bar(), plain(), { ...note(), x: 100, y: 100, parent: F }])
	const r = alignItems(m, [B1, N], 'left')
	const op = r.ops.find((o) => o.id === B1)
	assert.ok(op, 'the bar moves')
	assert.ok(op.p.parent === undefined || op.p.parent === P, JSON.stringify(op))
})

test('AK8 AI changes leave plan and chronology items alone (isPart false)', () => {
	for (const kind of ['tlBar', 'tlMilestone', 'chEvent', 'chPeriod']) {
		assert.equal(isPart({ t: 'shape', data: { kind } }), false, kind)
	}
	assert.equal(isPart({ t: 'shape', data: { kind: 'rect' } }), true)
})

// ---------------------------------------------------------------- job 603: moveItems keeps the owner

const G = '01JN00000000000000000000G1'
const originOf = (m, ids) => new Map(ids.map((id) => [id, { x: m.get(id).x, y: m.get(id).y, parent: m.get(id).parent ?? null }]))
const moved = (m, ids, dx, dy) => moveItems(m, { ids, dx, dy, origin: originOf(m, ids) })
const parentsOf = (r) => Object.fromEntries(r.ops.map((op) => [op.id, op.p.parent]))
/** The items after the patches of ops. */
const patched = (items, ops) => items.map((it) => ({ ...it, ...(ops.find((op) => op.id === it.id)?.p ?? {}) }))
const inPlan = (extra = {}) => note({ x: 900, y: 10, parent: P, group: G, ...extra })

test('603 AK1 a bar grouped with a note of its plan, the group dragged out of the plan: the bar keeps the plan, the note leaves', () => {
	const m = model([plan(), bar({ group: G }), inPlan()])
	const r = moved(m, [B1, N], 600, 0)
	assert.deepEqual(parentsOf(r), { [B1]: P, [N]: null })
	assert.deepEqual(r.ops.find((op) => op.id === B1).p, { x: 856, y: 80, parent: P })
})

test('603 AK2 a milestone in its plan, an event and a period in their chronology keep them as members of a dragged group', () => {
	const m = model([plan(), ms({ group: G }), inPlan()])
	assert.deepEqual(parentsOf(moved(m, [M1, N], 0, 600)), { [M1]: P, [N]: null })
	const c = model([chrono(), ev(E1, 100, { group: G }), period({ group: G }), note({ x: 600, y: 100, parent: C, group: G })])
	assert.deepEqual(parentsOf(moved(c, [E1, R1, N], 0, 2000)), { [E1]: C, [R1]: C, [N]: null })
})

test('603 AK3 the group lands with its middle in a plain frame: the bar keeps its plan, the note gets the frame', () => {
	const m = model([plan(), bar({ group: G }), inPlan(), plain()])
	assert.deepEqual(parentsOf(moved(m, [B1, N], 1700, 0)), { [B1]: P, [N]: F })
})

test('603 AK4 a bar without a group under a plain frame that lies over its plan keeps the plan', () => {
	const over = plain({ x: 200, y: 0, w: 400, h: 224, z: 'a9' })
	const m = model([plan(), bar(), over, note({ x: 250, y: 300 })])
	assert.equal(containerFor(m, 'shape', 346, 104, new Set([B1])), F, 'the frame is the container under the bar')
	assert.deepEqual(parentsOf(moved(m, [B1], 10, 0)), { [B1]: P })
	// a note there still gets the frame
	assert.deepEqual(parentsOf(moved(m, [N], 0, -250)), { [N]: F })
})

test('603 AK5 after the move the bar still has its row in the plan\'s CSV group, and the inverse puts both back', () => {
	const items = [plan(), bar({ group: G }), inPlan()]
	const m = model(items)
	const r = moved(m, [B1, N], 600, 0)
	const after = model(patched(items, r.ops))
	assert.equal(ownerOf(after, B1), P)
	// the plan's rows come first (frames before the board): the bar before the note that left
	assert.deepEqual(csvRowIds(after, [B1, N]), [B1, N])
	const back = model(patched(patched(items, r.ops), r.inverse))
	for (const id of [B1, N]) {
		assert.deepEqual([back.get(id).x, back.get(id).y, back.get(id).parent], [m.get(id).x, m.get(id).y, P], id)
	}
})

test('603 AK6 unchanged: a loose bar in a group is dragged into a plan with its group; a group of notes leaves a plan as a whole', () => {
	const m = model([plan(), bar({ x: 1300, y: 80, parent: null, group: G }), note({ x: 1300, y: 140, w: 160, h: 60, group: G })])
	assert.deepEqual(parentsOf(moved(m, [B1, N], -800, 0)), { [B1]: P, [N]: P })
	const n2 = ID('N2')
	const nm = model([plan(), inPlan(), inPlan({ id: n2, x: 700, z: 'n2' })])
	assert.deepEqual(parentsOf(moved(nm, [N, n2], 600, 0)), { [N]: null, [n2]: null })
})

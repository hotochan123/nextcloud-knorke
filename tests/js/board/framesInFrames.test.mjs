/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Frames in frames (factory job 290) on the real SceneModel: dropping,
 * drawing, resizing, deleting, "Frame around", copy and paste, the stacking
 * order, the outline, and the nesting rules of model/nesting.js.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { copyPayload, createItem, deleteItems, frameAround, moveItems, pasteItems, transformItems } from '../../../src/board/actions.js'
import { validatePayload } from '../../../src/board/clipboard.js'
import { boardOutline, outlineMarkdown } from '../../../src/board/outline.js'
import { frameHintText } from '../../../src/components/contextbar.js'
import { DEPTH_MAX, depthOf, frameMayLieIn, frameParentFor, heightOf, liesInAny } from '../../../src/model/nesting.js'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { ID, frame, sticky } from './fakes.mjs'

const F = ID('F1')
const G = ID('G1')
const H = ID('H1')
const L = ID('W1')
const S = ID(1)
const T = ID(2)
const NEW = '01JN0000000000000000000099'
const LANES = { l0000000a: { o: 'i1', h: 300 }, l0000000b: { o: 'i2', h: 300 } }

function model(items) {
	const m = new SceneModel()
	m.load(items)
	return m
}

/** Applies placement patches and puts of the ops to the model (enough for these tests). */
function applyOps(m, ops) {
	const upserts = []
	const removes = []
	for (const op of ops) {
		if (op.o === 'put') upserts.push({ id: op.id, t: op.t, ...op.p })
		else if (op.o === 'remove') removes.push(op.id)
		else if (op.o === 'patch') upserts.push({ ...(upserts.find((u) => u.id === op.id) ?? m.get(op.id)), ...op.p })
	}
	return m.apply({ upserts, removes })
}

/** A chain of n frames, each inside the one before, 10 units in; ids C0…C(n-1). */
function chain(n) {
	const out = []
	for (let i = 0; i < n; i++) {
		out.push(frame(ID('C' + i), { x: i === 0 ? 0 : 10, y: i === 0 ? 0 : 10, w: 5000 - 20 * i, h: 5000 - 20 * i, z: 'a' + i, parent: i === 0 ? null : ID('C' + (i - 1)) }))
	}
	return out
}

test('AK3 drop: completely inside a plain frame it lies in it, half inside or in a swimlane frame not; the outer frame carries the inner one', () => {
	const m = model([
		frame(F, { w: 1000, h: 1000, z: 'a1' }), frame(G, { x: 2000, w: 400, h: 300, z: 'a2' }), sticky(S, { x: 10, y: 10, parent: G }),
		frame(L, { y: 2000, w: 1000, h: 1000, z: 'a3', data: { title: '', lanes: LANES } }),
	])
	const origin = new Map([[G, { x: 2000, y: 0, parent: null }]])
	let r = moveItems(m, { ids: [G], dx: -1900, dy: 100, origin })
	assert.deepEqual(r.ops, [{ o: 'patch', id: G, p: { x: 100, y: 100, parent: F } }])
	assert.deepEqual(r.inverse, [{ o: 'patch', id: G, p: { x: 2000, y: 0, parent: null } }])
	r = moveItems(m, { ids: [G], dx: -1300, dy: 100, origin })
	assert.equal(r.ops[0].p.parent, null, 'half inside: the board')
	r = moveItems(m, { ids: [G], dx: -1900, dy: 2100, origin })
	assert.equal(r.ops[0].p.parent, null, 'never in a frame with lanes')
	// a swimlane frame may lie in a plain frame
	assert.equal(frameMayLieIn(m, L, F), true)
	assert.equal(frameMayLieIn(m, G, L), false)
	applyOps(m, [{ o: 'patch', id: G, p: { x: 100, y: 100, parent: F } }])
	assert.deepEqual([m.abs(S).x, m.abs(S).y], [110, 110])
	applyOps(m, [{ o: 'patch', id: F, p: { x: 500, y: 0, parent: null } }])
	assert.deepEqual([m.abs(G).x, m.abs(S).x], [600, 610], 'moving F moves G and its note')
	// dragging G out frees it
	r = moveItems(m, { ids: [G], dx: 3000, dy: 0, origin: new Map([[G, { x: 100, y: 100, parent: F }]]) })
	assert.deepEqual(r.ops, [{ o: 'patch', id: G, p: { x: 3600, y: 100, parent: null } }])
})

test('AK3 depth: at most DEPTH_MAX ancestors for every item; the rule of model/nesting.js', () => {
	assert.equal(DEPTH_MAX, 8)
	const items = chain(8)
	const K = ID('K1')
	items.push(frame(H, { x: 6000, w: 100, h: 100, z: 'b1' }), sticky(S, { x: 1, y: 1, w: 20, h: 20, parent: H }), frame(K, { x: 6000, y: 500, w: 100, h: 100, z: 'b2' }))
	const m = model(items)
	const C7 = ID('C7')
	const C6 = ID('C6')
	assert.equal(depthOf(m, C7), 7)
	assert.equal(heightOf(m, H), 1)
	// round 1: a frame keeps room for one child, so it gets at most 7 ancestors
	assert.equal(frameMayLieIn(m, K, C7), false, 'empty K would get 8 ancestors, a note in it 9')
	assert.equal(frameMayLieIn(m, K, C6), true)
	assert.equal(frameMayLieIn(m, H, C6), true, 'the note in H gets 8')
	assert.equal(frameMayLieIn(m, ID('C0'), C7), false, 'never into a frame inside it')
	const box = { x: 1000, y: 1000, w: 100, h: 100 }
	assert.equal(frameParentFor(m, box, K), C6, 'the topmost frame that keeps room for a child')
	assert.equal(frameParentFor(m, box, H), C6)
	// a note in the deepest frame (8 ancestors) is drawn where it lies: every level counts
	const r = createItem(m, { t: 'sticky', at: { x: 1000, y: 1000 } }, () => T)
	assert.equal(r.ops[0].p.parent, C7)
	applyOps(m, r.ops)
	assert.equal(depthOf(m, T), 8)
	assert.deepEqual([m.abs(T).x, m.abs(T).y], [1000 - 100, 1000 - 100], 'abs over all 8 frames')
	// the reviewer's case: a frame placed into the deepest allowed frame, then a note into it
	const r2 = createItem(m, { t: 'frame', rect: { x: 1200, y: 1200, w: 300, h: 300 } }, () => ID('K2'))
	assert.equal(r2.ops[0].p.parent, C6, 'not into C7')
	applyOps(m, r2.ops)
	const r3 = createItem(m, { t: 'sticky', at: { x: 1300, y: 1300 } }, () => ID('S9'))
	applyOps(m, r3.ops)
	assert.deepEqual([m.abs(ID('S9')).x, m.abs(ID('S9')).y], [1200, 1200])
	assert.ok(depthOf(m, ID('S9')) <= DEPTH_MAX)
})

test('AK4 a frame drawn in a frame lies in it and adopts the items of that frame inside it; resizing frees to the own parent', () => {
	const m = model([frame(F, { x: 1000, w: 2000, h: 2000, z: 'a1' }), sticky(S, { x: 100, y: 100, parent: F }), sticky(T, { x: 900, y: 900, parent: F })])
	const r = createItem(m, { t: 'frame', rect: { x: 1050, y: 50, w: 600, h: 600 } }, () => G)
	assert.deepEqual([r.ops[0].p.x, r.ops[0].p.y, r.ops[0].p.parent], [50, 50, F])
	assert.deepEqual(r.ops.slice(1), [{ o: 'patch', id: S, p: { x: 50, y: 50, parent: G } }])
	applyOps(m, r.ops)
	// shrink G so S (centre 1200, 200) falls out: S goes to F, the same absolute place
	const before = new Map([[G, { x: 1050, y: 50, w: 600, h: 600, r: 0 }]])
	const after = new Map([[G, { x: 1050, y: 50, w: 100, h: 100, r: 0 }]])
	const t = transformItems(m, { ids: [G], before, after })
	assert.deepEqual(t.ops.find((o) => o.id === S), { o: 'patch', id: S, p: { x: 100, y: 100, parent: F } })
	assert.deepEqual(t.inverse.find((o) => o.id === S), { o: 'patch', id: S, p: { x: 50, y: 50, parent: G } })
})

test('AK2 delete: the children of a deleted frame go to the next frame that stays, else the board; undo revives outer first', () => {
	const m = model([frame(F, { x: 1000, y: 500, w: 2000, h: 2000, z: 'a1' }), frame(G, { x: 100, y: 50, w: 600, h: 600, z: 'a2', parent: F }), sticky(S, { x: 10, y: 20, parent: G })])
	let r = deleteItems(m, [G])
	assert.deepEqual(r.ops[0], { o: 'patch', id: S, p: { x: 110, y: 70, parent: F } })
	assert.deepEqual(r.inverse.at(-1), { o: 'patch', id: S, p: { x: 10, y: 20, parent: G } })
	r = deleteItems(m, [G, F])
	assert.deepEqual(r.ops[0], { o: 'patch', id: S, p: { x: 1110, y: 570, parent: null } })
	assert.deepEqual(r.inverse.filter((o) => o.o === 'put').map((o) => o.id), [F, G], 'outer before inner')
})

test('AK5 "Frame around" on items of a frame: the new frame lies in it; too deep: blocked with a reason', () => {
	let m = model([frame(F, { x: 1000, w: 2000, h: 2000, z: 'a1' }), sticky(S, { x: 100, y: 100, parent: F }), frame(G, { x: 500, y: 100, w: 300, h: 300, z: 'a2', parent: F })])
	let r = frameAround(m, [S, G], () => NEW)
	assert.equal(r.blocked, null)
	assert.equal(r.ops[0].p.parent, F)
	assert.deepEqual(r.ops.slice(1).map((o) => [o.id, o.p.parent]).sort(), [[G, NEW], [S, NEW]].sort())
	// a note in the innermost of 8 frames: the new frame would put it 9 deep
	const items = chain(8)
	items.push(sticky(S, { x: 100, y: 100, parent: ID('C7') }))
	m = model(items)
	r = frameAround(m, [S], () => NEW)
	assert.equal(r.blocked, 'depth')
	assert.deepEqual(r.ops, [])
	assert.equal(frameHintText('depth'), 'Frames are nested too deep.')
	// a note in a swimlane frame: the new frame cannot lie there, it goes to the board
	m = model([frame(L, { w: 2000, h: 2000, z: 'a1', data: { title: '', lanes: { l0000000a: { o: 'i1', h: 2000 } } } }), sticky(S, { x: 100, y: 100, parent: L })])
	r = frameAround(m, [S], () => NEW)
	assert.deepEqual([r.blocked, r.ops[0].p.parent], [null, null])
})

test('AK6 copy and paste keep the chain; outer puts first; clipboard parse keeps chains and drops cycles', () => {
	const m = model([frame(F, { x: 1000, y: 0, w: 2000, h: 2000, z: 'a1' }), frame(G, { x: 100, y: 50, w: 600, h: 600, z: 'a2', parent: F }), sticky(S, { x: 10, y: 20, parent: G })])
	const payload = copyPayload(m, [F])
	const v = validatePayload(JSON.parse(JSON.stringify(payload)))
	assert.equal(v.ok, true)
	assert.deepEqual(v.payload.items.map((it) => [it.id, it.parent]), [[F, null], [G, F], [S, G]])
	// the payload in a shuffled order: the puts still go outer first
	const shuffled = { ...v.payload, items: [v.payload.items[2], v.payload.items[1], v.payload.items[0]] }
	let n = 0
	const r = pasteItems(m, shuffled, { at: { x: 10000, y: 10000 } }, () => '01JP' + String(++n).padStart(22, '0'))
	const puts = r.ops.filter((o) => o.o === 'put')
	const idOf = new Map(puts.map((o) => [o.t + (o.p.parent === null ? 'root' : 'in'), o.id]))
	const outer = puts.find((o) => o.t === 'frame' && o.p.parent === null)
	const inner = puts.find((o) => o.t === 'frame' && o.p.parent !== null)
	const note = puts.find((o) => o.t === 'sticky')
	assert.ok(idOf.size > 0)
	assert.equal(inner.p.parent, outer.id)
	assert.equal(note.p.parent, inner.id)
	assert.deepEqual([inner.p.x, inner.p.y, note.p.x, note.p.y], [100, 50, 10, 20])
	assert.ok(puts.indexOf(outer) < puts.indexOf(inner), 'the outer frame first')
	// a cycle in a foreign payload: the first item of it becomes a root, which ends the cycle; no endless loop
	const bad = validatePayload({ knorke: 1, items: [frame(F, { parent: G }), frame(G, { parent: F })] })
	assert.deepEqual(bad.payload.items.map((it) => it.parent), [null, F])
	// a frame in a frame with lanes is no chain
	const laned = validatePayload({ knorke: 1, items: [frame(L, { data: { title: '', lanes: LANES } }), frame(G, { parent: L })] })
	assert.equal(laned.payload.items[1].parent, null)
	// a pasted frame that lands completely in a frame lies in it
	const one = validatePayload({ knorke: 1, items: [frame(H, { w: 100, h: 100 })] }).payload
	const p2 = pasteItems(m, one, { at: { x: 1500, y: 1500 } }, () => NEW)
	assert.equal(p2.ops[0].p.parent, F)
})

test('AK7 stacking order: an inner frame lies above its outer frame whatever the z keys; the order is transitive', () => {
	const m = model([frame(F, { z: 'a5' }), frame(G, { x: 10, y: 10, w: 100, h: 100, z: 'a1', parent: F }), frame(H, { x: 5000, z: 'a3' }),
		frame(L, { x: 5, y: 5, w: 50, h: 50, z: 'a0', parent: G }), sticky(S, { z: 'a0', parent: G })])
	assert.deepEqual(m.sortByOrder([G, H, F, L, S]), [H, F, G, L, S])
	const ids = [F, G, H, L, S]
	for (const a of ids) {
		for (const b of ids) {
			if (a !== b) assert.equal(Math.sign(m.compareOrder(a, b)), -Math.sign(m.compareOrder(b, a)), a + ' ' + b)
			for (const c of ids) {
				if (m.compareOrder(a, b) < 0 && m.compareOrder(b, c) < 0) assert.ok(m.compareOrder(a, c) < 0, [a, b, c].join(' '))
			}
		}
	}
	// "Bring to front" of F (a higher z): G and L stay above it
	applyOps(m, [{ o: 'patch', id: F, p: { z: 'b9' } }])
	assert.deepEqual(m.sortByOrder([G, H, F, L]), [H, F, G, L])
	// the topmost frame under a point is the inner one
	assert.equal(m.topContainerAt(20, 20), L)
	// a frame that changes its parent is reordered
	const sum = applyOps(m, [{ o: 'patch', id: G, p: { x: 6000, y: 0, parent: null } }])
	assert.equal(sum.reordered, true)
	assert.deepEqual(m.sortByOrder([G, H, F]), [G, H, F], 'G now by its own z a1 at the root')
})

test('round 3: arrow keys and "Align" skip an item inside a selected frame at any depth', async () => {
	const { alignableIds, alignItems } = await import('../../../src/board/actions.js')
	const m = model([frame(F, { x: 0, w: 2000, h: 2000, z: 'a1' }), frame(G, { x: 100, y: 100, w: 600, h: 600, z: 'a2', parent: F }),
		sticky(S, { x: 10, y: 10, parent: G }), sticky(T, { x: 3000, y: 500 })])
	// F and S selected, G not: S moves with F (through G), so it is no block of its own
	assert.deepEqual(alignableIds(m, [F, S, T]).flat().sort(), [F, T].sort())
	const r = alignItems(m, [F, S, T], 'left')
	assert.ok(!r.ops.some((o) => o.id === S && o.p.parent === null), 'S never lands on the board')
	// the rule of the arrow keys (BoardSession.nudge) and of alignableIds
	assert.equal(liesInAny(m, S, new Set([F, T])), true)
	assert.equal(liesInAny(m, S, new Set([T])), false)
	assert.equal(liesInAny(m, F, new Set([F])), false)
})

test('AK8 outline: an inner frame is a section of depth 1 right after its outer frame; Markdown ###', () => {
	const m = model([frame(F, { w: 2000, h: 2000, z: 'a1', data: { title: 'Outer' } }), sticky(S, { x: 10, y: 10, parent: F, data: { text: 'eins' } }),
		frame(G, { x: 500, y: 500, w: 600, h: 600, z: 'a2', parent: F, data: { title: 'Inner' } }), sticky(T, { x: 10, y: 10, parent: G, data: { text: 'zwei' } }),
		frame(H, { x: 3000, w: 500, h: 500, z: 'a3', data: { title: 'Other' } })])
	const o = boardOutline(m, [{ id: F, title: 'Outer' }, { id: G, title: 'Inner' }, { id: H, title: 'Other' }])
	assert.deepEqual(o.sections.map((s) => [s.title, s.depth, s.items.map((p) => p.text)]), [['Outer', 0, ['eins']], ['Inner', 1, ['zwei']], ['Other', 0, []]])
	const md = outlineMarkdown(o, 'Board', 'Not in a frame')
	assert.match(md, /^## Outer$/m)
	assert.match(md, /^### Inner$/m)
	assert.match(md, /^## Other$/m)
})

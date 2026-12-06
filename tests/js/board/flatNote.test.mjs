/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 293 (flat notes on a timeline), AK2 and AK3:
 * - a note made on a timeline (click, pad, series) is flat: 240 × 80 around
 *   the point, text size 16, style.flat 'on'; on a swimlanes frame, a plain
 *   frame and the board it stays 200 × 200
 * - a note dropped onto a timeline becomes flat in the same patch, the
 *   inverse gives its box and text size back; off the timeline it stays
 *   flat; a group member, a flat note and a move within the timeline only move
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createItem, moveItems, nextNote, takeNote } from '../../../src/board/actions.js'
import { applyPatch } from '../../../src/model/paths.js'
import { FakeModel, ID, frame, sticky } from './fakes.mjs'

const T = ID('T1')
const S = ID('S1')
const P = ID('P1')
const A = ID('A1')
const B = ID('B1')
const K1 = ID('K1')
const K2 = ID('K2')

/** A timeline at (0, 0): head 48, 12 weeks, the axis 56, three rows of 100. */
function timeline(extra = {}) {
	return frame(T, {
		w: 1008, h: 356,
		data: {
			title: 'Plan',
			lanes: { l00000001: { o: 'i0', h: 100 }, l00000002: { o: 'i1', h: 100 }, l00000003: { o: 'i2', h: 100 } },
			tl: { start: '2026-11-02', unit: 'week' },
		},
		...extra,
	})
}

/** Swimlanes without an axis at (2000, 0). */
function swimlanes() {
	return frame(S, { x: 2000, w: 1008, h: 300, data: { title: '', lanes: { l00000001: { o: 'i0', h: 300 } } } })
}

const FLAT = { w: 240, h: 80 }

test('AK2 a click with the note tool in a timeline row makes a flat note around the point', () => {
	const m = new FakeModel([timeline(), swimlanes(), frame(P, { x: 4000, y: 0 })])
	const r = createItem(m, { t: 'sticky', at: { x: 400, y: 150 } }, () => K1)
	const put = r.ops[0]
	assert.equal(put.p.parent, T)
	assert.deepEqual({ x: put.p.x, y: put.p.y, w: put.p.w, h: put.p.h }, { x: 280, y: 110, ...FLAT })
	assert.equal(put.p.style.fontSize, 16)
	assert.equal(put.p.style.flat, 'on')
	// swimlanes, a plain frame and the board: the square note as before
	for (const at of [{ x: 2400, y: 150 }, { x: 4300, y: 200 }, { x: -3000, y: -3000 }]) {
		const o = createItem(m, { t: 'sticky', at }, () => K2).ops[0]
		assert.deepEqual([o.p.w, o.p.h, o.p.style.flat, o.p.style.fontSize], [200, 200, undefined, 22], JSON.stringify(at))
	}
})

test('AK2 a note torn off a pad onto a timeline is flat; the series after a flat note stays flat', () => {
	const pad = { id: P, t: 'pad', x: -600, y: 0, w: 200, h: 200, r: 0, z: 'i1', parent: null, data: { title: '' }, style: { fill: '#a2d9fe' } }
	const m = new FakeModel([timeline(), pad])
	const r = takeNote(m, P, { at: { x: 300, y: 100 } }, () => K1)
	const put = r.ops[0]
	// the pad's rect (300, 100, 200, 200) has its centre at (400, 200): the flat box around it
	assert.deepEqual([put.p.parent, put.p.x, put.p.y, put.p.w, put.p.h, put.p.style.flat], [T, 280, 160, 240, 80, 'on'])
	const m2 = new FakeModel([timeline(), sticky(A, { x: 100, y: 70, w: 240, h: 80, parent: T, style: { fill: '#a2d9fe', fontSize: 16, flat: 'on' } })])
	const n = nextNote(m2, A, () => K2).ops[0]
	assert.deepEqual([n.p.parent, n.p.x, n.p.y, n.p.w, n.p.h, n.p.style.flat, n.p.style.fontSize], [T, 360, 70, 240, 80, 'on', 16])
	// a square note adopted by a timeline: its series note is flat, placed by createItem
	const m3 = new FakeModel([timeline(), sticky(A, { x: 100, y: 60, parent: T })])
	const q = nextNote(m3, A, () => K2).ops[0]
	assert.deepEqual([q.p.parent, q.p.w, q.p.h, q.p.style.flat], [T, 240, 80, 'on'])
	// centre of the series rect (320, 60, 200, 200) is (420, 160)
	assert.deepEqual([q.p.x, q.p.y], [300, 120])
})

test('AK3 a note dropped onto a timeline becomes flat in the same patch; undo gives its box back', () => {
	const m = new FakeModel([timeline(), sticky(A, { x: -500, y: 0, style: { fill: '#a2d9fe', fontSize: 22 } })])
	// centre (-400, 100) + (800, 50) = (400, 150)
	const r = moveItems(m, { ids: [A], dx: 800, dy: 50, origin: new Map([[A, { x: -500, y: 0, parent: null }]]) })
	assert.deepEqual(r.ops, [{ o: 'patch', id: A, p: { x: 280, y: 110, parent: T, w: 240, h: 80, 'style.fontSize': 16, 'style.flat': 'on' } }])
	assert.deepEqual(r.inverse, [{ o: 'patch', id: A, p: { x: -500, y: 0, parent: null, w: 200, h: 200, 'style.fontSize': 22, 'style.flat': null } }])
	const it = structuredClone(m.get(A))
	applyPatch(it, structuredClone(r.ops[0].p))
	applyPatch(it, structuredClone(r.inverse[0].p))
	assert.deepEqual([it.x, it.y, it.w, it.h, it.style.fontSize, 'flat' in it.style], [-500, 0, 200, 200, 22, false])
	// without a stored text size the inverse drops it
	const m2 = new FakeModel([timeline(), sticky(A, { x: -500, y: 0 })])
	const r2 = moveItems(m2, { ids: [A], dx: 800, dy: 50, origin: new Map([[A, { x: -500, y: 0, parent: null }]]) })
	assert.equal(r2.inverse[0].p['style.fontSize'], null)
})

test('AK3 two dropped notes both become flat; flat, grouped and moved within the timeline only move', () => {
	const m = new FakeModel([timeline(), sticky(A, { x: -500, y: -50 }), sticky(B, { x: -500, y: 100 })])
	const origin = new Map([[A, { x: -500, y: -50, parent: null }], [B, { x: -500, y: 100, parent: null }]])
	const r = moveItems(m, { ids: [A, B], dx: 800, dy: 0, origin })
	assert.deepEqual(r.ops.map((o) => [o.id, o.p.w, o.p.h, o.p['style.flat']]), [[A, 240, 80, 'on'], [B, 240, 80, 'on']])
	// a flat note off the timeline and back onto it: only its place
	const flat = { w: 240, h: 80, style: { fill: '#a2d9fe', fontSize: 16, flat: 'on' } }
	const m2 = new FakeModel([timeline(), sticky(A, { x: 100, y: 70, parent: T, ...flat })])
	const off = moveItems(m2, { ids: [A], dx: -2000, dy: 0, origin: new Map([[A, { x: 100, y: 70, parent: T }]]) })
	assert.deepEqual(off.ops, [{ o: 'patch', id: A, p: { x: -1900, y: 70, parent: null } }])
	const m3 = new FakeModel([timeline(), sticky(A, { x: -500, y: 0, ...flat })])
	const on = moveItems(m3, { ids: [A], dx: 800, dy: 50, origin: new Map([[A, { x: -500, y: 0, parent: null }]]) })
	assert.deepEqual(Object.keys(on.ops[0].p), ['x', 'y', 'parent'])
	// a square note moved within its timeline
	const m4 = new FakeModel([timeline(), sticky(A, { x: 100, y: 60, parent: T })])
	const within = moveItems(m4, { ids: [A], dx: 80, dy: 0, origin: new Map([[A, { x: 100, y: 60, parent: T }]]) })
	assert.deepEqual(within.ops, [{ o: 'patch', id: A, p: { x: 180, y: 60, parent: T } }])
	// a member of a group keeps its form
	const G = ID('G1')
	const m5 = new FakeModel([timeline(), sticky(A, { x: -500, y: 0, group: G }), sticky(B, { x: -500, y: 210, group: G })])
	const og = new Map([[A, { x: -500, y: 0, parent: null }], [B, { x: -500, y: 210, parent: null }]])
	const grp = moveItems(m5, { ids: [A, B], dx: 800, dy: -100, origin: og })
	assert.ok(grp.ops.every((o) => !('w' in o.p) && !('style.flat' in o.p)), JSON.stringify(grp.ops))
})

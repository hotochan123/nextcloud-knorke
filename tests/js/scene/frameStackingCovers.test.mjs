/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 658, round 1: what a newer frame covers is neither drawn nor hit outside the
 * sorted layer either.
 * - SceneModel.hiddenAt: a frame above the item, not its ancestor nor inside it, holds the point
 * - a connector end on the inside of B never snaps to the anchor of a note of A under it
 * - the hints of an empty plan or chronology, a plan's footer, the "later" stub, vote badges,
 *   reaction rows and lock symbols of covered items are left out; free ones stay
 */
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { snapAt } from '../../../src/scene/ConnectController.js'
import { emptyHints, laterStubs } from '../../../src/scene/nodes/emptyHints.js'
import { planBadges } from '../../../src/scene/nodes/badges.js'
import { planLocks } from '../../../src/scene/nodes/locks.js'
import { rowOf } from '../../../src/scene/nodes/reactions.js'

const id = (s) => ('01JQ658C' + s).padEnd(26, '0')
const A = id('A')
const NA = id('NA')
const SA = id('SA')
const B = id('B')
const INB = id('INB')
const LOCK = Object.freeze({ by: 'pidcarol00000001', name: 'Carol' })

const frame = (fid, x, y, w, h, z, data = {}, parent = null) => ({ id: fid, t: 'frame', x, y, w, h, r: 0, z, parent, data: { title: 'Rahmen', ...data }, style: { fill: '#ffffff' } })
const note = (nid, x, y, z, parent, p = {}) => ({ id: nid, t: 'sticky', x, y, w: 200, h: 200, r: 0, z, parent, data: { text: 'Idee' }, style: { fill: '#fff6b7' }, ...p })

/** A (older) at (0, 0) 1000 × 800 with NA (600..800, 400..600, under B) and SA (100..300, 100..300, free); B (newer) from (500, 300). */
function board(extra = [], o = {}) {
	const m = new SceneModel()
	m.load([
		frame(A, 0, 0, 1000, 800, 'a0', o.aData ?? {}),
		note(NA, 600, 400, 'z9', A, o.na ?? {}),
		note(SA, 100, 100, 'z8', A, o.sa ?? {}),
		frame(B, 500, 300, 1000, 800, 'a1'),
		note(INB, 700, 700, 'a0', B),
		...extra,
	])
	return m
}

describe('SceneModel.hiddenAt', () => {
	test('a point of NA under B is hidden, one of SA is not; B\'s own note and B itself are not hidden by B', () => {
		const m = board()
		assert.equal(m.hiddenAt(NA, 700, 500), true)
		assert.equal(m.hiddenAt(SA, 200, 200), false)
		assert.equal(m.hiddenAt(INB, 800, 800), false)
		assert.equal(m.hiddenAt(B, 800, 800), false)
		assert.equal(m.hiddenAt(A, 700, 500), true, 'A\'s inside under B')
		assert.equal(m.hiddenAt('nope', 700, 500), false)
	})

	test('A brought to the front: nothing of A is hidden, B\'s note under A is', () => {
		const m = board()
		m.apply({ upserts: [frame(A, 0, 0, 1000, 800, 'a2')] })
		assert.equal(m.hiddenAt(NA, 700, 500), false)
		assert.equal(m.hiddenAt(INB, 800, 750), true)
	})

	test('an ancestor or an inner frame does not hide; an inner frame hides only what lies below it', () => {
		const m = new SceneModel()
		const P = id('P')
		const I = id('I')
		const N = id('N')
		m.load([frame(P, 0, 0, 1000, 1000, 'a0'), frame(I, 100, 100, 400, 400, 'a1', {}, P), note(N, 150, 150, 'a0', I)])
		assert.equal(m.hiddenAt(N, 200, 200), false)
		assert.equal(m.hiddenAt(I, 200, 200), false, 'P is its ancestor')
		assert.equal(m.hiddenAt(P, 200, 200), false, 'I lies inside P')
	})
})

describe('connector ends', () => {
	test('on B near the anchor of the hidden NA: no binding to NA; near SA\'s anchor: SA', () => {
		const m = board()
		// NA's right anchor is (800, 500): the point lies 10 to its right, inside B
		const s = snapAt(m, { x: 810, y: 500 }, { snapWorld: 30, tolWorld: 4 })
		assert.notEqual(s.target, NA)
		// SA's right anchor (300, 200), point outside SA, A's inside
		const t = snapAt(m, { x: 310, y: 200 }, { snapWorld: 30, tolWorld: 4 })
		assert.equal(t.target, SA)
	})
})

describe('overlays of covered items', () => {
	const PLAN = { lanes: { l00000001: { o: 'i0', h: 120, t: 'Row 1' }, l00000002: { o: 'i1', h: 120, t: 'Row 2' } }, tl: { start: '2027-01-04', unit: 'week', v: 2 } }
	const P1 = id('P1')
	const P2 = id('P2')

	test('the hint of an empty plan under a newer frame is left out, a free one stays', () => {
		const alone = new SceneModel()
		alone.load([frame(P1, 0, 0, 1200, 400, 'a0', PLAN)])
		const free = emptyHints(alone, [P1], 1)
		assert.equal(free.length, 1)
		const m = new SceneModel()
		m.load([frame(P1, 0, 0, 1200, 400, 'a0', PLAN), frame(P2, -50, -50, 1400, 600, 'a1', PLAN)])
		assert.deepEqual(emptyHints(m, [P1, P2], 1).map((h) => h.id), [P2])
	})

	test('the hint of an empty chronology and its "later" stub under a newer frame are left out', () => {
		const CH = { ch: { start: '2016', unit: 'year', scale: 'even' } }
		const alone = new SceneModel()
		alone.load([frame(P1, 0, 0, 960, 360, 'a0', CH)])
		assert.equal(emptyHints(alone, [P1], 1).length, 1)
		assert.equal(laterStubs(alone, [P1], 1).length, 1)
		const m = new SceneModel()
		m.load([frame(P1, 0, 0, 960, 360, 'a0', CH), frame(P2, -50, -50, 1200, 600, 'a1')])
		assert.equal(emptyHints(m, [P1], 1).length, 0)
		assert.equal(laterStubs(m, [P1], 1).length, 0)
	})

	test('vote badges: NA\'s badge under B is left out, SA\'s stays', () => {
		const m = board()
		const state = { badges: new Map([[NA, { mine: 1, total: 2 }], [SA, { mine: 1, total: 2 }]]), markVotable: false, votable: () => true }
		// NA's badge sits at its top right corner (800, 400): inside B
		assert.deepEqual(planBadges(m, [NA, SA], state).items.map((x) => x.id), [SA])
	})

	test('lock symbols: NA\'s under B is left out, SA\'s stays', () => {
		const m = board([], { na: { lock: LOCK }, sa: { lock: LOCK } })
		assert.deepEqual(planLocks(m, [NA, SA]).items.map((x) => x.id), [SA])
	})

	test('reaction rows: NA\'s under B is left out, SA\'s stays', () => {
		const m = board()
		const state = { canReact: true, everyNote: true, me: 'pidme00000000001', hover: null, selected: null, hidden: null, scale: 1 }
		assert.ok(rowOf(m, SA, state))
		assert.equal(rowOf(m, NA, state), null)
	})
})

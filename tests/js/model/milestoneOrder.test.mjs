/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 615: a milestone always draws above the bars of its plan.
 * - AK1 a milestone older than a bar of its plan lies directly above the plan's top bar
 * - AK2 the order stays total: foreign items between, above, equal keys, two plans
 * - AK3 no lift without a plan, for another plan's bars, in a chronology, without bars
 * - AK4 apply(): a new bar lifts, a removed or detached one lets go; summary.reordered
 * - AK5 hitTest on a milestone over a newer bar finds the milestone
 * - cost: 2000 items and a plan of 200 bars sort fast (the top bar is cached)
 */
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { assertFast } from '../timeLimit.mjs'
import { SceneModel } from '../../../src/model/SceneModel.js'

const id = (n) => '01JQ6150000000000000' + String(n).padStart(6, '0')
const F = id(1)
const G = id(2)

const plan = (pid = F, x = 0, z = 'a0', p = {}) => ({
	id: pid, t: 'frame', x, y: 0, w: 176 + 12 * 80, h: 64 + 160, r: 0, z, parent: null,
	data: { title: 'Plan', lanes: { l00000001: { o: 'i0', h: 80, t: 'A' }, l00000002: { o: 'i1', h: 80, t: 'B' } }, tl: { start: '2027-01-04', unit: 'week', v: 2 } },
	style: { fill: '#ffffff' },
	...p,
})
const bar = (n, z, parent = F, x = 176 + 160) => ({ id: id(n), t: 'shape', x, y: 64 + 16, w: 160, h: 48, r: 0, z, parent, data: { kind: 'tlBar', text: 'Bar ' + n }, style: { fill: '#a2d9fe' } })
const ms = (n, z, parent = F, x = 176 + 160 + 60) => ({ id: id(n), t: 'shape', x, y: 64 + 40 - 11, w: 22, h: 22, r: 0, z, parent, data: { kind: 'tlMilestone', text: 'M ' + n }, style: {} })
// (job 658) in the plan: content of another frame or of none compares by its frame (tree order)
const note = (n, z, parent = F) => ({ id: id(n), t: 'sticky', x: 3000, y: 3000, w: 100, h: 100, r: 0, z, parent, data: { text: 'n' }, style: {} })

function model(items) {
	const m = new SceneModel()
	m.load(items)
	return m
}

/** Every rotation and the reverse of ids sort to the same list. */
function stable(m, ids) {
	const want = m.sortByOrder(ids)
	for (let i = 0; i < ids.length; i++) {
		const rot = [...ids.slice(i), ...ids.slice(0, i)]
		assert.deepEqual(m.sortByOrder(rot), want, 'rotation ' + i)
		assert.deepEqual(m.sortByOrder(rot.reverse()), want, 'reverse of rotation ' + i)
	}
	// antisymmetric and transitive over every triple
	for (const a of ids) {
		for (const b of ids) {
			if (a === b) continue
			assert.equal(Math.sign(m.compareOrder(a, b)), -Math.sign(m.compareOrder(b, a)), 'antisymmetric')
			for (const c of ids) {
				if (c === a || c === b) continue
				if (m.compareOrder(a, b) < 0 && m.compareOrder(b, c) < 0) assert.ok(m.compareOrder(a, c) < 0, 'transitive')
			}
		}
	}
	return want
}

describe('job 615: a milestone above the bars of its plan', () => {
	test('AK1: older than a bar of its plan, it lies directly above the top bar', () => {
		const M = ms(10, 'i1')
		const B1 = bar(11, 'i2')
		const B2 = bar(12, 'i5')
		const N = note(13, 'i7')
		const m = model([plan(), M, B1, B2, N])
		assert.ok(m.compareOrder(M.id, B1.id) > 0)
		assert.ok(m.compareOrder(M.id, B2.id) > 0)
		assert.ok(m.compareOrder(B2.id, M.id) < 0)
		assert.deepEqual(m.sortByOrder([N.id, M.id, B2.id, B1.id]), [B1.id, B2.id, M.id, N.id])
	})

	test('AK2: total with a note between, an item above, a milestone above all bars, two lifted ones, equal keys, two plans', () => {
		const M1 = ms(20, 'i1')
		const M2 = ms(21, 'i0')
		const S = note(22, 'i3')
		const B = bar(23, 'i5')
		const T = note(24, 'i6')
		const M3 = ms(25, 'i8')
		const U = note(26, 'i7')
		// the same key as the top bar, from another client
		const E = note(27, 'i5')
		const m = model([plan(), M1, M2, S, B, T, M3, U, E])
		const ids = [M1, M2, S, B, T, M3, U, E].map((x) => x.id)
		const got = stable(m, ids)
		// S < B < (M2 < M1 lifted, by their own keys) < E (equal key, higher id than the bar) < T < U < M3
		assert.deepEqual(got, [S.id, B.id, M2.id, M1.id, E.id, T.id, U.id, M3.id])
		// two plans above each other: each lifts its own milestones only
		const B2 = bar(30, 'i4', G)
		const Mg = ms(31, 'i2', G)
		const m2 = model([plan(), plan(G, 100, 'a1'), M1, B, B2, Mg, S])
		const got2 = stable(m2, [M1.id, B.id, B2.id, Mg.id, S.id])
		// (job 658) the newer plan G lies above F together with everything in it
		assert.deepEqual(got2, [S.id, B.id, M1.id, B2.id, Mg.id])
		// a milestone and a bar with the same key: the milestone above, whatever the ids say
		const Mlow = ms(40, 'i5')
		const Bhigh = bar(41, 'i5')
		const Mhigh = ms(43, 'i5')
		const Blow = bar(42, 'i5', G)
		const m3 = model([plan(), plan(G, 100, 'a1'), Mlow, Bhigh, Blow, { ...Mhigh, parent: G }])
		stable(m3, [Mlow.id, Bhigh.id, Blow.id, Mhigh.id])
		assert.ok(m3.compareOrder(Mlow.id, Bhigh.id) > 0)
		assert.ok(m3.compareOrder(Mhigh.id, Blow.id) > 0)
	})

	test('AK3: no lift without a plan, for another plan\'s bars, in a plain frame, without bars', () => {
		const B = bar(50, 'i5')
		const loose = ms(51, 'i1', null)
		const other = ms(52, 'i2', G)
		const inFrame = ms(53, 'i3', id(3))
		const frame = { id: id(3), t: 'frame', x: 5000, y: 0, w: 400, h: 300, r: 0, z: 'a2', parent: null, data: { title: 'F' }, style: {} }
		const fb = bar(54, 'i6', id(3))
		const m = model([plan(), plan(G, 100, 'a1'), frame, B, loose, other, inFrame, fb])
		assert.deepEqual(stable(m, [B.id, loose.id, other.id, inFrame.id, fb.id]), [B.id, other.id, inFrame.id, fb.id, loose.id])
		// an unknown id still compares as content without a key
		assert.ok(m.compareOrder('nope', B.id) < 0)
	})

	test('AK4: apply(): a newer bar lifts the milestone, a removed or detached bar lets it go; the summary says reordered', () => {
		const M = ms(60, 'i1')
		const S = note(61, 'i3')
		const m = model([plan(), M, S])
		assert.deepEqual(m.sortByOrder([S.id, M.id]), [M.id, S.id])
		const B = bar(62, 'i5')
		m.apply({ upserts: [B] })
		assert.deepEqual(m.sortByOrder([S.id, M.id, B.id]), [S.id, B.id, M.id])
		// detached from the plan (parent null): no bar of the plan any more
		let sum = m.apply({ upserts: [{ ...B, parent: null }] })
		assert.equal(sum.reordered, true)
		assert.deepEqual(m.sortByOrder([S.id, M.id, B.id]), [M.id, S.id, B.id])
		sum = m.apply({ upserts: [B] })
		assert.equal(sum.reordered, true)
		assert.deepEqual(m.sortByOrder([S.id, M.id, B.id]), [S.id, B.id, M.id])
		// its kind changes to a milestone: nothing to lie above
		sum = m.apply({ upserts: [{ ...B, data: { kind: 'tlMilestone', text: 'x' } }] })
		assert.equal(sum.reordered, true)
		assert.deepEqual(m.sortByOrder([S.id, M.id, B.id]), [M.id, S.id, B.id])
		m.apply({ upserts: [B] })
		// sent behind the milestone again by z, then removed
		m.apply({ upserts: [{ ...B, z: 'i0' }] })
		assert.deepEqual(m.sortByOrder([S.id, M.id, B.id]), [B.id, M.id, S.id])
		m.apply({ upserts: [B] })
		m.apply({ removes: [B.id] })
		assert.deepEqual(m.sortByOrder([S.id, M.id]), [M.id, S.id])
		// load() forgets the old top bar too
		m.load([plan(), M, S, B])
		assert.ok(m.compareOrder(M.id, S.id) > 0)
		m.load([plan(), M, S])
		assert.ok(m.compareOrder(M.id, S.id) < 0)
	})

	test('AK5: hitTest where the milestone and the newer bar overlap finds the milestone', () => {
		const M = ms(70, 'i1')
		const B = bar(71, 'i5')
		const m = model([plan(), M, B])
		const a = m.abs(M.id)
		assert.equal(m.hitTest(a.x + a.w / 2, a.y + a.h / 2, 0), M.id)
		assert.equal(m.hitTest(a.x + a.w / 2, a.y + a.h / 2, 12), M.id, 'a finger')
		// beside the diamond, still on the bar
		assert.equal(m.hitTest(a.x - 40, a.y + a.h / 2, 0), B.id)
	})

	test('cost: 2000 notes and a plan of 200 bars and 50 milestones sort in well under a second', () => {
		const items = [plan()]
		for (let i = 0; i < 2000; i++) items.push(note(1000 + i, 'k' + String((i * 7919) % 2000).padStart(4, '0')))
		for (let i = 0; i < 200; i++) items.push(bar(4000 + i, 'j' + String(i).padStart(4, '0')))
		for (let i = 0; i < 50; i++) items.push(ms(5000 + i, 'i' + String(i).padStart(4, '0')))
		const m = model(items)
		const ids = items.slice(1).map((x) => x.id)
		const sorted = assertFast(500, () => m.sortByOrder(ids), { label: 'sortByOrder of 2250 items' }).result
		assert.equal(sorted.length, 2250)
		// the 50 milestones directly above the top bar, below every note
		assert.equal(sorted[199], id(4199))
		assert.equal(sorted[200], id(5000))
		assert.equal(sorted[249], id(5049))
	})
})

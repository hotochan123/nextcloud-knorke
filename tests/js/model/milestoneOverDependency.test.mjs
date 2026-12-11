/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 616: a dependency of a project plan yields to a milestone of that plan under the pointer
 * (SceneModel.hitTest), on the plan "Website-Relaunch" of the 6b fixtures:
 * - AK1 on "Design-Freigabe" (the dependency of its bar starts under it) the milestone hits, with a finger's,
 *   a mouse's and no tolerance, zoomed out too
 * - AK2 the dependency still hits along the rest of its route, also through the label box below the diamond
 * - AK3 a connector that is no dependency over the milestone still wins; a dependency still wins over a bar and a note
 * - AK5 accept: a refused milestone does not win
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { websiteRelaunch } from '../../../dev/e2e/fixtures/boards6b.mjs'
import { SceneModel } from '../../../src/model/SceneModel.js'

function board(extra = () => []) {
	const b = websiteRelaunch()
	const named = (text) => b.items.find((i) => i.data?.text === text)
	const ms = named('Design-Freigabe')
	const bar = named('Visuelles Design')
	const dep = b.items.find((i) => i.t === 'connector' && i.data.start.item === bar.id)
	const m = new SceneModel()
	m.load([...b.items, ...extra({ ms, bar, dep, plan: b.id })])
	const a = m.abs(ms.id)
	return { m, named, items: b.items, ms: ms.id, bar: bar.id, dep: dep.id, plan: b.id, cx: a.x + a.w / 2, cy: a.y + a.h / 2 }
}
/** hitTest at a point given in screen px from (x, y), with a tolerance in screen px, as the scene asks. */
const FREE = '01KN6BC00000000000000000F1'
const NOTE = '01KN6BC00000000000000000N1'
const hit = (m, x, y, tolPx, s = 1, opts = {}) => m.hitTest(x, y, tolPx / s, { edgeWorld: 6 / s, scale: s, ...opts })

describe('job 616: a milestone wins against the dependency under it', () => {
	test('AK1: the middle of the milestone and 8 px beside it, tolerance 12, 4 and 0 at 100 %', () => {
		const { m, ms, cx, cy } = board()
		for (const tol of [12, 4, 0]) {
			for (const dx of [-8, 0, 8]) assert.equal(hit(m, cx + dx, cy, tol), ms, `tol ${tol}, dx ${dx}`)
		}
	})

	test('AK1: its middle with a finger at 50 % and 25 %', () => {
		const { m, ms, cx, cy } = board()
		for (const s of [0.5, 0.25]) assert.equal(hit(m, cx, cy, 12, s), ms, `scale ${s}`)
	})

	test('AK2: the dependency hits on its route away from the milestone', () => {
		const { m, ms, dep, cx, cy } = board()
		const pts = m.routeOf(dep).geom.points
		// the middle of its vertical piece between the two rows
		const [x, y] = [pts[2], (pts[3] + pts[5]) / 2]
		assert.ok(pts[2] === pts[4] && Math.hypot(x - cx, y - cy) > 30, 'out of the reach of the diamond')
		for (const tol of [12, 4, 0]) assert.equal(hit(m, x, y, tol), dep, `tol ${tol}`)
		// nor does the milestone take the line through the label box below its diamond (a hit of the milestone, too)
		const below = m.abs(ms).y + m.abs(ms).h + 17
		assert.equal(hit(m, x, below, 4, 1, { accept: (id) => id === ms }), ms, 'the label box hits the milestone')
		for (const tol of [4, 0]) assert.equal(hit(m, x, below, tol), dep, `label, tol ${tol}`)
	})

	test('AK3: a connector bound to nothing of the plan over the milestone still wins', () => {
		const { m, cx, cy } = board(({ ms }) => [
			{ id: FREE, t: 'connector', x: 0, y: 0, w: 0, h: 0, r: 0, z: 'zz', parent: null, data: { start: { x: ms.x - 40, y: ms.y + 11 }, end: { x: ms.x + 80, y: ms.y + 11 }, route: 'straight' }, style: { stroke: '#1a1a1a', strokeWidth: 2 } },
		])
		for (const tol of [12, 4, 0]) assert.equal(hit(m, cx, cy, tol), FREE, `tol ${tol}`)
	})

	test('AK3: a dependency still wins over the bar it leaves and over a note under it', () => {
		// the second dependency leaves "Frontend-Umsetzung", where no milestone sits
		const { m, dep, named, items } = board(({ ms }) => [{ id: NOTE, t: 'sticky', x: ms.x - 29, y: ms.y + 31, w: 200, h: 200, r: 0, z: 'a0', parent: null, data: { text: 'n' }, style: { fill: '#a8d8f8' } }])
		const front = named('Frontend-Umsetzung')
		const dep2 = items.find((i) => i.t === 'connector' && i.data.start.item === front.id).id
		const start = m.routeOf(dep2).geom.points
		for (const tol of [12, 4]) assert.equal(hit(m, start[0] - 1, start[1], tol), dep2, `bar, tol ${tol}`)
		const pts = m.routeOf(dep).geom.points
		const [x, y] = [pts[2], (pts[3] + pts[5]) / 2]
		assert.equal(hit(m, x + 30, y, 0), NOTE, 'the note lies there')
		for (const tol of [12, 4, 0]) assert.equal(hit(m, x, y, tol), dep, `note, tol ${tol}`)
	})

	test('AK5: accept refuses the milestone: the dependency stays; accept refuses lines: the milestone as before', () => {
		const { m, ms, dep, cx, cy } = board()
		assert.equal(hit(m, cx, cy, 12, 1, { accept: (id) => id !== ms }), dep)
		assert.equal(hit(m, cx, cy, 12, 1, { accept: (id) => m.get(id).t !== 'connector' }), ms)
	})

	test('a milestone of another plan under the dependency does not win', () => {
		const P2 = '01KN6BC00000000000000000P2'
		const M2 = '01KN6BC00000000000000000M2'
		const { m, ms, dep, cx, cy } = board(({ ms: own }) => [
			{ id: P2, t: 'frame', x: 5000, y: 0, w: 176 + 4 * 80, h: 64 + 80, r: 0, z: 'a0', parent: null, data: { title: 'Other', lanes: { l00000001: { o: 'i0', h: 80, t: 'Row' } }, tl: { start: '2027-01-04', unit: 'week', v: 2 } }, style: { fill: '#ffffff' } },
			// stored so that it lies exactly where "Design-Freigabe" lies
			{ id: M2, t: 'shape', x: own.x - 5000, y: own.y, w: 22, h: 22, r: 0, z: 'a1', parent: P2, data: { kind: 'tlMilestone', text: 'Other' }, style: {} },
		])
		assert.ok(Math.abs(m.abs(M2).x - m.abs(ms).x) < 1e-6 && m.abs(M2).y === m.abs(ms).y)
		// "Design-Freigabe" refused: only the foreign milestone lies under the dependency, and the line stays
		assert.equal(hit(m, cx, cy, 12, 1, { accept: (id) => id !== ms }), dep)
	})
})

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 626, round 7: random sessions on chronologies stored before the job (chronoOldBoards.mjs; frames of the
 * least height 360 and higher ones, even, "lens" and logarithmic lines, one to four periods, some items locked). Two
 * people change dates, drag, add, delete, lock, undo and redo, an old client lays a band again. After every step:
 * - both models keep as stored what the server has, and show what a fresh load shows
 * - no card lies in a bracket or outside the frame, every box reaches the line
 * - nothing is refused because of a locked item unless that item would have to move (the layout before the job
 *   refused then too)
 * The seeds are fixed: a failure names its seed and its steps.
 */
import { test, after, before } from 'node:test'
import assert from 'node:assert/strict'
import { lineYOf } from '../../../src/model/chronoFrame.js'
import { chronoViews } from '../../../src/model/chronoView.js'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { F, LOCK, oldBoard, play, randomStep, rng } from './chronoOldBoards.mjs'

const BOARDS = 240
const STEPS = 14
const PARTS = 4

// the ids of new items sort in the order they are made, on every run
const realNow = Date.now
let tick = 1.7e12
before(() => { Date.now = () => ++tick })
after(() => { Date.now = realNow })

const key = (it) => JSON.stringify([it.x, it.y, it.w, it.h, it.parent, it.data])
const loaded = (srv) => {
	const m = new SceneModel()
	m.load(structuredClone([...srv.live.values()]))
	return m
}

/** Checks everything that must hold after a step. */
function holds({ srv, a, b }, where) {
	assert.equal(srv.bad, 0, 'the server takes every op' + where)
	const fresh = loaded(srv)
	for (const { s: { model } } of [a, b]) {
		assert.deepEqual([...model.ids()].sort(), [...srv.live.keys()].sort(), 'the same items' + where)
		for (const [id, it] of srv.live) {
			assert.equal(key(model.stored(id)), key(it), 'stored as on the server: ' + id + where)
			assert.equal(key(model.get(id)), key(fresh.get(id)), 'shown as after a reload: ' + id + where)
		}
	}
	if (!fresh.has(F)) return
	const f = fresh.get(F)
	const L = lineYOf(f.data, f.h)
	const views = chronoViews(fresh, F).items
	const kids = [...srv.live.keys()].map((id) => fresh.get(id)).filter((c) => c.parent === F)
	const pers = kids.filter((c) => c.data.kind === 'chPeriod')
	for (const p of pers) assert.ok(p.y >= L + 50 - 0.01 && p.y + p.h <= f.h, 'a bracket under the line: ' + p.id + where)
	for (const c of kids.filter((k) => k.data.kind === 'chEvent')) {
		const v = views.get(c.id).card
		const box = { x: c.x + v.x, y: c.y + v.y, w: v.w, h: v.h }
		assert.ok(box.y >= 0 && box.y + box.h <= f.h, 'the card in the frame: ' + c.id + ' ' + JSON.stringify([box, f.h]) + where)
		for (const p of pers) {
			assert.ok(p.x >= box.x + box.w || box.x >= p.x + p.w || p.y >= box.y + box.h || box.y >= p.y + p.h, 'no bracket on the card: ' + c.id + ' ' + p.id + where)
		}
		assert.ok(Math.abs((c.data.side === 'below' ? c.y : c.y + c.h) - L) <= 1, 'the box reaches the line: ' + c.id + where)
	}
}

/**
 * @param {object[]} items the board before a refused step
 * @param {Array} step the step
 * @return {Promise<boolean>} without any lock the step moves an item that was locked: to another x, width or size, or
 *   a note because the upper row does not fit over the line
 */
async function moves(items, step) {
	const g = await play(items.map((it) => ({ ...structuredClone(it), lock: null })))
	const shown = loaded(g.srv)
	await g.do(step)
	const next = loaded(g.srv)
	const f = shown.get(F)
	const row = Math.max(0, ...[...g.srv.live.keys()].map((id) => next.get(id)).filter((c) => c.parent === F && c.data.kind === 'chEvent' && c.data.side !== 'below').map((c) => c.h))
	return items.filter((it) => it.lock && it.parent === F).some(({ id }) => {
		const [p, q] = [shown.get(id), next.get(id)]
		return p.x !== q.x || p.w !== q.w || p.data.side !== q.data.side || (p.data.side === 'above' && p.h !== q.h) || (p.t === 'sticky' && row > lineYOf(f.data, f.h))
	})
}

const seen = { least: 0, refused: 0, locked: 0, steps: 0 }
for (let part = 0; part < PARTS; part++) {
	test('job 626 round 7: random steps on old chronologies, part ' + (part + 1), async () => {
		for (let seed = part * BOARDS / PARTS + 1; seed <= (part + 1) * BOARDS / PARTS; seed++) {
			const r = rng(seed)
			const items = oldBoard(r).map((it) => (it.id !== F && r() < 0.2 ? { ...it, lock: LOCK } : it))
			if (items[0].h === 360) seen.least++
			const g = await play(items)
			const ids = items.slice(1).map((it) => it.id)
			const done = []
			holds(g, ' (seed ' + seed + ')')
			for (let n = 0; n < STEPS; n++) {
				const step = randomStep(r, ids)
				done.push(JSON.stringify(step))
				const where = ' (seed ' + seed + '; ' + done.join(' ') + ')'
				const was = structuredClone([...g.srv.live.values()])
				const rev = g.srv.rev
				const refused = await g.do(step)
				for (const id of g.srv.live.keys()) if (id !== F && !ids.includes(id)) ids.push(id)
				seen.steps++
				if (!refused && g.srv.rev > rev && was.some((it) => it.lock)) seen.locked++
				if (refused) {
					seen.refused++
					assert.ok(await moves(was, step), 'refused although no locked item has to move' + where)
				}
				holds(g, where)
			}
		}
	})
}

test('job 626 round 7: the random steps reach what they are for', () => {
	assert.ok(seen.least > 20 && seen.refused > 20 && seen.locked > 200, JSON.stringify(seen))
})

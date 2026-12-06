/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 365, BoardSession.commit: the label of a symbol, BPMN event or
 * gateway that the own edit gave a collision gets a new data.labelSide in the
 * same send and the same undo step.
 * - AK4: a connector docking at the bottom moves the label above, one undo
 *   takes both back, redo brings both; a free side stays; someone else's
 *   change never writes anything
 * - AK5: "Label" by hand (setLabelSide) pins, a later edit leaves the side
 *   (job 367: the label slides along it), "auto" unpins and the choice runs
 *   at once (a free slid place stays)
 * - risks: a locked gateway gets no patch; the selection reports labelSide
 * Factory job 367: "Left" by hand slides the label of a boundary event below
 * its task in the same undo step (AK3), a new exit slides it (AK2), an old
 * pinned belowRight shows as "Below" (AK5)
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BoardSession } from '../../../src/board/BoardSession.js'
import { connectItems } from '../../../src/board/actions.js'
import { labelCollides } from '../../../src/model/labelSide.js'
import { SceneModel, shapeLabelOf } from '../../../src/model/SceneModel.js'
import { applyPatch, itemFromPut } from '../../../src/model/paths.js'
import { FakeClock } from '../sync/fakeClock.mjs'
import { FakeScene, ID, connector, memoryStorage, shape } from './fakes.mjs'

const G = ID(1)
const T = ID(2)
const C = ID(3)
const T0 = 1760100000000
const ME = { pid: 'pidalice00000001', name: 'Alice Adler', role: 'owner', guest: false, mod: true, source: 'own' }
const gateway = (extra = {}) => shape(G, { x: 0, y: 0, w: 50, h: 50, data: { kind: 'bpmnExclusive', text: 'Genehmigt?' }, ...extra })
const task = shape(T, { x: 0, y: 300, w: 50, h: 50 })
const bottomExit = () => connector(C, { item: G, ax: 0.5, ay: 1 }, { item: T, ax: 0.5, ay: 0 })

async function open(items) {
	const clock = new FakeClock(10000)
	const ui = { selection: [] }
	const live = new Map(items.map((it) => [it.id, structuredClone(it)]))
	const changed = []
	let rev = 5
	const store = (it) => {
		live.set(it.id, structuredClone(it))
		changed.push([++rev, it.id])
	}
	const tr = {
		kind: 'user',
		calls: [],
		async snapshot() {
			return { proto: 2, epoch: 'k3x9a0b2', now: T0, rev, minRev: 0, board: { id: 7, title: 'Board', role: 'owner', metaRev: 0, meta: {} }, me: ME, items: [...live.values()] }
		},
		async sync(body, opts = {}) {
			if (opts.keepalive) return {}
			tr.calls.push(structuredClone(body))
			const res = (body.ops ?? []).map((op) => {
				if (op.o === 'patch' && live.has(op.id)) {
					const it = structuredClone(live.get(op.id))
					applyPatch(it, op.p)
					store(it)
				} else if (op.o === 'put') {
					store(itemFromPut(op))
				} else if (op.o === 'remove') {
					live.delete(op.id)
					changed.push([++rev, op.id])
				}
				return 'ok'
			})
			const ids = new Set(changed.filter(([r]) => r > body.since).map(([, id]) => id))
			const out = { rev, items: [...ids].filter((id) => live.has(id)).map((id) => structuredClone(live.get(id))), removed: [...ids].filter((id) => !live.has(id)), presence: {} }
			if (body.ops) out.acks = { seq: body.seq, rev, res }
			return out
		},
	}
	const s = new BoardSession({
		container: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }) },
		mode: 'user',
		boardId: 7,
		ui: { onSelection: (x) => ui.selection.push(x) },
		deps: {
			SceneModel,
			SceneManager: FakeScene,
			transport: tr,
			storage: memoryStorage(),
			now: clock.now,
			sleep: clock.sleep,
			rand: () => 0.5,
			win: null,
			toast: () => {},
			info: () => {},
			wall: () => T0 - 10000 + clock.now(),
		},
	})
	await s.open()
	await clock.advance(0)
	return { s, clock, tr, ui, store, live }
}

const sentAfter = async (h, n) => {
	await h.clock.advance(200)
	return h.tr.calls.slice(n).flatMap((b) => b.ops ?? [])
}
const side = (h) => h.s.model.get(G).data?.labelSide

test('AK4: a connector docking at the bottom moves the label above, in the same send and undo step', async () => {
	const h = await open([gateway(), task])
	const n = h.tr.calls.length
	h.s.commit(connectItems(h.s.model, { start: { item: G, ax: 0.5, ay: 1 }, end: { item: T, ax: 0.5, ay: 0 }, route: 'straight' }, () => C))
	assert.equal(side(h), 'above')
	const ops = await sentAfter(h, n)
	assert.deepEqual(ops.map((op) => [op.o, op.id]), [['put', C], ['patch', G]])
	assert.deepEqual(ops[1].p, { 'data.labelSide': 'above' })
	assert.equal(h.s.undoStack.done.length, 1, 'one undo step')
	h.s.undo()
	await h.clock.advance(200)
	assert.equal(h.s.model.has(C), false)
	assert.equal(side(h) ?? null, null, 'the label is below again')
	h.s.redo()
	await h.clock.advance(200)
	assert.equal(h.s.model.has(C), true)
	assert.equal(side(h), 'above')
})

test('AK4: a free side stays; moving the task away does not bring the label back below', async () => {
	const h = await open([gateway({ data: { kind: 'bpmnExclusive', text: 'Genehmigt?', labelSide: 'above' } }), task, bottomExit()])
	const n = h.tr.calls.length
	h.s.commit({ ops: [{ o: 'patch', id: T, p: { x: 400 } }], inverse: [{ o: 'patch', id: T, p: { x: 0 } }] })
	const ops = await sentAfter(h, n)
	assert.deepEqual(ops.map((op) => op.id), [T])
	assert.equal(side(h), 'above')
})

test('AK4: someone else\'s connector at the bottom writes nothing here', async () => {
	const h = await open([gateway(), task])
	const n = h.tr.calls.length
	h.store(bottomExit())
	await h.clock.advance(2500)
	assert.equal(h.s.model.has(C), true)
	const ops = await sentAfter(h, n)
	assert.deepEqual(ops, [])
	assert.equal(side(h) ?? null, null)
})

test('AK5: a side by hand is kept by later edits (job 367: it slides); auto unpins and chooses at once', async () => {
	const h = await open([gateway(), task])
	h.s.select([G])
	h.s.setLabelSide('below')
	await h.clock.advance(200)
	assert.equal(h.s.model.get(G).data.labelPin, 'on')
	assert.equal(h.ui.selection.at(-1).labelSide, 'below')
	h.s.commit(connectItems(h.s.model, { start: { item: G, ax: 0.5, ay: 1 }, end: { item: T, ax: 0.5, ay: 0 }, route: 'straight' }, () => C))
	assert.equal(side(h) ?? null, null, 'stays below though the exit runs through it')
	const slid = h.s.model.get(G).data.labelShift
	assert.ok(slid > 0, 'job 367: slid right of the exit')
	await h.clock.advance(200)
	const n = h.tr.calls.length
	h.s.setLabelSide('auto')
	const ops = await sentAfter(h, n)
	// the slid place below is free: auto keeps it
	assert.deepEqual(ops, [{ o: 'patch', id: G, p: { 'data.labelPin': null } }])
	assert.equal(h.ui.selection.at(-1).labelSide, 'auto')
	h.s.undo()
	await h.clock.advance(200)
	assert.equal(h.s.model.get(G).data.labelPin, 'on')
	assert.equal(side(h) ?? null, null)
	assert.equal(h.s.model.get(G).data.labelShift, slid)
})

test('risk: a locked gateway gets no patch', async () => {
	const h = await open([gateway({ lock: { by: 'pidbob0000000001', name: 'Bob', at: T0 } }), task])
	const n = h.tr.calls.length
	h.s.commit(connectItems(h.s.model, { start: { item: G, ax: 0.5, ay: 1 }, end: { item: T, ax: 0.5, ay: 0 }, route: 'straight' }, () => C))
	const ops = await sentAfter(h, n)
	assert.deepEqual(ops.map((op) => op.id), [C])
	assert.equal(side(h) ?? null, null)
})

// job 367: the user's example, a boundary event on the bottom of a task with its exit going down
const boundary = (data = {}) => shape(G, { x: 60, y: 62, w: 36, h: 36, data: { kind: 'bpmnIntermediate', text: 'Betrag falsch', ...data } })
const host = shape(ID(5), { x: 0, y: 0, w: 120, h: 80, data: { kind: 'bpmnTask', text: 'Rechnung prüfen' } })
const target = shape(T, { x: 48, y: 300, w: 60, h: 40 })

test('job 367 AK3: "Left" by hand keeps the side left and slides the label below the task, in one undo step', async () => {
	const h = await open([host, boundary(), target, bottomExit()])
	h.s.select([G])
	await h.clock.advance(200)
	const n = h.tr.calls.length
	h.s.setLabelSide('left')
	const ops = await sentAfter(h, n)
	const d = h.s.model.get(G).data
	assert.equal(d.labelSide, 'left')
	assert.equal(d.labelPin, 'on')
	assert.ok(d.labelShift > 0, 'slid down')
	assert.deepEqual(ops.map((op) => op.id), [G])
	assert.equal(ops[0].p['data.labelShift'], d.labelShift)
	const a = h.s.model.abs(G)
	const l = shapeLabelOf(h.s.model.get(G), a)
	assert.ok(a.y + l.y >= 80, 'below the task box')
	assert.ok(a.x + l.x + l.w <= 60, 'left of the event')
	h.s.undo()
	await h.clock.advance(200)
	const u = h.s.model.get(G).data
	assert.deepEqual([u.labelSide ?? null, u.labelPin ?? null, u.labelShift ?? null], [null, null, null])
	h.s.redo()
	await h.clock.advance(200)
	assert.equal(h.s.model.get(G).data.labelShift, d.labelShift)
})

test('job 367 AK2: a new exit downward gives the boundary event a free slid place', async () => {
	const h = await open([host, boundary(), target])
	h.s.commit(connectItems(h.s.model, { start: { item: G, ax: 0.5, ay: 1 }, end: { item: T, ax: 0.5, ay: 0 }, route: 'straight' }, () => C))
	const d = h.s.model.get(G).data
	assert.ok(typeof d.labelShift === 'number' && d.labelShift !== 0)
	assert.equal(labelCollides(h.s.model, G, d.labelSide, d.labelShift), false)
	assert.equal(h.s.undoStack.done.length, 1)
})

test('job 367 AK5: an old belowRight pinned by hand shows as "Below" in the context bar', async () => {
	const h = await open([gateway({ data: { kind: 'bpmnExclusive', text: 'Genehmigt?', labelSide: 'belowRight', labelPin: 'on' } })])
	h.s.select([G])
	await h.clock.advance(200)
	assert.equal(h.ui.selection.at(-1).labelSide, 'below')
})

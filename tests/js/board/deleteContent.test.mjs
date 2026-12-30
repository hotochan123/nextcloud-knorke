/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 625: deleting a chronology or a project plan deletes its
 * content, locked items and the connectors between its items too, in one undo
 * step; an ordinary frame and swimlanes hand theirs to the board. The fake
 * server keeps the rules of SyncService for `with` and locks.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deleteItems } from '../../../src/board/actions.js'
import { BoardSession } from '../../../src/board/BoardSession.js'
import { applyPatch, itemFromPut } from '../../../src/model/paths.js'
import { FakeClock } from '../sync/fakeClock.mjs'
import { FakeScene, ID, RoutedModel, connector, frame, memoryStorage, shape, sticky } from './fakes.mjs'

const F = ID('F1')
const G = ID('F2')
const [A, B, C, N, M] = [1, 2, 3, 4, 5].map(ID)
const [AB, AN, MN] = ['C1', 'C2', 'C3'].map(ID)
const BOB = { pid: 'pidbob0000000001', name: 'Bob Berg', role: 'edit', guest: false, mod: false, source: 'share' }
const byCarol = { by: 'pidcarol00000001', name: 'Carol' }
const LANES = { l0000000a: { o: 'i1', h: 300, t: 'Row' } }
const CH = { title: 'History', ch: { start: '2016', unit: 'year', scale: 'even' } }
const TL = { title: 'Plan', lanes: LANES, tl: { start: '2030-01-07', unit: 'week', v: 2 } }

/** A container at (1000, 500) with the shape A (locked by Carol), the note B; the notes N and M on the board; connectors A–B, A–N, M–N. */
const seed = (data, extra = {}) => [
	frame(F, { x: 1000, y: 500, w: 960, h: 360, z: 'a0', data, ...extra }),
	shape(A, { x: 10, y: 120, w: 160, h: 40, z: 'i1', parent: F, lock: byCarol }),
	sticky(B, { x: 300, y: 120, z: 'i2', parent: F }),
	sticky(N, { x: 0, y: 0, z: 'i3' }),
	sticky(M, { x: 400, y: 0, z: 'i4' }),
	connector(AB, { item: A }, { item: B }, { z: 'i5' }),
	connector(AN, { item: A }, { item: N }, { z: 'i6' }),
	connector(MN, { item: M }, { item: N }, { z: 'i7' }),
]

function server(items) {
	const srv = { live: new Map(items.map((it) => [it.id, { group: null, lock: null, ...structuredClone(it) }])), kept: new Map(), rev: 5, changed: [] }
	const apply = (op) => {
		const it = srv.live.get(op.id)
		if (op.o === 'put') {
			if (it) return 'dup'
			const p = itemFromPut(op)
			if (p.parent !== null && !srv.live.has(p.parent)) return 'bad'
			if (p.t === 'connector' && ['start', 'end'].some((w) => p.data[w].item && !srv.live.has(p.data[w].item))) return 'bad'
			srv.live.set(op.id, { ...p, lock: srv.kept.get(op.id) ?? null })
		} else if (!it) {
			return 'gone'
		} else if (op.o === 'remove') {
			const cont = srv.live.get(op.with)
			if (cont?.lock || (it.lock && !cont)) return 'itemlocked'
			srv.live.delete(op.id)
			srv.kept.set(op.id, it.lock ?? null)
			for (const c of srv.live.values()) assert.notEqual(c.parent, op.id, 'the content goes before its container')
		} else {
			if (it.lock && !('lock' in op.p)) return 'itemlocked'
			applyPatch(it, structuredClone(op.p))
		}
		srv.changed.push([++srv.rev, op.id])
		return 'ok'
	}
	srv.apply = (ops) => ops.map(apply)
	srv.since = (rev) => {
		const ids = [...new Set(srv.changed.filter(([r]) => r > rev).map(([, id]) => id))]
		return { items: ids.filter((id) => srv.live.has(id)).map((id) => structuredClone(srv.live.get(id))), removed: ids.filter((id) => !srv.live.has(id)) }
	}
	return srv
}

async function open(items) {
	const clock = new FakeClock(10000)
	const infos = []
	const toasts = []
	const srv = server(items)
	const calls = []
	const s = new BoardSession({
		container: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }) },
		mode: 'user',
		boardId: 7,
		ui: {},
		deps: {
			SceneModel: RoutedModel,
			SceneManager: FakeScene,
			transport: {
				kind: 'user',
				async snapshot() {
					return { proto: 2, epoch: 'k3x9a0b2', now: 1760100000000, rev: srv.rev, minRev: 0, board: { id: 7, title: 'B', role: 'edit', metaRev: 3, meta: {} }, me: BOB, items: structuredClone([...srv.live.values()]) }
				},
				async sync(body) {
					calls.push(structuredClone(body))
					const res = body.ops ? srv.apply(body.ops) : null
					const out = { rev: srv.rev, ...srv.since(body.since), presence: {} }
					if (res) out.acks = { seq: body.seq, rev: srv.rev, res }
					return out
				},
			},
			storage: memoryStorage(),
			now: clock.now,
			sleep: clock.sleep,
			rand: () => 0.5,
			win: null,
			toast: (m, o) => toasts.push(o?.hook ?? m),
			info: (m, o) => infos.push(o?.hook ?? m),
			wall: () => 1760090000000 + clock.now(),
		},
	})
	await s.open()
	await clock.advance(0)
	return { s, srv, calls, infos, toasts, settle: () => clock.advance(5000), state: () => structuredClone(new Map([...srv.live].sort())) }
}

for (const [name, data] of [['chronology', CH], ['project plan', TL]]) {
	test(`AK1 AK3 AK4 AK7: deleting a ${name} takes everything in it along, undo brings it all back with the lock, redo deletes it again`, async () => {
		const h = await open(seed(data))
		const was = h.state()
		const steps = h.s.undoStack.done.length
		h.s.select([F])
		h.s.deleteSelection()
		await h.settle()
		assert.deepEqual([...h.srv.live.keys()].sort(), [N, M, AN, MN].sort(), 'the connector between two of its items goes too')
		assert.equal(h.srv.live.get(AN).data.start.item, undefined, 'one that leads out stays with a free end')
		assert.deepEqual(h.calls.flatMap((c) => c.ops ?? []).filter((o) => o.o === 'patch').map((o) => o.id), [AN], 'nothing is freed')
		assert.equal(h.s.undoStack.done.length, steps + 1)
		h.s.undo()
		await h.settle()
		assert.deepEqual(h.state(), was)
		assert.deepEqual(h.s.model.get(A).lock, byCarol)
		h.s.redo()
		await h.settle()
		assert.deepEqual([...h.srv.live.keys()].sort(), [N, M, AN, MN].sort())
		h.s.undo()
		await h.settle()
		assert.deepEqual(h.state(), was)
		assert.deepEqual([h.infos, h.toasts], [[], []])
	})
}

test('AK4: a locked chronology stays with everything in it; picked with its locked event it leaves no notice and no selection', async () => {
	let h = await open(seed(CH, { lock: byCarol }))
	h.s.select([F])
	h.s.deleteSelection()
	await h.settle()
	assert.equal(h.srv.live.size, 8)
	assert.deepEqual([h.infos, h.s.selection], [['lock-delete'], [F]])
	h = await open(seed(CH))
	h.s.select([A, B, F])
	h.s.deleteSelection()
	await h.settle()
	assert.equal(h.srv.live.size, 4)
	assert.deepEqual([h.infos, h.toasts, h.s.selection], [[], [], []])
	const ids = h.calls.flatMap((c) => c.ops ?? []).filter((o) => o.o === 'remove').map((o) => o.id)
	assert.equal(new Set(ids).size, ids.length, 'no item twice')
})

test('AK7: redo sends nothing of a plan someone locked after the undo', async () => {
	for (const data of [TL, CH]) {
		// a connector leads out (A–N), B and N are a group, a covered note was freed
		const items = [...seed(data), sticky(C, { x: 500, y: 100, z: 'i8', parent: F, data: { covered: true } })]
		for (const it of items) if (it.id === B || it.id === N) it.group = ID('G1')
		const h = await open(items)
		h.s.select([F])
		h.s.deleteSelection()
		await h.settle()
		assert.equal(h.srv.live.get(N).group, null)
		h.s.undo()
		await h.settle()
		h.srv.live.get(F).lock = byCarol
		h.srv.changed.push([++h.srv.rev, F])
		await h.settle()
		const was = h.state()
		const n = h.calls.length
		h.s.redo()
		await h.settle()
		assert.deepEqual(h.calls.slice(n).flatMap((c) => c.ops ?? []), [], 'no op at all')
		assert.deepEqual(h.state(), was)
		assert.deepEqual(h.infos, ['lock-undo'])
	}
})

test('AK7: the rest of the step still goes: a note deleted together with a plan that is locked now', async () => {
	const h = await open(seed(TL))
	h.s.select([F, M])
	h.s.deleteSelection()
	await h.settle()
	h.s.undo()
	await h.settle()
	h.srv.live.get(F).lock = byCarol
	h.srv.changed.push([++h.srv.rev, F])
	await h.settle()
	h.s.redo()
	await h.settle()
	assert.deepEqual([h.srv.live.has(M), h.srv.live.has(F), h.srv.live.get(AN).data.start.item, h.srv.live.get(MN).data.start.item], [false, true, A, undefined])
})

test('risk: the plan is locked while it is being deleted: nothing of it goes, the board shows it again', async () => {
	const h = await open(seed(TL))
	h.srv.live.get(F).lock = byCarol
	// with one of its notes picked too (Ctrl+A)
	h.s.select([B, F])
	h.s.deleteSelection()
	await h.settle()
	assert.equal([F, A, B, AB].every((id) => h.srv.live.has(id) && h.s.model.has(id)), true)
	assert.equal(h.toasts.includes('lock-held'), true)
})

test('AK8: a plan with 450 items: at most 200 ops a request, the plan last; one undo brings all back', async () => {
	const many = Array.from({ length: 450 }, (_, i) => sticky(ID('X' + i), { x: i, y: 120, z: 'i' + i, parent: F, lock: i % 2 ? byCarol : null }))
	const h = await open([frame(F, { w: 960, h: 360, data: TL }), ...many])
	const was = h.state()
	h.s.select([F])
	h.s.deleteSelection()
	await h.settle()
	assert.equal(h.srv.live.size, 0)
	const sent = h.calls.filter((c) => c.ops).map((c) => c.ops)
	assert.equal(Math.max(...sent.map((o) => o.length)), 200)
	assert.equal(sent.at(-1).at(-1).id, F)
	h.s.undo()
	await h.settle()
	assert.deepEqual(h.state(), was)
})

test('AK2: swimlanes hand their content to the board; a frame around a chronology hands it on with its content', () => {
	let m = new RoutedModel(seed({ title: 'L', lanes: LANES }))
	let r = deleteItems(m, [F])
	assert.deepEqual(r.ops.filter((o) => o.o === 'remove'), [{ o: 'remove', id: F }])
	assert.deepEqual(r.ops.filter((o) => o.o === 'patch').map((o) => [o.id, o.p.parent]).sort(), [[A, null], [B, null]].sort())
	m = new RoutedModel([frame(G, { w: 3000, h: 3000 }), ...seed(CH, { parent: G })])
	r = deleteItems(m, [G])
	assert.deepEqual(r.ops.map((o) => [o.o, o.id]), [['patch', F], ['remove', G]])
	r = deleteItems(m, [G, F])
	assert.equal(r.ops.filter((o) => o.o === 'remove').length, 5)
})

test('risk: a note of someone else covered by private writing is freed, not deleted', () => {
	const m = new RoutedModel([...seed(CH), sticky(C, { x: 500, y: 100, parent: F, data: { covered: true } })])
	const r = deleteItems(m, [F])
	assert.equal(r.ops.some((o) => o.o === 'remove' && o.id === C), false)
	assert.deepEqual(r.ops.find((o) => o.id === C), { o: 'patch', id: C, p: { x: 1500, y: 600, parent: null } })
})

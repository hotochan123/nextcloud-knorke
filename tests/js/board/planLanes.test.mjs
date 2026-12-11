/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 541 (design round 6b step 3: lanes on overlap in a project plan), the session
 * (BoardSession.laneFixes after every own commit):
 * - AK2 a bar dropped on another of its row: the row 136, both bars visible (+16, +72), the plan 56 higher, the row
 *   below with it, the dependency at both bars; one undo step takes all back
 * - AK3 dragged back into another row: the row 80 again
 * - AK5 every op of the step sets only x, y (same parent), h and data.lanes.<key>.h (besides the move itself)
 * - AK6 a side handle that makes two bars overlap, the delete of an overlapping bar and the key B fix the lanes in
 *   the same step; an edit of another person does not make this client send anything
 * - AK7 a locked note in the row below: no fix
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BoardSession } from '../../../src/board/BoardSession.js'
import { FakeClock } from '../sync/fakeClock.mjs'
import { FakeScene, ID, RoutedModel, connector, memoryStorage } from './fakes.mjs'
import { laneBands } from '../../../src/model/lanes.js'

const T0 = 1760100000000
const ALICE = { pid: 'pidalice00000001', name: 'Alice Adler', role: 'owner', guest: false, mod: true, source: 'own' }
const F = ID('F1')
const B1 = ID('B1')
const B2 = ID('B2')
const M1 = ID('M1')
const N1 = ID('N1')
const L = ['l00000001', 'l00000002', 'l00000003']
const NAMES = ['Test', 'Launch', 'After']

/** A Z1 plan at (0, 0): head 176 (x0 = 176), axis 64, rows Test, Launch, After of 80, 12 weeks from Monday 2030-01-07. */
const plan = (extra = {}, h = [80, 80, 80]) => ({
	id: F, t: 'frame', x: 0, y: 0, w: 176 + 12 * 80, h: 64 + h.reduce((s, x) => s + x, 0), r: 0, z: 'a0', parent: null,
	data: { title: 'Plan', lanes: Object.fromEntries(L.map((k, i) => [k, { o: 'i' + i, h: h[i], t: NAMES[i] }])), tl: { start: '2030-01-07', unit: 'week', v: 2 } },
	style: { fill: '#ffffff' }, group: null, lock: null, ...extra,
})
/** A bar of row r (0 first) at +16 from unit u, w units wide. */
const bar = (id, r, u, w, extra = {}) => ({
	id, t: 'shape', x: 176 + u * 80, y: 64 + r * 80 + 16, w: w * 80, h: 48, r: 0, z: 'b' + id.at(-1), parent: F,
	data: { kind: 'tlBar', text: 'Bar ' + id.at(-1) }, style: {}, group: null, lock: null, ...extra,
})
const ms = (r, extra = {}) => ({ id: M1, t: 'shape', x: 176 + 5 * 80 + 29, y: 64 + r * 80 + 29, w: 22, h: 22, r: 0, z: 'm1', parent: F, data: { kind: 'tlMilestone', text: 'Go' }, style: {}, group: null, lock: null, ...extra })
const note = (r, extra = {}) => ({ id: N1, t: 'sticky', x: 176 + 9 * 80, y: 64 + r * 80 + 10, w: 60, h: 60, r: 0, z: 'n1', parent: F, data: { text: '' }, style: {}, group: null, lock: null, ...extra })

function server(items) {
	const srv = { live: new Map(items.map((it) => [it.id, structuredClone(it)])), rev: 5, changed: [] }
	srv.apply = (ops) => ops.map((op) => {
		if (op.o === 'put') {
			srv.live.set(op.id, { id: op.id, t: op.t, ...structuredClone(op.p) })
		} else if (op.o === 'patch') {
			const it = srv.live.get(op.id)
			if (!it) return 'gone'
			for (const [k, v] of Object.entries(op.p)) {
				const path = k.split('.')
				let o = it
				while (path.length > 1) o = o[path.shift()] ??= {}
				if (v === null) delete o[path[0]]
				else o[path[0]] = structuredClone(v)
			}
		} else if (op.o === 'remove') {
			srv.live.delete(op.id)
		}
		srv.rev++
		srv.changed.push([srv.rev, op.id])
		return 'ok'
	})
	srv.since = (rev) => {
		const ids = new Set(srv.changed.filter(([r]) => r > rev).map(([, id]) => id))
		return { items: [...ids].filter((id) => srv.live.has(id)).map((id) => structuredClone(srv.live.get(id))), removed: [...ids].filter((id) => !srv.live.has(id)) }
	}
	return srv
}

async function open(items) {
	const clock = new FakeClock(10000)
	const infos = []
	const menus = []
	const sels = []
	const srv = server(items)
	const tr = {
		kind: 'user',
		calls: [],
		async snapshot() {
			return { proto: 2, epoch: 'k3x9a0b2', now: T0, rev: srv.rev, minRev: 0, board: { id: 7, title: 'Q1', role: 'owner', metaRev: 3, meta: {} }, me: ALICE, items: [...srv.live.values()].map((it) => structuredClone(it)) }
		},
		async sync(body) {
			tr.calls.push(structuredClone(body))
			const res = body.ops ? srv.apply(body.ops) : null
			const out = { rev: srv.rev, ...srv.since(body.since), presence: {} }
			if (res) out.acks = { seq: body.seq, rev: srv.rev, res }
			return out
		},
	}
	const s = new BoardSession({
		container: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }) },
		mode: 'user',
		boardId: 7,
		ui: { onContextMenu: (m) => menus.push(m), onSelection: (x) => sels.push(x) },
		deps: {
			SceneModel: RoutedModel, SceneManager: FakeScene, transport: tr, storage: memoryStorage(), now: clock.now, sleep: clock.sleep, rand: () => 0.5,
			win: null, toast: () => {}, info: (m, o) => infos.push({ m, o }), wall: () => T0 - 10000 + clock.now(), download: () => true,
		},
	})
	await s.open()
	await clock.advance(0)
	return { s, clock, tr, srv, infos, menus, sels, scene: s.scene }
}

const cb = (h) => h.scene.callbacks
const live = (h, id) => h.srv.live.get(id)
async function opsAfter(h, n) {
	await h.clock.advance(200)
	return h.tr.calls.slice(n).flatMap((b) => b.ops ?? [])
}

const rows = (h) => laneBands(live(h, F)).map((b) => b.h)
/** The move of a bar as the scene sends it at the release. */
const move = (h, id, dx, dy) => cb(h).onIntent({ type: 'move', ids: [id], dx, dy, origin: new Map([[id, { x: live(h, id).x, y: live(h, id).y, parent: F }]]) })

test('AK2 a bar dropped on another of its row: 136 high, the bars at +16 and +72, the row below with it; one undo step', async () => {
	const C = ID('C1')
	// B1 in Launch units 2–4, B2 in Test units 3–4, the dependency B1 → B2, a milestone in After
	const h = await open([plan(), bar(B1, 1, 2, 3), bar(B2, 0, 3, 2), ms(2), connector(C, { item: B1 }, { item: B2 }, { z: 'c1' })])
	const n = h.tr.calls.length
	// dropped 70 lower: its centre in Launch, 6 below the other bar
	move(h, B2, 0, 86)
	const ops = await opsAfter(h, n)
	assert.deepEqual(rows(h), [80, 136, 80])
	assert.equal(live(h, F).h, 64 + 80 + 136 + 80)
	assert.equal(live(h, B1).y, 64 + 80 + 16)
	assert.equal(live(h, B2).y, 64 + 80 + 72)
	assert.equal(live(h, M1).y, 64 + 160 + 29 + 56)
	assert.deepEqual([live(h, C).data.start, live(h, C).data.end], [{ item: B1 }, { item: B2 }])
	assert.equal(h.s.undoStack.done.length, 1, 'one undo step')
	// AK5 nothing new is stored
	for (const op of ops) {
		assert.equal(op.o, 'patch')
		for (const k of Object.keys(op.p)) {
			if (op.id === F) assert.ok(k === 'h' || /^data\.lanes\.l[0-9a-z]{8}\.h$/.test(k), k)
			else assert.ok(['x', 'y', 'parent'].includes(k), k)
		}
	}
	h.s.undo()
	await h.clock.advance(200)
	assert.deepEqual(rows(h), [80, 80, 80])
	assert.equal(live(h, F).h, 64 + 240)
	assert.equal(live(h, B2).y, 64 + 16)
	assert.equal(live(h, M1).y, 64 + 160 + 29)
	// undo sent no new fix: redo brings the lanes back as they were
	h.s.redo()
	await h.clock.advance(200)
	assert.deepEqual(rows(h), [80, 136, 80])
})

test('AK3 dragged back into Test: Launch is 80 again, the plan 56 lower', async () => {
	const h = await open([plan({}, [80, 136, 80]), bar(B1, 1, 2, 3), bar(B2, 1, 3, 2, { y: 64 + 80 + 72 }), ms(2, { y: 64 + 80 + 136 + 29 })])
	move(h, B2, 0, -(80 + 56))
	await h.clock.advance(200)
	assert.deepEqual(rows(h), [80, 80, 80])
	assert.equal(live(h, F).h, 64 + 240)
	assert.equal(live(h, B1).y, 64 + 80 + 16)
	assert.equal(live(h, B2).y, 64 + 16)
	assert.equal(live(h, M1).y, 64 + 160 + 29)
	assert.equal(h.s.undoStack.done.length, 1)
})

test('AK6 a side handle, a delete and the key B fix the lanes in the same step', async () => {
	// the side handle: B2 in Launch at units 5–6 grows to the left over B1 (units 2–4)
	const h = await open([plan(), bar(B1, 1, 2, 3), bar(B2, 1, 5, 2)])
	cb(h).onIntent({
		type: 'transform', ids: [B2], keep: false,
		before: new Map([[B2, { x: 176 + 400, y: 64 + 96, w: 160, h: 48, r: 0, parent: F }]]),
		after: new Map([[B2, { x: 176 + 320, y: 64 + 96, w: 240, h: 48, r: 0 }]]),
	})
	await h.clock.advance(200)
	assert.deepEqual(rows(h), [80, 136, 80])
	assert.equal(h.s.undoStack.done.length, 1)
	// the delete of the overlapping bar: Launch shrinks back
	cb(h).onIntent({ type: 'delete', ids: [B2] })
	await h.clock.advance(200)
	assert.deepEqual(rows(h), [80, 80, 80])
	assert.equal(live(h, B1).y, 64 + 80 + 16)
	assert.equal(h.s.undoStack.done.length, 2)
	h.s.undo()
	await h.clock.advance(200)
	assert.deepEqual(rows(h), [80, 136, 80], 'one undo brings the bar and its lane back')
	// the key B: a bar of one unit at unit 0 of the first row, on the bar there
	const k = await open([plan(), bar(B1, 0, 0, 2)])
	cb(k).onIntent({ type: 'tlAdd', id: F, kind: 'tlBar', hint: null })
	await k.clock.advance(200)
	assert.deepEqual(rows(k), [136, 80, 80])
	assert.equal(k.s.undoStack.done.length, 1)
})

test('AK6 an edit of another person: this client sends nothing', async () => {
	const h = await open([plan(), bar(B1, 1, 2, 3), bar(B2, 0, 3, 2)])
	const n = h.tr.calls.length
	h.srv.apply([{ o: 'patch', id: B2, p: { x: 176 + 240, y: 64 + 96 + 6, parent: F } }])
	await h.clock.advance(2000)
	assert.equal(h.s.model.get(B2).y, 64 + 96 + 6, 'the change arrived')
	assert.deepEqual(h.tr.calls.slice(n).flatMap((b) => b.ops ?? []), [])
})

test('AK7 a locked note in the row below: the move happens, no fix', async () => {
	const h = await open([plan(), bar(B1, 1, 2, 3), bar(B2, 0, 3, 2), note(2, { lock: { by: 'x', at: 1 } })])
	move(h, B2, 0, 86)
	await h.clock.advance(200)
	assert.equal(live(h, B2).y, 64 + 16 + 86)
	assert.deepEqual(rows(h), [80, 80, 80])
	assert.equal(live(h, N1).y, 64 + 160 + 10)
})

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 540 (design round 6b step 2, R3: zones at the edge of a project plan), the session:
 * - AK5 the intent planZone: right the plan grows by n units and the bar lies there, the notice "Plan extended to …"
 *   with "Undo" for 8 s; one undo step takes plan and bar back, the dependency stays at the bar; the notice's "Undo"
 *   undoes only while the step is the newest own one; left the start one week earlier, the other bars keep their
 *   dates, "Plan now starts on …"; below a new row "New row" with its name editor open (all selected); a locked plan
 *   or mode view: nothing is sent
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BoardSession } from '../../../src/board/BoardSession.js'
import { FakeClock } from '../sync/fakeClock.mjs'
import { FakeScene, ID, RoutedModel, connector, memoryStorage } from './fakes.mjs'
import { barDates } from '../../../src/model/timeline.js'
import { laneBands } from '../../../src/model/lanes.js'
import { formatDay } from '../../../src/model/timeFormat.js'

const T0 = 1760100000000
const ALICE = { pid: 'pidalice00000001', name: 'Alice Adler', role: 'owner', guest: false, mod: true, source: 'own' }
const F = ID('F1')
const B1 = ID('B1')
const M1 = ID('M1')
const L = ['l00000001', 'l00000002', 'l00000003']

/** A Z1 plan at (0, 0): head 176 (x0 = 176), axis 64, rows of 80, 12 weeks from Monday 2030-01-07 (never today's week). */
const plan = (extra = {}) => ({
	id: F, t: 'frame', x: 0, y: 0, w: 176 + 12 * 80, h: 64 + 240, r: 0, z: 'a0', parent: null,
	data: { title: 'Plan', lanes: Object.fromEntries(L.map((k, i) => [k, { o: 'i' + i, h: 80, t: 'Row ' + (i + 1) }])), tl: { start: '2030-01-07', unit: 'week', v: 2 } },
	style: { fill: '#ffffff' }, group: null, lock: null, ...extra,
})
/** A bar of two weeks in row 1 from unit 1 (2030-01-14 to 2030-01-27). */
const bar = (extra = {}) => ({ id: B1, t: 'shape', x: 176 + 80, y: 80, w: 160, h: 48, r: 0, z: 'b1', parent: F, data: { kind: 'tlBar', text: 'Build' }, style: {}, group: null, lock: null, ...extra })
const ms = (extra = {}) => ({ id: M1, t: 'shape', x: 176 + 40 - 11, y: 64 + 80 + 29, w: 22, h: 22, r: 0, z: 'm1', parent: F, data: { kind: 'tlMilestone', text: 'Go' }, style: {}, group: null, lock: null, ...extra })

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

/** The release on a zone as the scene sends it. */
const zone = (side, box, extra = {}) => ({ type: 'planZone', id: B1, plan: F, side, kind: 'tlBar', box, days: false, origin: { x: 176 + 80, y: 80, parent: F }, ...extra })

test('AK5 right: the plan grows, the bar lies there, the notice with "Undo"; one undo step takes both back, the dependency stays', async () => {
	const B2 = ID('B2')
	const C = ID('C1')
	const h = await open([plan(), bar({ data: { kind: 'tlBar', text: 'Build', progress: 40 } }),
		bar({ id: B2, x: 176, y: 64 + 80 + 16, z: 'b2', data: { kind: 'tlBar', text: 'Test' } }),
		connector(C, { item: B2 }, { item: B1 }, { z: 'c1' })])
	// the pointer put the bar of two weeks two units past the end (x0 176 + 12 · 80 = 1136)
	cb(h).onIntent(zone('end', { x: 176 + 12 * 80, y: 80, w: 160, h: 48 }))
	await h.clock.advance(200)
	assert.equal(live(h, F).w, 176 + 14 * 80, 'two weeks more')
	assert.deepEqual([live(h, B1).x, live(h, B1).y, live(h, B1).parent], [176 + 12 * 80, 80, F])
	assert.deepEqual(live(h, B1).data, { kind: 'tlBar', text: 'Build', progress: 40 })
	assert.deepEqual(live(h, C).data.end, { item: B1 })
	assert.equal(h.s.undoStack.done.length, 1, 'one undo step')
	const n = h.infos.at(-1)
	assert.equal(n.m, 'Plan extended to ' + formatDay('2030-04-14', undefined, false))
	assert.equal(n.o.timeout, 8000)
	assert.equal(n.o.hook, 'plan-grown')
	assert.equal(n.o.action.label, 'Undo')
	n.o.action.onClick()
	await h.clock.advance(200)
	assert.equal(live(h, F).w, 176 + 12 * 80)
	assert.deepEqual([live(h, B1).x, live(h, B1).y, live(h, B1).parent], [176 + 80, 80, F])
	assert.deepEqual(live(h, C).data.end, { item: B1 })
	assert.equal(h.s.undoStack.done.length, 0)
})

test('AK5 the notice\'s "Undo" after another own step: it undoes nothing', async () => {
	const h = await open([plan(), bar(), ms()])
	cb(h).onIntent(zone('end', { x: 176 + 11 * 80, y: 80, w: 160, h: 48 }))
	await h.clock.advance(200)
	const n = h.infos.at(-1)
	cb(h).onIntent({ type: 'tlStep', id: M1, dir: 1, shift: false })
	await h.clock.advance(200)
	assert.equal(h.s.undoStack.done.length, 2)
	n.o.action.onClick()
	await h.clock.advance(200)
	assert.equal(h.s.undoStack.done.length, 2, 'the newer step stays, the notice only closes')
	assert.equal(live(h, F).w, 176 + 13 * 80)
})

test('AK5 left: the start one week earlier, the other bars keep their dates, the bar at the new start, "Plan now starts on …"', async () => {
	const B2 = ID('B2')
	const h = await open([plan(), bar(), bar({ id: B2, x: 176 + 240, y: 64 + 80 + 16, z: 'b2', data: { kind: 'tlBar', text: 'Test' } }), ms()])
	const d2 = barDates(live(h, F).data.tl, live(h, B2), 176)
	cb(h).onIntent(zone('start', { x: 176, y: 80, w: 160, h: 48 }))
	await h.clock.advance(200)
	assert.equal(live(h, F).data.tl.start, '2029-12-31')
	assert.equal(live(h, F).w, 176 + 13 * 80)
	assert.equal(live(h, F).x, 0)
	assert.deepEqual(barDates(live(h, F).data.tl, live(h, B2), 176), d2, 'the other bar keeps its dates')
	assert.equal(barDates(live(h, F).data.tl, live(h, B1), 176).start, '2029-12-31', 'the dragged bar at the new start')
	assert.deepEqual(h.infos.at(-1).m, 'Plan now starts on ' + formatDay('2029-12-31', undefined, false))
	assert.equal(h.infos.at(-1).o.hook, 'plan-earlier')
	assert.equal(h.s.undoStack.done.length, 1)
	h.s.undo()
	await h.clock.advance(200)
	assert.equal(live(h, F).data.tl.start, '2030-01-07')
	assert.equal(live(h, B2).x, 176 + 240)
})

test('AK5 below: a new row "New row" at the end with the bar in it; its name editor opens, all selected; no notice', async () => {
	const h = await open([plan(), bar()])
	const infos = h.infos.length
	cb(h).onIntent(zone('row', { x: 176 + 80, y: 64 + 240 - 48, w: 160, h: 48 }))
	await h.clock.advance(200)
	const bands = laneBands(live(h, F))
	assert.equal(bands.length, 4)
	assert.equal(bands[3].title, 'New row')
	assert.equal(live(h, B1).y, 64 + 240 + 16)
	assert.deepEqual(h.scene.callsOf('openTextEditor').at(-1), ['openTextEditor', F, { cell: bands[3].key, selectAll: true }])
	assert.equal(h.infos.length, infos)
	assert.equal(h.s.undoStack.done.length, 1)
	h.s.undo()
	await h.clock.advance(200)
	assert.equal(laneBands(live(h, F)).length, 3)
	assert.equal(live(h, B1).y, 80)
})

test('AK5 a locked plan, mode view: nothing is sent', async () => {
	const k = await open([plan({ lock: { by: 'x', at: 1 } }), bar()])
	cb(k).onIntent(zone('end', { x: 176 + 12 * 80, y: 80, w: 160, h: 48 }))
	assert.deepEqual(await opsAfter(k, 0), [])
	const h = await open([plan(), bar()])
	h.s.setClientMode?.('view')
	h.s.clientMode = 'view'
	cb(h).onIntent(zone('end', { x: 176 + 12 * 80, y: 80, w: 160, h: 48 }))
	assert.deepEqual(await opsAfter(h, 0), [])
})

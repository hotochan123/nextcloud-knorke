/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 542 (design round 6b step 4: "Detach as shape"), the session:
 * - AK1 the entry "detach" of "⋯" (moreGroups, from the session's selection v2): one selected bar of a plan only,
 *   before "Delete", with its label and subline; not for two bars, a milestone, a locked bar, a plain shape
 * - AK3 detachBar: one undo step, the shape selected, the dependency connector keeps its ends, the notice with
 *   "Undo" for 8 s; undo restores the model exactly, redo the shape again; a bar in a second lane: the row
 *   shrinks in the same step; mode view: nothing is sent
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BoardSession } from '../../../src/board/BoardSession.js'
import { FakeClock } from '../sync/fakeClock.mjs'
import { FakeScene, ID, RoutedModel, connector, memoryStorage } from './fakes.mjs'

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
import { moreGroups, menuLabel, menuSub } from '../../../src/components/contextbar.js'
import { setDateLanguage } from '../../../src/model/timeFormat.js'

setDateLanguage('en')

test('AK1 "⋯" of one selected bar: "Detach as shape" with its subline before "Delete"; not for others', async () => {
	const B2 = ID('B2')
	const S = ID('S1')
	const h = await open([plan(), bar(), bar({ id: B2, x: 176 + 400, z: 'b2' }), ms(),
		{ id: S, t: 'shape', x: 2000, y: 0, w: 100, h: 80, r: 0, z: 's1', parent: null, data: { kind: 'rect', text: '' }, style: {}, group: null, lock: null }])
	const groups = (ids) => {
		h.s.select(ids)
		return moreGroups(h.s.selectionInfo())
	}
	const g = groups([B1])
	assert.deepEqual(g.slice(-2), [['detach'], ['delete']])
	assert.equal(menuLabel('detach'), 'Detach as shape')
	assert.equal(menuSub('detach'), 'Dates stay as text')
	assert.equal(menuSub('delete'), null)
	for (const ids of [[B1, B2], [M1], [S]]) assert.ok(!groups(ids).flat().includes('detach'), ids.join())
	const k = await open([plan(), bar({ lock: { by: 'pidalice00000001', at: 1 } })])
	k.s.select([B1])
	assert.ok(!moreGroups(k.s.selectionInfo()).flat().includes('detach'), 'a locked bar')
})

test('AK3 detach: one step, the shape selected below the plan, the dependency stays, the notice; undo restores it all, redo again', async () => {
	const B2 = ID('B2')
	const C = ID('C1')
	const items = [plan(), bar({ data: { kind: 'tlBar', text: 'Build', progress: 40 } }),
		bar({ id: B2, x: 176 + 400, y: 64 + 80 + 16, z: 'b2', data: { kind: 'tlBar', text: 'Test' } }),
		connector(C, { item: B1 }, { item: B2 }, { z: 'c1' })]
	const h = await open(items)
	const before = structuredClone([...h.srv.live.values()])
	h.s.select([B1])
	assert.equal(h.s.detachBar(), true)
	await h.clock.advance(200)
	const it = live(h, B1)
	assert.deepEqual([it.parent ?? null, it.x, it.y, it.w, it.h], [null, 176 + 80, 64 + 240 + 40, 200, 76])
	assert.deepEqual(it.data, { kind: 'roundRect', text: 'Build · Jan 14–25, 2030' })
	assert.equal(it.style.fontSize, 15)
	assert.deepEqual([live(h, C).data.start, live(h, C).data.end], [{ item: B1 }, { item: B2 }])
	assert.deepEqual(h.s.selection, [B1])
	assert.equal(h.s.undoStack.done.length, 1)
	const n = h.infos.at(-1)
	assert.equal(n.m, '“Build” is now a shape')
	assert.deepEqual([n.o.timeout, n.o.hook, n.o.action.label], [8000, 'plan-detached', 'Undo'])
	n.o.action.onClick()
	await h.clock.advance(200)
	const sort = (a) => [...a].sort((p, q) => (p.id < q.id ? -1 : 1))
	assert.deepEqual(sort([...h.srv.live.values()]), sort(before), 'every field back: kind, name, progress, box, row')
	h.s.redo()
	await h.clock.advance(200)
	assert.equal(live(h, B1).data.kind, 'roundRect')
})

test('AK3 a bar in the second lane: its row shrinks back in the same step; mode view: nothing is sent', async () => {
	const B2 = ID('B2')
	const M = ID('M2')
	const lanes = { [L[0]]: { o: 'i0', h: 136, t: 'Row 1' }, [L[1]]: { o: 'i1', h: 80, t: 'Row 2' }, [L[2]]: { o: 'i2', h: 80, t: 'Row 3' } }
	const p = plan({ h: 64 + 136 + 160, data: { title: 'Plan', lanes, tl: { start: '2030-01-07', unit: 'week', v: 2 } } })
	const h = await open([p, bar(), bar({ id: B2, x: 176 + 160, y: 64 + 72, z: 'b2', data: { kind: 'tlBar', text: 'Second' } }),
		ms({ id: M, y: 64 + 136 + 29 })])
	h.s.select([B2])
	assert.equal(h.s.detachBar(), true)
	await h.clock.advance(200)
	assert.equal(live(h, F).data.lanes[L[0]].h, 80)
	assert.equal(live(h, F).h, 64 + 240)
	assert.equal(live(h, M).y, 64 + 80 + 29, 'the next row moved up with it')
	assert.equal(live(h, B2).y, 64 + 136 + 160 + 40, 'below the plan as it was when detached')
	assert.equal(h.s.undoStack.done.length, 1, 'one step')
	const v = await open([plan(), bar()])
	v.s.select([B1])
	v.s.clientMode = 'view'
	assert.equal(v.s.detachBar(), false)
	assert.deepEqual(await opsAfter(v, 0), [])
})

async function opsAfter(h, n) {
	await h.clock.advance(200)
	return h.tr.calls.slice(n).flatMap((b) => b.ops ?? [])
}

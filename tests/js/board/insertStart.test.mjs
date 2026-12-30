/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 532 (design round 6 step 5, I3): the gallery "Insert" and the
 * start card in the session (BoardSession.insertDiagram, openStartCard,
 * applyStartCard, checkStartCard):
 * - AK3: each of the six diagrams in the middle of the view, one undo step,
 *   selected, tool select; org as a mind map with style.layout org; plan and
 *   chrono titled with their name, their start card instead of the title's
 *   editor; nothing on a frozen board or in mode view;
 * - AK4: "Finish" of a plan and of a chronology (snapped start, width, To
 *   before From swapped, 44 BC → year, too long, invalid fields), one undo step;
 * - AK5: the card only for this person's own new plan or chronology (also the
 *   frame tool), never after undo or redo; another selection, the removal of
 *   the object and a mode switch close it; another person's new plan, a
 *   duplicate and a paste of a plan open none.
 * Harness as tests/js/board/timeline.test.mjs.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BoardSession } from '../../../src/board/BoardSession.js'
import { copyPayload } from '../../../src/board/actions.js'
import { checkLanes, checkTimelineFrame, orderedLanes } from '../../../src/model/lanes.js'
import { PLACEMENT, applyPatch, itemFromPut } from '../../../src/model/paths.js'
import { localMonday } from '../../../src/model/timeline.js'
import { FakeClock } from '../sync/fakeClock.mjs'
import { FakeScene, ID, RoutedModel, memoryStorage } from './fakes.mjs'

const T0 = 1760100000000
const ALICE = { pid: 'pidalice00000001', name: 'Alice Adler', role: 'owner', guest: false, mod: true, source: 'own' }
const F = ID('F1')
const L1 = 'l00000001'
const L2 = 'l00000002'
const L3 = 'l00000003'

/** A stored timeline at (0, 0): head 48, 12 weeks of 80 from 2026-11-02, the axis 56, rows of 100. */
function timeline(extra = {}) {
	return {
		id: F, t: 'frame', x: 0, y: 0, w: 1008, h: 356, r: 0, z: 'a0', parent: null,
		data: {
			title: 'Plan',
			lanes: { [L1]: { o: 'i0', h: 100, t: 'Design' }, [L2]: { o: 'i1', h: 100, t: 'Build' }, [L3]: { o: 'i2', h: 100 } },
			tl: { start: '2026-11-02', unit: 'week' },
		},
		style: { fill: '#ffffff' }, group: null, lock: null, ...extra,
	}
}

function bar(n, x, y, text, extra = {}) {
	return { id: ID('B' + n), t: 'shape', x, y, w: 160, h: 40, r: 0, z: 'i' + n, parent: F, data: { kind: 'tlBar', text }, style: {}, group: null, lock: null, ...extra }
}

/** LWW server: data.lanes and data.tl checked like Lanes::checkFrame. */
function lwwServer(items) {
	const srv = { live: new Map(items.map((it) => [it.id, structuredClone(it)])), dead: new Set(), rev: 5, changed: [] }
	const ok = (it) => it.t !== 'frame' || ((it.data?.lanes === undefined || checkLanes(it.data.lanes, it.data.lgroups)) && checkTimelineFrame(it.data ?? {}))
	const apply = (op) => {
		if (op.o === 'put') {
			if (srv.live.has(op.id)) return 'dup'
			const it = itemFromPut(op)
			if (!ok(it)) return 'bad'
			srv.live.set(op.id, it)
			srv.dead.delete(op.id)
		} else if (op.o === 'patch') {
			const it = srv.live.get(op.id)
			if (!it) return 'gone'
			// job 320: the placement x, y, parent whole or not at all (OpValidator PLACEMENT)
			const placed = PLACEMENT.filter((k) => k in op.p).length
			if (placed !== 0 && placed !== PLACEMENT.length) return 'bad'
			const next = structuredClone(it)
			applyPatch(next, structuredClone(op.p))
			if (!ok(next)) return 'bad'
			srv.live.set(op.id, next)
		} else if (op.o === 'remove') {
			if (!srv.live.has(op.id)) return 'gone'
			srv.live.delete(op.id)
			srv.dead.add(op.id)
		} else {
			return 'bad'
		}
		srv.rev++
		srv.changed.push([srv.rev, op.id])
		return 'ok'
	}
	srv.apply = (ops) => ops.map(apply)
	srv.since = (rev) => {
		const ids = new Set(srv.changed.filter(([r]) => r > rev).map(([, id]) => id))
		return { items: [...ids].filter((id) => srv.live.has(id)).map((id) => structuredClone(srv.live.get(id))), removed: [...ids].filter((id) => !srv.live.has(id)) }
	}
	return srv
}

async function open({ items = [timeline()], me = ALICE } = {}) {
	const clock = new FakeClock(10000)
	const infos = []
	const menus = []
	const files = []
	const sels = []
	const cards = []
	const srv = lwwServer(items)
	const tr = {
		kind: 'user',
		calls: [],
		async snapshot() {
			return { proto: 2, epoch: 'k3x9a0b2', now: T0, rev: srv.rev, minRev: 0, board: { id: 7, title: 'Q1: "Plan"', role: me.role, metaRev: 3, meta: {} }, me, items: [...srv.live.values()].map((it) => structuredClone(it)) }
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
		ui: { onContextMenu: (m) => menus.push(m), onSelection: (x) => sels.push(x), onStartCard: (x) => cards.push(x) },
		deps: {
			SceneModel: RoutedModel,
			SceneManager: FakeScene,
			transport: tr,
			storage: memoryStorage(),
			now: clock.now,
			sleep: clock.sleep,
			rand: () => 0.5,
			win: null,
			toast: () => {},
			info: (m, o) => infos.push(o?.hook ? [m, o.hook] : m),
			wall: () => T0 - 10000 + clock.now(),
			download: (name, text) => { files.push([name, text]); return true },
		},
	})
	await s.open()
	await clock.advance(0)
	return { s, clock, tr, srv, infos, menus, files, sels, cards, scene: s.scene, model: s.model }
}

const cb = (h) => h.scene.callbacks
async function opsAfter(h, n) {
	await h.clock.advance(200)
	return h.tr.calls.slice(n).flatMap((b) => b.ops ?? [])
}

const puts = (ops) => ops.filter((o) => o.o === 'put')
const lastCard = (h) => h.cards.at(-1) ?? null

// ---- AK3: the gallery inserts ------------------------------------------------------------------

test('job 532 AK3: each gallery entry inserts in the middle of the view (640, 400), one undo step, selected, tool select', async () => {
	const want = {
		table: (p) => p.t === 'table',
		mindmap: (p) => p.t === 'mindmap' && (p.p.style.layout ?? 'both') === 'both',
		org: (p) => p.t === 'mindmap' && p.p.style.layout === 'org',
		lanes: (p) => p.t === 'frame' && p.p.data.lanes !== undefined && p.p.data.tl === undefined,
		plan: (p) => p.t === 'frame' && p.p.data.tl?.v === 2 && p.p.data.title === 'Project plan',
		// job 549 (F15): a new chronology has the magnifier
		chrono: (p) => p.t === 'frame' && p.p.data.ch?.scale === 'lens' && p.p.data.title === 'Chronology',
	}
	for (const [key, ok] of Object.entries(want)) {
		const h = await open({ items: [] })
		h.scene.setTool('sticky')
		const id = h.s.insertDiagram(key)
		const ops = await opsAfter(h, 0)
		assert.equal(puts(ops).length, 1, key)
		const put = puts(ops)[0]
		assert.equal(put.id, id, key)
		assert.ok(ok(put), key + ' ' + JSON.stringify(put.p.data).slice(0, 80))
		assert.equal(put.p.x + put.p.w / 2, 640, key + ' centred x')
		// (job 646) a frame's box and its tab together in the middle
		assert.equal(put.p.y + put.p.h / 2, put.t === 'frame' ? 400 + 20 : 400, key + ' centred y')
		assert.equal(h.s.undoStack.done.length, 1, key)
		assert.deepEqual(h.s.selection, [id], key)
		assert.equal(h.scene.getTool(), 'select', key)
		const editor = h.scene.callsOf('openTextEditor').some((c) => c[1] === id)
		if (key === 'plan' || key === 'chrono') {
			assert.equal(editor, false, key + ': no title editor')
			assert.deepEqual([lastCard(h)?.id, lastCard(h)?.kind], [id, key], key + ': its start card')
		} else {
			assert.equal(editor, true, key + ': its editor as with the tool')
			assert.equal(h.cards.length, 0, key + ': no start card')
		}
	}
})

test('job 532 AK3: nothing on a frozen board, in mode view, or for an unknown key', async () => {
	const h = await open({ items: [] })
	assert.equal(h.s.insertDiagram('rocket'), null)
	h.s.frozen = true
	assert.equal(h.s.insertDiagram('plan'), null)
	h.s.frozen = false
	h.s.clientMode = 'view'
	assert.equal(h.s.insertDiagram('table'), null)
	assert.equal(puts(await opsAfter(h, 0)).length, 0)
})

// ---- AK4: "Finish" ---------------------------------------------------------------------------

test('job 532 AK4: plan – a Wednesday with week snaps to its Monday, length 20 → width 176 + 1600; one undo step; undo restores', async () => {
	const h = await open({ items: [] })
	const id = h.s.insertDiagram('plan')
	await opsAfter(h, 0)
	const n = h.tr.calls.length
	const before = structuredClone(h.srv.live.get(id))
	assert.deepEqual(lastCard(h).values, { start: localMonday(), unit: 'week', length: 12 })
	assert.deepEqual(h.s.applyStartCard({ start: '2026-12-09', unit: 'week', length: 20 }), { ok: true })
	await opsAfter(h, n)
	const it = h.srv.live.get(id)
	assert.equal(it.data.tl.start, '2026-12-07')
	assert.equal(it.w, 176 + 20 * 80)
	assert.equal(h.s.undoStack.done.length, 2, 'one step after the creation')
	assert.equal(lastCard(h), null, 'the card closed')
	h.s.undo()
	await opsAfter(h, n)
	assert.equal(h.srv.live.get(id).w, before.w)
	assert.equal(h.srv.live.get(id).data.tl.start, before.data.tl.start)
})

test('job 532 AK4: plan – month snaps to the 1st, quarter to its first month; "30. Nov. 2026" is read as the context bar reads it', async () => {
	const h = await open({ items: [] })
	const id = h.s.insertDiagram('plan')
	await opsAfter(h, 0)
	assert.deepEqual(h.s.applyStartCard({ start: '2026-08-17', unit: 'quarter', length: 4 }), { ok: true })
	await opsAfter(h, 0)
	assert.deepEqual(h.srv.live.get(id).data.tl, { start: '2026-07-01', unit: 'quarter', v: 2 })
	assert.equal(h.srv.live.get(id).w, 176 + 4 * 80)
	h.s.select([id])
	h.s.openStartCard(id, 'plan')
	assert.deepEqual(h.s.applyStartCard({ start: '30. Nov. 2026', unit: 'week', length: 4 }), { ok: true })
	await opsAfter(h, 0)
	assert.equal(h.srv.live.get(id).data.tl.start, '2026-11-30')
})

test('job 532 AK4: plan – an invalid date, a length outside 4–500, an unknown unit: nothing sent, the card stays', async () => {
	const h = await open({ items: [] })
	h.s.insertDiagram('plan')
	await opsAfter(h, 0)
	const n = h.tr.calls.length
	assert.deepEqual(h.s.applyStartCard({ start: '31.02.2026', unit: 'week', length: 12 }), { error: 'start' })
	assert.deepEqual(h.s.applyStartCard({ start: '2026-12-07', unit: 'week', length: 3 }), { error: 'length' })
	assert.deepEqual(h.s.applyStartCard({ start: '2026-12-07', unit: 'week', length: 501 }), { error: 'length' })
	assert.deepEqual(h.s.applyStartCard({ start: '2026-12-07', unit: 'year', length: 12 }), { error: 'unit' })
	assert.equal(puts(await opsAfter(h, n)).length + (await opsAfter(h, n)).length, 0)
	assert.notEqual(lastCard(h), null)
})

test('job 532 AK4: chronology – From 1990, To 1945 (year) is swapped: start 1945, its line ends at 1990; one undo step', async () => {
	const h = await open({ items: [] })
	const id = h.s.insertDiagram('chrono')
	await opsAfter(h, 0)
	assert.equal(lastCard(h).values.unit, 'year')
	assert.deepEqual(h.s.applyStartCard({ from: '1990', to: '1945', unit: 'year' }), { ok: true })
	await opsAfter(h, 0)
	const it = h.srv.live.get(id)
	assert.equal(it.data.ch.start, '1945')
	assert.equal(it.data.ch.unit, 'year')
	assert.equal(it.w, 2 * 48 + 45 * 80)
	assert.equal(h.s.undoStack.done.length, 2)
	assert.equal(lastCard(h), null)
})

test('job 532 AK4: chronology – "44 BC" with month becomes year; too long: the notice, nothing sent, the card stays; Skip sends nothing', async () => {
	const h = await open({ items: [] })
	const id = h.s.insertDiagram('chrono')
	await opsAfter(h, 0)
	const n = h.tr.calls.length
	assert.deepEqual(h.s.applyStartCard({ from: '1945-01-01', to: '2025-01-01', unit: 'day' }), { error: 'long' })
	assert.deepEqual(h.infos.at(-1), ['The chronology would get too long.', 'ch-long'])
	assert.equal((await opsAfter(h, n)).length, 0)
	assert.notEqual(lastCard(h), null)
	assert.deepEqual(h.s.applyStartCard({ from: 'nonsense', to: '2025', unit: 'year' }), { error: 'from' })
	assert.deepEqual(h.s.applyStartCard({ from: '44 BC', to: '14', unit: 'month' }), { ok: true })
	await opsAfter(h, n)
	assert.equal(h.srv.live.get(id).data.ch.unit, 'year')
	assert.equal(h.srv.live.get(id).data.ch.start, '-44')
	const h2 = await open({ items: [] })
	h2.s.insertDiagram('chrono')
	await opsAfter(h2, 0)
	const n2 = h2.tr.calls.length
	h2.s.closeStartCard()
	assert.equal(lastCard(h2), null)
	assert.equal((await opsAfter(h2, n2)).length, 0)
	assert.equal(h2.s.undoStack.done.length, 1)
})

// ---- AK5: only here, only when made ----------------------------------------------------------

test('job 532 AK5: the frame tool opens the card too; undo and redo never; another selection, the removal and mode view close it', async () => {
	const h = await open({ items: [] })
	cb(h).onIntent({ type: 'create', t: 'frame', at: { x: 600, y: 400 }, rect: null, timeline: true })
	const id = h.s.selection[0]
	assert.deepEqual([lastCard(h)?.id, lastCard(h)?.kind], [id, 'plan'])
	h.s.select([])
	assert.equal(lastCard(h), null, 'another selection closes it')
	const count = h.cards.length
	h.s.undo()
	h.s.redo()
	assert.equal(h.cards.length, count, 'undo and redo open none')
	h.s.insertDiagram('chrono')
	const cid = h.s.selection[0]
	assert.equal(lastCard(h)?.id, cid)
	h.s.deleteItems?.([cid]) ?? cb(h).onIntent({ type: 'delete', ids: [cid] })
	assert.equal(lastCard(h), null, 'its removal closes it')
	h.s.insertDiagram('plan')
	assert.notEqual(lastCard(h), null)
	h.s.deviceViewOnly = true
	h.s.updateMode()
	assert.equal(lastCard(h), null, 'mode view closes it')
})

test('job 532 AK5: another person\'s new plan or chronology, a duplicate and a paste of a plan open no start card', async () => {
	const h = await open({ items: [] })
	// another person creates a plan and a chronology (their ops reach this client through the sync)
	const remote = (id, data) => ({ o: 'put', id, t: 'frame', p: { x: 0, y: 0, w: 1136, h: 356, r: 0, z: 'a' + id.slice(-1), parent: null, data, style: {}, group: null, lock: null } })
	h.srv.apply([
		remote(ID('R1'), { title: 'Project plan', lanes: { [L1]: { o: 'i0', h: 100 } }, tl: { start: '2026-11-02', unit: 'week', v: 2 } }),
		remote(ID('R2'), { title: 'Chronology', ch: { start: '2016', unit: 'year', scale: 'even', v: 2 } }),
	])
	h.s.sync.poke()
	await h.clock.advance(5000)
	assert.equal(h.model.has(ID('R1')), true, 'the remote plan arrived')
	assert.equal(h.model.has(ID('R2')), true, 'the remote chronology arrived')
	assert.equal(h.cards.length, 0, 'a remote create opens none')
	// this person's own plan: its card, then Skip
	const id = h.s.insertDiagram('plan')
	assert.equal(lastCard(h)?.id, id)
	h.s.closeStartCard()
	const count = h.cards.length
	// a duplicate of the plan
	h.s.select([id])
	h.s.duplicate()
	const dup = h.s.selection[0]
	assert.notEqual(dup, id, 'duplicated')
	assert.equal(h.model.get(dup).data.tl !== undefined, true, 'a plan')
	assert.equal(h.cards.length, count, 'a duplicate opens none')
	// a paste of the plan
	h.s.select([id])
	h.s.pastePayload(copyPayload(h.model, [id], { board: 7 }), 0, { inPlace: false })
	await h.clock.advance(0)
	const pasted = h.s.selection[0]
	assert.ok(pasted !== id && pasted !== dup && h.model.get(pasted)?.data?.tl !== undefined, 'pasted a plan')
	assert.equal(h.cards.length, count, 'a paste opens none')
})

test('job 532 AK2 (session part): the scene\'s onInsert (the key Z) reaches ui.onInsert with the tile to start at', async () => {
	const h = await open({ items: [] })
	const got = []
	h.s.ui.onInsert = (at) => got.push(at)
	cb(h).onInsert('plan')
	assert.deepEqual(got, ['plan'])
})

// ---- job 612: new swimlanes carry their name like a plan and a chronology --------------------------

const editorCalls = (h, id) => h.scene.callsOf('openTextEditor').filter((c) => c[1] === id)

test('job 612 AK1: gallery swimlanes are titled "Swimlanes", three lanes, one put, the title editor with the name selected', async () => {
	const h = await open({ items: [] })
	const id = h.s.insertDiagram('lanes')
	const ps = puts(await opsAfter(h, 0))
	assert.equal(ps.length, 1)
	assert.equal(ps[0].p.data.title, 'Swimlanes')
	assert.equal(Object.keys(ps[0].p.data.lanes).length, 3)
	assert.equal(h.s.undoStack.done.length, 1)
	assert.deepEqual(h.s.selection, [id])
	assert.equal(h.scene.getTool(), 'select')
	assert.equal(editorCalls(h, id).at(-1)?.[2]?.selectAll, true, 'typing replaces the name')
	assert.equal(h.cards.length, 0, 'no start card')
})

test('job 612 AK2: the frame tool\'s swimlanes and "Pool with lanes" get the same title', async () => {
	const h = await open({ items: [] })
	cb(h).onIntent({ type: 'create', t: 'frame', at: { x: 600, y: 400 }, rect: { x: 100, y: 100, w: 900, h: 500 }, lanes: true })
	const drawn = h.s.selection[0]
	const pool = h.s.placeLanes(null)
	const ps = puts(await opsAfter(h, 0))
	assert.deepEqual(ps.map((p) => [p.id, p.p.data.title]), [[drawn, 'Swimlanes'], [pool, 'Swimlanes']])
	assert.equal(editorCalls(h, drawn).at(-1)?.[2]?.selectAll, true)
	assert.equal(editorCalls(h, pool).at(-1)?.[2]?.selectAll, true)
})

test('job 612 AK3: a title the intent brings stays; a blank one gets the name', async () => {
	const h = await open({ items: [] })
	cb(h).onIntent({ type: 'create', t: 'frame', at: { x: 600, y: 400 }, rect: null, lanes: true, data: { title: 'Sales' } })
	const sales = h.s.selection[0]
	cb(h).onIntent({ type: 'create', t: 'frame', at: { x: 600, y: 1400 }, rect: null, lanes: true, data: { title: '  ' } })
	cb(h).onIntent({ type: 'create', t: 'frame', at: { x: 600, y: 2400 }, rect: null, timeline: true, data: { title: 'Launch' } })
	const ps = puts(await opsAfter(h, 0))
	assert.deepEqual(ps.map((p) => p.p.data.title), ['Sales', 'Swimlanes', 'Launch'])
	assert.notEqual(editorCalls(h, sales).at(-1)?.[2]?.selectAll, true, 'a given title is not selected')
})

test('job 612 AK4: a plain frame stays untitled and its editor opens as before', async () => {
	const h = await open({ items: [] })
	cb(h).onIntent({ type: 'create', t: 'frame', at: { x: 600, y: 400 }, rect: { x: 100, y: 100, w: 400, h: 300 } })
	const id = h.s.selection[0]
	const ps = puts(await opsAfter(h, 0))
	assert.equal(ps.length, 1)
	assert.ok(!ps[0].p.data.title, 'no title')
	assert.equal(editorCalls(h, id).length, 1)
	assert.notEqual(editorCalls(h, id)[0][2]?.selectAll, true)
})

test('job 612 AK5: a title typed right after replaces "Swimlanes" in the same undo step; undo removes the frame', async () => {
	const h = await open({ items: [] })
	const id = h.s.insertDiagram('lanes')
	cb(h).onIntent({ type: 'text', id, path: 'data.title', value: 'Vertrieb', before: 'Swimlanes', final: true })
	await opsAfter(h, 0)
	assert.equal(h.srv.live.get(id).data.title, 'Vertrieb')
	assert.equal(h.s.undoStack.done.length, 1, 'one step')
	h.s.undo()
	await opsAfter(h, 0)
	assert.equal(h.srv.live.has(id), false)
})

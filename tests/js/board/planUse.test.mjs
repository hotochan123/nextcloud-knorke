/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 526 (project plan, step 2: using it), the session:
 * - AK2/AK7 tlCreate: a bar or milestone at the drawn box, child of the plan, selected, its editor; one undo step;
 *   nothing on a locked plan or in mode view
 * - AK9 tlAdd (B, Enter in the milestone mode, "Bar"): at the spot of the keys; tlStep: ← → and Shift, one undo step each
 * - AK5 the section "Dates" (planBarInfo) and its fields: start, end, duration, progress, a milestone's date;
 *   a day off the axis: the notice and nothing
 * - AK6 the unit button's list: one patch of the unit; the context bar's "Milestone" starts and ends the mode
 * - (job 539 AK6) a bar moved to the end of its plan (the clamped move of the scene): still a bar of the plan with its
 *   data and its dependency; one undo step takes it back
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
			win: null, toast: () => {}, info: (m, o) => infos.push(o?.hook ? [m, o.hook] : m), wall: () => T0 - 10000 + clock.now(), download: () => true,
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

test('AK2/AK7 tlCreate: the drawn box as a child of the plan, selected, its editor; one undo step; not on a locked plan', async () => {
	const h = await open([plan()])
	cb(h).onIntent({ type: 'tlCreate', id: F, kind: 'tlBar', rect: { x: 176 + 160, y: 144 + 16, w: 320, h: 48 } })
	const put = (await opsAfter(h, 0)).find((o) => o.o === 'put')
	assert.equal(put.p.data.kind, 'tlBar')
	assert.equal(put.p.parent, F)
	assert.deepEqual([put.p.x, put.p.y, put.p.w, put.p.h], [336, 160, 320, 48])
	assert.deepEqual(h.s.selection, [put.id])
	assert.deepEqual(h.scene.callsOf('openTextEditor').at(-1), ['openTextEditor', put.id, {}])
	assert.equal(h.s.undoStack.done.length, 1)
	cb(h).onIntent({ type: 'tlCreate', id: F, kind: 'tlMilestone', rect: { x: 300, y: 100, w: 22, h: 22 } })
	const m = (await opsAfter(h, 0)).filter((o) => o.o === 'put').at(-1)
	assert.equal(m.p.data.kind, 'tlMilestone')
	assert.equal(h.s.undoStack.done.length, 2)
	const n = h.tr.calls.length
	cb(h).onIntent({ type: 'tlCreate', id: F, kind: 'note', rect: { x: 300, y: 100, w: 22, h: 22 } })
	cb(h).onIntent({ type: 'tlCreate', id: F, kind: 'tlBar', rect: { x: 300, y: 100, w: 0, h: 48 } })
	assert.deepEqual((await opsAfter(h, n)).filter((o) => o.o === 'put'), [], 'a wrong kind or box: nothing')
	const k = await open([plan({ lock: { by: 'x', at: 1 } })])
	cb(k).onIntent({ type: 'tlCreate', id: F, kind: 'tlBar', rect: { x: 336, y: 160, w: 80, h: 48 } })
	assert.deepEqual(await opsAfter(k, 0), [], 'locked')
})

test('AK9 tlAdd: B without a child at unit 0 of row 1 (today off the axis); after the selected bar in its row; Enter of the mode: a milestone', async () => {
	const h = await open([plan(), bar()])
	cb(h).onIntent({ type: 'tlAdd', id: F, kind: 'tlBar', hint: null })
	const a = (await opsAfter(h, 0)).find((o) => o.o === 'put')
	assert.deepEqual([a.p.x, a.p.y, a.p.w, a.p.h], [176, 80, 80, 48])
	cb(h).onIntent({ type: 'tlAdd', id: F, kind: 'tlBar', hint: B1 })
	const b = (await opsAfter(h, 0)).filter((o) => o.o === 'put').at(-1)
	assert.deepEqual([b.p.x, b.p.y, b.p.w], [176 + 240, 80, 80], 'right after the bar\'s end')
	cb(h).onIntent({ type: 'tlAdd', id: F, kind: 'tlMilestone', hint: B1 })
	const c = (await opsAfter(h, 0)).filter((o) => o.o === 'put').at(-1)
	assert.equal(c.p.data.kind, 'tlMilestone')
	assert.ok(Math.abs(c.p.x + c.p.w / 2 - (176 + 240 + 80 / 14)) < 0.01, 'on the middle of the first day of the unit after the bar: ' + c.p.x)
	assert.equal(h.s.undoStack.done.length, 3)
})

test('AK9 tlStep: → one unit, Shift+→ the end one unit, ← back; each one undo step; never beyond the axis', async () => {
	const h = await open([plan(), bar(), ms()])
	cb(h).onIntent({ type: 'tlStep', id: B1, dir: 1, shift: false })
	await opsAfter(h, 0)
	assert.equal(live(h, B1).x, 176 + 160)
	cb(h).onIntent({ type: 'tlStep', id: B1, dir: 1, shift: true })
	await opsAfter(h, 0)
	assert.equal(live(h, B1).w, 240)
	cb(h).onIntent({ type: 'tlStep', id: B1, dir: -1, shift: false })
	await opsAfter(h, 0)
	assert.equal(live(h, B1).x, 176 + 80)
	assert.equal(h.s.undoStack.done.length, 3)
	h.s.undo()
	await opsAfter(h, 0)
	assert.equal(live(h, B1).x, 176 + 160, 'one step back')
	const n = h.tr.calls.length
	cb(h).onIntent({ type: 'tlStep', id: M1, dir: -1, shift: false })
	assert.deepEqual(await opsAfter(h, n), [], 'the milestone in unit 0 stays')
	cb(h).onIntent({ type: 'tlStep', id: M1, dir: 1, shift: true })
	await opsAfter(h, 0)
	assert.ok(Math.abs(live(h, M1).x - (176 + 40 - 11 + 80 / 7)) < 0.02, 'a day: ' + live(h, M1).x)
})

test('AK5 "Dates": the section; start, end, duration, progress, one undo step each; off the axis the notice and nothing', async () => {
	const h = await open([plan(), bar(), ms()])
	h.s.select([B1])
	assert.deepEqual(h.sels.at(-1).tlBar, { id: B1, start: '2030-01-14', end: '2030-01-25', units: 2, unit: 'week', progress: null })
	assert.equal(h.s.setPlanField(B1, 'end', '2030-02-03'), true)
	await opsAfter(h, 0)
	assert.deepEqual([live(h, B1).x, live(h, B1).w], [256, 240])
	assert.equal(h.s.setPlanField(B1, 'start', '2030-02-11'), true, '(job 595) a start after the end: the bar moves and keeps its three weeks')
	await opsAfter(h, 0)
	assert.deepEqual([live(h, B1).x, live(h, B1).w], [176 + 5 * 80, 240])
	h.s.undo()
	await opsAfter(h, 0)
	assert.deepEqual([live(h, B1).x, live(h, B1).w], [256, 240], 'one undo step')
	assert.equal(h.s.setPlanField(B1, 'start', '2030-01-07'), true)
	await opsAfter(h, 0)
	assert.deepEqual([live(h, B1).x, live(h, B1).w], [176, 320])
	assert.equal(h.s.setPlanField(B1, 'duration', '2'), true)
	await opsAfter(h, 0)
	assert.equal(live(h, B1).w, 160)
	assert.equal(h.s.setPlanField(B1, 'progress', '40'), true)
	await opsAfter(h, 0)
	assert.equal(live(h, B1).data.progress, 40)
	assert.equal(h.sels.at(-1).tlBar.progress, 40)
	assert.equal(h.s.undoStack.done.length, 4)
	const n = h.tr.calls.length
	assert.equal(h.s.setPlanField(B1, 'start', '1990-01-01'), false, '(job 556) earlier dates grow the plan; this one beyond FRAME_MAX does not')
	assert.deepEqual(h.infos.at(-1), ['Outside the plan’s dates.', 'tl-outside'])
	assert.equal(h.s.setPlanField(B1, 'duration', '251'), false, '(job 565) a longer duration grows the plan; this one beyond BAR_W_MAX does not')
	assert.equal(h.s.setPlanField(B1, 'duration', '0'), false)
	assert.equal(h.s.setPlanField(B1, 'progress', '101'), false)
	assert.equal(h.s.setPlanField(B1, 'start', 'soon'), false)
	// (job 602 AK3) the session refuses what the fields refuse (model/planFields.js checkPlanField), and a field of the other kind
	const infos = h.infos.length
	for (const [f, text] of [['duration', '10000'], ['duration', ''], ['duration', '30.11.2026'], ['duration', '1e2'], ['progress', '10000'], ['progress', '2026-13-01'],
		['start', ''], ['start', '2026-13-01'], ['end', '0'], ['date', '2030-01-16'], ['name', 'x'], ['duration', 5], ['start', null]]) {
		assert.equal(h.s.setPlanField(B1, f, text), false, f + ' ' + text)
	}
	for (const f of ['start', 'end', 'duration', 'progress']) assert.equal(h.s.setPlanField(M1, f, f === 'duration' ? '2' : f === 'progress' ? '50' : '2030-01-16'), false, 'a milestone takes only its date: ' + f)
	assert.equal(h.infos.length, infos, 'refused without a notice')
	assert.deepEqual(await opsAfter(h, n), [])
	assert.equal(h.s.setPlanField(M1, 'date', '2030-01-16'), true)
	await opsAfter(h, 0)
	assert.ok(Math.abs(live(h, M1).x + 11 - (176 + 9.5 * 80 / 7)) < 0.02, 'the middle of Wednesday: ' + live(h, M1).x)
	h.s.select([M1])
	assert.equal(h.sels.at(-1).tlMs.date, '2030-01-16')
	const k = await open([plan(), bar({ lock: { by: 'x', at: 1 } })])
	k.s.select([B1])
	assert.equal(k.sels.at(-1).tlBar, null, 'locked: no section')
	assert.equal(k.s.setPlanField(B1, 'duration', '3'), false)
})

test('AK6 the unit button\'s list: one patch of the unit; locked: none. "Milestone": the mode on and off', async () => {
	const h = await open([plan(), bar()])
	h.s.select([F])
	cb(h).onIntent({ type: 'spotMenu', id: F, kind: 'tl-unit', key: F, at: [10, 10] })
	assert.ok(h.menus.length > 0, 'the list opened')
	h.s.menuAction('tl-unit-month')
	await opsAfter(h, 0)
	assert.equal(live(h, F).data.tl.unit, 'month')
	assert.equal(h.s.undoStack.done.length, 1)
	h.s.timelineMilestoneMode(F)
	assert.deepEqual(h.scene.callsOf('startMilestoneMode').at(-1), ['startMilestoneMode', F])
	cb(h).onIntent({ type: 'tlMode', id: F })
	assert.equal(h.sels.at(-1).timeline.msMode, true)
	h.s.timelineMilestoneMode(F)
	assert.equal(h.scene.callsOf('endMilestoneMode').length, 1)
	const k = await open([plan({ lock: { by: 'x', at: 1 } })])
	k.s.select([F])
	const before = k.menus.length
	cb(k).onIntent({ type: 'spotMenu', id: F, kind: 'tl-unit', key: F, at: [10, 10] })
	assert.equal(k.menus.length, before, 'locked')
})

test('job 539 AK6: a bar moved to the end of its plan keeps its data and its dependency; one undo step takes it back', async () => {
	const B2 = ID('B2')
	const C = ID('C1')
	const h = await open([plan(), bar({ data: { kind: 'tlBar', text: 'Build', progress: 40 } }),
		bar({ id: B2, x: 176, y: 64 + 80 + 16, z: 'b2', data: { kind: 'tlBar', text: 'Test' } }),
		connector(C, { item: B2 }, { item: B1 }, { z: 'c1' })])
	const before = structuredClone(live(h, B1))
	// the scene's clamped drag: the bar ends on the end of the plan (176 + 12 · 80), the pointer went further
	const dx = 176 + 12 * 80 - 160 - before.x
	cb(h).onIntent({ type: 'move', ids: [B1], dx, dy: 0, origin: new Map([[B1, { x: before.x, y: before.y, parent: F }]]) })
	await h.clock.advance(200)
	const moved = live(h, B1)
	assert.equal(moved.parent, F, 'still a bar of the plan')
	assert.equal(moved.x, before.x + dx)
	assert.deepEqual(moved.data, before.data, 'text and progress kept')
	assert.deepEqual(live(h, C).data.end, { item: B1 }, 'the dependency still ends at it')
	assert.equal(h.s.undoStack.done.length, 1, 'one undo step')
	h.s.undo()
	await h.clock.advance(200)
	assert.deepEqual([live(h, B1).x, live(h, B1).y, live(h, B1).parent], [before.x, before.y, F])
	assert.deepEqual(live(h, B1).data, before.data)
	assert.deepEqual(live(h, C).data.end, { item: B1 })
})

// ---- factory job 578: arrow keys keep bars and milestones in their plan (intent planNudge)

const B2 = ID('B2')
const N1 = ID('N1')
const nudge = async (h, ids, ux, uy) => {
	const m = h.s.model
	cb(h).onIntent({ type: 'planNudge', ids, ux, uy, origin: new Map(ids.map((id) => [id, { x: m.get(id).x, y: m.get(id).y, parent: m.get(id).parent ?? null }])) })
	await h.clock.advance(1500)
}
/** The row (0 first) the middle of a child of the plan lies in, rows of 80 below the axis of 64. */
const rowOf = (it) => Math.floor((it.y + it.h / 2 - 64) / 80)

test('job 578 AK1: ↓ ↑ move a bar (a milestone) a row and stop at the last and the first row; x, parent and dates stay', async () => {
	const h = await open([plan(), bar({ y: 64 + 80 + 16 }), ms()])
	h.s.select([B1])
	const dates = structuredClone(h.sels.at(-1).tlBar)
	await nudge(h, [B1], 0, 1)
	assert.deepEqual([live(h, B1).x, live(h, B1).y, live(h, B1).parent], [256, 64 + 160 + 16, F])
	const n = h.tr.calls.length
	await nudge(h, [B1], 0, 1)
	assert.deepEqual(h.tr.calls.slice(n).flatMap((b) => b.ops ?? []), [], 'the last row: nothing')
	await nudge(h, [B1], 0, -1)
	await nudge(h, [B1], 0, -1)
	assert.equal(live(h, B1).y, 64 + 16, 'row 1')
	const k = h.tr.calls.length
	await nudge(h, [B1], 0, -1)
	assert.deepEqual(h.tr.calls.slice(k).flatMap((b) => b.ops ?? []), [], 'the first row: nothing')
	h.s.select([B1])
	assert.deepEqual(h.sels.at(-1).tlBar, dates, 'its dates as before')
	await nudge(h, [M1], 0, 1)
	assert.deepEqual([rowOf(live(h, M1)), live(h, M1).x, live(h, M1).parent], [2, 176 + 40 - 11, F], 'the milestone from row 2 to row 3')
})

test('job 578 AK2/AK3: several move together or not at all (rows, the ends of the axis); Shift changes nothing (the scene sends the same)', async () => {
	const h = await open([plan(), bar(), bar({ id: B2, x: 176 + 9 * 80, y: 64 + 80 + 16, z: 'b2' }), ms()])
	await nudge(h, [B1, B2, M1], 1, 0)
	assert.deepEqual([live(h, B1).x, live(h, B2).x, live(h, M1).x], [256 + 80, 176 + 10 * 80, 176 + 40 - 11 + 80])
	const n = h.tr.calls.length
	await nudge(h, [B1, B2, M1], 1, 0)
	assert.deepEqual(h.tr.calls.slice(n).flatMap((b) => b.ops ?? []), [], 'B2 ends at the end of the plan: none moves')
	await nudge(h, [B1, B2, M1], -1, 0)
	const k = h.tr.calls.length
	await nudge(h, [B1, B2, M1], -1, 0)
	assert.deepEqual(h.tr.calls.slice(k).flatMap((b) => b.ops ?? []), [], 'the milestone is in unit 0: none moves')
	await nudge(h, [B1, B2], 0, 1)
	assert.deepEqual([rowOf(live(h, B1)), rowOf(live(h, B2))], [1, 2])
	const j = h.tr.calls.length
	await nudge(h, [B1, B2], 0, 1)
	assert.deepEqual(h.tr.calls.slice(j).flatMap((b) => b.ops ?? []), [], 'B2 is in the last row: none moves')
	for (const id of [B1, B2, M1]) assert.equal(live(h, id).parent, F)
})

test('job 578 AK4: into a row with two lanes: the bar lies in that row, a child of the plan with its dates', async () => {
	const lanes = { [L[0]]: { o: 'i0', h: 80, t: 'Row 1' }, [L[1]]: { o: 'i1', h: 136, t: 'Row 2' }, [L[2]]: { o: 'i2', h: 80, t: 'Row 3' } }
	const B3 = ID('B3')
	const h = await open([plan({ h: 64 + 296, data: { title: 'Plan', lanes, tl: { start: '2030-01-07', unit: 'week', v: 2 } } }), bar(),
		bar({ id: B2, x: 176 + 400, y: 64 + 80 + 16, z: 'b2' }), bar({ id: B3, x: 176 + 480, y: 64 + 80 + 72, z: 'b3' })])
	h.s.select([B1])
	const dates = structuredClone(h.sels.at(-1).tlBar)
	await nudge(h, [B1], 0, 1)
	const b = live(h, B1)
	assert.equal(b.parent, F)
	assert.equal(b.x, 256)
	assert.ok(b.y >= 144 && b.y + 48 <= 144 + 136, 'whole in row 2: ' + b.y)
	h.s.select([B1])
	assert.deepEqual(h.sels.at(-1).tlBar, dates)
	await nudge(h, [B1], 0, 1)
	const c = live(h, B1)
	const top = 64 + 80 + live(h, F).data.lanes[L[1]].h
	assert.ok(c.y >= top && c.y + 48 <= top + 80, 'whole in row 3: ' + c.y)
})

test('job 578 AK5: a bar with a note: → moves both a unit, ↓ the bar a row and (job 618) the note along; a group of both keeps the bar in its plan', async () => {
	const note = { id: N1, t: 'sticky', x: 2000, y: 40, w: 200, h: 200, r: 0, z: 'n1', parent: null, data: { text: 'n' }, style: {}, group: null, lock: null }
	const h = await open([plan(), bar(), note])
	await nudge(h, [B1, N1], 1, 0)
	assert.deepEqual([live(h, B1).x, live(h, N1).x, live(h, N1).parent ?? null], [256 + 80, 2080, null])
	await nudge(h, [B1, N1], 0, 1)
	assert.deepEqual([rowOf(live(h, B1)), live(h, N1).y, live(h, N1).x], [1, 40 + 80, 2080], 'the note goes along (job 618)')
	assert.equal(live(h, B1).parent, F)
	// grouped: the note lies in the plan beside the bar
	const g = 'g0000001'
	const k = await open([plan(), bar({ group: g }), { ...note, x: 176 + 400, y: 64 + 10, w: 60, h: 60, parent: F, group: g }])
	await nudge(k, [B1, N1], 1, 0)
	await nudge(k, [B1, N1], 0, 1)
	assert.deepEqual([live(k, B1).parent, live(k, B1).x, rowOf(live(k, B1))], [F, 256 + 80, 1])
})

test('job 578 AK7: a series of three ↓ is one undo step; a wrong direction or a selection without a bar sends nothing', async () => {
	const h = await open([plan(), bar(), { id: N1, t: 'sticky', x: 2000, y: 40, w: 200, h: 200, r: 0, z: 'n1', parent: null, data: { text: 'n' }, style: {}, group: null, lock: null }])
	const origin = new Map([[B1, { x: 256, y: 80, parent: F }]])
	for (let i = 0; i < 3; i++) cb(h).onIntent({ type: 'planNudge', ids: [B1], ux: 0, uy: 1, origin })
	await h.clock.advance(200)
	assert.equal(rowOf(live(h, B1)), 2, 'two rows down, the third stops')
	assert.equal(h.s.undoStack.done.length, 1)
	h.s.undo()
	await h.clock.advance(200)
	assert.deepEqual([live(h, B1).x, live(h, B1).y], [256, 80])
	const n = h.tr.calls.length
	cb(h).onIntent({ type: 'planNudge', ids: [B1], ux: 0, uy: 0, origin })
	cb(h).onIntent({ type: 'planNudge', ids: [B1], ux: 5, uy: 'x', origin })
	cb(h).onIntent({ type: 'planNudge', ids: [N1], ux: 1, uy: 0, origin: new Map([[N1, { x: 2000, y: 40, parent: null }]]) })
	cb(h).onIntent({ type: 'planNudge', ids: null, ux: 1, uy: 0 })
	assert.deepEqual(await opsAfter(h, n), [])
})

// ---- factory job 618: ↑ ↓ move the other items of a mixed selection along by the distance of the first bar

const note618 = (extra = {}) => ({ id: N1, t: 'sticky', x: 2000, y: 40, w: 200, h: 200, r: 0, z: 'n1', parent: null, data: { text: 'n' }, style: {}, group: null, lock: null, ...extra })

test('job 618 AK1/AK2: ↓ ↑ on a bar with a free note move both by the same distance; at the last or first row neither moves', async () => {
	const h = await open([plan(), bar(), note618()])
	await nudge(h, [B1, N1], 0, 1)
	assert.deepEqual([live(h, B1).x, live(h, B1).y, live(h, N1).x, live(h, N1).y], [256, 80 + 80, 2000, 40 + 80])
	assert.deepEqual([live(h, B1).parent, live(h, N1).parent ?? null], [F, null])
	assert.equal(h.s.undoStack.done.length, 1, 'bar and note: one undo step')
	await nudge(h, [B1, N1], 0, -1)
	assert.deepEqual([live(h, B1).y, live(h, N1).y], [80, 40], 'back')
	const n = h.tr.calls.length
	await nudge(h, [B1, N1], 0, -1)
	assert.deepEqual(h.tr.calls.slice(n).flatMap((b) => b.ops ?? []), [], 'the first row: nothing, the note neither')
	await nudge(h, [N1, B1], 0, 1)
	await nudge(h, [N1, B1], 0, 1)
	assert.deepEqual([rowOf(live(h, B1)), live(h, N1).y], [2, 40 + 160], 'the note first among the ids: the same')
	const k = h.tr.calls.length
	await nudge(h, [N1, B1], 0, 1)
	assert.deepEqual(h.tr.calls.slice(k).flatMap((b) => b.ops ?? []), [], 'the last row: nothing, the note neither')
	assert.deepEqual([rowOf(live(h, B1)), live(h, N1).y], [2, 40 + 160])
})

test('job 618 AK3: rows of unequal height, two bars and a note: the note takes the distance of the first bar', async () => {
	const lanes = { [L[0]]: { o: 'i0', h: 80, t: 'Row 1' }, [L[1]]: { o: 'i1', h: 136, t: 'Row 2' }, [L[2]]: { o: 'i2', h: 80, t: 'Row 3' } }
	const items = () => [plan({ h: 64 + 296, data: { title: 'Plan', lanes, tl: { start: '2030-01-07', unit: 'week', v: 2 } } }), bar(),
		bar({ id: B2, x: 176 + 400, y: 64 + 80 + 44, z: 'b2' }), note618()]
	const h = await open(items())
	const [y1, y2] = [live(h, B1).y, live(h, B2).y]
	await nudge(h, [B1, B2, N1], 0, 1)
	const [d1, d2] = [live(h, B1).y - y1, live(h, B2).y - y2]
	assert.ok(d1 > 0 && d2 > 0 && d1 !== d2, 'the bars move by different distances: ' + d1 + ', ' + d2)
	assert.equal(live(h, N1).y, 40 + d1, 'the note by that of the first bar')
	// the other bar first: its distance
	const k = await open(items())
	await nudge(k, [B2, B1, N1], 0, 1)
	assert.equal(live(k, N1).y, 40 + (live(k, B2).y - y2))
	assert.equal(live(k, B2).y - y2, d2)
})

test('job 618 AK4: three ↓ on a bar with a note are one undo step that brings both back; the note stops with the bar', async () => {
	const h = await open([plan(), bar(), note618()])
	const origin = new Map([[B1, { x: 256, y: 80, parent: F }], [N1, { x: 2000, y: 40, parent: null }]])
	for (let i = 0; i < 3; i++) cb(h).onIntent({ type: 'planNudge', ids: [B1, N1], ux: 0, uy: 1, origin })
	await h.clock.advance(200)
	assert.deepEqual([rowOf(live(h, B1)), live(h, N1).y], [2, 40 + 160], 'two rows down, the third stops both')
	assert.equal(h.s.undoStack.done.length, 1)
	h.s.undo()
	await h.clock.advance(200)
	assert.deepEqual([live(h, B1).x, live(h, B1).y, live(h, N1).x, live(h, N1).y, live(h, N1).parent ?? null], [256, 80, 2000, 40, null])
})

test('job 618 AK5: a note inside the plan, grouped with the bar or not, goes along and the bar stays a child of its plan', async () => {
	for (const group of [null, 'g0000001']) {
		const h = await open([plan(), bar({ group }), note618({ x: 176 + 400, y: 64 + 10, w: 60, h: 60, parent: F, group })])
		await nudge(h, [B1, N1], 0, 1)
		assert.deepEqual([live(h, B1).parent, live(h, B1).x, live(h, B1).y, live(h, N1).x, live(h, N1).y], [F, 256, 160, 176 + 400, 64 + 10 + 80], 'group ' + group)
		assert.equal(live(h, N1).parent, F)
	}
})

test('job 618 AK6: an event of a chronology that is not selected stays, the bar and the note move', async () => {
	const C = ID('C1')
	const E1 = ID('E1')
	const chrono = { id: C, t: 'frame', x: 0, y: 1000, w: 960, h: 360, r: 0, z: 'a1', parent: null, data: { title: 'History', ch: { start: '2016', unit: 'year', scale: 'even' } }, style: { fill: '#ffffff' }, group: null, lock: null }
	const ev = { id: E1, t: 'shape', x: 80, y: 60, w: 160, h: 120, r: 0, z: 'i1', parent: C, data: { kind: 'chEvent', at: '2018', side: 'above', text: 'E' }, style: {}, group: null, lock: null }
	const h = await open([plan(), bar(), note618(), chrono, ev])
	const before = structuredClone(live(h, E1))
	await nudge(h, [B1, E1, N1], 0, 1)
	assert.deepEqual([rowOf(live(h, B1)), live(h, N1).y], [1, 40 + 80])
	assert.deepEqual(live(h, E1), before, 'the event: place and date as before')
	// the chronology selected too: it moves like any other item, with its event
	const k = await open([plan(), bar(), note618(), chrono, ev])
	await nudge(k, [B1, C, N1], 0, 1)
	assert.deepEqual([live(k, C).y, live(k, N1).y, live(k, E1).parent], [1000 + 80, 40 + 80, C])
})

test('job 618 AK7: ← → move bar and note a unit as before; a locked plan moves neither with ↓', async () => {
	const h = await open([plan(), bar(), note618()])
	await nudge(h, [B1, N1], -1, 0)
	assert.deepEqual([live(h, B1).x, live(h, N1).x, live(h, N1).y], [256 - 80, 2000 - 80, 40])
	const k = await open([plan({ lock: { by: 'pidbob', name: 'Bob' } }), bar(), note618()])
	const n = k.tr.calls.length
	await nudge(k, [B1, N1], 0, 1)
	assert.deepEqual(k.tr.calls.slice(n).flatMap((b) => b.ops ?? []), [])
	assert.deepEqual([live(k, B1).y, live(k, N1).y], [80, 40])
})

// ---- factory job 580: a locked project plan keeps the dates, row and look of its bars and milestones

const LOCK = { by: 'pidbob', name: 'Bob' }
const S1 = ID('S1')
/** Locks or unlocks the plan on the server and in the model (a lock that came in). */
const setLock = (h, lock) => {
	live(h, F).lock = lock
	h.s.model.get(F).lock = lock
}
const place = (h, id) => [live(h, id).x, live(h, id).y, live(h, id).w, live(h, id).parent ?? null]
const moveOf = (h, ids, dx, dy) => {
	const m = h.s.model
	cb(h).onIntent({ type: 'move', ids, dx, dy, origin: new Map(ids.map((id) => [id, { x: m.get(id).x, y: m.get(id).y, parent: m.get(id).parent ?? null }])) })
}
const lockedHook = (h) => h.infos.filter((i) => Array.isArray(i) && i[1] === 'ch-locked').length

test('job 580 AK1/AK2: a drag of a bar or milestone of a locked plan sends nothing, alone or with a note; unlocked it moves', async () => {
	const note = { id: N1, t: 'sticky', x: 2000, y: 40, w: 200, h: 200, r: 0, z: 'n1', parent: null, data: { text: 'n' }, style: {}, group: null, lock: null }
	const h = await open([plan({ lock: LOCK }), bar(), ms(), note])
	const before = [place(h, B1), place(h, M1), place(h, N1)]
	const n = h.tr.calls.length
	moveOf(h, [B1], 80, 0)
	assert.equal(lockedHook(h), 1, 'the notice of the locked chronology')
	moveOf(h, [M1], 80, 80)
	moveOf(h, [B1, N1], 80, 0)
	assert.deepEqual(await opsAfter(h, n), [], 'no op')
	assert.deepEqual([place(h, B1), place(h, M1), place(h, N1)], before)
	assert.equal(lockedHook(h), 3)
	assert.equal(h.s.undoStack.done.length, 0, 'no undo step')
	assert.deepEqual([h.s.model.get(B1).x, h.s.model.get(N1).x], [before[0][0], 2000], 'the model shows the stored places')
	// a lock that came in during the drag: the plan at the press counts as the plan now
	setLock(h, null)
	moveOf(h, [B1], 80, 0)
	await h.clock.advance(200)
	assert.equal(live(h, B1).x, before[0][0] + 80, 'unlocked: it moves')
	assert.equal(lockedHook(h), 3)
})

test('job 580 AK3: arrow keys on a bar or milestone of a locked plan send nothing; unlocked as before', async () => {
	const note = { id: N1, t: 'sticky', x: 2000, y: 40, w: 200, h: 200, r: 0, z: 'n1', parent: null, data: { text: 'n' }, style: {}, group: null, lock: null }
	const h = await open([plan({ lock: LOCK }), bar(), ms(), note])
	const before = [place(h, B1), place(h, M1), place(h, N1)]
	const n = h.tr.calls.length
	await nudge(h, [B1], 1, 0)
	await nudge(h, [B1], 0, 1)
	await nudge(h, [M1], -1, 0)
	await nudge(h, [M1], 0, -1)
	await nudge(h, [B1, N1], 1, 0)
	assert.deepEqual(h.tr.calls.slice(n).flatMap((b) => b.ops ?? []), [])
	assert.deepEqual([place(h, B1), place(h, M1), place(h, N1)], before)
	assert.equal(lockedHook(h), 5)
	assert.equal(h.s.undoStack.done.length, 0)
	assert.equal(h.s.timelineStep(B1, 1, false), false, '← → of the one selected bar too')
	setLock(h, null)
	await nudge(h, [B1], 1, 0)
	assert.equal(live(h, B1).x, before[0][0] + 80)
	await nudge(h, [B1], 0, 1)
	assert.equal(rowOf(live(h, B1)), 1)
})

test('job 580 AK4: a resize of a bar of a locked plan sends nothing; with a free shape only the shape changes', async () => {
	const shape = { id: S1, t: 'shape', x: 2000, y: 0, w: 100, h: 100, r: 0, z: 's1', parent: null, data: { kind: 'rect' }, style: {}, group: null, lock: null }
	const h = await open([plan({ lock: LOCK }), bar(), shape])
	const before = place(h, B1)
	const n = h.tr.calls.length
	const bBefore = { x: 256, y: 80, w: 160, h: 48, r: 0, parent: F }
	cb(h).onIntent({ type: 'transform', ids: [B1], keep: false, before: new Map([[B1, bBefore]]), after: new Map([[B1, { x: 256, y: 80, w: 320, h: 48, r: 0 }]]) })
	assert.deepEqual(await opsAfter(h, n), [])
	assert.deepEqual(place(h, B1), before)
	assert.equal(lockedHook(h), 1)
	cb(h).onIntent({
		type: 'transform', ids: [B1, S1], keep: false,
		before: new Map([[B1, bBefore], [S1, { x: 2000, y: 0, w: 100, h: 100, r: 0, parent: null }]]),
		after: new Map([[B1, { x: 256, y: 80, w: 320, h: 48, r: 0 }], [S1, { x: 2000, y: 0, w: 200, h: 200, r: 0 }]]),
	})
	const ops = await opsAfter(h, n)
	assert.deepEqual(ops.map((op) => op.id), [S1], 'only the shape')
	assert.deepEqual(place(h, B1), before)
	assert.equal(live(h, S1).w, 200)
	assert.equal(lockedHook(h), 1, 'the rest changed: no notice')
	setLock(h, null)
	cb(h).onIntent({ type: 'transform', ids: [B1], keep: false, before: new Map([[B1, bBefore]]), after: new Map([[B1, { x: 256, y: 80, w: 320, h: 48, r: 0 }]]) })
	await h.clock.advance(200)
	assert.equal(live(h, B1).w, 320, 'unlocked: it grows')
})

test('job 580 AK5/AK6: "Across all rows" does nothing on a locked plan and the context bar hides the milestone\'s section', async () => {
	const { contextSections } = await import('../../../src/components/contextbar.js')
	const h = await open([plan({ lock: LOCK }), ms()])
	h.s.select([M1])
	assert.equal(h.sels.at(-1).tlMs.locked, true)
	assert.equal(contextSections(h.sels.at(-1)).tlMs, null)
	const n = h.tr.calls.length
	assert.equal(h.s.milestoneAllRows(M1), false)
	assert.equal(h.s.setPlanField(M1, 'date', '2030-02-04'), false, 'its date field too')
	assert.deepEqual(await opsAfter(h, n), [])
	assert.equal(live(h, M1).data.allRows ?? null, null)
	setLock(h, null)
	h.s.select([])
	h.s.select([M1])
	assert.equal(h.sels.at(-1).tlMs.locked, false)
	assert.deepEqual(contextSections(h.sels.at(-1)).tlMs, { allRows: false })
	assert.equal(h.s.milestoneAllRows(M1), true)
	await h.clock.advance(200)
	assert.equal(live(h, M1).data.allRows, 'on')
})

test('job 580 (round 1): "Align", "Distribute" and "Tidy up" leave the bars of a locked plan where they are; unlocked as before', async () => {
	const B3 = ID('B3')
	const shape = (id, x, y) => ({ id, t: 'shape', x, y, w: 100, h: 100, r: 0, z: 's' + id.slice(-1), parent: null, data: { kind: 'rect' }, style: {}, group: null, lock: null })
	const h = await open([plan({ lock: LOCK }), bar(), bar({ id: B2, x: 176 + 5 * 80, y: 64 + 80 + 16, z: 'b2' }), bar({ id: B3, x: 176 + 9 * 80, y: 64 + 160 + 20, z: 'b3' }),
		shape(S1, 2000, 0), shape(ID('S2'), 2300, 400)])
	const bars = () => [place(h, B1), place(h, B2), place(h, B3)]
	const before = bars()
	const n = h.tr.calls.length
	h.s.select([B1, B2, B3])
	h.s.align('left')
	h.s.align('top')
	h.s.distribute('x')
	h.s.distribute('y')
	h.s.tidy()
	assert.deepEqual(await opsAfter(h, n), [], 'no op')
	assert.deepEqual(bars(), before)
	assert.equal(lockedHook(h), 5, 'each says why')
	assert.equal(h.s.undoStack.done.length, 0)
	// with free shapes: they align among themselves, the bars stay
	h.s.select([B1, B2, S1, ID('S2')])
	h.s.align('left')
	const ops = await opsAfter(h, n)
	assert.deepEqual(ops.map((op) => op.id), [ID('S2')], 'only the free shape moves')
	assert.equal(live(h, ID('S2')).x, 2000)
	assert.deepEqual(bars(), before)
	assert.equal(lockedHook(h), 5, 'the rest moved: no notice')
	setLock(h, null)
	h.s.select([B1, B2])
	h.s.align('left')
	await h.clock.advance(200)
	assert.equal(live(h, B2).x, live(h, B1).x, 'unlocked: as before')
})

const nb = (h, id, side, connect) => cb(h).onIntent({ type: 'neighbour', id, side, ...(connect ? { connect } : {}) })
const lastPut = async (h) => (await opsAfter(h, 0)).filter((o) => o.o === 'put').at(-1)

test('job 582 AK5: Alt+→ on a bar: a bar of one unit after its end in its row (like B); Alt+←: the unit before its start, at unit 0 it stays there', async () => {
	const h = await open([plan(), bar()])
	nb(h, B1, 'r')
	const a = await lastPut(h)
	assert.deepEqual([a.p.parent, a.p.data.kind, a.p.x, a.p.y, a.p.w, a.p.h], [F, 'tlBar', 176 + 240, 80, 80, 48])
	assert.deepEqual(h.s.selection, [a.id])
	assert.deepEqual(h.scene.callsOf('openTextEditor').at(-1).slice(0, 2), ['openTextEditor', a.id])
	assert.equal(h.s.undoStack.done.length, 1)
	nb(h, B1, 'l')
	const b = await lastPut(h)
	assert.deepEqual([b.p.parent, b.p.x, b.p.y, b.p.w], [F, 176, 80, 80], 'the unit before the bar')
	nb(h, b.id, 'l')
	const c = await lastPut(h)
	assert.equal(c.p.x, 176, 'at the start of the axis: unit 0')
	assert.ok([...h.srv.live.values()].every((it) => it.id === F || it.parent === F), 'every bar in the plan')
})

test('job 582 AK6: Alt+↓ and Alt+↑: a bar in the row below, above at the unit the bar starts in; none beyond the first and last row; a milestone gets a bar too', async () => {
	let h = await open([plan(), bar({ x: 176 + 80 + 30 })])
	const n = h.tr.calls.length
	nb(h, B1, 't')
	assert.deepEqual(await opsAfter(h, n), [], 'no row above the first')
	nb(h, B1, 'b')
	const a = await lastPut(h)
	assert.deepEqual([a.p.parent, a.p.data.kind, a.p.x, a.p.y, a.p.w, a.p.h], [F, 'tlBar', 176 + 80, 160, 80, 48], 'row 2, on the unit line of its start')
	nb(h, a.id, 't')
	const up = await lastPut(h)
	assert.deepEqual([up.p.x, up.p.w, up.p.h], [176 + 80, 80, 48], 'back in row 1')
	assert.ok(Math.abs(up.p.y + up.p.h / 2 - 104) <= 28, 'in row 1 (its lanes may split): ' + up.p.y)
	// the milestone lies in row 2 (unit 0); below it row 3, then nothing
	h = await open([plan(), ms()])
	nb(h, M1, 'b')
	const m = await lastPut(h)
	assert.deepEqual([m.p.data.kind, m.p.x, m.p.y, m.p.w], ['tlBar', 176, 240, 80])
	nb(h, M1, 'r')
	const r = await lastPut(h)
	assert.deepEqual([r.p.data.kind, r.p.x, r.p.w], ['tlBar', 176 + 80, 80], 'after the milestone like B')
	const n2 = h.tr.calls.length
	nb(h, m.id, 'b')
	assert.deepEqual(await opsAfter(h, n2), [], 'no row below the last')
})

test('job 582 AK7/AK8: a click on "+" below a bar: the bar in the row below and a connector to it, one undo step; a locked plan: nothing', async () => {
	const h = await open([plan(), bar()])
	nb(h, B1, 'b', { route: 'elbow', endCap: 'arrow' })
	const ops = (await opsAfter(h, 0)).filter((o) => o.o === 'put')
	const n = ops.find((o) => o.t === 'shape')
	const c = ops.find((o) => o.t === 'connector')
	assert.deepEqual([n.p.parent, n.p.data.kind, n.p.x, n.p.y], [F, 'tlBar', 176 + 80, 160])
	assert.deepEqual([c.p.data.start.item, c.p.data.end.item, c.p.data.route], [B1, n.id, 'elbow'])
	assert.equal(ops.length, 2)
	assert.deepEqual(h.s.selection, [n.id])
	assert.equal(h.s.undoStack.done.length, 1, 'one step')
	h.s.undo()
	await opsAfter(h, 0)
	assert.deepEqual([...h.srv.live.keys()].sort(), [F, B1].sort(), 'undo takes back both')
	// the last row: no bar and no connector into nothing
	const g = await open([plan(), bar({ y: 64 + 160 + 16 })])
	nb(g, B1, 'b', { route: 'elbow', endCap: 'arrow' })
	assert.deepEqual(await opsAfter(g, 0), [])
	const k = await open([plan({ lock: { by: 'x', at: 1 } }), bar()])
	for (const side of ['t', 'r', 'b', 'l']) nb(k, B1, side)
	nb(k, B1, 'b', { route: 'elbow', endCap: 'arrow' })
	assert.deepEqual(await opsAfter(k, 0), [], 'locked')
})

test('job 582 (round 1): the bar Alt+arrow adds is panned into view', async () => {
	const h = await open([plan(), bar()])
	nb(h, B1, 'r')
	const a = await lastPut(h)
	assert.deepEqual(h.scene.callsOf('panIntoView').at(-1), ['panIntoView', a.id])
	const n = h.scene.callsOf('panIntoView').length
	nb(h, B1, 't')
	assert.equal(h.scene.callsOf('panIntoView').length, n, 'nothing made: no pan')
})

test('job 583 AK7: a bar of a plan and an event of a chronology: → moves the bar 80 and the event one unit of its line; ↓ the bar a row, the event stays', async () => {
	const C = ID('C1')
	const E1 = ID('E1')
	const chrono = { id: C, t: 'frame', x: 0, y: 2000, w: 960, h: 360, r: 0, z: 'c0', parent: null, data: { title: 'History', ch: { start: '2016', unit: 'year', scale: 'log', ref: '2026-06-01' } }, style: { fill: '#ffffff' }, group: null, lock: null }
	const ev = { id: E1, t: 'shape', x: 300, y: 60, w: 160, h: 120, r: 0, z: 'i1', parent: C, data: { kind: 'chEvent', at: '2019', side: 'above', text: 'E' }, style: {}, group: null, lock: null }
	const h = await open([plan(), bar(), chrono, ev])
	await nudge(h, [B1, E1], 1, 0)
	assert.deepEqual([live(h, B1).x, live(h, B1).parent, live(h, E1).data.at, live(h, E1).parent], [256 + 80, F, '2020', C])
	assert.equal(h.s.undoStack.done.length, 1)
	await nudge(h, [B1, E1], 0, 1)
	assert.deepEqual([rowOf(live(h, B1)), live(h, E1).data.at], [1, '2020'])
	// a locked chronology stops the bar too
	const k = await open([plan(), bar(), { ...chrono, lock: { by: 'x' } }, ev])
	await nudge(k, [B1, E1], 1, 0)
	assert.deepEqual([live(k, B1).x, live(k, E1).data.at], [256, '2019'])
})

test('job 774 F48: a bar off the unit lines shows and takes its duration in days', async () => {
	const h = await open([plan(), { ...bar(), w: 5 / 7 * 80 }])
	h.s.select([B1])
	const at = () => {
		const { start, end, units, unit } = h.sels.at(-1).tlBar
		return [start, end, units, unit]
	}
	assert.deepEqual(at(), ['2030-01-14', '2030-01-18', 5, 'day'])
	assert.equal(h.s.setPlanField(B1, 'duration', '3'), true)
	await opsAfter(h, 0)
	assert.deepEqual(at(), ['2030-01-14', '2030-01-16', 3, 'day'])
	assert.equal(h.s.setPlanField(B1, 'duration', '7'), true)
	await opsAfter(h, 0)
	assert.deepEqual(at(), ['2030-01-14', '2030-01-18', 1, 'week'], 'the whole week counts as one again')
})

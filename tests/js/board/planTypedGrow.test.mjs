/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 556 (typed dates grow the project plan), the session (setPlanField, the path of the context bar's
 * section "Dates" and of the plan's table, TimeView.vue setField):
 * - AK1 an end after the plan end: the plan grows by whole units, the bar ends there, the others keep their dates,
 *   the notice "Plan extended to … · Undo"; one undo step (also through the notice) takes plan and bar back
 * - AK2 a start before the plan start: tl.start weeks earlier, the others keep their dates, "Plan now starts on …"
 * - AK3 a milestone's date after the end
 * - AK5 refused (a locked child would move, a bar beyond BAR_W_MAX): "Outside the plan's dates.", no op;
 *   view only: nothing
 * - AK6 the table's call setField(id, 'end', typed) grows the plan the same way
 *
 * Factory job 565 (a typed duration grows the plan, the same paths):
 * - AK1 a duration past the end: whole units more, the bar keeps its start, the others their dates, the notice
 *   "Plan extended to … · Undo"; one undo step (also through the notice)
 * - AK2 a duration up to the end: only the bar, no notice
 * - AK4 refused: a bar beyond BAR_W_MAX ("Outside the plan's dates."); a locked plan: nothing
 * - AK5 the table's call setField(id, 'duration', typed) grows the plan the same way
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BoardSession } from '../../../src/board/BoardSession.js'
import { FakeClock } from '../sync/fakeClock.mjs'
import { FakeScene, ID, RoutedModel, memoryStorage } from './fakes.mjs'
import { formatDay } from '../../../src/model/timeFormat.js'
import { barDays, milestoneDay, planGeo } from '../../../src/model/planEdit.js'
import { isoOf } from '../../../src/model/timeline.js'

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

const dates = (h, id) => {
	const g = planGeo(h.s.model, F)
	const d = barDays(g, h.s.model.abs(id))
	return d.start + '…' + isoOf(d.to)
}

test('AK1 an end after the plan end: the plan grows, the bar ends there, the notice with "Undo"; one undo step', async () => {
	const B2 = ID('B2')
	const h = await open([plan(), bar(), bar({ id: B2, x: 176, y: 64 + 80 + 16, z: 'b2', data: { kind: 'tlBar', text: 'Test' } }), ms()])
	const before = dates(h, B2)
	assert.equal(h.s.setPlanField(B1, 'end', '2030-04-10'), true)
	await h.clock.advance(200)
	assert.equal(live(h, F).w, 176 + 14 * 80, 'two weeks more (to Apr 14)')
	assert.equal(dates(h, B1), '2030-01-14…2030-04-10')
	assert.equal(dates(h, B2), before)
	assert.equal(h.s.undoStack.done.length, 1, 'one undo step')
	const n = h.infos.at(-1)
	assert.equal(n.m, 'Plan extended to ' + formatDay('2030-04-14', undefined, false))
	assert.equal(n.o.hook, 'plan-grown')
	assert.equal(n.o.timeout, 8000)
	assert.equal(n.o.action.label, 'Undo')
	n.o.action.onClick()
	await h.clock.advance(200)
	assert.equal(live(h, F).w, 176 + 12 * 80)
	assert.deepEqual([live(h, B1).x, live(h, B1).w], [176 + 80, 160])
	assert.equal(h.s.undoStack.done.length, 0)
})

test('AK2 a start before the plan start: three weeks earlier, the others keep their dates, "Plan now starts on …"', async () => {
	const B2 = ID('B2')
	const h = await open([plan(), bar(), bar({ id: B2, x: 176 + 3 * 80, y: 64 + 80 + 16, z: 'b2', data: { kind: 'tlBar', text: 'Test' } }), ms()])
	const before = { B2: dates(h, B2), M1: isoOf(milestoneDay(planGeo(h.s.model, F), h.s.model.abs(M1))) }
	assert.equal(h.s.setPlanField(B1, 'start', '2029-12-20'), true)
	await h.clock.advance(200)
	assert.equal(live(h, F).data.tl.start, '2029-12-17')
	assert.equal(live(h, F).w, 176 + 15 * 80)
	assert.equal(dates(h, B1), '2029-12-20…2030-01-27')
	assert.deepEqual({ B2: dates(h, B2), M1: isoOf(milestoneDay(planGeo(h.s.model, F), h.s.model.abs(M1))) }, before)
	const n = h.infos.at(-1)
	assert.equal(n.m, 'Plan now starts on ' + formatDay('2029-12-17', undefined, false))
	assert.equal(n.o.hook, 'plan-earlier')
	assert.equal(h.s.undoStack.done.length, 1)
	h.s.undo()
	await h.clock.advance(200)
	assert.equal(live(h, F).data.tl.start, '2030-01-07')
	assert.equal(live(h, F).w, 176 + 12 * 80)
	assert.equal(dates(h, B1), '2030-01-14…2030-01-27')
	assert.equal(dates(h, B2), before.B2)
})

test('AK3 a milestone\'s date after the end: the plan grows, the milestone lies on that day', async () => {
	const h = await open([plan(), bar(), ms()])
	assert.equal(h.s.setPlanField(M1, 'date', '2030-04-03'), true)
	await h.clock.advance(200)
	assert.equal(live(h, F).w, 176 + 13 * 80)
	assert.equal(isoOf(milestoneDay(planGeo(h.s.model, F), h.s.model.abs(M1))), '2030-04-03')
	assert.equal(h.infos.at(-1).o.hook, 'plan-grown')
})

test('AK5 refused: a locked child would move, a bar beyond BAR_W_MAX; view only: nothing', async () => {
	const B2 = ID('B2')
	const h = await open([plan(), bar(), bar({ id: B2, x: 176, y: 64 + 80 + 16, z: 'b2', lock: { by: 'x', at: 1 }, data: { kind: 'tlBar', text: 'Test' } })])
	const n = h.tr.calls.length
	assert.equal(h.s.setPlanField(B1, 'start', '2029-12-20'), false)
	assert.deepEqual([h.infos.at(-1).m, h.infos.at(-1).o.hook], ['Outside the plan’s dates.', 'tl-outside'])
	assert.equal(h.s.setPlanField(B1, 'duration', '251'), false)
	assert.deepEqual(await opsAfter(h, n), [])
	assert.equal(h.s.setPlanField(B1, 'end', '2030-04-10'), true, 'the end grows beside a locked child')
	const v = await open([plan(), bar()])
	v.s.viewOnly = true
	assert.equal(v.s.setPlanField(B1, 'end', '2030-04-10'), false)
	assert.deepEqual(await opsAfter(v, 0), [])
})

test('AK6 the plan\'s table: setField(id, \'end\', typed) as TimeView sends it grows the plan', async () => {
	const h = await open([plan(), bar()])
	const setField = (id, f, v) => h.s?.setPlanField?.(id, f, v) === true
	assert.equal(setField(B1, 'end', '30.04.2030'), true)
	await h.clock.advance(200)
	assert.equal(live(h, F).w, 176 + 17 * 80, 'to May 5')
	assert.equal(dates(h, B1), '2030-01-14…2030-04-30')
})

test('job 565 AK1 a duration past the plan end: the plan grows, the bar keeps its start, the notice with "Undo"', async () => {
	const B2 = ID('B2')
	const h = await open([plan(), bar(), bar({ id: B2, x: 176, y: 64 + 80 + 16, z: 'b2', data: { kind: 'tlBar', text: 'Test' } }), ms()])
	const before = { B2: dates(h, B2), M1: isoOf(milestoneDay(planGeo(h.s.model, F), h.s.model.abs(M1))) }
	assert.equal(h.s.setPlanField(B1, 'duration', '14'), true)
	await h.clock.advance(200)
	assert.equal(live(h, F).w, 176 + 15 * 80, 'to Apr 21')
	assert.equal(live(h, F).data.tl.start, '2030-01-07')
	assert.deepEqual([live(h, B1).x, live(h, B1).w], [176 + 80, 14 * 80])
	assert.equal(dates(h, B1), '2030-01-14…2030-04-21')
	assert.deepEqual({ B2: dates(h, B2), M1: isoOf(milestoneDay(planGeo(h.s.model, F), h.s.model.abs(M1))) }, before)
	assert.equal(h.s.undoStack.done.length, 1, 'one undo step')
	const n = h.infos.at(-1)
	assert.equal(n.m, 'Plan extended to ' + formatDay('2030-04-21', undefined, false))
	assert.equal(n.o.hook, 'plan-grown')
	assert.equal(n.o.action.label, 'Undo')
	n.o.action.onClick()
	await h.clock.advance(200)
	assert.equal(live(h, F).w, 176 + 12 * 80)
	assert.deepEqual([live(h, B1).x, live(h, B1).w], [176 + 80, 160])
	assert.equal(h.s.undoStack.done.length, 0)
})

test('job 565 AK2 a duration up to the plan end: only the bar, no notice', async () => {
	const h = await open([plan(), bar()])
	const n = h.tr.calls.length
	const k = h.infos.length
	assert.equal(h.s.setPlanField(B1, 'duration', '11'), true)
	const ops = await opsAfter(h, n)
	assert.deepEqual(ops.map((o) => o.id), [B1])
	assert.equal(live(h, F).w, 176 + 12 * 80)
	assert.equal(live(h, B1).w, 11 * 80)
	assert.equal(h.infos.length, k)
})

test('job 565 AK4 refused: a bar beyond BAR_W_MAX; a locked plan: nothing', async () => {
	const h = await open([plan(), bar()])
	const n = h.tr.calls.length
	assert.equal(h.s.setPlanField(B1, 'duration', '251'), false)
	assert.deepEqual([h.infos.at(-1).m, h.infos.at(-1).o.hook], ['Outside the plan’s dates.', 'tl-outside'])
	assert.deepEqual(await opsAfter(h, n), [])
	const l = await open([plan({ lock: { by: 'x', at: 1 } }), bar()])
	assert.equal(l.s.setPlanField(B1, 'duration', '14'), false)
	assert.deepEqual(await opsAfter(l, 0), [])
})

test('job 565 AK5 the plan\'s table: setField(id, \'duration\', typed) as TimeView sends it grows the plan', async () => {
	const h = await open([plan(), bar()])
	const setField = (id, f, v) => h.s?.setPlanField?.(id, f, v) === true
	assert.equal(setField(B1, 'duration', '14'), true)
	await h.clock.advance(200)
	assert.equal(live(h, F).w, 176 + 15 * 80)
	assert.equal(live(h, B1).w, 14 * 80)
})

/** (job 593) What the context bar's section "Dates" shows of the selected bar. */
const shown = (h, id) => {
	h.s.select([id])
	return h.sels.at(-1).tlBar
}

test('job 593 AK2/AK3 a typed Friday or Saturday end fills the week; another weekday ends there', async () => {
	const h = await open([plan(), bar()])
	assert.equal(h.s.setPlanField(B1, 'end', '2030-02-08'), true)
	await h.clock.advance(200)
	assert.deepEqual([live(h, B1).x, live(h, B1).w], [176 + 80, 320], 'four whole weeks')
	assert.equal(dates(h, B1), '2030-01-14…2030-02-10')
	const s = shown(h, B1)
	assert.deepEqual([s.end, s.units], ['2030-02-08', 4], 'the Friday as typed, no 3.71')
	h.s.undo()
	await h.clock.advance(200)
	assert.equal(live(h, B1).w, 160, 'one undo step')
	assert.equal(h.s.setPlanField(B1, 'end', '2030-02-09'), true, 'a Saturday')
	await h.clock.advance(200)
	assert.equal(dates(h, B1), '2030-01-14…2030-02-10')
	assert.equal(shown(h, B1).end, '2030-02-08')
	assert.equal(h.s.setPlanField(B1, 'end', '2030-02-06'), true, 'a Wednesday')
	await h.clock.advance(200)
	assert.equal(dates(h, B1), '2030-01-14…2030-02-06')
	assert.equal(shown(h, B1).end, '2030-02-06')
})

test('job 593 AK4 the shown Friday typed again changes nothing', async () => {
	const h = await open([plan(), bar()])
	assert.equal(shown(h, B1).end, '2030-01-25')
	const n = h.tr.calls.length
	assert.equal(h.s.setPlanField(B1, 'end', '2030-01-25'), false)
	await h.clock.advance(200)
	assert.equal(h.tr.calls.length, n, 'nothing sent')
	assert.deepEqual([live(h, B1).x, live(h, B1).w], [176 + 80, 160])
	assert.equal(h.s.undoStack.done.length, 0)
})

test('job 593 AK5 a Friday in the last week stays inside the plan; one past the end grows it to that week\'s Sunday', async () => {
	const h = await open([plan(), bar()])
	assert.equal(h.s.setPlanField(B1, 'end', '2030-03-29'), true)
	await h.clock.advance(200)
	assert.equal(live(h, F).w, 176 + 12 * 80, 'the plan keeps its length')
	assert.equal(dates(h, B1), '2030-01-14…2030-03-31')
	assert.equal(h.infos.length, 0, 'no notice')
	assert.equal(h.s.setPlanField(B1, 'end', '2030-04-12'), true)
	await h.clock.advance(200)
	assert.equal(live(h, F).w, 176 + 14 * 80, 'two weeks more')
	assert.equal(dates(h, B1), '2030-01-14…2030-04-14')
	assert.equal(h.infos.at(-1).o.hook, 'plan-grown')
	assert.equal(shown(h, B1).end, '2030-04-12')
})

test('job 593 risks: a start midweek, a start typed after the end, a bar that starts on the Saturday', async () => {
	const h = await open([plan(), bar()])
	assert.equal(h.s.setPlanField(B1, 'start', '2030-01-16'), true)
	await h.clock.advance(200)
	assert.equal(dates(h, B1), '2030-01-16…2030-01-27', 'a typed start leaves the end')
	assert.equal(h.s.setPlanField(B1, 'end', '2030-01-18'), true)
	await h.clock.advance(200)
	assert.equal(dates(h, B1), '2030-01-16…2030-01-20', 'Wednesday to the typed Friday: filled')
	assert.equal(shown(h, B1).end, '2030-01-18')
	assert.equal(h.s.setPlanField(B1, 'start', '2030-02-08'), true, '(job 595) a start after the end: the bar moves and keeps its five days')
	await h.clock.advance(200)
	assert.equal(dates(h, B1), '2030-02-08…2030-02-12')
	assert.equal(h.s.setPlanField(B1, 'end', '2030-02-10'), true)
	await h.clock.advance(200)
	assert.equal(dates(h, B1), '2030-02-08…2030-02-10')
	assert.equal(h.s.setPlanField(B1, 'start', '2030-02-09'), true)
	await h.clock.advance(200)
	assert.equal(dates(h, B1), '2030-02-09…2030-02-10')
	assert.equal(h.s.setPlanField(B1, 'end', '2030-02-09'), true, 'Saturday to Saturday: one day')
	await h.clock.advance(200)
	assert.equal(dates(h, B1), '2030-02-09…2030-02-09')
	assert.equal(shown(h, B1).end, '2030-02-09')
})

test('job 593 round 1: a Friday inside a plan whose weeks start on Saturday never makes the plan grow', async () => {
	// 12 weeks from Saturday 2030-01-05: the last day of the axis is Friday 2030-03-29
	const sat = { ...plan().data, tl: { start: '2030-01-05', unit: 'week', v: 2 } }
	const h = await open([plan({ data: sat }), bar()])
	assert.equal(dates(h, B1), '2030-01-12…2030-01-25')
	assert.equal(h.s.setPlanField(B1, 'end', '2030-03-29'), true)
	await h.clock.advance(200)
	assert.equal(live(h, F).w, 176 + 12 * 80, 'the plan keeps its length')
	assert.equal(dates(h, B1), '2030-01-12…2030-03-29', 'the bar ends on the typed Friday')
	assert.equal(h.infos.length, 0, 'no notice')
	assert.equal(shown(h, B1).end, '2030-03-29')
	assert.equal(h.s.setPlanField(B1, 'end', '2030-03-22'), true, 'a Friday before: its Sunday lies on the axis')
	await h.clock.advance(200)
	assert.equal(dates(h, B1), '2030-01-12…2030-03-24')
	assert.equal(h.s.setPlanField(B1, 'end', '2030-04-05'), true, 'a Friday past the end: the plan grows and the week is filled')
	await h.clock.advance(200)
	assert.equal(dates(h, B1), '2030-01-12…2030-04-07')
	assert.equal(h.infos.at(-1).o.hook, 'plan-grown')
})

/* ---- factory job 595: a start typed after the end (an end before the start) moves the bar ---- */

const boxOf = (h, id) => [live(h, id).x, live(h, id).y, live(h, id).w]

test('job 595 AK1+AK3 a start after the end: the bar moves there and keeps its length and row; one undo step', async () => {
	const h = await open([plan(), bar()])
	assert.equal(dates(h, B1), '2030-01-14…2030-01-27')
	const n = h.tr.calls.length
	assert.equal(h.s.setPlanField(B1, 'start', '2030-02-04'), true)
	const ops = await opsAfter(h, n)
	assert.deepEqual(ops.map((o) => o.id), [B1], 'only the bar')
	assert.equal(dates(h, B1), '2030-02-04…2030-02-17')
	assert.deepEqual(boxOf(h, B1), [176 + 4 * 80, 80, 160], 'same width and row')
	assert.equal(h.infos.length, 0, 'no notice')
	assert.equal(h.s.undoStack.done.length, 1, 'one undo step')
	assert.deepEqual(shown(h, B1).start, '2030-02-04')
	h.s.undo()
	await h.clock.advance(200)
	assert.equal(dates(h, B1), '2030-01-14…2030-01-27')
	assert.deepEqual(boxOf(h, B1), [176 + 80, 80, 160])
})

test('job 595 AK2+AK3 an end before the start: the bar ends there and keeps its length; before the plan start the plan grows', async () => {
	const h = await open([plan(), bar({ x: 176 + 4 * 80 })])
	assert.equal(dates(h, B1), '2030-02-04…2030-02-17')
	assert.equal(h.s.setPlanField(B1, 'end', '2030-01-23'), true, 'a Wednesday')
	await h.clock.advance(200)
	assert.equal(dates(h, B1), '2030-01-10…2030-01-23')
	assert.equal(live(h, B1).w, 160)
	assert.equal(live(h, F).w, 176 + 12 * 80)
	assert.equal(h.infos.length, 0, 'no notice')
	assert.equal(h.s.undoStack.done.length, 1)
	h.s.undo()
	await h.clock.advance(200)
	assert.equal(dates(h, B1), '2030-02-04…2030-02-17')
	assert.deepEqual(boxOf(h, B1), [176 + 4 * 80, 80, 160])

	const e = await open([plan(), bar()])
	assert.equal(e.s.setPlanField(B1, 'end', '2030-01-09'), true, 'fourteen days up to Jan 9 start before the plan')
	await e.clock.advance(200)
	assert.equal(dates(e, B1), '2029-12-27…2030-01-09')
	assert.equal(live(e, F).data.tl.start, '2029-12-24', 'two weeks earlier')
	assert.equal(e.infos.at(-1).o.hook, 'plan-earlier')
	assert.equal(e.s.undoStack.done.length, 1, 'one undo step')
	e.s.undo()
	await e.clock.advance(200)
	assert.equal(live(e, F).data.tl.start, '2030-01-07')
	assert.equal(dates(e, B1), '2030-01-14…2030-01-27')
})

test('job 595 AK4 week plan: a Friday end before the start fills its week; a bar of one day lies on that Friday', async () => {
	const h = await open([plan(), bar({ x: 176 + 4 * 80 })])
	assert.equal(h.s.setPlanField(B1, 'end', '2030-01-25'), true)
	await h.clock.advance(200)
	assert.equal(dates(h, B1), '2030-01-14…2030-01-27')
	assert.equal(shown(h, B1).end, '2030-01-25', 'the field shows the typed Friday')
	assert.equal(live(h, B1).w, 160)

	// one day: Monday 2030-02-04
	const o = await open([plan(), bar({ x: 176 + 4 * 80, w: 11.43 })])
	assert.equal(dates(o, B1), '2030-02-04…2030-02-04')
	assert.equal(o.s.setPlanField(B1, 'end', '2030-01-25'), true)
	await o.clock.advance(200)
	assert.equal(dates(o, B1), '2030-01-25…2030-01-25')
	assert.equal(shown(o, B1).end, '2030-01-25')
	// two days (Monday, Tuesday): a typed Saturday is its end, not a Sunday it would show instead
	const t2 = await open([plan(), bar({ x: 176 + 4 * 80, w: 22.86 })])
	assert.equal(dates(t2, B1), '2030-02-04…2030-02-05')
	assert.equal(t2.s.setPlanField(B1, 'end', '2030-01-26'), true)
	await t2.clock.advance(200)
	assert.equal(dates(t2, B1), '2030-01-25…2030-01-26')
	assert.equal(shown(t2, B1).end, '2030-01-26')
})

test('job 595 AK5 moved past the plan end: the plan grows, one undo step; a locked plan: nothing; beyond FRAME_MAX: the notice and nothing', async () => {
	const h = await open([plan(), bar()])
	assert.equal(h.s.setPlanField(B1, 'start', '2030-03-25'), true, 'the last week of the plan')
	await h.clock.advance(200)
	assert.equal(dates(h, B1), '2030-03-25…2030-04-07')
	assert.equal(live(h, F).w, 176 + 13 * 80, 'one week more')
	assert.equal(h.infos.at(-1).o.hook, 'plan-grown')
	assert.equal(h.s.undoStack.done.length, 1, 'one undo step')
	h.s.undo()
	await h.clock.advance(200)
	assert.equal(live(h, F).w, 176 + 12 * 80)
	assert.equal(dates(h, B1), '2030-01-14…2030-01-27')

	const l = await open([plan({ lock: { by: 'x', at: 1 } }), bar()])
	assert.equal(l.s.setPlanField(B1, 'start', '2030-03-25'), false, 'a locked plan keeps its bars (job 580)')
	assert.equal(l.infos.length, 0)
	assert.deepEqual(await opsAfter(l, 0), [])
	assert.equal(dates(l, B1), '2030-01-14…2030-01-27')

	const f = await open([plan(), bar()])
	const n = f.tr.calls.length
	assert.equal(f.s.setPlanField(B1, 'start', '2080-01-01'), false, 'the plan cannot grow that far')
	assert.deepEqual([f.infos.at(-1).m, f.infos.at(-1).o.hook], ['Outside the plan’s dates.', 'tl-outside'])
	assert.deepEqual(await opsAfter(f, n), [])
	assert.equal(dates(f, B1), '2030-01-14…2030-01-27')
})

test('job 595 AK6 the plan\'s table: setField as TimeView sends it moves the bar; day plan and month plan keep the days', async () => {
	const h = await open([plan(), bar()])
	const setField = (id, f, v) => h.s?.setPlanField?.(id, f, v) === true
	assert.equal(setField(B1, 'start', '04.02.2030'), true)
	await h.clock.advance(200)
	assert.equal(dates(h, B1), '2030-02-04…2030-02-17')

	const day = { ...plan().data, tl: { start: '2030-01-07', unit: 'day', v: 2 } }
	const d = await open([plan({ data: day }), bar()])
	assert.equal(dates(d, B1), '2030-01-08…2030-01-09')
	assert.equal(d.s.setPlanField(B1, 'start', '2030-01-12'), true)
	await d.clock.advance(200)
	assert.equal(dates(d, B1), '2030-01-12…2030-01-13')
	assert.equal(d.s.setPlanField(B1, 'end', '2030-01-08'), true)
	await d.clock.advance(200)
	assert.equal(dates(d, B1), '2030-01-07…2030-01-08')

	const month = { ...plan().data, tl: { start: '2030-01-01', unit: 'month', v: 2 } }
	const m = await open([plan({ data: month }), bar()])
	assert.equal(dates(m, B1), '2030-02-01…2030-03-31')
	assert.equal(m.s.setPlanField(B1, 'start', '2030-05-01'), true)
	await m.clock.advance(200)
	assert.equal(dates(m, B1), '2030-05-01…2030-06-28', '59 days as before')
	assert.equal(m.s.undoStack.done.length, 1)
})

test('job 595 risks: Saturday after a shown Friday is no move; weeks from Saturday never grow for the fill; a bar grouped in its row, with a dependency, moves alone', async () => {
	const h = await open([plan(), bar()])
	assert.equal(shown(h, B1).end, '2030-01-25', 'the bar shows the Friday, its last day is the Sunday')
	assert.equal(h.s.setPlanField(B1, 'start', '2030-01-26'), true, 'the Saturday of its last week')
	await h.clock.advance(200)
	assert.equal(dates(h, B1), '2030-01-26…2030-01-27', 'as before job 595: two days')
	assert.equal(h.s.setPlanField(B1, 'start', '2030-01-28'), true, 'the Monday after: moved')
	await h.clock.advance(200)
	assert.equal(dates(h, B1), '2030-01-28…2030-01-29')

	// 12 weeks from Saturday 2030-01-05: the last day of the axis is Friday 2030-03-29
	const sat = { ...plan().data, tl: { start: '2030-01-05', unit: 'week', v: 2 } }
	const s = await open([plan({ data: sat }), bar({ x: 176 + 10 * 80 })])
	assert.equal(dates(s, B1), '2030-03-16…2030-03-29')
	assert.equal(s.s.setPlanField(B1, 'end', '2030-03-08'), true, 'a Friday before the start')
	await s.clock.advance(200)
	assert.equal(dates(s, B1), '2030-02-25…2030-03-10', 'filled to its Sunday, which lies on the axis')
	assert.equal(live(s, F).w, 176 + 12 * 80)

	const B2 = ID('B2')
	const C1 = ID('C1')
	const g = await open([
		plan(), bar({ group: 'g0000001' }),
		bar({ id: B2, x: 176 + 8 * 80, z: 'b2', group: 'g0000001', data: { kind: 'tlBar', text: 'Test' } }),
		{ id: C1, t: 'connector', x: 0, y: 0, w: 0, h: 0, r: 0, z: 'c1', parent: null, data: { from: { id: B1, side: 'right' }, to: { id: B2, side: 'left' }, dep: true }, style: {}, group: null, lock: null },
	])
	const before = dates(g, B2)
	const n = g.tr.calls.length
	assert.equal(g.s.setPlanField(B1, 'start', '2030-02-04'), true)
	const ops = await opsAfter(g, n)
	assert.deepEqual(ops.map((o) => o.id), [B1], 'only the typed bar')
	assert.equal(dates(g, B1), '2030-02-04…2030-02-17')
	assert.equal(dates(g, B2), before)
	assert.equal(g.s.undoStack.done.length, 1)
})

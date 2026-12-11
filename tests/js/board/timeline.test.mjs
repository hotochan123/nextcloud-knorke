/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 291 (timeline), AK3 (session):
 * - create by a click and by a drag (box, row names, the axis from this
 *   week's Monday, week; one undo step; the title editor)
 * - "Add bar" and "Add milestone" on the row and unit under W of the menu:
 *   the shape, its place and parent, selected, its editor; one undo step
 * - the axis' start date and unit: one patch and undo step each; an invalid
 *   date, the same value, a locked timeline, view, vote, frozen: nothing
 * - the menu env (timeline, rows), column and group entries refused
 * - a row op (lanes.js) moves the bars of its row along
 * - "Export as CSV": the file name and the lines
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BoardSession } from '../../../src/board/BoardSession.js'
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
		ui: { onContextMenu: (m) => menus.push(m), onSelection: (x) => sels.push(x) },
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
	return { s, clock, tr, srv, infos, menus, files, sels, scene: s.scene, model: s.model }
}

const cb = (h) => h.scene.callbacks
const live = (h, id = F) => h.srv.live.get(id)
async function opsAfter(h, n) {
	await h.clock.advance(200)
	return h.tr.calls.slice(n).flatMap((b) => b.ops ?? [])
}

test('AK3 (job 524 AK3: the Z1 grid): create by a click: three rows "Row 1"–"Row 3" of 80 below the axis, 12 weeks from this Monday; one undo step; (job 532) titled "Project plan", no title editor (its start card opens instead)', async () => {
	const h = await open({ items: [] })
	cb(h).onIntent({ type: 'create', t: 'frame', at: { x: 600, y: 400 }, rect: null, timeline: true })
	const ops = await opsAfter(h, 0)
	assert.equal(ops.length, 1)
	const put = ops[0]
	assert.deepEqual([put.p.w, put.p.h], [176 + 12 * 80, 64 + 240])
	assert.deepEqual([put.p.x, put.p.y], [600 - 568, 400 - 152], 'centred on the point')
	assert.deepEqual(orderedLanes(put.p.data.lanes).map((l) => [l.h, l.t]), [[80, 'Row 1'], [80, 'Row 2'], [80, 'Row 3']])
	assert.deepEqual(put.p.data.tl, { start: localMonday(), unit: 'week', v: 2 })
	assert.equal(put.p.style.fill, '#ffffff')
	assert.equal(h.s.undoStack.done.length, 1)
	assert.deepEqual(h.s.selection, [put.id])
	// job 532: the start card instead of the title editor, and the name as the title
	assert.equal(put.p.data.title, 'Project plan')
	assert.equal(h.scene.callsOf('openTextEditor').length, 0)
})

test('AK3: create by a drag: whole units (at least 4), at least LANE_MIN_H per row', async () => {
	const h = await open({ items: [] })
	cb(h).onIntent({ type: 'create', t: 'frame', at: { x: 0, y: 0 }, rect: { x: 0, y: 0, w: 500, h: 100 }, timeline: true })
	const put = (await opsAfter(h, 0)).find((o) => o.o === 'put')
	// (job 524) the Z1 grid: head 176, axis 64
	assert.deepEqual([put.p.w, put.p.h], [176 + 4 * 80, 64 + 180])
	assert.deepEqual(orderedLanes(put.p.data.lanes).map((l) => l.h), [60, 60, 60])
	cb(h).onIntent({ type: 'create', t: 'frame', at: { x: 0, y: 0 }, rect: { x: 2000, y: 0, w: 100, h: 900 }, timeline: true })
	const small = (await opsAfter(h, 0)).filter((o) => o.o === 'put').at(-1)
	assert.equal(small.p.w, 176 + 4 * 80)
	assert.equal(small.p.h, 900)
})

test('AK3: "Add bar" and "Add milestone" on the row and unit under W; selected, editor open; one undo step each', async () => {
	const h = await open()
	h.s.select([F])
	// W at x 48 + 2.5 units, y in row 2 (156–256)
	assert.equal(h.s.openMenu({ type: 'contextMenu', id: F, at: [48 + 200, 200], cell: L2 }), true)
	assert.deepEqual(h.menus.at(-1).timeline, { locked: false })
	assert.equal(h.menus.at(-1).lanes.index, 1)
	h.s.menuAction('tl-bar')
	const put = (await opsAfter(h, 0)).find((o) => o.o === 'put')
	assert.equal(put.t, 'shape')
	assert.equal(put.p.data.kind, 'tlBar')
	assert.equal(put.p.parent, F)
	// (job 524) a new bar 48 high, a milestone 22
	assert.deepEqual([put.p.x, put.p.y, put.p.w, put.p.h], [48 + 160, 156 + 26, 160, 48])
	assert.equal(put.p.style.align, 'left')
	assert.deepEqual(h.s.selection, [put.id])
	assert.deepEqual(h.scene.callsOf('openTextEditor').at(-1), ['openTextEditor', put.id, {}])
	assert.equal(h.s.undoStack.done.length, 1)
	h.s.select([F])
	h.s.openMenu({ type: 'contextMenu', id: F, at: [48 + 10, 100], cell: L1 })
	h.s.menuAction('tl-milestone')
	const ms = (await opsAfter(h, 0)).filter((o) => o.o === 'put').at(-1)
	assert.equal(ms.p.data.kind, 'tlMilestone')
	assert.deepEqual([ms.p.x, ms.p.y, ms.p.w, ms.p.h], [48 + 40 - 11, 56 + 50 - 11, 22, 22])
	assert.equal(h.s.undoStack.done.length, 2)
	h.s.undo()
	await opsAfter(h, 0)
	assert.equal(live(h, ms.id), undefined)
	// a W left of the axis takes the first unit, right of it the last
	h.s.select([F])
	h.s.openMenu({ type: 'contextMenu', id: F, at: [5000, 300], cell: L3 })
	h.s.menuAction('tl-bar')
	const far = (await opsAfter(h, 0)).filter((o) => o.o === 'put').at(-1)
	assert.equal(far.p.x, 48 + 11 * 80)
})

test('AK3: start date and unit: one patch and undo step each; invalid, same value, locked, view, vote, frozen: nothing', async () => {
	const h = await open()
	let n = h.tr.calls.length
	assert.equal(h.s.setTimeline(F, 'start', '2026-12-07'), true)
	assert.equal(h.s.setTimeline(F, 'unit', 'day'), true)
	const ops = await opsAfter(h, n)
	assert.deepEqual(Object.assign({}, ...ops.map((o) => o.p)), { 'data.tl.start': '2026-12-07', 'data.tl.unit': 'day' }, 'patches of data.tl only (the queue may join them)')
	assert.deepEqual(live(h).data.tl, { start: '2026-12-07', unit: 'day' })
	assert.equal(h.s.undoStack.done.length, 2)
	h.s.undo()
	await opsAfter(h, 0)
	assert.equal(live(h).data.tl.unit, 'week')
	n = h.tr.calls.length
	for (const [f, v] of [['start', ''], ['start', '2026-02-30'], ['unit', 'year'], ['title', 'x'], ['start', '2026-12-07']]) {
		assert.equal(h.s.setTimeline(F, f, v), false, f + ' ' + v)
	}
	assert.deepEqual(await opsAfter(h, n), [])
	const locked = await open({ items: [timeline({ lock: { by: 'pidbob', name: 'Bob' } })] })
	n = locked.tr.calls.length
	assert.equal(locked.s.setTimeline(F, 'unit', 'day'), false)
	assert.equal(locked.s.timelineAdd(F, 'tlBar', { x: 100, y: 100 }, L1), null)
	assert.deepEqual(await opsAfter(locked, n), [])
	for (const role of ['view', 'vote']) {
		const v = await open({ me: { ...ALICE, role, mod: false } })
		n = v.tr.calls.length
		assert.equal(v.s.setTimeline(F, 'unit', 'day'), false, role)
		assert.equal(v.s.timelineAdd(F, 'tlBar', { x: 100, y: 100 }, L1), null, role)
		assert.deepEqual(await opsAfter(v, n), [], role)
	}
	const frozen = await open()
	frozen.s.onStatus('gone')
	n = frozen.tr.calls.length
	assert.equal(frozen.s.setTimeline(F, 'unit', 'day'), false)
	assert.equal(frozen.s.timelineAdd(F, 'tlBar', { x: 100, y: 100 }, L1), null)
	assert.deepEqual(await opsAfter(frozen, n), [])
})

test('AK3: a locked timeline\'s menu has only tl-csv; columns and groups are refused; a row moved takes its bars along', async () => {
	const locked = await open({ items: [timeline({ lock: { by: 'pidbob', name: 'Bob' } })] })
	locked.s.select([F])
	locked.s.openMenu({ type: 'contextMenu', id: F, at: [100, 100], cell: L1 })
	assert.deepEqual(locked.menus.at(-1).timeline, { locked: true })
	const h = await open({ items: [timeline(), bar(1, 48, 86, 'Design'), bar(2, 128, 186, 'Build')] })
	let n = h.tr.calls.length
	assert.equal(h.s.laneMenuAction('column-add', F, L1), false)
	assert.equal(h.s.laneMenuAction('lane-group', F, L1), false)
	assert.deepEqual(await opsAfter(h, n), [])
	n = h.tr.calls.length
	assert.equal(h.s.laneMenuAction('lane-down', F, L1), true)
	await opsAfter(h, n)
	assert.deepEqual([live(h, ID('B1')).y, live(h, ID('B2')).y], [186, 86])
	assert.deepEqual(live(h).data.tl, { start: '2026-11-02', unit: 'week' }, 'the axis stays')
})

test('AK3: "Export as CSV": (job 532) "<title> - Project plan.csv" with one line per bar; never an op', async () => {
	const h = await open({ items: [timeline(), bar(1, 48, 86, 'Design'), bar(2, 128, 186, 'Build')] })
	const n = h.tr.calls.length
	h.s.select([F])
	h.s.openMenu({ type: 'contextMenu', id: F, at: [100, 100], cell: L1 })
	h.s.menuAction('tl-csv')
	assert.equal(h.files.length, 1)
	assert.equal(h.files[0][0], 'Q1_ _Plan_ - Project plan.csv')
	assert.equal(h.files[0][1], '﻿Row,Text,Start date,End date,Progress\r\nDesign,Design,2026-11-02,2026-11-13,\r\nBuild,Build,2026-11-09,2026-11-20,\r\n')
	assert.deepEqual(await opsAfter(h, n), [])
})

test('round 3: the bar\'s timeline section follows the axis: after setTimeline, after undo, after another person\'s change', async () => {
	const h = await open()
	h.s.select([F])
	assert.deepEqual(h.sels.at(-1).timeline, { id: F, start: '2026-11-02', unit: 'week', locked: false, old: true, msMode: false }, 'job 561: old, a plan of the old grid')
	h.s.setTimeline(F, 'unit', 'day')
	assert.equal(h.sels.at(-1).timeline.unit, 'day', 'at once')
	await opsAfter(h, 0)
	h.s.undo()
	await opsAfter(h, 0)
	assert.equal(h.sels.at(-1).timeline.unit, 'week', 'after undo')
	h.srv.apply([{ o: 'patch', id: F, p: { 'data.tl.start': '2027-01-04' } }])
	h.s.sync.poke()
	await h.clock.advance(5000)
	assert.equal(h.sels.at(-1).timeline.start, '2027-01-04', 'another person\'s change')
})

test('job 320 AK2: week → day moves and stretches the bars in the same commit and undo step as the axis', async () => {
	const ms = { id: ID('M1'), t: 'shape', x: 48 + 3 * 80 + 24, y: 190, w: 32, h: 32, r: 0, z: 'i9', parent: F, data: { kind: 'tlMilestone', text: 'Go' }, style: {}, group: null, lock: null }
	const h = await open({ items: [timeline(), bar(1, 48 + 80, 86, 'Build'), ms] })
	const n = h.tr.calls.length
	assert.equal(h.s.setTimeline(F, 'unit', 'day'), true)
	const ops = await opsAfter(h, n)
	assert.deepEqual(ops.map((o) => [o.id, o.p]), [
		[F, { 'data.tl.unit': 'day' }],
		[ID('B1'), { x: 48 + 560, y: 86, parent: F, w: 1120 }],
		[ID('M1'), { x: 48 + 24.5 * 80 - 16, y: 190, parent: F }],
	])
	assert.equal(h.s.undoStack.done.length, 1, 'one undo step')
	assert.deepEqual([live(h, ID('B1')).x, live(h, ID('B1')).w], [48 + 560, 1120])
	h.s.undo()
	await opsAfter(h, 0)
	assert.deepEqual(live(h).data.tl, { start: '2026-11-02', unit: 'week' })
	assert.deepEqual([live(h, ID('B1')).x, live(h, ID('B1')).w, live(h, ID('M1')).x], [48 + 80, 160, 48 + 3 * 80 + 24])
	// a later start by a week shifts the bar left by one unit
	assert.equal(h.s.setTimeline(F, 'start', '2026-11-09'), true)
	await opsAfter(h, 0)
	assert.deepEqual([live(h, ID('B1')).x, live(h, ID('B1')).w], [48, 160])
})

test('job 320 AK2: week → month → week and day → month → day give the same boxes; a 10-day bar gets a fraction of a month', async () => {
	const h = await open({ items: [timeline(), bar(1, 48 + 80, 86, 'Build')] })
	h.s.setTimeline(F, 'unit', 'month')
	await opsAfter(h, 0)
	h.s.setTimeline(F, 'unit', 'week')
	await opsAfter(h, 0)
	assert.deepEqual([live(h, ID('B1')).x, live(h, ID('B1')).w], [48 + 80, 160])
	const d = await open({ items: [timeline({ data: { ...timeline().data, tl: { start: '2026-11-02', unit: 'day' } } }), bar(1, 48 + 3 * 80, 86, 'Ten', { w: 800 })] })
	d.s.setTimeline(F, 'unit', 'month')
	await opsAfter(d, 0)
	assert.equal(live(d, ID('B1')).w, 26.67, 'ten of the 30 days of November')
	d.s.setTimeline(F, 'unit', 'day')
	await opsAfter(d, 0)
	assert.deepEqual([live(d, ID('B1')).x, live(d, ID('B1')).w], [48 + 240, 800])
})

test('job 320 AK3: a locked bar in the way: a notice and nothing; a nested bar and a note stay', async () => {
	const h = await open({ items: [timeline(), bar(1, 48 + 80, 86, 'Build', { lock: { by: 'pidbob', name: 'Bob' } })] })
	const n = h.tr.calls.length
	assert.equal(h.s.setTimeline(F, 'unit', 'day'), false)
	assert.deepEqual(await opsAfter(h, n), [])
	assert.deepEqual(h.infos.at(-1), ['Locked items are in the way. Unlock them first.', 'lane-locked'])
	assert.equal(h.s.undoStack.done.length, 0)
	const SUB = ID('S1')
	const sub = { id: SUB, t: 'frame', x: 600, y: 60, w: 300, h: 200, r: 0, z: 'i7', parent: F, data: { title: 'sub' }, style: {}, group: null, lock: null }
	const note = { id: ID('N1'), t: 'sticky', x: 300, y: 70, w: 100, h: 100, r: 0, z: 'i8', parent: F, data: { text: 'a note' }, style: {}, group: null, lock: null }
	const nested = bar(2, 20, 20, 'inner', { parent: SUB })
	const k = await open({ items: [timeline(), sub, note, nested] })
	const kn = k.tr.calls.length
	assert.equal(k.s.setTimeline(F, 'unit', 'day'), true)
	assert.deepEqual((await opsAfter(k, kn)).map((o) => o.id), [F], 'only the axis')
})

test('job 324 AK3/AK4: bars out of range never block the axis: clamped in one commit, a notice how many, one undo restores all', async () => {
	const day = timeline({ data: { ...timeline().data, tl: { start: '2026-11-02', unit: 'day' } } })
	const one = await open({ items: [day, bar(1, 48 + 80, 86, 'One day', { w: 80 })] })
	assert.equal(one.s.setTimeline(F, 'unit', 'month'), true)
	const ops = await opsAfter(one, 0)
	assert.deepEqual(ops.map((o) => o.id), [F, ID('B1')], 'axis and bar in one commit')
	assert.equal(live(one, ID('B1')).w, 10)
	assert.deepEqual(one.infos.at(-1), ['1 bar was adjusted.', 'tl-adjusted'])
	const h = await open({ items: [timeline(), bar(1, 48, 86, 'Long', { w: 43 * 80 }), bar(2, 48 + 80, 186, 'Longer', { w: 44 * 80 }), bar(3, 48 + 160, 86, 'Fine')] })
	const before = [1, 2, 3].map((k) => [live(h, ID('B' + k)).x, live(h, ID('B' + k)).w])
	assert.equal(h.s.setTimeline(F, 'unit', 'day'), true, '301 days on a day axis')
	await opsAfter(h, 0)
	assert.deepEqual(h.infos.at(-1), ['2 bars were adjusted.', 'tl-adjusted'])
	assert.deepEqual([live(h, ID('B1')).x, live(h, ID('B1')).w], [48, 20000], 'its start stays')
	assert.equal(live(h, ID('B2')).w, 20000)
	assert.equal(live(h, ID('B3')).w, 1120, 'two weeks, unclamped')
	assert.equal(h.s.undoStack.done.length, 1, 'one undo step')
	h.s.undo()
	await opsAfter(h, 0)
	assert.deepEqual(live(h).data.tl, { start: '2026-11-02', unit: 'week' })
	assert.deepEqual([1, 2, 3].map((k) => [live(h, ID('B' + k)).x, live(h, ID('B' + k)).w]), before, 'exactly as before')
	const ok = await open({ items: [timeline(), bar(1, 48 + 80, 86, 'Build')] })
	assert.equal(ok.s.setTimeline(F, 'unit', 'day'), true)
	await opsAfter(ok, 0)
	assert.deepEqual(ok.infos, [], 'nothing clamped: no notice')
	assert.ok(![one, h, ok].some((x) => x.infos.some((i) => Array.isArray(i) && i[1] === 'tl-range')), 'tl-range never')
})

test('job 524 AK7: "Across all rows" of a milestone: a patch of data.allRows on and off, one undo step each; not when locked or outside a plan', async () => {
	const ms = (n, o = {}) => ({ id: ID('M' + n), t: 'shape', x: 300, y: 120, w: 22, h: 22, r: 0, z: 'm' + n, parent: F, data: { kind: 'tlMilestone', text: 'Go' }, style: {}, group: null, lock: null, ...o })
	const h = await open({ items: [timeline(), ms(1), ms(2, { lock: { by: 'x', at: 1 } }), ms(3, { parent: null, x: 2000 })] })
	h.s.select([ID('M1')])
	assert.deepEqual(h.sels.at(-1).tlMs, { id: ID('M1'), allRows: false, locked: false, date: '2026-11-25' })
	assert.equal(h.s.milestoneAllRows(ID('M1')), true)
	assert.deepEqual((await opsAfter(h, 0)).at(-1), { o: 'patch', id: ID('M1'), p: { 'data.allRows': 'on' } })
	assert.equal(live(h, ID('M1')).data.allRows, 'on')
	assert.equal(h.sels.at(-1).tlMs.allRows, true)
	assert.equal(h.s.milestoneAllRows(ID('M1')), true)
	await opsAfter(h, 0)
	assert.equal(live(h, ID('M1')).data.allRows, 'off')
	assert.equal(h.s.undoStack.done.length, 2)
	h.s.undo()
	await opsAfter(h, 0)
	assert.equal(live(h, ID('M1')).data.allRows, 'on')
	h.s.undo()
	await opsAfter(h, 0)
	assert.equal(live(h, ID('M1')).data.allRows ?? null, null, 'as it was')
	assert.equal(h.s.milestoneAllRows(ID('M2')), false, 'locked')
	assert.equal(h.s.milestoneAllRows(ID('M3')), false, 'outside a plan')
	assert.equal(h.s.milestoneAllRows(F), false, 'not a milestone')
})

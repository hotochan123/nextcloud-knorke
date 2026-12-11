/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 561 (move an old project plan to the new grid):
 * - AK1–AK5 model/timelineFrame.js regridOps: the Z1 geometry, the dates of bars and milestones kept, a bar centred
 *   in its row stays centred, the head column 0 and a narrow axis, children above and below the rows, a locked
 *   child, a Z1 plan, the inverse
 * - AK6 BoardSession.regridTimeline: one undo step with the lanes of job 541, undo, a locked child, Z1, view, frozen
 * - AK7 selection.timeline.old, the button tl-regrid in ContextBar.vue, the board view's wiring
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { BoardSession } from '../../../src/board/BoardSession.js'
import { laneBands, laneHeadW } from '../../../src/model/lanes.js'
import { barDates, milestoneDate } from '../../../src/model/timeline.js'
import { regridOps } from '../../../src/model/timelineFrame.js'
import { FakeClock } from '../sync/fakeClock.mjs'
import { FakeScene, ID, RoutedModel, memoryStorage } from './fakes.mjs'

const T0 = 1760100000000
const ALICE = { pid: 'pidalice00000001', name: 'Alice Adler', role: 'owner', guest: false, mod: true, source: 'own' }
const F = ID('F1')
const B1 = ID('B1')
const B2 = ID('B2')
const M1 = ID('M1')
const N1 = ID('N1')
const L = ['l00000001', 'l00000002', 'l00000003']
const NAMES = ['Test', 'Launch', 'After']
const TL = { start: '2030-01-07', unit: 'week' }

/** A plan of the old grid at (0, 0): head 48, axis 56, rows of 100, 12 weeks. */
const plan = (extra = {}, h = [100, 100, 100], names = NAMES) => ({
	id: F, t: 'frame', x: 0, y: 0, w: 48 + 12 * 80, h: 56 + h.reduce((s, x) => s + x, 0), r: 0, z: 'a0', parent: null,
	data: { title: 'Plan', lanes: Object.fromEntries(h.map((x, i) => [L[i], { o: 'i' + i, h: x, ...(names[i] ? { t: names[i] } : {}) }])), tl: { ...TL } },
	style: { fill: '#ffffff' }, group: null, lock: null, ...extra,
})
/** A bar of row r centred in it, from unit u, w units wide (head hw). */
const bar = (id, r, u, w, extra = {}, hw = 48) => ({
	id, t: 'shape', x: hw + u * 80, y: 56 + r * 100 + 26, w: w * 80, h: 48, r: 0, z: 'b' + id.at(-1), parent: F,
	data: { kind: 'tlBar', text: 'Bar ' + id.at(-1) }, style: {}, group: null, lock: null, ...extra,
})
const ms = (r, extra = {}) => ({ id: M1, t: 'shape', x: 48 + 5 * 80 + 29, y: 56 + r * 100 + 39, w: 22, h: 22, r: 0, z: 'm1', parent: F, data: { kind: 'tlMilestone', text: 'Go' }, style: {}, group: null, lock: null, ...extra })
const note = (y, extra = {}) => ({ id: N1, t: 'sticky', x: 48 + 9 * 80, y, w: 60, h: 60, r: 0, z: 'n1', parent: F, data: { text: '' }, style: {}, group: null, lock: null, ...extra })

function applyOps(map, ops) {
	for (const op of ops) {
		const it = map.get(op.id)
		for (const [k, v] of Object.entries(op.p)) {
			const path = k.split('.')
			let o = it
			while (path.length > 1) o = o[path.shift()] ??= {}
			if (v === null) delete o[path[0]]
			else o[path[0]] = structuredClone(v)
		}
	}
}
function model(items) {
	const map = new Map(items.map((it) => [it.id, structuredClone(it)]))
	return {
		map,
		has: (id) => map.has(id),
		get: (id) => map.get(id),
		childrenOf: (id) => [...map.values()].filter((it) => it.parent === id).map((it) => it.id),
	}
}
const x0 = (m) => laneHeadW(m.get(F))
const dates = (m, id) => {
	const c = m.get(id)
	const tl = m.get(F).data.tl
	return c.data.kind === 'tlMilestone' ? milestoneDate(tl, c, x0(m)).date : barDates(tl, c, x0(m))
}

test('AK1 an old plan: 176 + the same axis wide, 64 + 3 · 80 high, v 2, rows 80; dates kept, a centred bar stays centred', () => {
	const m = model([plan(), bar(B1, 1, 2, 3), bar(B2, 0, 3, 2), ms(2)])
	const before = [B1, B2, M1].map((id) => dates(m, id))
	const r = regridOps(m, F)
	assert.equal(r.ops[0].id, F, 'the plan first')
	applyOps(m.map, r.ops)
	const f = m.get(F)
	assert.equal(f.w, 176 + 960)
	assert.equal(f.h, 64 + 240)
	assert.equal(f.data.tl.v, 2)
	assert.equal(laneHeadW(f), 176)
	assert.deepEqual(laneBands(f).map((b) => [b.y, b.h]), [[64, 80], [144, 80], [224, 80]])
	assert.deepEqual([B1, B2, M1].map((id) => dates(m, id)), before, 'the dates stay')
	assert.equal(m.get(B1).y, 144 + 16, 'centred in Launch')
	assert.equal(m.get(B2).y, 64 + 16, 'centred in Test')
	assert.equal(m.get(M1).y, 224 + 29, 'centred in After')
})

test('AK2 a single row without a name (head column 0): the children move by 176, the dates stay', () => {
	const m = model([plan({ h: 156 }, [100], ['']), bar(B1, 0, 2, 3, {}, 0)])
	assert.equal(laneHeadW(m.get(F)), 0)
	const before = dates(m, B1)
	applyOps(m.map, regridOps(m, F).ops)
	assert.equal(m.get(B1).x, 176 + 160)
	assert.equal(m.get(F).w, 176 + 1008)
	assert.deepEqual(dates(m, B1), before)
})

test('AK3 an axis narrower than 176: the plan 352 wide, the head column whole, the dates stay', () => {
	const m = model([plan({ w: 48 + 120 }), bar(B1, 0, 0, 1)])
	const before = dates(m, B1)
	applyOps(m.map, regridOps(m, F).ops)
	assert.equal(m.get(F).w, 352)
	assert.equal(laneHeadW(m.get(F)), 176)
	assert.deepEqual(dates(m, B1), before)
})

test('AK4 a note above the rows moves with the axis, one below with the bottom; locked child, Z1 plan, no plan', () => {
	const m = model([plan(), note(-80)])
	applyOps(m.map, regridOps(m, F).ops)
	assert.equal(m.get(N1).y, -80 + 8, 'with the axis (56 → 64)')
	const m2 = model([plan(), note(400)])
	applyOps(m2.map, regridOps(m2, F).ops)
	assert.equal(m2.get(N1).y, 400 + (304 - 356), 'with the bottom')
	const g = model([plan(), bar(B1, 0, 0, 2, { group: 'g1' }), bar(B2, 1, 0, 2, { group: 'g1' })])
	applyOps(g.map, regridOps(g, F).ops)
	assert.equal(g.get(B2).y - g.get(B1).y, 100, 'a group moves together')
	assert.deepEqual(regridOps(model([plan(), bar(B1, 0, 0, 2, { lock: { by: 'x', at: 1 } })]), F), { error: 'locked' })
	assert.equal(regridOps(model([plan({ data: { ...plan().data, tl: { ...TL, v: 2 } } })]), F), null)
	assert.equal(regridOps(model([{ ...plan(), data: { title: 'x' } }]), F), null)
	assert.equal(regridOps(model([plan()]), 'nope'), null)
})

test('AK5 the inverse gives the old plan back exactly, data.tl without v', () => {
	const items = [plan({}, [120, 100, 90]), bar(B1, 1, 2, 3), ms(2), note(-80)]
	const m = model(items)
	const r = regridOps(m, F)
	applyOps(m.map, r.ops)
	applyOps(m.map, r.inverse)
	for (const it of items) assert.deepEqual(m.get(it.id), it, it.id)
	assert.ok(!('v' in m.get(F).data.tl))
})

function server(items) {
	const srv = { live: new Map(items.map((it) => [it.id, structuredClone(it)])), rev: 5, changed: [] }
	srv.apply = (ops) => ops.map((op) => {
		if (!srv.live.has(op.id)) return 'gone'
		applyOps(srv.live, [op])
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

async function open(items, meta = {}) {
	const clock = new FakeClock(10000)
	const infos = []
	const srv = server(items)
	const tr = {
		kind: 'user',
		calls: [],
		async snapshot() {
			return { proto: 2, epoch: 'k3x9a0b2', now: T0, rev: srv.rev, minRev: 0, board: { id: 7, title: 'Q1', role: 'owner', metaRev: 3, meta }, me: ALICE, items: [...srv.live.values()].map((it) => structuredClone(it)) }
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
		ui: {},
		deps: {
			SceneModel: RoutedModel, SceneManager: FakeScene, transport: tr, storage: memoryStorage(), now: clock.now, sleep: clock.sleep, rand: () => 0.5,
			win: null, toast: () => {}, info: (m, o) => infos.push({ m, o }), wall: () => T0 - 10000 + clock.now(), download: () => true,
		},
	})
	await s.open()
	await clock.advance(0)
	return { s, clock, tr, srv, infos }
}
const live = (h, id) => h.srv.live.get(id)

test('AK6 regridTimeline: one undo step, two overlapping bars of a row in two lanes (row 136); undo takes all back', async () => {
	// B1 and B2 both in Launch, units 2–4 and 3–4: they overlap
	const items = [plan(), bar(B1, 1, 2, 3), bar(B2, 1, 3, 2, { y: 56 + 100 + 30 }), ms(2)]
	const h = await open(items)
	h.s.select([F])
	assert.equal(h.s.selectionInfo().timeline.old, true, 'AK7 selection: old')
	assert.equal(h.s.regridTimeline(F), true)
	await h.clock.advance(200)
	assert.equal(h.s.undoStack.done.length, 1, 'one undo step')
	assert.equal(live(h, F).data.tl.v, 2)
	assert.deepEqual(laneBands(live(h, F)).map((b) => b.h), [80, 136, 80])
	assert.equal(live(h, F).h, 64 + 80 + 136 + 80)
	assert.deepEqual([live(h, B1).y, live(h, B2).y].sort((a, b) => a - b), [144 + 16, 144 + 72])
	assert.equal(h.s.selectionInfo().timeline.old, false, 'the button goes')
	h.s.undo()
	await h.clock.advance(200)
	for (const it of items) assert.deepEqual(live(h, it.id), it, it.id)
	assert.equal(h.s.regridTimeline(F), true, 'again after the undo')
})

test('AK6 a locked child: a notice, nothing sent; a Z1 plan, view mode and a frozen board: false', async () => {
	const h = await open([plan(), bar(B1, 0, 0, 2, { lock: { by: ALICE.pid, at: T0 } })])
	const n = h.tr.calls.filter((c) => c.ops).length
	assert.equal(h.s.regridTimeline(F), false)
	assert.equal(h.infos.at(-1).o.hook, 'lane-locked')
	await h.clock.advance(200)
	assert.equal(h.tr.calls.filter((c) => c.ops).length, n)
	const z = await open([plan({ data: { ...plan().data, tl: { ...TL, v: 2 } } })])
	assert.equal(z.s.regridTimeline(F), false)
	const v = await open([plan()])
	v.s.clientMode = 'view'
	assert.equal(v.s.regridTimeline(F), false)
	const fr = await open([plan()])
	fr.s.frozen = true
	assert.equal(fr.s.regridTimeline(F), false)
	assert.equal(live(fr, F).data.tl.v, undefined)
})

test('AK7 the button tl-regrid only on an old plan, wired to regridTimeline', () => {
	const bar = readFileSync(new URL('../../../src/components/ContextBar.vue', import.meta.url), 'utf8')
	const at = bar.indexOf('data-knorke-action="tl-regrid"')
	assert.ok(at > 0)
	const tag = bar.slice(bar.lastIndexOf('<NcButton', at), bar.indexOf('</NcButton>', at))
	assert.match(tag, /v-if="selection\.timeline\?\.old === true"/)
	assert.match(tag, /\$emit\('timeline', 'grid', null, e\)/)
	const view = readFileSync(new URL('../../../src/views/BoardView.vue', import.meta.url), 'utf8')
	assert.match(view, /f === 'grid'\) \{\s*\/\/[^\n]*\n\s*act\(e, \(x\) => x\.regridTimeline\(id\)\)/)
	const de = JSON.parse(readFileSync(new URL('../../../l10n/de.json', import.meta.url), 'utf8')).translations
	assert.equal(de['Switch to the new grid'], 'Auf das neue Raster umstellen')
})

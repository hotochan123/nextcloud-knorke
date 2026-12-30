/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 643 (an end of a chronology set by hand stays), the session:
 * - AK1: "To", then an event added by click, key E, typed date, drag or a deleted event: the end stays
 * - AK2: "later ›" and a release on "Extend line" set the end the same way (year and month lines)
 * - AK3: an event after that end grows the line to it; deleted again, the end set by hand holds again
 * - AK4: "Fit to content" and "shorten" at the right end remove data.chEnd, the line follows its content again;
 *   "shorten" at the left end keeps it
 * - AK5: undo and redo take data.chEnd with the line, one step each
 * - AK6: a reloaded board (a fresh session on the stored items) keeps the end set by hand
 * - AK7: a start set by hand ("From", "‹ earlier") stays; a date before it still makes the line start earlier
 * - round 1 (review-fresh 1): "To" typed with the end the line has now sets it by hand too
 * - AK9 / risks: a logarithmic line gets no data.chEnd; a "lens" month line and a changed unit keep whole units
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BoardSession } from '../../../src/board/BoardSession.js'
import { CARD_W, checkChronoFrame, eventSize, layoutOps } from '../../../src/model/chronoFrame.js'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { PLACEMENT, applyPatch, itemFromPut } from '../../../src/model/paths.js'
import { FakeClock } from '../sync/fakeClock.mjs'
import { FakeScene, ID, RoutedModel, memoryStorage } from './fakes.mjs'

const T0 = 1760100000000
const ALICE = { pid: 'pidalice00000001', name: 'Alice Adler', role: 'owner', guest: false, mod: true, source: 'own' }
const F = ID('F1')

/** A stored chronology at (0, 0): 12 years of 80 from 2016, 360 high (the line at 180). */
function chrono(extra = {}, ch = { start: '2016', unit: 'year', scale: 'even' }) {
	return {
		id: F, t: 'frame', x: 0, y: 0, w: 960, h: 360, r: 0, z: 'a0', parent: null,
		data: { title: 'History', ch }, style: { fill: '#ffffff' }, group: null, lock: null, ...extra,
	}
}

function event(n, at, extra = {}, data = {}) {
	return { id: ID('E' + n), t: 'shape', x: 0, y: 60, w: 160, h: 120, r: 0, z: 'i' + n, parent: F, data: { kind: 'chEvent', at, side: 'above', text: 'E' + n, ...data }, style: {}, group: null, lock: null, ...extra }
}

function period(n, from, to, extra = {}) {
	return { id: ID('P' + n), t: 'shape', x: 0, y: 170, w: 160, h: 20, r: 0, z: 'j' + n, parent: F, data: { kind: 'chPeriod', from, to, text: '' }, style: {}, group: null, lock: null, ...extra }
}

/** LWW server: data.ch checked like Chrono::checkFrame. */
function lwwServer(items) {
	const srv = { live: new Map(items.map((it) => [it.id, structuredClone(it)])), rev: 5, changed: [] }
	const ok = (it) => it.t !== 'frame' || checkChronoFrame(it.data ?? {})
	const apply = (op) => {
		if (op.o === 'put') {
			if (srv.live.has(op.id)) return 'dup'
			const it = itemFromPut(op)
			if (!ok(it)) return 'bad'
			srv.live.set(op.id, it)
		} else if (op.o === 'patch') {
			const it = srv.live.get(op.id)
			if (!it) return 'gone'
			const placed = PLACEMENT.filter((k) => k in op.p).length
			if (placed !== 0 && placed !== PLACEMENT.length) return 'bad'
			const next = structuredClone(it)
			applyPatch(next, structuredClone(op.p))
			if (!ok(next)) return 'bad'
			srv.live.set(op.id, next)
		} else if (op.o === 'remove') {
			if (!srv.live.has(op.id)) return 'gone'
			srv.live.delete(op.id)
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

async function open({ items = [chrono()], me = ALICE } = {}) {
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
const puts = (ops) => ops.filter((o) => o.o === 'put')
const intent = (h, i) => cb(h).onIntent(i)
/** The world x of a child's date on the test line (12 years of 80 from 2016, no margin). */
const yx = (y) => (y - 2016) * 80
/** The middle of a box (an event's point). */
const mid = (it) => it.x + it.w / 2

/** The year of a chdate (a whole year or a day). */
const yearOf = (s) => Number.parseInt(s, 10)
const end = (h) => h.s.chronoEnd(h.model.get(F))
/** An event added by a click on the line (intent chCreate). */
const click = async (h, at) => {
	intent(h, { type: 'chCreate', id: F, kind: 'chEvent', at })
	return puts(await opsAfter(h, 0)).at(-1).id
}
const del = async (h, id) => {
	h.s.select([id])
	h.s.deleteSelection()
	await opsAfter(h, 0)
}
/** A board with two events 2018 and 2022 whose line was set by hand to end at 2032 ("To"). */
async function toldTo(year = '2032', items = [chrono(), event(1, '2018', { x: yx(2018) - 80 }), event(2, '2022', { x: yx(2022) - 80 })]) {
	const h = await open({ items })
	assert.equal(h.s.setChronoTo(F, year), true)
	await opsAfter(h, 0)
	assert.equal(end(h), year)
	assert.equal(live(h).data.chEnd, year, 'stored with the chronology')
	return h
}

test('AK1: "To 2032", then an event by click, key E, typed date, drag, or the last one deleted: the end stays 2032', async () => {
	const paths = [
		['click', async (h) => click(h, '2025')],
		['key E', async (h) => {
			h.s.select([ID('E2')])
			intent(h, { type: 'chAdd', id: F, kind: 'chEvent', hint: ID('E2') })
			await opsAfter(h, 0)
		}],
		['typed date', async (h) => {
			assert.equal(h.s.setChronoDate(ID('E2'), 'at', '2026'), true)
			await opsAfter(h, 0)
		}],
		['drag', async (h) => {
			const e = live(h, ID('E2'))
			cb(h).onIntent({ type: 'move', ids: [e.id], dx: 3 * 80, dy: 0, origin: new Map([[e.id, { x: e.x, y: e.y, parent: F }]]) })
			await opsAfter(h, 0)
			assert.equal(live(h, ID('E2')).data.at, '2025')
		}],
		['delete the last', async (h) => del(h, ID('E2'))],
	]
	for (const [name, run] of paths) {
		const h = await toldTo()
		const last = () => Math.max(...[...h.srv.live.values()].filter((i) => i.data?.kind === 'chEvent').map((i) => yearOf(i.data.at)))
		const before = last()
		await run(h)
		assert.notEqual(last(), before, name + ': the last date moved (before job 643 the line ended by its content then)')
		assert.equal(end(h), '2032', name)
		assert.equal(live(h).data.chEnd, '2032', name)
	}
})

test('AK2: "later ›" (three steps) and a release on "Extend line" set the end; events in the middle and at the end keep it', async () => {
	const h = await open({ items: [chrono(), event(1, '2018', { x: yx(2018) - 80 }), event(2, '2022', { x: yx(2022) - 80 })] })
	intent(h, { type: 'chFit', id: F, side: 'right' })
	await opsAfter(h, 0)
	assert.equal(end(h), '2023')
	intent(h, { type: 'chExtend', id: F, side: 'right', k: 3 })
	await opsAfter(h, 0)
	assert.equal(end(h), '2026')
	assert.equal(live(h).data.chEnd, '2026')
	await click(h, '2020')
	assert.equal(end(h), '2026', 'an event in the middle')
	await click(h, '2024')
	assert.equal(end(h), '2026', 'an event after the last one, before the end')
	// a month line: "later ›" steps of the line, then a release on the zone "Extend line"
	const m = await open({ items: [chrono({}, { start: '2025-01-01', unit: 'month', scale: 'even' }), event(1, '2025-03-10', { x: 2 * 80 }), event(2, '2025-05-10', { x: 4 * 80 })] })
	m.s.chronoFit(F, 'right')
	await opsAfter(m, 0)
	assert.equal(end(m), '2025-06-01')
	const c = live(m, ID('E2'))
	assert.equal(m.s.chronoZoneNow({ id: c.id, chrono: F, side: 'end', origin: { x: c.x, y: c.y, parent: F } }), true)
	await opsAfter(m, 0)
	const zoned = end(m)
	assert.ok(zoned > '2025-06-01', 'the line got longer: ' + zoned)
	assert.equal(live(m).data.chEnd, zoned)
	intent(m, { type: 'chExtend', id: F, side: 'right', k: 2 })
	await opsAfter(m, 0)
	const later = end(m)
	assert.ok(later > zoned)
	assert.equal(live(m).data.chEnd, later)
	await click(m, '2025-02-01')
	await click(m, live(m, ID('E2')).data.at.slice(0, 8) + '28')
	assert.equal(end(m), later)
})

test('AK3: an event after the end set by hand grows the line to it; deleted again, the end set by hand holds again', async () => {
	const h = await toldTo()
	const id = await click(h, '2040')
	assert.equal(end(h), '2041', 'the line reaches the new event')
	assert.equal(live(h).data.chEnd, '2032', 'the end set by hand stays stored')
	await del(h, id)
	assert.equal(end(h), '2032')
})

test('AK4: "Fit to content" and "shorten" at the right end remove data.chEnd, the line follows its content again; "shorten" left keeps it', async () => {
	for (const run of [(h) => h.s.chronoEdit(F, 'fit', null, null), (h) => intent(h, { type: 'chFit', id: F, side: 'right' })]) {
		const h = await toldTo()
		run(h)
		await opsAfter(h, 0)
		assert.equal(live(h).data.chEnd ?? null, null)
		assert.equal(end(h), '2023')
		await click(h, '2026')
		assert.equal(end(h), '2027', 'it follows its content as before job 643')
	}
	const l = await toldTo('2032', [chrono(), event(1, '2019', { x: yx(2019) - 80 }), event(2, '2022', { x: yx(2022) - 80 })])
	intent(l, { type: 'chFit', id: F, side: 'left' })
	await opsAfter(l, 0)
	assert.equal(live(l).data.ch.start, '2019')
	assert.equal(live(l).data.chEnd, '2032')
	await click(l, '2025')
	assert.equal(end(l), '2032')
})

test('AK5: undo and redo take data.chEnd with the line; undo of "Fit to content" brings it back', async () => {
	const h = await open({ items: [chrono(), event(1, '2018', { x: yx(2018) - 80 }), event(2, '2022', { x: yx(2022) - 80 })] })
	const end0 = end(h)
	h.s.setChronoTo(F, '2032')
	await opsAfter(h, 0)
	assert.equal(h.s.undoStack.done.length, 1, 'one undo step')
	h.s.undo()
	await opsAfter(h, 0)
	assert.equal(live(h).data.chEnd ?? null, null)
	assert.equal(end(h), end0)
	h.s.redo()
	await opsAfter(h, 0)
	assert.equal(live(h).data.chEnd, '2032')
	assert.equal(end(h), '2032')
	h.s.chronoEdit(F, 'fit', null, null)
	await opsAfter(h, 0)
	assert.equal(live(h).data.chEnd ?? null, null)
	h.s.undo()
	await opsAfter(h, 0)
	assert.equal(live(h).data.chEnd, '2032')
	assert.equal(end(h), '2032')
})

test('AK6: a reloaded board keeps the end set by hand when an event is added', async () => {
	const h = await toldTo()
	const stored = [...h.srv.live.values()].map((i) => structuredClone(i))
	const r = await open({ items: stored })
	assert.equal(end(r), '2032')
	await click(r, '2026')
	assert.equal(end(r), '2032')
	assert.equal(live(r).data.chEnd, '2032')
})

test('AK7: a start set by hand ("From", "‹ earlier") stays when events come and go; a date before it starts the line earlier', async () => {
	const h = await open({ items: [chrono(), event(1, '2018', { x: yx(2018) - 80 }), event(2, '2022', { x: yx(2022) - 80 })] })
	assert.equal(h.s.setChrono(F, 'start', '2010'), true)
	await opsAfter(h, 0)
	assert.equal(live(h).data.ch.start, '2010')
	const id = await click(h, '2020')
	await del(h, ID('E1'))
	await del(h, id)
	assert.equal(live(h).data.ch.start, '2010', '"From" stays')
	intent(h, { type: 'chExtend', id: F, side: 'left', k: 2 })
	await opsAfter(h, 0)
	const s = live(h).data.ch.start
	assert.ok(yearOf(s) < 2010, s)
	assert.equal(live(h).data.chEnd ?? null, null, '"‹ earlier" sets no end')
	await click(h, '2021')
	assert.equal(live(h).data.ch.start, s, '"‹ earlier" stays')
	await click(h, '2001')
	assert.ok(yearOf(live(h).data.ch.start) <= 2001, 'a date before the start: the line starts earlier')
})

test('AK9: a logarithmic line gets no data.chEnd from "later ›"', async () => {
	const h = await open({ items: [chrono({}, { start: '1900', unit: 'year', scale: 'log' }), event(1, '2000')] })
	intent(h, { type: 'chExtend', id: F, side: 'right', k: 1 })
	await opsAfter(h, 0)
	assert.equal(live(h).data.chEnd ?? null, null)
})

test('risks: a "lens" month line keeps the end set by hand exactly; a new unit keeps it as a date', async () => {
	const l = await open({ items: [chrono({}, { start: '2025-01-01', unit: 'month', scale: 'lens' }), event(1, '2025-03-10', { x: 2 * 80 }), event(2, '2025-03-12', { x: 2 * 80 + 10 })] })
	assert.equal(l.s.setChronoTo(F, '2025-12-01'), true)
	await opsAfter(l, 0)
	assert.equal(end(l), '2025-12-01')
	await click(l, '2025-03-11')
	await click(l, '2025-07-20')
	assert.equal(end(l), '2025-12-01', 'not a fraction of a unit shorter')
	const h = await toldTo()
	assert.equal(h.s.setChrono(F, 'unit', 'month'), true)
	await opsAfter(h, 0)
	await click(h, '2024-02-01')
	assert.ok(end(h) >= '2032-01-01', 'no shorter than the end set by hand: ' + end(h))
})

test('round 1: "To" with the end the line has now sets it by hand; one undo step; a second time nothing', async () => {
	const h = await open({ items: [chrono(), event(1, '2018', { x: yx(2018) - 80 })] })
	assert.equal(end(h), '2028')
	const w = live(h).w
	assert.equal(h.s.setChronoTo(F, '2028'), true)
	const ops = await opsAfter(h, 0)
	// (the seeded event is not laid yet: the layout places it in the same step)
	assert.deepEqual(ops.filter((o) => o.id === F).map((o) => Object.keys(o.p)), [['data.chEnd']], 'the frame: only the field')
	assert.equal(live(h).data.chEnd, '2028')
	assert.equal(live(h).w, w)
	assert.equal(h.s.undoStack.done.length, 1)
	assert.equal(h.s.setChronoTo(F, '2028'), false, 'a second time nothing')
	await click(h, '2020')
	assert.equal(end(h), '2028', 'the end typed stays when an event comes')
	h.s.undo()
	h.s.undo()
	await opsAfter(h, 0)
	assert.equal(live(h).data.chEnd ?? null, null)
	// grown past the end set by hand, "To" with that length keeps it
	const g = await toldTo()
	const id = await click(g, '2040')
	assert.equal(end(g), '2041')
	assert.equal(g.s.setChronoTo(F, '2041'), true)
	await opsAfter(g, 0)
	assert.equal(live(g).data.chEnd, '2041')
	await del(g, id)
	assert.equal(end(g), '2041')
	// a "lens" month line: the end typed inside its last unit is that unit's end
	const l = await open({ items: [chrono({}, { start: '2025-01-01', unit: 'month', scale: 'lens' }), event(1, '2025-03-10', { x: 2 * 80 }), event(2, '2025-03-12', { x: 2 * 80 + 10 })] })
	const e = end(l)
	assert.equal(l.s.setChronoTo(F, e), true)
	await opsAfter(l, 0)
	assert.equal(live(l).data.chEnd, e)
	await click(l, '2025-03-20')
	assert.equal(end(l), e)
})

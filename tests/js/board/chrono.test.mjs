/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 509 (chronology), AK3 (session):
 * - create by a click and by a drag (box, data.ch ten years back, one undo
 *   step)
 * - "Add event" (the date under W, cards alternate above and below) and "Add
 *   period" (stacked on overlap), "Move card to other side"
 * - even ↔ logarithmic, unit, start, ref: the dates stay, x follows, the line
 *   grows (at most 100000), one undo step that undo takes back whole
 * - typed dates of an event; invalid input, locked, view, vote, frozen: nothing
 * - a drag along the line: the date at the dropped x, one undo step
 * - "Export as CSV": the file name and the lines
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BoardSession } from '../../../src/board/BoardSession.js'
import { checkChronoFrame } from '../../../src/model/chronoFrame.js'
import { yearValue } from '../../../src/model/chrono.js'
import { PLACEMENT, applyPatch, itemFromPut } from '../../../src/model/paths.js'
import { FakeClock } from '../sync/fakeClock.mjs'
import { FakeScene, ID, RoutedModel, memoryStorage } from './fakes.mjs'

const T0 = 1760100000000
const ALICE = { pid: 'pidalice00000001', name: 'Alice Adler', role: 'owner', guest: false, mod: true, source: 'own' }
const F = ID('F1')
const YEAR = new Date().getFullYear()

/** A stored chronology at (0, 0): 12 years of 80 from 2016, 360 high (the line at 180). */
function chrono(extra = {}, ch = { start: '2016', unit: 'year', scale: 'even' }) {
	return {
		id: F, t: 'frame', x: 0, y: 0, w: 960, h: 360, r: 0, z: 'a0', parent: null,
		data: { title: 'History', ch }, style: { fill: '#ffffff' }, group: null, lock: null, ...extra,
	}
}

function event(n, at, side, text, extra = {}) {
	return { id: ID('E' + n), t: 'shape', x: 0, y: side === 'below' ? 180 : 60, w: 160, h: 120, r: 0, z: 'i' + n, parent: F, data: { kind: 'chEvent', at, side, text }, style: {}, group: null, lock: null, ...extra }
}

function period(n, from, to, text, extra = {}) {
	return { id: ID('P' + n), t: 'shape', x: 0, y: 170, w: 160, h: 20, r: 0, z: 'j' + n, parent: F, data: { kind: 'chPeriod', from, to, text }, style: {}, group: null, lock: null, ...extra }
}

/** LWW server: data.ch checked like Chrono::checkFrame. */
function lwwServer(items) {
	const srv = { live: new Map(items.map((it) => [it.id, structuredClone(it)])), dead: new Set(), rev: 5, changed: [] }
	const ok = (it) => it.t !== 'frame' || checkChronoFrame(it.data ?? {})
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

test('AK3: create by a click: 12 years of 80, 360 high, from ten years back; by a drag whole units (at least 4); one undo step', async () => {
	const h = await open({ items: [] })
	cb(h).onIntent({ type: 'create', t: 'frame', at: { x: 600, y: 400 }, rect: null, chrono: true })
	const put = puts(await opsAfter(h, 0))[0]
	assert.deepEqual([put.p.x, put.p.y, put.p.w, put.p.h], [600 - 480, 400 - 180, 960, 360])
	assert.deepEqual(put.p.data.ch, { start: String(YEAR - 10), unit: 'year', scale: 'even' })
	assert.equal(put.p.data.lanes, undefined)
	assert.equal(h.s.undoStack.done.length, 1)
	cb(h).onIntent({ type: 'create', t: 'frame', at: { x: 0, y: 0 }, rect: { x: 2000, y: 0, w: 500, h: 50 }, chrono: true })
	const drawn = puts(await opsAfter(h, 0)).at(-1)
	assert.deepEqual([drawn.p.w, drawn.p.h], [480, 360])
	cb(h).onIntent({ type: 'create', t: 'frame', at: { x: 0, y: 0 }, rect: { x: 4000, y: 0, w: 100, h: 900 }, chrono: true })
	assert.equal(puts(await opsAfter(h, 0)).at(-1).p.w, 320)
})

test('AK3: "Add event" at the date under W, the cards alternate; "Add period" stacks on overlap; selected, editor open; one undo step each', async () => {
	const h = await open()
	h.s.select([F])
	assert.equal(h.s.openMenu({ type: 'contextMenu', id: F, at: [4 * 80 + 10, 100] }), true)
	assert.deepEqual(h.menus.at(-1).chrono, { locked: false, scale: 'even' })
	assert.equal(h.menus.at(-1).chEven, true)
	h.s.menuAction('ch-event')
	const e1 = puts(await opsAfter(h, 0))[0]
	assert.deepEqual([e1.p.data.kind, e1.p.data.at, e1.p.data.side, e1.p.parent], ['chEvent', '2020', 'above', F])
	assert.deepEqual([e1.p.x, e1.p.y, e1.p.w, e1.p.h], [320 - 80, 180 - 120, 160, 120])
	assert.deepEqual(h.s.selection, [e1.id])
	assert.deepEqual(h.scene.callsOf('openTextEditor').at(-1), ['openTextEditor', e1.id, {}])
	assert.equal(h.s.undoStack.done.length, 1)
	h.s.select([F])
	h.s.openMenu({ type: 'contextMenu', id: F, at: [6 * 80, 300] })
	h.s.menuAction('ch-event')
	const e2 = puts(await opsAfter(h, 0)).at(-1)
	assert.deepEqual([e2.p.data.at, e2.p.data.side, e2.p.y], ['2022', 'below', 180])
	h.s.select([F])
	h.s.openMenu({ type: 'contextMenu', id: F, at: [80, 180] })
	h.s.menuAction('ch-period')
	const p1 = puts(await opsAfter(h, 0)).at(-1)
	assert.deepEqual([p1.p.data.from, p1.p.data.to, p1.p.x, p1.p.w, p1.p.y], ['2017', '2019', 80, 160, 170])
	h.s.select([F])
	h.s.openMenu({ type: 'contextMenu', id: F, at: [160, 180] })
	h.s.menuAction('ch-period')
	const p2 = puts(await opsAfter(h, 0)).at(-1)
	assert.equal(p2.p.y, 170 + 24, 'stacked: it overlaps the first')
	assert.equal(h.s.undoStack.done.length, 4)
	// the event's menu flips its card
	h.s.select([e1.id])
	h.s.openMenu({ type: 'contextMenu', id: e1.id, at: [320, 100] })
	assert.deepEqual(h.menus.at(-1).chEvent, { locked: false })
	h.s.menuAction('ch-flip')
	await opsAfter(h, 0)
	assert.deepEqual([live(h, e1.id).data.side, live(h, e1.id).y], ['below', 180])
	h.s.undo()
	await opsAfter(h, 0)
	assert.deepEqual([live(h, e1.id).data.side, live(h, e1.id).y], ['above', 60])
})

test('round 1: "Move card to other side" on an event off its place (e.g. moved by an old tab): side and y agree afterwards', async () => {
	const h = await open({ items: [chrono(), event(1, '2020', 'above', 'A', { x: 0 })] })
	const n = h.tr.calls.length
	assert.equal(h.s.chronoFlip(ID('E1')), true)
	await opsAfter(h, n)
	const e = live(h, ID('E1'))
	assert.deepEqual([e.data.side, e.y, e.x], ['below', 180, 320 - 80])
	assert.equal(h.s.undoStack.done.length, 1)
	h.s.undo()
	await opsAfter(h, 0)
	assert.deepEqual([live(h, ID('E1')).data.side, live(h, ID('E1')).y, live(h, ID('E1')).x], ['above', 60, 0])
})

test('AK3: even ↔ logarithmic, unit, start and ref: the dates stay, x follows, the line grows; one undo step that undo takes back', async () => {
	const h = await open({ items: [chrono(), event(1, '2020', 'above', 'A'), event(2, '-65000000', 'below', 'Dinos'), period(1, '2017', '2019', 'P')] })
	let n = h.tr.calls.length
	h.s.select([F])
	h.s.openMenu({ type: 'contextMenu', id: F, at: [100, 100] })
	h.s.menuAction('ch-log')
	await opsAfter(h, n)
	assert.equal(live(h).data.ch.scale, 'log')
	assert.equal(live(h, ID('E2')).data.at, '-65000000', 'dates stay')
	assert.equal(live(h, ID('E1')).data.at, '2020')
	assert.equal(live(h).x + live(h).w, 960, 'the right end stays')
	assert.ok(live(h).w > 960, 'it grew to the left for the event 65 million years back')
	assert.equal(h.s.undoStack.done.length, 1)
	h.s.undo()
	await opsAfter(h, 0)
	assert.deepEqual([live(h).x, live(h).w, live(h).data.ch.scale], [0, 960, 'even'])
	assert.equal(live(h, ID('E1')).x, 0, 'the stored place before')
	n = h.tr.calls.length
	assert.equal(h.s.setChrono(F, 'unit', 'day'), true)
	await opsAfter(h, n)
	assert.equal(live(h).w, 100000, 'the line grows at most to 100000')
	assert.equal(live(h, ID('E1')).data.at, '2020')
	assert.equal(h.s.setChrono(F, 'unit', 'year'), true)
	assert.equal(h.s.setChrono(F, 'start', '1990'), true)
	await opsAfter(h, 0)
	assert.equal(live(h).data.ch.start, '1990')
	assert.equal(h.s.setChrono(F, 'start', '44 BC'), true)
	await opsAfter(h, 0)
	assert.equal(live(h).data.ch.start, '-44')
	assert.equal(h.s.setChrono(F, 'unit', 'day'), false, 'no day before Christ')
	// round 2: a start before Christ on a month line makes it a year line
	assert.equal(h.s.setChrono(F, 'start', '1990-01-01'), true)
	assert.equal(h.s.setChrono(F, 'unit', 'month'), true)
	assert.equal(h.s.setChrono(F, 'start', '44 BC'), true)
	await opsAfter(h, 0)
	assert.deepEqual([live(h).data.ch.start, live(h).data.ch.unit], ['-44', 'year'])
	assert.equal(h.s.setChrono(F, 'scale', 'log'), true)
	assert.equal(h.s.setChrono(F, 'ref', '2000'), true)
	await opsAfter(h, 0)
	assert.equal(live(h).data.ch.ref, '2000')
	assert.equal(h.s.setChrono(F, 'ref', ''), true)
	await opsAfter(h, 0)
	assert.equal(live(h).data.ch.ref, undefined)
	n = h.tr.calls.length
	for (const [f, v] of [['start', 'abc'], ['start', '2026-02-30'], ['unit', 'hour'], ['scale', 'exp'], ['title', 'x'], ['ref', '']]) {
		assert.equal(h.s.setChrono(F, f, v), false, f + ' ' + v)
	}
	assert.deepEqual(await opsAfter(h, n), [])
})

test('AK3: a typed date moves the event there; a drag along the line takes the date at the dropped x; one undo step each', async () => {
	const h = await open({ items: [chrono(), event(1, '2020', 'above', 'A', { x: 240 }), period(1, '2017', '2019', 'P', { x: 80, w: 160 })] })
	let n = h.tr.calls.length
	assert.equal(h.s.setChronoDate(ID('E1'), 'at', '2018'), true)
	await opsAfter(h, n)
	assert.deepEqual([live(h, ID('E1')).data.at, live(h, ID('E1')).x], ['2018', 160 - 80])
	assert.equal(h.s.setChronoDate(ID('E1'), 'at', 'soon'), false)
	assert.equal(h.s.setChronoDate(ID('E1'), 'from', '2018'), false, 'an event has no from')
	assert.equal(h.s.setChronoDate(ID('P1'), 'to', '2016'), true)
	await opsAfter(h, 0)
	assert.deepEqual([live(h, ID('P1')).data.from, live(h, ID('P1')).data.to], ['2016', '2017'], 'to before from: swapped')
	n = h.tr.calls.length
	const done = h.s.undoStack.done.length
	// a drag (no nudge: each its own undo step)
	cb(h).onActivity({ kind: 'drag', active: true })
	cb(h).onIntent({ type: 'move', ids: [ID('E1')], dx: 2.3 * 80, dy: 50, origin: new Map([[ID('E1'), { x: 80, y: 60, parent: F }]]) })
	await opsAfter(h, n)
	assert.deepEqual([live(h, ID('E1')).data.at, live(h, ID('E1')).x, live(h, ID('E1')).y, live(h, ID('E1')).parent], ['2020', 320 - 80, 60, F])
	assert.equal(h.s.undoStack.done.length, done + 1)
	// past the right end: the line grows
	cb(h).onIntent({ type: 'move', ids: [ID('E1')], dx: 20 * 80, dy: 0, origin: new Map([[ID('E1'), { x: 240, y: 60, parent: F }]]) })
	await opsAfter(h, 0)
	assert.equal(live(h, ID('E1')).data.at, '2040')
	assert.equal(live(h).w, 2000)
	h.s.undo()
	await opsAfter(h, 0)
	assert.deepEqual([live(h, ID('E1')).data.at, live(h, ID('E1')).x, live(h).w], ['2020', 240, 960])
})

test('AK3: locked, view, vote, frozen: nothing; a locked chronology\'s menu has only ch-csv', async () => {
	const locked = await open({ items: [chrono({ lock: { by: 'pidbob', name: 'Bob' } }), event(1, '2020', 'above', 'A')] })
	let n = locked.tr.calls.length
	assert.equal(locked.s.setChrono(F, 'scale', 'log'), false)
	assert.equal(locked.s.chronoAdd(F, 'chEvent', { x: 100, y: 100 }), null)
	assert.equal(locked.s.setChronoDate(ID('E1'), 'at', '2018'), false)
	assert.deepEqual(await opsAfter(locked, n), [])
	locked.s.select([F])
	locked.s.openMenu({ type: 'contextMenu', id: F, at: [100, 100] })
	assert.deepEqual(locked.menus.at(-1).chrono, { locked: true, scale: 'even' })
	for (const role of ['view', 'vote']) {
		const v = await open({ me: { ...ALICE, role, mod: false } })
		n = v.tr.calls.length
		assert.equal(v.s.setChrono(F, 'scale', 'log'), false, role)
		assert.equal(v.s.chronoAdd(F, 'chEvent', { x: 100, y: 100 }), null, role)
		assert.deepEqual(await opsAfter(v, n), [], role)
	}
	const frozen = await open()
	frozen.s.onStatus('gone')
	n = frozen.tr.calls.length
	assert.equal(frozen.s.setChrono(F, 'scale', 'log'), false)
	assert.equal(frozen.s.chronoAdd(F, 'chPeriod', { x: 100, y: 100 }), null)
	assert.deepEqual(await opsAfter(frozen, n), [])
})

test('AK3: "Export as CSV": "<title> - Chronology.csv", one line per event and period; never an op', async () => {
	const h = await open({ items: [chrono(), event(1, '2020-03-11', 'above', 'Pandemie'), period(1, '1939', '1945', 'Krieg'), event(2, '-44', 'below', 'Caesar')] })
	const n = h.tr.calls.length
	h.s.select([F])
	h.s.openMenu({ type: 'contextMenu', id: F, at: [100, 100] })
	h.s.menuAction('ch-csv')
	assert.equal(h.files.length, 1)
	assert.equal(h.files[0][0], 'Q1_ _Plan_ - Chronology.csv')
	assert.equal(h.files[0][1], '﻿Kind,Text,Start date,End date\r\nEvent,Caesar,-44,\r\nPeriod,Krieg,1939,1945\r\nEvent,Pandemie,2020-03-11,\r\n')
	assert.deepEqual(await opsAfter(h, n), [])
})

/*
 * Factory job 513 (future side of a logarithmic chronology), AK3–AK5 and the
 * risks: data.ch.fw, the width of the area right of the reference, follows
 * the events and periods after it; delete, drag and "Add event" there.
 */
const LOG = { start: '2016', unit: 'year', scale: 'log', ref: '2000' }
/** The future area of an event (card 160) f years ahead: its point, half the card, 8 of room. */
const fwOf = (f) => Math.ceil(160 * Math.log10(1 + f) + 80 + 8)

test('job 513 AK3: a date after the reference makes the future area, one undo step; back to the past or even spacing removes it', async () => {
	const h = await open({ items: [chrono({}, LOG), event(1, '1990', 'above', 'A'), event(2, '1900', 'below', 'B')] })
	const x2 = Math.round((960 - 160 * Math.log10(101) - 80) * 100) / 100
	assert.equal(h.s.setChronoDate(ID('E1'), 'at', '2100'), true)
	await opsAfter(h, 0)
	const fw = fwOf(100)
	assert.deepEqual([live(h).x, live(h).w, live(h).data.ch.fw], [0, 960 + fw, fw], 'the right end grows by fw, the left one stays')
	assert.equal(live(h, ID('E1')).x, Math.round((960 + 160 * Math.log10(101) - 80) * 100) / 100, 'the event right of the reference')
	assert.equal(live(h, ID('E2')).x, x2, 'the past stays where it was')
	assert.equal(h.s.undoStack.done.length, 1)
	h.s.undo()
	await opsAfter(h, 0)
	assert.deepEqual([live(h).w, live(h).data.ch.fw, live(h, ID('E1')).data.at], [960, undefined, '1990'])
	h.s.redo()
	await opsAfter(h, 0)
	assert.equal(live(h).data.ch.fw, fw)
	assert.equal(h.s.setChronoDate(ID('E1'), 'at', '1995'), true)
	await opsAfter(h, 0)
	assert.deepEqual([live(h).x, live(h).w, live(h).data.ch.fw], [0, 960, undefined], 'no event after the reference: no area')
	// a period that runs into the future: up to its end
	assert.equal(h.s.setChronoDate(ID('E1'), 'at', '2100'), true)
	assert.equal(h.s.setChrono(F, 'scale', 'even'), true)
	await opsAfter(h, 0)
	assert.deepEqual([live(h).data.ch.scale, live(h).data.ch.fw], ['even', undefined], 'even spacing has no future area')
})

test('job 513 AK3: a period from the past into the future: the area up to its end; the reference moved back makes later events future', async () => {
	const h = await open({ items: [chrono({}, LOG), period(1, '1995', '2010', 'P')] })
	await opsAfter(h, 0)
	assert.equal(h.s.setChrono(F, 'ref', '1990'), true)
	await opsAfter(h, 0)
	const fw = Math.ceil(160 * Math.log10(21) + 8)
	assert.deepEqual([live(h).data.ch.fw, live(h).w], [fw, 960 + fw])
	const p = live(h, ID('P1'))
	assert.ok(Math.abs(p.x + p.w - (960 + 160 * Math.log10(21))) < 0.02, 'its end in the area')
	assert.ok(Math.abs(p.x - (960 + 160 * Math.log10(6))) < 0.02, 'its start too: 1995 is after the reference 1990')
})

test('job 513 AK4: deleting the last event after the reference removes the area in the same undo step; undo brings both back', async () => {
	const h = await open({ items: [chrono({}, LOG), event(1, '1990', 'above', 'A'), event(2, '2100', 'below', 'Z')] })
	assert.equal(h.s.setChronoDate(ID('E1'), 'at', '1980'), true)
	await opsAfter(h, 0)
	assert.equal(live(h).data.ch.fw, fwOf(100))
	const done = h.s.undoStack.done.length
	h.s.select([ID('E2')])
	h.s.deleteSelection()
	await opsAfter(h, 0)
	assert.equal(h.srv.live.has(ID('E2')), false)
	assert.deepEqual([live(h).w, live(h).data.ch.fw], [960, undefined])
	assert.equal(h.s.undoStack.done.length, done + 1, 'one step')
	h.s.undo()
	await opsAfter(h, 0)
	assert.equal(h.srv.live.has(ID('E2')), true)
	assert.deepEqual([live(h).w, live(h).data.ch.fw], [960 + fwOf(100), fwOf(100)])
	// risk: the event and its chronology at once: no layout of a removed frame
	const n = h.tr.calls.length
	h.s.select([ID('E2'), F])
	h.s.deleteSelection()
	const ops = await opsAfter(h, n)
	assert.equal(ops.filter((o) => o.id === F && o.o === 'patch').length, 0)
	assert.equal(h.srv.live.has(F), false)
})

test('job 513 AK5: a drag in the area gives a date after the reference, a drag to the left one before it; "Add event" there gives a future date', async () => {
	const h = await open({ items: [chrono({}, LOG), event(1, '1990', 'above', 'A'), event(2, '2100', 'below', 'Z')] })
	assert.equal(h.s.setChronoDate(ID('E1'), 'at', '1980'), true)
	await opsAfter(h, 0)
	const e = live(h, ID('E2'))
	const rx = live(h).w - live(h).data.ch.fw
	// its centre to 10 years ahead
	cb(h).onActivity({ kind: 'drag', active: true })
	cb(h).onIntent({ type: 'move', ids: [ID('E2')], dx: rx + 160 * Math.log10(11) - (e.x + 80), dy: 0, origin: new Map([[ID('E2'), { x: e.x, y: e.y, parent: F }]]) })
	await opsAfter(h, 0)
	const at = live(h, ID('E2')).data.at
	assert.match(at, /^(2009-12-3[01]|2010-01-0[12])$/, '10 years ahead (whole days below a step of a year)')
	const fw10 = fwOf(yearValue(at) - 2000)
	assert.equal(live(h).data.ch.fw, fw10, 'the area shrinks to what it needs')
	// to 9 years back
	const e2 = live(h, ID('E2'))
	cb(h).onIntent({ type: 'move', ids: [ID('E2')], dx: rx - 160 - (e2.x + 80), dy: 0, origin: new Map([[ID('E2'), { x: e2.x, y: e2.y, parent: F }]]) })
	await opsAfter(h, 0)
	assert.match(live(h, ID('E2')).data.at, /^(1990-12-3[01]|1991-01-0[12])$/, '9 years back')
	assert.deepEqual([live(h).w, live(h).data.ch.fw], [960, undefined])
	h.s.undo()
	await opsAfter(h, 0)
	assert.equal(live(h).data.ch.fw, fw10)
	const id = h.s.chronoAdd(F, 'chEvent', { x: rx + 160 * Math.log10(2), y: 100 })
	assert.ok(id)
	await opsAfter(h, 0)
	assert.match(h.srv.live.get(id).data.at, /^200[01]-\d\d-\d\d$/, 'about a year after 2000')
})

test('job 513 risks: a reference before Christ; a line near 100000 wide never grows past it', async () => {
	const bc = await open({ items: [chrono({}, { start: '-3000', unit: 'year', scale: 'log', ref: '-1000' }), event(1, '-2000', 'above', 'A')] })
	assert.equal(bc.s.setChronoDate(ID('E1'), 'at', '500 BC'), true)
	await opsAfter(bc, 0)
	assert.equal(live(bc, ID('E1')).data.at, '-500')
	assert.equal(live(bc).data.ch.fw, fwOf(500))
	assert.ok(Number.isFinite(live(bc, ID('E1')).x))
	const wide = await open({ items: [chrono({ x: -99000, w: 99960 }, LOG), event(1, '1990', 'above', 'A')] })
	assert.equal(wide.s.setChronoDate(ID('E1'), 'at', '9999'), true)
	await opsAfter(wide, 0)
	assert.equal(live(wide).w, 100000)
	assert.equal(live(wide).data.ch.fw, 40, 'the area cut to what is left')
	assert.equal(checkChronoFrame(live(wide).data), true)
	// round 1: a width drawn by hand (a fraction): fw stays a whole number the server takes
	const frac = await open({ items: [chrono({ x: -99000, w: 99960.5 }, LOG), event(1, '1990', 'above', 'A')] })
	assert.equal(frac.s.setChronoDate(ID('E1'), 'at', '9999'), true)
	await opsAfter(frac, 0)
	assert.equal(live(frac).data.ch.fw, 39)
	assert.ok(live(frac).w <= 100000)
	assert.equal(checkChronoFrame(live(frac).data), true, 'the server took it')
})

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
 * - a drag along the line: the date at the dropped x, one undo step; (job 528)
 *   the date at the event's point, not at the middle of its box
 * - "Export as CSV": the file name and the lines
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BoardSession } from '../../../src/board/BoardSession.js'
import { BOTTOM_PAD, BRACKET_Y, CARD_H, CARD_W, EV_ABOVE, EV_BELOW, EV_BELOW_ROWS, TOP_PLAIN, checkChronoFrame, chronoLine, lineYOf, snapDrag } from '../../../src/model/chronoFrame.js'
import { timeBadgeText } from '../../../src/model/timeBadge.js'
import { chLabel, dateAt, lineEnd, logReach, noticeYears, reachYears, yearValue } from '../../../src/model/chrono.js'
import { lineEndOf } from '../../../src/model/chronoZone.js'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { PLACEMENT, applyPatch, itemFromPut } from '../../../src/model/paths.js'
import { FakeClock } from '../sync/fakeClock.mjs'
import { FakeScene, ID, RoutedModel, memoryStorage } from './fakes.mjs'

const T0 = 1760100000000
const ALICE = { pid: 'pidalice00000001', name: 'Alice Adler', role: 'owner', guest: false, mod: true, source: 'own' }
const F = ID('F1')
const YEAR = new Date().getFullYear()

/** (Job 528) The height a chronology grows to for one card below, its line, the half of a card. */
const HB = Math.max(360, 2 * (EV_BELOW + CARD_H + BOTTOM_PAD))
/** (Job 545) The same with the rows under the years (a bracket): the cards below at EV_BELOW_ROWS. */
const HR = 2 * (EV_BELOW_ROWS + CARD_H + BOTTOM_PAD)
const LY = HB / 2
const HALF = CARD_W / 2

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

async function open({ items = [chrono()], me = ALICE, Model = RoutedModel } = {}) {
	const clock = new FakeClock(10000)
	const infos = []
	// (job 609) every notice with its options (timeout, action)
	const notes = []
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
			SceneModel: Model,
			SceneManager: FakeScene,
			transport: tr,
			storage: memoryStorage(),
			now: clock.now,
			sleep: clock.sleep,
			rand: () => 0.5,
			win: null,
			toast: () => {},
			info: (m, o) => { notes.push({ text: m, ...o }); return infos.push(o?.hook ? [m, o.hook] : m) },
			wall: () => T0 - 10000 + clock.now(),
			download: (name, text) => { files.push([name, text]); return true },
		},
	})
	await s.open()
	await clock.advance(0)
	return { s, clock, tr, srv, infos, notes, menus, files, sels, scene: s.scene, model: s.model }
}

const cb = (h) => h.scene.callbacks
const live = (h, id = F) => h.srv.live.get(id)
async function opsAfter(h, n) {
	await h.clock.advance(200)
	return h.tr.calls.slice(n).flatMap((b) => b.ops ?? [])
}
const puts = (ops) => ops.filter((o) => o.o === 'put')

test('AK3, job 528 AK2: create by a click: 12 years of 80 plus 48 at both ends, 420 high, from ten years back, version 2; by a drag whole units (at least 4); one undo step', async () => {
	const h = await open({ items: [] })
	cb(h).onIntent({ type: 'create', t: 'frame', at: { x: 600, y: 400 }, rect: null, chrono: true })
	const put = puts(await opsAfter(h, 0))[0]
	// (job 656) its pill "‹ earlier" must show too: it may move right into the free part
	assert.deepEqual([put.p.y, put.p.w, put.p.h], [400 - 210, 1056, 420])
	assert.ok(put.p.x >= 600 - 528, String(put.p.x))
	// job 549 (F15): a new chronology has the magnifier
	assert.deepEqual(put.p.data.ch, { start: String(YEAR - 10), unit: 'year', scale: 'lens', v: 2 })
	assert.equal(put.p.data.lanes, undefined)
	assert.equal(h.s.undoStack.done.length, 1)
	cb(h).onIntent({ type: 'create', t: 'frame', at: { x: 0, y: 0 }, rect: { x: 2000, y: 0, w: 500, h: 50 }, chrono: true })
	const drawn = puts(await opsAfter(h, 0)).at(-1)
	assert.deepEqual([drawn.p.w, drawn.p.h], [96 + 400, 420])
	cb(h).onIntent({ type: 'create', t: 'frame', at: { x: 0, y: 0 }, rect: { x: 4000, y: 0, w: 100, h: 900 }, chrono: true })
	assert.equal(puts(await opsAfter(h, 0)).at(-1).p.w, 96 + 320)
})

test('AK3, job 528 AK8: "Add event" at the date under W, above first, else below; "Add period" in the next colour, a bracket on overlap; selected, editor open; one undo step each', async () => {
	const h = await open()
	h.s.select([F])
	assert.equal(h.s.openMenu({ type: 'contextMenu', id: F, at: [4 * 80 + 10, 100] }), true)
	assert.deepEqual(h.menus.at(-1).chrono, { locked: false, scale: 'even' })
	assert.equal(h.menus.at(-1).chEven, true)
	h.s.menuAction('ch-event')
	const e1 = puts(await opsAfter(h, 0))[0]
	assert.deepEqual([e1.p.data.kind, e1.p.data.at, e1.p.data.side, e1.p.parent], ['chEvent', '2020', 'above', F])
	assert.deepEqual([e1.p.x, e1.p.y, e1.p.w, e1.p.h], [320 - HALF, 180 - EV_ABOVE - CARD_H, CARD_W, EV_ABOVE + CARD_H])
	assert.deepEqual(h.s.selection, [e1.id])
	assert.deepEqual(h.scene.callsOf('openTextEditor').at(-1), ['openTextEditor', e1.id, {}])
	assert.equal(h.s.undoStack.done.length, 1)
	h.s.select([F])
	h.s.openMenu({ type: 'contextMenu', id: F, at: [6 * 80, 300] })
	h.s.menuAction('ch-event')
	const e2 = puts(await opsAfter(h, 0)).at(-1)
	// its card would land a floor further out above (it overlaps the first): below, the frame grows for it
	assert.deepEqual([e2.p.data.at, e2.p.data.side, e2.p.y], ['2022', 'below', LY])
	assert.deepEqual([live(h).h, live(h).y], [HB, (360 - HB) / 2], 'the line stays in the world')
	h.s.select([F])
	h.s.openMenu({ type: 'contextMenu', id: F, at: [80, 180] })
	h.s.menuAction('ch-period')
	const p1 = puts(await opsAfter(h, 0)).at(-1)
	assert.deepEqual([p1.p.data.from, p1.p.data.to, p1.p.x, p1.p.w, p1.p.y, p1.p.h], ['2017', '2019', 80, 160, lineYOf(live(h).data, live(h).h) + BRACKET_Y - 10, 20], '(job 626) a bracket at once')
	assert.deepEqual([p1.p.style.fill, p1.p.style.stroke], ['#a2d9fe', '#0275a9'], 'the first colour of the palette')
	h.s.select([F])
	h.s.openMenu({ type: 'contextMenu', id: F, at: [160, 180] })
	h.s.menuAction('ch-period')
	const p2 = puts(await opsAfter(h, 0)).at(-1)
	assert.equal(p2.p.y - (lineYOf(live(h).data, live(h).h) - LY), LY + BRACKET_Y + 22 - 10, 'it overlaps the first: the next level')
	assert.equal(p2.p.style.fill, '#8fe7e1', 'the next colour')
	assert.equal(h.s.undoStack.done.length, 4)
	// (job 564) the line off the middle: the frame only as high as both sides need
	const before = { h: live(h).h, y: live(h).y, line: lineYOf(live(h).data, live(h).h) }
	assert.equal(before.line, TOP_PLAIN + EV_ABOVE + CARD_H, 'the line right under the upper row')
	assert.ok(before.h < HR, 'lower than with the line in the middle')
	// the event's menu flips its card
	h.s.select([e1.id])
	h.s.openMenu({ type: 'contextMenu', id: e1.id, at: [320, 100] })
	assert.deepEqual(h.menus.at(-1).chEvent, { locked: false, evKind: 'card' })
	h.s.menuAction('ch-flip')
	await opsAfter(h, 0)
	assert.deepEqual([live(h, e1.id).data.side, live(h, e1.id).y], ['below', lineYOf(live(h).data, live(h).h)])
	assert.equal(live(h, e2.id).h, EV_BELOW_ROWS + CARD_H, '(job 547) the later one in the same row (its box from the line to its card), moved aside')
	assert.ok(live(h, e2.id).x >= live(h, e1.id).x + live(h, e1.id).w + 12 - 0.01, '(job 547) moved aside: right of the first card, 12 apart')
	h.s.undo()
	await opsAfter(h, 0)
	assert.deepEqual([live(h, e1.id).data.side, live(h, e1.id).y, live(h).h, live(h).y], ['above', TOP_PLAIN, before.h, before.y])
})

test('round 1: "Move card to other side" on an event off its place (e.g. moved by an old tab): side and y agree afterwards', async () => {
	const h = await open({ items: [chrono(), event(1, '2020', 'above', 'A', { x: 0 })] })
	const n = h.tr.calls.length
	assert.equal(h.s.chronoFlip(ID('E1')), true)
	await opsAfter(h, n)
	const e = live(h, ID('E1'))
	assert.deepEqual([e.data.side, e.y, e.x], ['below', LY, 320 - HALF])
	assert.equal(h.s.undoStack.done.length, 1)
	h.s.undo()
	await opsAfter(h, 0)
	assert.deepEqual([live(h, ID('E1')).data.side, live(h, ID('E1')).y, live(h, ID('E1')).x], ['above', 60, 0])
})

test('job 528 round 2: a drag takes the date at the point, not at the middle of the box (a point event, a card kept inside the frame)', async () => {
	const h = await open({ items: [chrono(), event(1, '2017', 'above', 'Dot', { data: { kind: 'chEvent', at: '2017', side: 'above', text: 'Dot', evKind: 'point' } }), event(2, '2020', 'below', 'Start')] })
	assert.equal(h.s.setChronoDate(ID('E1'), 'at', '2018-06-20'), true)
	await opsAfter(h, 0)
	assert.equal(h.s.setChronoDate(ID('E2'), 'at', '2016'), true)
	await opsAfter(h, 0)
	const e1 = live(h, ID('E1'))
	const e2 = live(h, ID('E2'))
	assert.equal(e1.w, 160, 'a point event: its box starts 9 before its point')
	assert.equal(e2.x, 0, 'the card at the start: kept 12 inside the frame, the box from the point at 0')
	// one unit to the right: one year later (the middle of the box would give 2020)
	cb(h).onActivity({ kind: 'drag', active: true })
	cb(h).onIntent({ type: 'move', ids: [ID('E1')], dx: 80, dy: 0, origin: new Map([[ID('E1'), { x: e1.x, y: e1.y, parent: F }]]) })
	await opsAfter(h, 0)
	assert.equal(live(h, ID('E1')).data.at, '2019')
	// straight down, no move along the line: its date stays (the middle of the box would give 2017)
	cb(h).onIntent({ type: 'move', ids: [ID('E2')], dx: 0, dy: 30, origin: new Map([[ID('E2'), { x: e2.x, y: e2.y, parent: F }]]) })
	await opsAfter(h, 0)
	assert.equal(live(h, ID('E2')).data.at, '2016')
	// the preview and the badge of the drag read the same date
	const m = h.s.model
	const it = m.get(ID('E2'))
	const a = m.abs(ID('E2'))
	assert.equal(snapDrag(m, it, { x: a.x, y: a.y + 30, w: a.w, h: a.h }).at, '2016')
	assert.equal(timeBadgeText(m, it, { x: a.x, y: a.y + 30, w: a.w, h: a.h }), '2016')
	const d = m.get(ID('E1'))
	const da = m.abs(ID('E1'))
	assert.equal(snapDrag(m, d, { x: da.x - 80, y: da.y, w: da.w, h: da.h }).at, '2018')
	assert.equal(snapDrag(m, d, { x: da.x - 80, y: da.y, w: da.w, h: da.h }).x, da.x - 80, 'the point lands one unit earlier')
	// (job 550) the line ends by its content in 2020: one unit further stops at its last year
	assert.deepEqual([snapDrag(m, d, { x: da.x + 80, y: da.y, w: da.w, h: da.h }).at, snapDrag(m, d, { x: da.x + 80, y: da.y, w: da.w, h: da.h }).stopped], ['2019', '2019'])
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
	assert.ok(Math.abs(live(h).w - 960) <= 2, 'job 566: the frame keeps its width (was: grows to 100000)')
	assert.equal(live(h).data.chUnitW.u, 'day')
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
	const h = await open({ items: [chrono(), event(1, '2020', 'above', 'A', { x: 240 }), period(1, '2019', '2021', 'P', { x: 240, w: 160 })] })
	let n = h.tr.calls.length
	assert.equal(h.s.setChronoDate(ID('E1'), 'at', '2018'), true)
	await opsAfter(h, n)
	assert.deepEqual([live(h, ID('E1')).data.at, live(h, ID('E1')).x], ['2018', 160 - HALF])
	assert.equal(h.s.setChronoDate(ID('E1'), 'at', 'soon'), false)
	assert.equal(h.s.setChronoDate(ID('E1'), 'from', '2018'), false, 'an event has no from')
	assert.equal(h.s.setChronoDate(ID('P1'), 'to', '2018'), true)
	await opsAfter(h, 0)
	// (job 530: a date before the line's start would make the line start earlier; 2016 is its start)
	assert.deepEqual([live(h, ID('P1')).data.from, live(h, ID('P1')).data.to], ['2016', '2018'], 'to before from: the period moves and keeps its length')
	assert.equal(h.s.setChronoDate(ID('P1'), 'from', '2020'), true)
	await opsAfter(h, 0)
	assert.deepEqual([live(h, ID('P1')).data.from, live(h, ID('P1')).data.to], ['2020', '2022'], 'from after to: the same')
	assert.equal(h.s.setChronoDate(ID('P1'), 'to', '2021'), true)
	await opsAfter(h, 0)
	assert.deepEqual([live(h, ID('P1')).data.from, live(h, ID('P1')).data.to], ['2020', '2021'], 'an end after the start: only the end')
	n = h.tr.calls.length
	const done = h.s.undoStack.done.length
	// a drag (no nudge: each its own undo step)
	cb(h).onActivity({ kind: 'drag', active: true })
	cb(h).onIntent({ type: 'move', ids: [ID('E1')], dx: 2.3 * 80, dy: 50, origin: new Map([[ID('E1'), { x: 80, y: 60, parent: F }]]) })
	await opsAfter(h, n)
	assert.deepEqual([live(h, ID('E1')).data.at, live(h, ID('E1')).x, live(h, ID('E1')).y, live(h, ID('E1')).parent], ['2020', 320 - HALF, 180 - EV_ABOVE - CARD_H, F])
	assert.equal(h.s.undoStack.done.length, done + 1)
	// (job 550) past the right end: it stops at the last year of the line, which ends by its content (2022: the period
	// ends 2021); the line does not grow
	const w0 = live(h).w
	const x0 = live(h, ID('E1')).x
	cb(h).onIntent({ type: 'move', ids: [ID('E1')], dx: 20 * 80, dy: 0, origin: new Map([[ID('E1'), { x: x0, y: 60, parent: F }]]) })
	await opsAfter(h, 0)
	assert.equal(live(h, ID('E1')).data.at, '2021')
	assert.equal(lineEnd(live(h).data.ch, live(h).w), 6 * 80, 'the line still ends in 2022')
	h.s.undo()
	await opsAfter(h, 0)
	assert.deepEqual([live(h, ID('E1')).data.at, live(h, ID('E1')).x, live(h).w], ['2020', x0, w0])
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
	assert.equal(h.files[0][1], '﻿Kind,Text,Start date,End date,Look,Category\r\nEvent,Caesar,-44,,Card,\r\nPeriod,Krieg,1939,1945,Bracket,\r\nEvent,Pandemie,2020-03-11,,Card,\r\n')
	assert.deepEqual(await opsAfter(h, n), [])
})

/*
 * Factory job 513 (future side of a logarithmic chronology), AK3–AK5 and the
 * risks: data.ch.fw, the width of the area right of the reference, follows
 * the events and periods after it; delete, drag and "Add event" there.
 */
const LOG = { start: '2016', unit: 'year', scale: 'log', ref: '2000' }
/** The future area of an event (job 528: card CARD_W) f years ahead: its point, half the card, 8 of room. */
const fwOf = (f) => Math.ceil(160 * Math.log10(1 + f) + HALF + 12 + 8)

test('job 513 AK3: a date after the reference makes the future area, one undo step; back to the past or even spacing removes it', async () => {
	const h = await open({ items: [chrono({}, LOG), event(1, '1990', 'above', 'A'), event(2, '1900', 'below', 'B')] })
	const x2 = Math.round((960 - 160 * Math.log10(101) - HALF) * 100) / 100
	assert.equal(h.s.setChronoDate(ID('E1'), 'at', '2100'), true)
	await opsAfter(h, 0)
	const fw = fwOf(100)
	assert.deepEqual([live(h).x, live(h).w, live(h).data.ch.fw], [0, 960 + fw, fw], 'the right end grows by fw, the left one stays')
	assert.equal(live(h, ID('E1')).x, Math.round((960 + 160 * Math.log10(101) - HALF) * 100) / 100, 'the event right of the reference')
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
	// (job 550) an even line has no future area: its fw is the room right of its end that the card of 2100 needs
	assert.deepEqual([live(h).data.ch.scale, live(h).data.ch.fw], ['even', 80], 'even spacing has no future area')
	assert.equal(dateAt(live(h).data.ch, lineEnd(live(h).data.ch, live(h).w), live(h).w, '2026-01-01'), '2101', 'the line ends after 2100')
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
	cb(h).onIntent({ type: 'move', ids: [ID('E2')], dx: rx + 160 * Math.log10(11) - (e.x + HALF), dy: 0, origin: new Map([[ID('E2'), { x: e.x, y: e.y, parent: F }]]) })
	await opsAfter(h, 0)
	const at = live(h, ID('E2')).data.at
	assert.match(at, /^(2009-12-3[01]|2010-01-0[12])$/, '10 years ahead (whole days below a step of a year)')
	const fw10 = fwOf(yearValue(at) - 2000)
	assert.equal(live(h).data.ch.fw, fw10, 'the area shrinks to what it needs')
	// to 9 years back
	const e2 = live(h, ID('E2'))
	cb(h).onIntent({ type: 'move', ids: [ID('E2')], dx: rx - 160 - (e2.x + HALF), dy: 0, origin: new Map([[ID('E2'), { x: e2.x, y: e2.y, parent: F }]]) })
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

test('job 550 AK5 (F18 of design round 6b): no drag takes an event or period out of its chronology', async () => {
	const note = { id: ID('N1'), t: 'sticky', x: 2000, y: 0, w: 100, h: 100, r: 0, z: 'k1', parent: null, data: { text: 'n' }, style: {}, group: null, lock: null }
	const h = await open({ items: [chrono(), event(1, '2018', 'above', 'A'), event(2, '2020', 'below', 'B'), period(1, '2017', '2019', 'P'), note] })
	// laid out once (the stored boxes of the fixture are not)
	assert.equal(h.s.setChronoDate(ID('E1'), 'at', '2017'), true)
	await opsAfter(h, 0)
	const e1 = live(h, ID('E1'))
	const e2 = live(h, ID('E2'))
	const p1 = live(h, ID('P1'))
	cb(h).onActivity({ kind: 'drag', active: true })
	// one period (or event) alone: on the line, a drag off it changes only its date
	cb(h).onIntent({ type: 'move', ids: [ID('P1')], dx: 0, dy: 900, origin: new Map([[ID('P1'), { x: p1.x, y: p1.y, parent: F }]]) })
	await opsAfter(h, 0)
	assert.deepEqual([live(h, ID('P1')).parent, live(h, ID('P1')).y], [F, lineYOf(live(h).data, live(h).h) + BRACKET_Y - 10], 'at its bracket (its date from its x)')
	// two selected events dragged down and one unit to the left: children of the chronology, on their sides, one year earlier
	cb(h).onIntent({ type: 'move', ids: [ID('E1'), ID('E2')], dx: -80, dy: 900, origin: new Map([[ID('E1'), { x: e1.x, y: e1.y, parent: F }], [ID('E2'), { x: e2.x, y: e2.y, parent: F }]]) })
	await opsAfter(h, 0)
	assert.deepEqual([live(h, ID('E1')).parent, live(h, ID('E2')).parent, live(h, ID('E1')).data.at, live(h, ID('E2')).data.at], [F, F, '2016', '2019'])
	assert.deepEqual([live(h, ID('E1')).data.side, live(h, ID('E2')).data.side], ['above', 'below'])
	const done = h.s.undoStack.done.length
	// an event and a free note: the note moves freely, the event only along its line, in one step
	const a = live(h, ID('E1'))
	cb(h).onIntent({ type: 'move', ids: [ID('E1'), ID('N1')], dx: 80, dy: 500, origin: new Map([[ID('E1'), { x: a.x, y: a.y, parent: F }], [ID('N1'), { x: 2000, y: 0, parent: null }]]) })
	await opsAfter(h, 0)
	assert.deepEqual([live(h, ID('N1')).x, live(h, ID('N1')).y], [2080, 500])
	assert.deepEqual([live(h, ID('E1')).parent, live(h, ID('E1')).data.at], [F, '2017'])
	assert.equal(h.s.undoStack.done.length, done + 1, 'one step')
	// far to the right: they stop together where the latest reaches the last year of the line (it ends 2020, E2 is on
	// its last year already)
	const b1 = live(h, ID('E1'))
	const b2 = live(h, ID('E2'))
	cb(h).onIntent({ type: 'move', ids: [ID('E1'), ID('E2')], dx: 50 * 80, dy: 0, origin: new Map([[ID('E1'), { x: b1.x, y: b1.y, parent: F }], [ID('E2'), { x: b2.x, y: b2.y, parent: F }]]) })
	await opsAfter(h, 0)
	assert.deepEqual([live(h, ID('E1')).data.at, live(h, ID('E2')).data.at], ['2017', '2019'], 'the same shift for both')
	// a period dragged far to the left stops at the line's first year and keeps its length; the line stays as it is
	const q = live(h, ID('P1'))
	const line = live(h)
	cb(h).onIntent({ type: 'move', ids: [ID('P1')], dx: -200000, dy: 0, origin: new Map([[ID('P1'), { x: q.x, y: q.y, parent: F }]]) })
	await opsAfter(h, 0)
	assert.deepEqual([live(h, ID('P1')).parent, live(h, ID('P1')).data.from, live(h, ID('P1')).data.to, live(h, ID('P1')).x], [F, '2016', '2018', q.x - 80], 'on the first year')
	assert.deepEqual([live(h).x, live(h).w, live(h).data.ch.start], [line.x, line.w, line.data.ch.start], 'the line did not grow')
	// two events far to the left: the earliest reaches the first year, the other keeps its distance
	const l1 = live(h, ID('E1'))
	const l2 = live(h, ID('E2'))
	cb(h).onIntent({ type: 'move', ids: [ID('E1'), ID('E2')], dx: -50 * 80, dy: 0, origin: new Map([[ID('E1'), { x: l1.x, y: l1.y, parent: F }], [ID('E2'), { x: l2.x, y: l2.y, parent: F }]]) })
	await opsAfter(h, 0)
	assert.deepEqual([live(h, ID('E1')).data.at, live(h, ID('E2')).data.at], ['2016', '2018'], 'the same shift for both')
	assert.equal(live(h).data.ch.start, line.data.ch.start)
	// a locked event in the selection (a lock that came in during the drag): nothing moves, the notice says why
	const p = live(h, ID('P1'))
	h.srv.live.get(ID('E1')).lock = { by: 'pidbob', name: 'Bob' }
	h.s.model.get(ID('E1')).lock = { by: 'pidbob', name: 'Bob' }
	const n = h.tr.calls.length
	const c1 = live(h, ID('E1'))
	cb(h).onIntent({ type: 'move', ids: [ID('E1'), ID('P1')], dx: 80, dy: 0, origin: new Map([[ID('E1'), { x: c1.x, y: c1.y, parent: F }], [ID('P1'), { x: p.x, y: p.y, parent: F }]]) })
	await opsAfter(h, 0)
	assert.deepEqual([live(h, ID('E1')).data.at, live(h, ID('P1')).data.from], [c1.data.at, p.data.from], 'nothing moved')
	assert.equal(h.tr.calls.slice(n).flatMap((b) => b.ops ?? []).length, 0)
	assert.equal(h.infos.at(-1)[1], 'ch-locked')
})

test('job 545 AK8: a chronology laid out before job 545 is not rewritten on load; its next change lays every child out anew, undo restores the old boxes', async () => {
	// the boxes of job 528: a card above ending 52 over the line, one below starting 100 under it (the line at 210)
	const old1 = { x: 160 - 92, y: 210 - 52 - 78, w: 184, h: 52 + 78 }
	const old2 = { x: 480 - 92, y: 210, w: 184, h: 100 + 78 }
	const h = await open({ items: [chrono({ h: 420 }), event(1, '2018', 'above', 'A', old1), event(2, '2022', 'below', 'B', old2)] })
	await h.clock.advance(1000)
	assert.equal(h.tr.calls.flatMap((b) => b.ops ?? []).length, 0, 'nothing written on load')
	const n = h.tr.calls.length
	assert.equal(h.s.setChronoDate(ID('E1'), 'at', '2019'), true)
	await opsAfter(h, n)
	const box = (id) => (({ x, y, w, h: hh }) => ({ x, y, w, h: hh }))(live(h, id))
	// (job 547) the frame shrinks to one row on each side (360 at least), the line stays in the world
	const ly = lineYOf(live(h).data, live(h).h)
	assert.deepEqual([live(h).h, live(h).y], [360, 30])
	assert.deepEqual(box(ID('E1')), { x: 240 - 92, y: ly - EV_ABOVE - CARD_H, w: CARD_W, h: EV_ABOVE + CARD_H }, 'the new spacing above (and the new date)')
	assert.deepEqual(box(ID('E2')), { x: 480 - 92, y: ly, w: CARD_W, h: EV_BELOW + CARD_H }, 'the unchanged one too')
	h.s.undo()
	await opsAfter(h, n)
	assert.deepEqual([box(ID('E1')), box(ID('E2')), live(h).h], [old1, old2, 420])
	assert.equal(live(h, ID('E1')).data.at, '2018')
})

test('job 549 AK8, AK10: an even chronology loads as even and is not written; "Spacing with magnifier" switches it in one undo step', async () => {
	const dense = [1, 2, 3, 4].map((n) => event(n, '2020-0' + n + '-01', 'above', 'E' + n))
	const h = await open({ items: [chrono(), ...dense] })
	await h.clock.advance(1000)
	assert.equal(h.tr.calls.flatMap((b) => b.ops ?? []).length, 0, 'nothing written on load')
	assert.equal(live(h).data.ch.scale, 'even')
	const n = h.tr.calls.length
	h.s.select([F])
	h.s.openMenu({ type: 'contextMenu', id: F, at: [100, 100] })
	assert.equal(h.menus.at(-1).chLens, false)
	h.s.menuAction('ch-lens')
	await opsAfter(h, n)
	assert.equal(live(h).data.ch.scale, 'lens')
	assert.equal('lens' in live(h).data.ch, false, 'the magnifiers are not stored')
	assert.equal(checkChronoFrame(live(h).data), true, 'the server took it')
	assert.deepEqual(chronoLine(h.model, F).lens, [{ a: '2020', b: '2021', k: 4 }], 'the year 2020 stretched 4 times (4 compact cards)')
	assert.equal(h.s.undoStack.done.length, 1)
	h.s.undo()
	await opsAfter(h, 0)
	assert.deepEqual([live(h).data.ch.scale, live(h).w], ['even', 960])
	// the context bar's buttons go the same way
	assert.equal(h.s.chronoLineEdit(h.model.get(F), 'scale', 'lens'), true)
	await opsAfter(h, 0)
	assert.equal(live(h).data.ch.scale, 'lens')
})

test('job 549 AK7: deleting an event of a dense spot lays the chronology out anew; undo restores every box', async () => {
	const dense = [1, 2, 3, 4].map((n) => event(n, '2020-0' + n + '-01', n % 2 ? 'above' : 'below', 'E' + n))
	const h = await open({ items: [chrono({}, { start: '2016', unit: 'year', scale: 'lens' }), ...dense, event(5, '2025', 'above', 'Late')] })
	// lay it out once (a change of the line), so the boxes follow the magnifier
	assert.equal(h.s.chronoLineEdit(h.model.get(F), 'scale', 'even'), true)
	await opsAfter(h, 0)
	assert.equal(h.s.chronoLineEdit(h.model.get(F), 'scale', 'lens'), true)
	await opsAfter(h, 0)
	const late = live(h, ID('E5')).x
	const before = [F, ID('E1'), ID('E2'), ID('E3'), ID('E5')].map((id) => ({ x: live(h, id).x, w: live(h, id).w }))
	h.s.select([ID('E4')])
	h.s.deleteSelection()
	await opsAfter(h, 0)
	assert.equal(h.srv.live.has(ID('E4')), false)
	assert.ok(live(h, ID('E5')).x < late, 'no dense spot left: the magnifier is gone, the later event moves back')
	h.s.undo()
	await opsAfter(h, 0)
	assert.equal(h.srv.live.has(ID('E4')), true)
	assert.deepEqual([F, ID('E1'), ID('E2'), ID('E3'), ID('E5')].map((id) => ({ x: live(h, id).x, w: live(h, id).w })), before)
})

test('job 550 AK4: released on the zone "Extend line": the event in the unit after the end, the line one unit longer, one undo step', async () => {
	const h = await open({ items: [chrono(), event(1, '2017', 'above', 'A'), event(2, '2020', 'below', 'B')] })
	// a new last date: the line ends by its content (a stored line of 12 units keeps its length till then)
	assert.equal(h.s.setChronoDate(ID('E2'), 'at', '2019'), true)
	await opsAfter(h, 0)
	const end = () => dateAt(live(h).data.ch, lineEnd(live(h).data.ch, live(h).w), live(h).w, '2026-01-01')
	assert.equal(end(), '2020', 'the end by content: after 2019')
	const b = live(h, ID('E2'))
	const w0 = live(h).w
	const done = h.s.undoStack.done.length
	cb(h).onActivity({ kind: 'drag', active: true })
	cb(h).onIntent({ type: 'chronoZone', id: ID('E2'), chrono: F, origin: { x: b.x, y: b.y, parent: F } })
	await opsAfter(h, 0)
	assert.deepEqual([live(h, ID('E2')).data.at, live(h, ID('E2')).parent, end()], ['2020', F, '2021'])
	assert.equal(h.s.undoStack.done.length, done + 1)
	h.s.undo()
	await opsAfter(h, 0)
	assert.deepEqual([live(h, ID('E2')).data.at, live(h).w, end()], ['2019', w0, '2020'])
	// a locked chronology: nothing
	h.srv.live.get(F).lock = { by: 'pidbob', name: 'Bob' }
	h.s.model.get(F).lock = { by: 'pidbob', name: 'Bob' }
	const n = h.tr.calls.length
	cb(h).onIntent({ type: 'chronoZone', id: ID('E2'), chrono: F, origin: { x: b.x, y: b.y, parent: F } })
	await opsAfter(h, 0)
	assert.equal(h.tr.calls.slice(n).flatMap((x) => x.ops ?? []).length, 0)
	assert.equal(live(h, ID('E2')).data.at, '2019')
})

/** (Job 609) The label of the last date of the line as the session's model holds it (the badge "End of line"). */
const lastLabel = (h) => chLabel(lineEndOf(h.s.model, F, '2026-01-01').last)

test('job 609 AK1, AK4, AK5: released on "Extend line": the notice "Line extended to …" for 8 s whose "Undo" takes the step back while it is the newest own one; a date inside the line: none', async () => {
	const h = await open({ items: [chrono(), event(1, '2017', 'above', 'A'), event(2, '2020', 'below', 'B')] })
	assert.equal(h.s.setChronoDate(ID('E2'), 'at', '2019'), true)
	await opsAfter(h, 0)
	assert.deepEqual(h.notes, [], 'a line that got shorter says nothing')
	const b = live(h, ID('E2'))
	const w0 = live(h).w
	const zone = () => cb(h).onIntent({ type: 'chronoZone', id: ID('E2'), chrono: F, origin: { x: live(h, ID('E2')).x, y: live(h, ID('E2')).y, parent: F } })
	cb(h).onActivity({ kind: 'drag', active: true })
	zone()
	await opsAfter(h, 0)
	assert.equal(h.notes.length, 1)
	assert.deepEqual([h.notes[0].text, h.notes[0].hook, h.notes[0].timeout, h.notes[0].action.label], ['Line extended to 2020', 'ch-grown', 8000, 'Undo'])
	assert.equal(lastLabel(h), '2020')
	h.notes[0].action.onClick()
	await opsAfter(h, 0)
	assert.deepEqual([live(h, ID('E2')).data.at, live(h, ID('E2')).x, live(h).w], ['2019', b.x, w0], 'Undo of the notice: the event and the line as before')
	// after another own step the notice's Undo takes nothing back
	zone()
	await opsAfter(h, 0)
	assert.equal(h.notes.length, 2)
	assert.equal(h.s.setChronoDate(ID('E1'), 'at', '2018'), true)
	await opsAfter(h, 0)
	assert.equal(h.notes.length, 2, 'a date inside the line: no notice')
	const done = h.s.undoStack.done.length
	h.notes[1].action.onClick()
	await opsAfter(h, 0)
	assert.deepEqual([h.s.undoStack.done.length, live(h, ID('E1')).data.at, live(h, ID('E2')).data.at], [done, '2018', '2020'])
})

test('job 609 AK2: a date typed past the end (an event, the end of a period): "Line extended to" the new last date', async () => {
	const h = await open({ items: [chrono(), event(1, '2017', 'above', 'A'), period(1, '2018', '2020', 'P')] })
	assert.equal(h.s.setChronoDate(ID('E1'), 'at', '2035'), true)
	await opsAfter(h, 0)
	assert.equal(h.notes.length, 1)
	assert.deepEqual([h.notes[0].text, h.notes[0].hook, h.notes[0].timeout], ['Line extended to ' + lastLabel(h), 'ch-grown', 8000])
	assert.ok(Number(lastLabel(h)) >= 2035, lastLabel(h))
	assert.equal(h.s.setChronoDate(ID('P1'), 'to', '2050'), true)
	await opsAfter(h, 0)
	assert.equal(h.notes.length, 2)
	assert.deepEqual([h.notes[1].text, h.notes[1].hook], ['Line extended to ' + lastLabel(h), 'ch-grown'])
	assert.ok(Number(lastLabel(h)) >= 2050, lastLabel(h))
	// a wider unit on "Even" alone (a date inside the line) is no growth: the last date stays
	const n = h.notes.length
	assert.equal(h.s.setChronoDate(ID('E1'), 'at', '2034'), true)
	await opsAfter(h, 0)
	assert.equal(h.notes.length, n)
})

test('job 609 AK3: a date typed before the start: "Line now starts in <year>" on a year line, "… on <day>" on a month line', async () => {
	const y = await open({ items: [chrono(), event(1, '2017', 'above', 'A')] })
	assert.equal(y.s.setChronoDate(ID('E1'), 'at', '2010'), true)
	await opsAfter(y, 0)
	const start = live(y).data.ch.start
	assert.ok(Number(start) < 2010, start)
	assert.deepEqual(y.notes.map((x) => [x.text, x.hook, x.timeout]), [['Line now starts in ' + start, 'ch-earlier', 8000]])
	y.notes[0].action.onClick()
	await opsAfter(y, 0)
	assert.deepEqual([live(y).data.ch.start, live(y, ID('E1')).data.at], ['2016', '2017'])
	const m = await open({ items: [chrono({}, { start: '2020-01-01', unit: 'month', scale: 'even' }), event(1, '2020-03-10', 'above', 'A'), event(2, '2020-09-10', 'below', 'B')] })
	assert.equal(m.s.setChronoDate(ID('E1'), 'at', '2019-06-15'), true)
	await opsAfter(m, 0)
	const first = live(m).data.ch.start
	assert.match(first, /^2019-0[1-5]-01$/)
	assert.deepEqual(m.notes.map((x) => [x.text, x.hook]), [['Line now starts on ' + chLabel(first), 'ch-earlier']])
})

test('job 609 AK5: no notice for a refused step (locked, too long) beyond its own', async () => {
	const locked = await open({ items: [chrono({ lock: { by: 'pidbob', name: 'Bob' } }), event(1, '2017', 'above', 'A')] })
	assert.equal(locked.s.setChronoDate(ID('E1'), 'at', '2035'), false)
	assert.deepEqual(locked.notes, [])
	const long = await open({ items: [chrono({}, { start: '2016-01-01', unit: 'day', scale: 'even' }), event(1, '2016-01-05', 'above', 'A')] })
	assert.equal(long.s.setChronoDate(ID('E1'), 'at', '2999-01-01'), false)
	assert.deepEqual(long.notes.map((x) => x.hook), ['ch-long'])
})

/** (Job 622) Logarithmic lines that reach 99 years back from 2000 (two powers of ten): version 1 and version 2. */
const LOGS = [
	['v1', { w: 320 }, { start: '2016', unit: 'year', scale: 'log', ref: '2000' }],
	['v2', { w: 352, h: 420 }, { start: '2016', unit: 'year', scale: 'log', ref: '2000', v: 2 }],
]
/** The years of a notice "Line now reaches … years": its number as written ("13,000"). */
const yearsIn = (text) => Number(text.match(/([\d,.]+) years/)[1].replace(/[,.]/g, ''))
const reachOf = (h) => logReach(live(h).data.ch, live(h).w)

test('job 622 AK1, AK3: a date typed before the left end of a logarithmic line: "Line now reaches back … years" for 8 s; its "Undo" takes date and reach back in one step', async () => {
	for (const [v, box, ch] of LOGS) {
		const h = await open({ items: [chrono(box, ch), event(1, '1990', 'above', 'A'), event(2, '1950', 'below', 'B')] })
		assert.ok(Math.abs(reachOf(h).back - 99) < 1e-6, v)
		const before = [live(h).x, live(h).w, structuredClone(live(h).data.ch), live(h, ID('E2')).data.at, live(h, ID('E2')).x]
		assert.equal(h.s.setChronoDate(ID('E2'), 'at', '-10000'), true)
		await opsAfter(h, 0)
		assert.equal(h.notes.length, 1, v)
		const n = h.notes[0]
		assert.deepEqual([n.hook, n.timeout, n.action.label], ['ch-back', 8000, 'Undo'], v)
		assert.match(n.text, /^Line now reaches back [\d,]+ years$/)
		const years = yearsIn(n.text)
		const back = reachOf(h).back
		// (round 1) the years of the typed date (10,000 BC from 2000: 11,999), not the reach with its room
		assert.equal(years, 12000, v + ': ' + n.text)
		assert.ok(years <= back && back < 20000, v + ': the line reaches ' + back)
		assert.equal(h.s.undoStack.done.length, 1)
		n.action.onClick()
		await opsAfter(h, 0)
		assert.deepEqual([live(h).x, live(h).w, live(h).data.ch, live(h, ID('E2')).data.at, live(h, ID('E2')).x], before, v + ': Undo, all as before')
		// after another own step the notice's Undo takes nothing back
		assert.equal(h.s.setChronoDate(ID('E2'), 'at', '-10000'), true)
		assert.equal(h.s.setChronoDate(ID('E1'), 'at', '1991'), true)
		await opsAfter(h, 0)
		assert.equal(h.notes.length, 2, 'a date inside the line: no notice')
		const done = h.s.undoStack.done.length
		h.notes[1].action.onClick()
		await opsAfter(h, 0)
		assert.deepEqual([h.s.undoStack.done.length, live(h, ID('E1')).data.at, live(h, ID('E2')).data.at], [done, '1991', '-10000'])
	}
})

test('job 622 AK2: a date typed after the right end (an event, the end of a period): "Line now reaches … years into the future"', async () => {
	for (const [v, box, ch] of LOGS) {
		const h = await open({ items: [chrono(box, ch), event(1, '1990', 'above', 'A'), period(1, '1960', '1980', 'P')] })
		assert.equal(reachOf(h).ahead, 0, v)
		assert.equal(h.s.setChronoDate(ID('E1'), 'at', '2100'), true)
		await opsAfter(h, 0)
		assert.equal(h.notes.length, 1, v)
		assert.deepEqual([h.notes[0].hook, h.notes[0].timeout, h.notes[0].action.label], ['ch-ahead', 8000, 'Undo'])
		assert.match(h.notes[0].text, /^Line now reaches [\d,]+ years into the future$/)
		let years = yearsIn(h.notes[0].text)
		// (round 1) the 100 years of the date, though the area with half the card reaches several hundred
		assert.equal(years, 100, v + ': ' + h.notes[0].text)
		assert.ok(reachOf(h).ahead > 300, v + ': ' + reachOf(h).ahead)
		assert.equal(h.s.setChronoDate(ID('P1'), 'to', '3000'), true)
		await opsAfter(h, 0)
		assert.equal(h.notes.length, 2, v)
		years = yearsIn(h.notes[1].text)
		assert.equal(h.notes[1].hook, 'ch-ahead')
		assert.equal(years, 1000, v + ': ' + h.notes[1].text)
		assert.ok(years <= reachOf(h).ahead)
		h.notes[1].action.onClick()
		await opsAfter(h, 0)
		assert.equal(live(h, ID('P1')).data.to, '1980')
		// the start of a period typed past its end moves the whole period: the future's notice
		assert.equal(h.s.setChronoDate(ID('P1'), 'from', '4000'), true)
		await opsAfter(h, 0)
		assert.equal(h.notes.length, 3, v)
		assert.equal(h.notes[2].hook, 'ch-ahead')
		assert.ok(yearsIn(h.notes[2].text) >= 2000, h.notes[2].text)
	}
})

test('job 622 AK4: no notice for a date inside the line, for a future area that only grows for the card of an event inside it, on a locked chronology', async () => {
	for (const [v, box, ch] of LOGS) {
		const h = await open({ items: [chrono(box, ch), event(1, '1990', 'above', 'A'), event(2, '1950', 'below', 'B'), event(3, '1970', 'above', 'C')] })
		assert.equal(h.s.setChronoDate(ID('E2'), 'at', '1905'), true)
		await opsAfter(h, 0)
		assert.deepEqual(h.notes, [], v + ': inside the past')
		assert.equal(h.s.setChronoDate(ID('E1'), 'at', '2100'), true)
		await opsAfter(h, 0)
		assert.equal(h.notes.length, 1)
		// the card of 2100 reaches beyond its date: a date between the two lies inside the reach
		const ahead = reachOf(h).ahead
		assert.ok(ahead > 150, v + ': ' + ahead)
		assert.equal(h.s.setChronoDate(ID('E3'), 'at', '2120'), true)
		await opsAfter(h, 0)
		assert.equal(h.notes.length, 1, v + ': inside the future area')
		// a date that makes the line shorter again
		assert.equal(h.s.setChronoDate(ID('E1'), 'at', '2050'), true)
		await opsAfter(h, 0)
		assert.equal(h.notes.length, 1, v + ': a shorter reach says nothing')
		const locked = await open({ items: [chrono({ ...box, lock: { by: 'pidbob', name: 'Bob' } }, ch), event(1, '1990', 'above', 'A')] })
		assert.equal(locked.s.setChronoDate(ID('E1'), 'at', '-10000'), false)
		assert.deepEqual(locked.notes, [])
	}
})

test('job 622 AK6: the years of the notice are rounded down to two digits, at least 1; one year reads in the singular', async () => {
	assert.deepEqual([13480, 13000, 999, 100, 99.9, 10, 9.99, 1.2, 0.4, 0, 1234567].map(reachYears), [13000, 13000, 990, 100, 99, 10, 9, 1, 1, 1, 1200000])
	// (round 1) the notice: the years of the date rounded to two digits, never more than the reach
	assert.deepEqual([[11999, 13480], [100, 762], [73.06, 400], [12600, 12400], [0.3, 5], [1.4, 1.2], [1049, 5000], [2026.9, 1e5]].map(([d, r]) => noticeYears(d, r)), [12000, 100, 73, 12000, 1, 1, 1000, 2000])
	// an event one year ahead with a narrow card: the area reaches about a year
	const h = await open({ items: [chrono({ w: 320 }, { start: '2016', unit: 'year', scale: 'log', ref: '2000' }), period(1, '1960', '1980', 'P')] })
	assert.equal(h.s.setChronoDate(ID('P1'), 'to', '2001'), true)
	await opsAfter(h, 0)
	assert.ok(reachOf(h).ahead < 2, String(reachOf(h).ahead))
	assert.deepEqual(h.notes.map((x) => [x.text, x.hook]), [['Line now reaches 1 year into the future', 'ch-ahead']])
})

test('job 609 round 1: a date typed inside a "lens" line that dissolves a magnifier moves the date at the line\'s end, but says nothing; one past the end does', async () => {
	for (const [ch, ds, far] of [
		[{ start: '2020-01-01', unit: 'day', scale: 'lens' }, ['2020-01-03', '2020-01-04', '2020-01-05', '2020-01-20'], '2020-03-15'],
		[{ start: '2016', unit: 'year', scale: 'lens' }, ['2017', '2018', '2019', '2024'], '2040'],
	]) {
		const h = await open({ items: [chrono({}, ch), ...ds.map((d, i) => event(i + 1, d, i % 2 ? 'below' : 'above', 'E' + i)), event(7, ds[1], 'above', 'x'), event(8, ds[1], 'above', 'y'), event(9, ds[0], 'above', 'z')] })
		let moved = 0
		for (const [n, d] of [[1, ds[1]], [3, ds[1]], [1, ds[2]], [3, ds[0]], [7, ds[2]], [8, ds[0]], [9, ds[2]]]) {
			const before = lastLabel(h)
			h.s.setChronoDate(ID('E' + n), 'at', d)
			await opsAfter(h, 0)
			if (lastLabel(h) !== before) moved++
		}
		assert.ok(moved >= 1, ch.unit + ': the date at the end of the line moved without a date typed past it')
		assert.deepEqual(h.notes, [], ch.unit)
		assert.equal(h.s.setChronoDate(ID('E1'), 'at', far), true)
		await opsAfter(h, 0)
		assert.deepEqual(h.notes.map((x) => [x.text, x.hook]), [['Line extended to ' + lastLabel(h), 'ch-grown']], ch.unit)
	}
})

test('job 609 round 2: a line that does not end on a whole unit (its frame some pixels wider): a release on "Extend line" and a date typed past the end still say "Line extended to"', async () => {
	for (const extra of [3, 6, 20]) {
		const h = await open({ items: [chrono({ w: 1056 + extra, h: 420 }, { start: '2020-01-01', unit: 'month', scale: 'even', v: 2 }), event(1, '2020-03-10', 'above', 'a'), event(2, '2020-06-10', 'below', 'b')] })
		const b = live(h, ID('E2'))
		cb(h).onActivity({ kind: 'drag', active: true })
		cb(h).onIntent({ type: 'chronoZone', id: ID('E2'), chrono: F, origin: { x: b.x, y: b.y, parent: F } })
		await opsAfter(h, 0)
		assert.deepEqual(h.notes.map((x) => [x.text, x.hook]), [['Line extended to ' + lastLabel(h), 'ch-grown']], 'zone, ' + extra + ' px: ' + live(h, ID('E2')).data.at)
		assert.equal(live(h, ID('E2')).data.at, '2021-01-01')
		assert.equal(h.s.setChronoDate(ID('E1'), 'at', '2020-12-28'), true)
		await opsAfter(h, 0)
		assert.equal(h.notes.length, 1, 'a date inside the line, before its last event: nothing')
		assert.equal(h.s.setChronoDate(ID('E1'), 'at', '2021-09-09'), true)
		await opsAfter(h, 0)
		assert.deepEqual([h.notes.length, h.notes[1].text], [2, 'Line extended to ' + lastLabel(h)], 'typed past the end, ' + extra + ' px')
	}
})

/** (Job 626) The line right under the upper row. */
const L6 = TOP_PLAIN + EV_ABOVE + CARD_H
/** (Job 626) As laid out before: the period a band on the line, an event's card below starting 60 under it. */
const bandBoard = (lock = null) => {
	const h = L6 + EV_BELOW + CARD_H + BOTTOM_PAD
	return [
		chrono({ h, data: { title: 'History', ch: { start: '2016', unit: 'year', scale: 'even' }, chLine: { y: L6, h } } }),
		event(1, '2018', 'above', 'A', { x: 160 - HALF, y: L6 - EV_ABOVE - CARD_H, w: CARD_W, h: EV_ABOVE + CARD_H }),
		event(2, '2022', 'below', 'B', { x: 480 - HALF, y: L6, w: CARD_W, h: EV_BELOW + CARD_H }),
		period(1, '2017', '2023', 'P', { x: 80, y: L6 - 14, w: 480, h: 28, lock }),
	]
}
const boxOf = (it) => [it.x, it.y, it.w, it.h]

test('job 626 AK5, AK6: an old chronology shows its band as a bracket and writes nothing; the first change saves what moved for it in the same step; undo takes the change back, the look stays', async () => {
	const h = await open({ Model: SceneModel, items: bandBoard() })
	await h.clock.advance(1000)
	assert.deepEqual(h.tr.calls.flatMap((b) => b.ops ?? []), [], 'nothing written on load')
	assert.deepEqual(boxOf(h.model.get(ID('P1'))), [80, L6 + BRACKET_Y - 10, 480, 20])
	assert.equal(h.model.get(ID('E2')).h, EV_BELOW_ROWS + CARD_H)
	assert.deepEqual(boxOf(live(h, ID('P1'))), [80, L6 - 14, 480, 28], 'stored as before')
	const world = () => live(h).y + lineYOf(live(h).data, live(h).h)
	const line = world()
	const n = h.tr.calls.length
	assert.equal(h.s.setChronoDate(ID('E1'), 'at', '2019'), true)
	await opsAfter(h, n)
	const ly = () => lineYOf(live(h).data, live(h).h)
	assert.deepEqual([live(h, ID('P1')).y, live(h, ID('P1')).h], [ly() + BRACKET_Y - 10, 20])
	assert.deepEqual([live(h, ID('E2')).y, live(h, ID('E2')).h], [ly(), EV_BELOW_ROWS + CARD_H])
	assert.ok(live(h).h >= ly() + EV_BELOW_ROWS + CARD_H + BOTTOM_PAD)
	assert.equal(world(), line, 'the line stays in the world')
	for (const id of [F, ID('P1'), ID('E1'), ID('E2')]) assert.deepEqual(boxOf(h.model.get(id)), boxOf(live(h, id)), id)
	assert.equal(h.s.undoStack.done.length, 1)
	h.s.undo()
	await opsAfter(h, n)
	assert.equal(live(h, ID('E1')).data.at, '2018')
	assert.equal(world(), line)
	assert.deepEqual([live(h, ID('P1')).y, live(h, ID('P1')).h], [ly() + BRACKET_Y - 10, 20], 'still a bracket')
	for (const id of [F, ID('P1'), ID('E1'), ID('E2')]) assert.deepEqual(boxOf(h.model.get(id)), boxOf(live(h, id)), id)
})

test('job 626 AK5: a viewer sees the bracket, nothing goes out', async () => {
	const h = await open({ Model: SceneModel, items: bandBoard(), me: { ...ALICE, role: 'view', mod: false, source: 'share' } })
	await h.clock.advance(2000)
	assert.equal(h.model.get(ID('P1')).y, L6 + BRACKET_Y - 10)
	assert.equal(h.s.setChronoDate(ID('E1'), 'at', '2019'), false)
	assert.deepEqual(h.tr.calls.flatMap((b) => b.ops ?? []), [])
})

test('job 626 AK6: a locked band shows as a bracket and does not stop a change beside it; its stored box stays', async () => {
	const h = await open({ Model: SceneModel, items: bandBoard({ pid: ALICE.pid, name: ALICE.name, at: T0 }) })
	assert.equal(h.model.get(ID('P1')).y, L6 + BRACKET_Y - 10)
	const n = h.tr.calls.length
	assert.equal(h.s.setChronoDate(ID('E1'), 'at', '2019'), true)
	await opsAfter(h, n)
	assert.equal(live(h, ID('E1')).data.at, '2019')
	assert.equal(h.model.get(ID('P1')).y, lineYOf(h.model.get(F).data, h.model.get(F).h) + BRACKET_Y - 10)
	assert.equal(h.model.get(ID('P1')).h, 20)
})

test('job 626: a change of somebody else in an old chronology does not move what is being dragged', async () => {
	const h = await open({ Model: SceneModel, items: bandBoard() })
	h.model.moveLocal([ID('E1')], 33, 5)
	const at = boxOf(h.model.get(ID('E1')))
	h.srv.apply([{ o: 'patch', id: ID('P1'), p: { 'data.text': 'New name' } }, { o: 'patch', id: ID('E2'), p: { 'data.text': 'C' } }])
	await h.clock.advance(5000)
	assert.equal(h.model.get(ID('P1')).data.text, 'New name')
	assert.equal(h.model.get(ID('P1')).y, L6 + BRACKET_Y - 10)
	assert.deepEqual(boxOf(h.model.get(ID('E1'))), at)
})

for (const own of [true, false]) {
	test('job 626 round 4: after the first change an old chronology keeps nothing of its old state; its period deleted ' + (own ? 'here' : 'by somebody else') + ', the board shows what the server has, and the next change saves the right heights', async () => {
		const h = await open({ Model: SceneModel, items: bandBoard() })
		const ids = [F, ID('P1'), ID('E1'), ID('E2')]
		const same = (what) => {
			for (const id of ids.filter((i) => h.srv.live.has(i))) {
				const it = live(h, id)
				assert.deepEqual([boxOf(h.model.stored(id)), h.model.stored(id).data], [boxOf(it), it.data], what + ', stored: ' + id)
				assert.deepEqual([boxOf(h.model.get(id)), h.model.get(id).data], [boxOf(it), it.data], what + ', shown: ' + id)
			}
		}
		assert.equal(h.s.setChronoDate(ID('E1'), 'at', '2019'), true)
		await opsAfter(h, 0)
		same('the date changed')
		if (own) {
			h.s.select([ID('P1')])
			h.s.deleteSelection()
		} else {
			h.srv.apply([{ o: 'remove', id: ID('P1') }])
		}
		await h.clock.advance(5000)
		assert.deepEqual([h.srv.live.has(ID('P1')), h.model.has(ID('P1'))], [false, false])
		same('the period deleted')
		assert.equal(h.s.setChronoDate(ID('E1'), 'at', '2020'), true)
		await h.clock.advance(5000)
		same('the next change')
		const f = live(h)
		const b = live(h, ID('E2'))
		assert.deepEqual([b.y, b.h], [lineYOf(f.data, f.h), EV_BELOW + CARD_H], 'no bracket: the card below at its place without one')
		assert.ok(b.y + b.h <= f.h, 'the card inside the frame')
	})
}

test('job 626 round 4: in an old chronology a refused drag shows the items where they were, the period and the card below too', async () => {
	const h = await open({ Model: SceneModel, items: bandBoard() })
	h.srv.apply([{ o: 'patch', id: F, p: { lock: { pid: ALICE.pid, name: ALICE.name, at: T0 } } }])
	await h.clock.advance(5000)
	for (const id of [ID('P1'), ID('E2')]) {
		const at = boxOf(h.model.get(id))
		h.model.moveLocal([id], 33, 5)
		assert.notDeepEqual(boxOf(h.model.get(id)), at)
		cb(h).onIntent({ type: 'move', ids: [id], dx: 33, dy: 5, origin: new Map([[id, { x: at[0], y: at[1], parent: F }]]) })
		await h.clock.advance(1000)
		assert.deepEqual(boxOf(h.model.get(id)), at, id)
	}
})

for (const [what, steps] of [
	['the period deleted, undo', [[ID('P1')], 'undo']],
	['the period deleted, undo, redo, undo', [[ID('P1')], 'undo', 'redo', 'undo']],
	['the card below deleted, undo, the period deleted', [[ID('E2')], 'undo', [ID('P1')]]],
	['the card below deleted, undo, the period deleted, undo', [[ID('E2')], 'undo', [ID('P1')], 'undo']],
	['the whole chronology deleted, undo', [[F], 'undo']],
	['the whole chronology deleted, undo, the period deleted', [[F], 'undo', [ID('P1')]]],
	['the frame around it deleted, undo', [[ID('F2')], 'undo']],
]) {
	test('job 626 round 6: an old chronology, ' + what + ': the card below lies under the bracket and in the frame, as after a reload', async () => {
		const outer = chrono({ id: ID('F2'), x: -50, y: -50, w: 1200, h: 900, z: 'Zz', data: { title: 'Outer' } })
		const h = await open({ Model: SceneModel, items: [outer, ...bandBoard().map((it) => (it.id === F ? { ...it, parent: ID('F2'), x: 50, y: 50 } : it))] })
		const stored = structuredClone([...h.srv.live.values()].map((it) => [it.id, boxOf(it), it.parent, it.data]).sort())
		for (const step of steps) {
			if (Array.isArray(step)) {
				h.s.select(step)
				h.s.deleteSelection()
				await h.clock.advance(5000)
				for (const id of step) assert.equal(h.srv.live.has(id), false, 'deleted: ' + id)
			} else {
				h.s[step]()
				await h.clock.advance(5000)
			}
		}
		const fresh = new SceneModel()
		fresh.load(structuredClone([...h.srv.live.values()]))
		for (const id of h.srv.live.keys()) {
			assert.deepEqual([boxOf(h.model.get(id)), h.model.get(id).data], [boxOf(fresh.get(id)), fresh.get(id).data], 'as after a reload: ' + id)
			assert.deepEqual(boxOf(h.model.stored(id)), boxOf(live(h, id)), 'stored: ' + id)
		}
		if (steps.at(-1) === 'undo') assert.deepEqual([...h.srv.live.values()].map((it) => [it.id, boxOf(it), it.parent, it.data]).sort(), stored, 'undo: the server has what it had')
		const f = h.model.get(F)
		const card = h.model.get(ID('E2'))
		const bottom = card.y + card.h
		assert.ok(bottom + BOTTOM_PAD <= f.h, 'the card in the frame: ' + bottom + ' of ' + f.h)
		if (h.model.has(ID('P1'))) {
			const b = h.model.get(ID('P1'))
			assert.deepEqual([b.y, b.h], [lineYOf(f.data, f.h) + BRACKET_Y - 10, 20], 'a bracket')
			assert.ok(bottom - CARD_H >= b.y + b.h, 'the card under the bracket: ' + (bottom - CARD_H) + ' ' + (b.y + b.h))
		}
	})
}

/** (Job 626 round 7) As bandBoard, in a frame of the least height with its line in the middle; a third event above. */
const leastBoard = (locked = null) => [
	chrono(),
	event(1, '2018', 'above', 'A', { x: 160 - HALF, y: 180 - EV_ABOVE - CARD_H, w: CARD_W, h: EV_ABOVE + CARD_H }),
	event(2, '2022', 'below', 'B', { x: 480 - HALF, y: 180, w: CARD_W, h: EV_BELOW + CARD_H }),
	event(3, '2024', 'above', 'C', { x: 640 - HALF, y: 180 - EV_ABOVE - CARD_H, w: CARD_W, h: EV_ABOVE + CARD_H }),
	period(1, '2017', '2023', 'P', { x: 80, y: 166, w: 480, h: 28 }),
].map((it) => (it.id === locked ? { ...it, lock: { by: ALICE.pid, name: ALICE.name, at: T0 } } : it))
/** The card below lies under the bracket and in the frame, everything shows as after a reload. */
const settled = (h, what) => {
	const fresh = new SceneModel()
	fresh.load(structuredClone([...h.srv.live.values()]))
	for (const id of h.srv.live.keys()) assert.deepEqual([boxOf(h.model.get(id)), h.model.get(id).data], [boxOf(fresh.get(id)), fresh.get(id).data], what + ', as after a reload: ' + id)
	const f = h.model.get(F)
	const b = h.model.get(ID('P1'))
	const card = h.model.get(ID('E2'))
	const L = lineYOf(f.data, f.h)
	assert.deepEqual([b.y, b.h], [L + BRACKET_Y - 10, 20], what + ': a bracket')
	assert.deepEqual([card.y, card.h], [L, EV_BELOW_ROWS + CARD_H], what + ': the card under it')
	assert.ok(card.y + card.h + BOTTOM_PAD <= f.h, what + ': the card in the frame')
}

for (const [name, board] of [['high', bandBoard], ['of the least height', leastBoard]]) {
	test('job 626 round 7: an old chronology ' + name + ': a card below deleted, another date changed, undo twice: the card lies under the bracket', async () => {
		const h = await open({ Model: SceneModel, items: board() })
		h.s.select([ID('E2')])
		h.s.deleteSelection()
		await h.clock.advance(5000)
		assert.equal(h.s.setChronoDate(ID('E1'), 'at', '2019'), true)
		await h.clock.advance(5000)
		for (const left of [1, 0]) {
			h.s.undo()
			await h.clock.advance(5000)
			assert.equal(h.s.undoStack.done.length, left)
		}
		assert.equal(live(h, ID('E2')).h, EV_BELOW + CARD_H, 'stored as it was')
		settled(h, 'undo twice')
	})
}

for (const [what, id] of [['a card above', ID('E1')], ['a card below', ID('E2')], ['the period', ID('P1')]]) {
	test('job 626 round 7: an old chronology of the least height, ' + what + ' locked: changes beside it go, one after the other, and it stays where it shows', async () => {
		const h = await open({ Model: SceneModel, items: leastBoard(id) })
		const world = () => [h.model.abs(id).x, h.model.abs(id).y, h.model.get(id).w, h.model.get(id).h]
		const was = world()
		const raw = boxOf(live(h, id))
		for (const at of ['2025', '2026', '2025']) {
			assert.equal(h.s.setChronoDate(ID('E3'), 'at', at), true, at)
			await h.clock.advance(5000)
			assert.deepEqual(world(), was, at)
			settled(h, at)
		}
		assert.ok(h.s.chrono.chronoCreate(F, 'chEvent', { at: '2026' }), 'an event added')
		await h.clock.advance(5000)
		assert.deepEqual(world(), was)
		assert.deepEqual(boxOf(live(h, id)), raw, 'not written')
		assert.deepEqual(h.infos.filter((i) => i[1] === 'ch-locked'), [])
		settled(h, 'added')
		// unlocked: the next change saves it as it shows
		h.s.select([id])
		h.s.unlockSelection()
		assert.equal(h.s.setChronoDate(ID('E3'), 'at', '2024'), true)
		await h.clock.advance(5000)
		assert.deepEqual(boxOf(live(h, id)), boxOf(h.model.get(id)))
		settled(h, 'unlocked')
	})
}

test('job 626 round 7: somebody else changes an old chronology while its card below is dragged: the card keeps its way and comes to its place', async () => {
	const h = await open({ Model: SceneModel, items: leastBoard() })
	const id = ID('E2')
	const at = boxOf(h.model.get(id))
	h.model.moveLocal([id], 33, 5)
	h.srv.apply([{ o: 'remove', id: ID('P1') }])
	await h.clock.advance(5000)
	assert.deepEqual([h.model.get(id).x, h.model.get(id).y], [at[0] + 33, at[1] + 5])
	h.model.moveLocal([id], -33, -5)
	assert.deepEqual(boxOf(h.model.get(id)), boxOf(live(h, id)), 'back: as stored')
})

/**
 * (Job 627) A release on the zone as the scene reports it: the item still counts as dragged while the intent runs, so
 * the model takes its new dates only after it (BoardSession flushVisible).
 */
function dropOnZone(h, id, side, o) {
	const scene = h.s.scene
	cb(h).onActivity({ kind: 'drag', active: true, ids: [id] })
	scene.active.add(id)
	cb(h).onIntent({ type: 'chronoZone', id, chrono: F, side, origin: { x: o.x, y: o.y, parent: F } })
	scene.active.delete(id)
	cb(h).onActivity({ kind: 'drag', active: false, ids: [id] })
}

test('job 627: released right of the line, an event that was not the last one: the notice too', async () => {
	const h = await open({ items: [chrono(), event(1, '2017', 'above', 'A'), event(2, '2020', 'below', 'B')] })
	dropOnZone(h, ID('E1'), 'end', live(h, ID('E1')))
	await opsAfter(h, 0)
	assert.deepEqual(h.notes.map((x) => x.text), ['Line extended to ' + lastLabel(h)])
})

test('job 627: a released item that would lie out of the view on the left comes back to where it was released; in the view, and on the right, the camera stays', async () => {
	for (const side of ['start', 'end']) {
		for (const [uw, moves] of [[80, false], [900, side === 'start']]) {
			const h = await open({ items: [chrono({ w: 96 + 4 * uw, h: 420, data: { title: 'H', ch: { start: '1989-09-01', unit: 'month', scale: 'lens', v: 2 }, chUnitW: { u: 'month', w: uw } } }), event(1, '1989-10-10', 'above', 'A'), event(2, '1989-11-09', 'below', 'B')] })
			const id = ID('E1')
			// where the drag holds it: at the end of the line it stopped at, 200 world px inside the view
			const o = { ...live(h, id) }
			h.model.moveLocal([id], (side === 'start' ? 48 : 48 + 4 * uw) - 80 - o.x, 0)
			const was = h.model.abs(id).x
			h.scene.setCamera({ x: was - (side === 'start' ? 200 : 900), y: -100, scale: 1 })
			h.scene.screenToWorld = (x, y) => ({ x: h.scene.camera.x + x, y: h.scene.camera.y + y })
			const cam0 = h.scene.getCamera()
			dropOnZone(h, id, side, o)
			await opsAfter(h, 0)
			const cam1 = h.scene.getCamera()
			const at = live(h).x + live(h, id).x - cam1.x
			assert.ok(at >= 0 && at + live(h, id).w <= 1280, `${side} ${uw}: ${at}`)
			if (moves) assert.ok(Math.abs(at - (was - cam0.x)) < 0.02, `${side}: ${at} ${was - cam0.x}`)
			else assert.deepEqual(cam1, cam0, side)
		}
	}
})

test('job 627 AK2, AK4: released on the zone left of the frame: the line starts one unit earlier, the notice "Line now starts …", one undo step', async () => {
	for (const [unit, start, [a, b], want, text] of [
		['year', '2016', ['2018', '2020'], '2015', 'Line now starts in 2015'],
		['month', '1989-09-01', ['1989-10-10', '1989-11-09'], '1989-08-01', 'Line now starts on ' + chLabel('1989-08-01')],
	]) {
		for (const scale of ['even', 'lens']) {
			const h = await open({ items: [chrono({ w: 1056, h: 420 }, { start, unit, scale, v: 2 }), event(1, a, 'above', 'A'), event(2, b, 'below', 'B')] })
			// laid out once
			assert.equal(h.s.setChronoDate(ID('E1'), 'at', unit === 'year' ? '2017' : '1989-10-11'), true)
			await opsAfter(h, 0)
			const state = () => structuredClone([F, ID('E1'), ID('E2')].map((id) => ({ x: live(h, id).x, y: live(h, id).y, w: live(h, id).w, data: live(h, id).data })))
			const before = state()
			const done = h.s.undoStack.done.length
			const o = live(h, ID('E1'))
			const zone = () => dropOnZone(h, ID('E1'), 'start', o)
			zone()
			await opsAfter(h, 0)
			assert.deepEqual([live(h, ID('E1')).data.at, live(h).data.ch.start, live(h, ID('E2')).data.at], [want, want, b])
			assert.equal(h.s.undoStack.done.length, done + 1)
			assert.deepEqual(h.notes.map((n) => [n.text, n.hook, n.timeout, n.action.label]), [[text, 'ch-earlier', 8000, 'Undo']])
			h.notes[0].action.onClick()
			await opsAfter(h, 0)
			assert.deepEqual(state(), before, 'Undo: all as before')
			// a locked chronology: nothing
			h.srv.live.get(F).lock = { by: 'pidbob', name: 'Bob' }
			h.s.model.get(F).lock = { by: 'pidbob', name: 'Bob' }
			const n = h.tr.calls.length
			zone()
			await opsAfter(h, 0)
			assert.equal(h.tr.calls.slice(n).flatMap((x) => x.ops ?? []).length, 0)
		}
	}
})

test('job 628 AK4: the last event released on the zone left of the frame: the right end stays, "Line now starts in …", one undo step brings all back', async () => {
	for (const scale of ['even', 'lens']) {
		const h = await open({ items: [chrono({ w: 1056, h: 420 }, { start: '2016', unit: 'year', scale, v: 2 }), event(1, '2018', 'above', 'A'), event(2, '2030', 'below', 'B')] })
		// laid out once
		assert.equal(h.s.setChronoDate(ID('E2'), 'at', '2025'), true)
		await opsAfter(h, 0)
		const state = () => structuredClone([F, ID('E1'), ID('E2')].map((id) => ({ x: live(h, id).x, y: live(h, id).y, w: live(h, id).w, data: live(h, id).data })))
		const before = state()
		const end = lastLabel(h)
		const done = h.s.undoStack.done.length
		const said = h.notes.length
		dropOnZone(h, ID('E2'), 'start', live(h, ID('E2')))
		await opsAfter(h, 0)
		assert.deepEqual([live(h, ID('E2')).data.at, live(h).data.ch.start, lastLabel(h)], ['2015', '2015', end])
		assert.equal(h.s.undoStack.done.length, done + 1)
		assert.deepEqual(h.notes.slice(said).map((n) => [n.text, n.hook]), [['Line now starts in 2015', 'ch-earlier']])
		h.notes[said].action.onClick()
		await opsAfter(h, 0)
		assert.deepEqual(state(), before)
	}
})

test('job 630 AK4: the last item gets a typed date before the start: the right end stays, "Line now starts in …", one undo step brings all back', async () => {
	for (const scale of ['even', 'lens']) {
		for (const [last, id, field] of [[event(2, '2030', 'below', 'B'), ID('E2'), 'at'], [period(1, '2022', '2030', 'P'), ID('P1'), 'to']]) {
			const h = await open({ items: [chrono({ w: 1056, h: 420 }, { start: '2016', unit: 'year', scale, v: 2 }), event(1, '2018', 'above', 'A'), last] })
			// laid out once: the line ends by its content
			assert.equal(h.s.setChronoDate(id, field, '2025'), true)
			await opsAfter(h, 0)
			const state = () => structuredClone([F, ID('E1'), id].map((i) => ({ x: live(h, i).x, y: live(h, i).y, w: live(h, i).w, data: live(h, i).data })))
			const before = state()
			const end = lastLabel(h)
			const done = h.s.undoStack.done.length
			const said = h.notes.length
			assert.equal(h.s.setChronoDate(id, field, '2012'), true)
			await opsAfter(h, 0)
			assert.equal(live(h, id).data[field], '2012')
			assert.ok(Number(live(h).data.ch.start) <= 2012)
			assert.equal(lastLabel(h), end, scale + ' ' + field)
			assert.equal(h.s.undoStack.done.length, done + 1)
			assert.deepEqual(h.notes.slice(said).map((n) => [n.text, n.hook]), [['Line now starts in ' + live(h).data.ch.start, 'ch-earlier']])
			h.notes[said].action.onClick()
			await opsAfter(h, 0)
			assert.deepEqual(state(), before)
		}
	}
})

test('job 627 AK3, AK4: released left of a logarithmic line: one step further back, "Line now reaches back … years", "Undo"; a locked event in the way: refused', async () => {
	for (const [v, box, ch] of LOGS) {
		const h = await open({ items: [chrono(box, ch), event(1, '1990', 'above', 'A'), event(2, '1950', 'below', 'B')] })
		const b = live(h, ID('E2'))
		const before = [live(h).x, live(h).w, live(h, ID('E2')).data.at]
		const back = reachOf(h).back
		const zone = () => dropOnZone(h, ID('E2'), 'start', b)
		zone()
		await opsAfter(h, 0)
		assert.ok(Math.abs((reachOf(h).back + 1) / (back + 1) - 10) < 1e-6, v)
		assert.equal(h.notes.length, 1, v)
		assert.equal(h.notes[0].hook, 'ch-back')
		assert.match(h.notes[0].text, /^Line now reaches back (990|1,000) years$/)
		h.notes[0].action.onClick()
		await opsAfter(h, 0)
		assert.deepEqual([live(h).x, live(h).w, live(h, ID('E2')).data.at], before, v)
		for (const m of [h.srv.live, h.s.model]) m.get(ID('E1')).lock = { by: 'pidbob', name: 'Bob' }
		const n = h.tr.calls.length
		zone()
		await opsAfter(h, 0)
		assert.equal(h.tr.calls.slice(n).flatMap((x) => x.ops ?? []).length, 0, v)
		assert.deepEqual([live(h).w, live(h, ID('E2')).data.at], before.slice(1), v)
	}
})

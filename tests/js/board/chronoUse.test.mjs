/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 530 (chronology, step 4: use), the session:
 * - AK1/AK2: a click on the line (intent chCreate) makes an event, a drag a
 *   period; the line grows to reach a date beyond its ends (shift left)
 * - AK3: the keys E and R (intent chAdd): after the selected event, at the
 *   end of the selected period, else today or the middle
 * - AK4: the ends "earlier" and "later" (intent chExtend): the line grows on
 *   that side, the children stay in the world; never in past the children
 * - AK5: ← → (intent chStep): one unit, Shift the end of a period only
 * - AK6/AK7: the event's bar: kind, category (new one with the next colour),
 *   symbol, source (http(s) link only), picture removed; the chronology's
 *   bar: "To", categories added, renamed, recoloured, deleted
 * - AK8: a picture (PNG/JPEG) dropped makes a picture card, another type a notice
 * - locked, view: nothing
 */
import { test, afterEach } from 'node:test'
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

/** A PNG data URI of a few bytes (fits IMAGE_MAX, kept as it is). */
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')

let restore = null
afterEach(() => {
	restore?.()
	restore = null
})

/** A browser picture decoder for node: a PNG 400 × 300, anything else not a picture. */
function fakeImage() {
	const had = { Image: globalThis.Image, document: globalThis.document }
	globalThis.Image = class {
		set src(v) {
			const ok = v.startsWith('data:image/png;base64,iVBOR')
			this.naturalWidth = ok ? 400 : 0
			this.naturalHeight = ok ? 300 : 0
			queueMicrotask(() => (ok ? this.onload?.() : this.onerror?.()))
		}
	}
	globalThis.document = globalThis.document ?? {}
	restore = () => {
		globalThis.Image = had.Image
		if (had.document === undefined) delete globalThis.document
	}
}

test('AK1: a click on the line makes an event there, a drag a period (dates in order); one undo step, selected, editor open', async () => {
	const h = await open()
	intent(h, { type: 'chCreate', id: F, kind: 'chEvent', at: '2020' })
	const e = puts(await opsAfter(h, 0))[0]
	assert.deepEqual([e.p.data.kind, e.p.data.at, e.p.parent], ['chEvent', '2020', F])
	assert.equal(e.p.x + e.p.w / 2, yx(2020), 'its point on the date')
	assert.deepEqual(h.s.selection, [e.id])
	assert.deepEqual(h.scene.callsOf('openTextEditor').at(-1)[1], e.id)
	assert.equal(h.s.undoStack.done.length, 1)
	intent(h, { type: 'chCreate', id: F, kind: 'chPeriod', from: '2024', to: '2021' })
	const p = puts(await opsAfter(h, 0)).at(-1)
	assert.deepEqual([p.p.data.kind, p.p.data.from, p.p.data.to, p.p.x, p.p.w], ['chPeriod', '2021', '2024', yx(2021), 3 * 80])
	assert.equal(h.s.undoStack.done.length, 2)
	h.s.undo()
	await opsAfter(h, 0)
	assert.equal(live(h, p.id), undefined, 'undo takes the period back whole')
})

test('AK2: an event beyond the line\'s start grows it to the left: the start moves back, the frame and the children stay in the world', async () => {
	const h = await open({ items: [chrono(), event(1, '2020', { x: yx(2020) - 80 })] })
	intent(h, { type: 'chCreate', id: F, kind: 'chEvent', at: '2012' })
	const ops = await opsAfter(h, 0)
	const e = puts(ops)[0]
	assert.equal(e.p.data.at, '2012')
	const f = live(h)
	assert.ok(yearOf(f.data.ch.start) <= 2012, 'the line starts at 2012 or before: ' + f.data.ch.start)
	assert.ok(f.x < 0 && f.w > 960, 'the frame grew to the left')
	// the first event stays where it was in the world: its point at 2020
	const e1 = live(h, ID('E1'))
	assert.equal(f.x + mid(e1), yx(2020))
	assert.equal(h.s.undoStack.done.length, 1)
})

function yearOf(s) {
	return Number(String(s).slice(0, 4))
}

test('AK2: a date too far for the line (over 100000 wide): a notice, nothing sent', async () => {
	const h = await open({ items: [chrono({}, { start: '2016', unit: 'day', scale: 'even' })] })
	const n = h.tr.calls.length
	intent(h, { type: 'chCreate', id: F, kind: 'chEvent', at: '1500' })
	assert.deepEqual((await opsAfter(h, n)).length, 0)
	assert.deepEqual(h.infos.at(-1)[1], 'ch-long')
})

test('AK3: E after the one selected event (one unit later), R from the end of the selected period (one unit); E without a selection: today on the line, else the middle', async () => {
	const h = await open({ items: [chrono(), event(1, '2018', { x: yx(2018) - 80 }), period(1, '2019', '2021', { x: yx(2019), w: 160 })] })
	intent(h, { type: 'chAdd', id: F, kind: 'chEvent', hint: ID('E1') })
	const e = puts(await opsAfter(h, 0)).at(-1)
	assert.equal(e.p.data.at, '2019')
	intent(h, { type: 'chAdd', id: F, kind: 'chPeriod', hint: ID('P1') })
	const p = puts(await opsAfter(h, 0)).at(-1)
	assert.deepEqual([p.p.data.from, p.p.data.to], ['2021', '2022'])
	const h2 = await open({ items: [chrono({}, { start: '1900', unit: 'year', scale: 'even' })] })
	intent(h2, { type: 'chAdd', id: F, kind: 'chEvent' })
	assert.equal(puts(await opsAfter(h2, 0))[0].p.data.at, '1906', 'today off the line: the middle (6 years in)')
})

test('AK4: "earlier" and "later" grow the line by whole units on that side; the children stay in the world; coming in stops before the first child', async () => {
	const h = await open({ items: [chrono(), event(1, '2020', { x: yx(2020) - 80 })] })
	intent(h, { type: 'chExtend', id: F, side: 'left', k: 2 })
	await opsAfter(h, 0)
	let f = live(h)
	assert.deepEqual([f.data.ch.start, f.x, f.w], ['2014', -160, 960 + 160])
	assert.equal(f.x + mid(live(h, ID('E1'))), yx(2020), 'the event stays')
	intent(h, { type: 'chExtend', id: F, side: 'right', k: 3 })
	await opsAfter(h, 0)
	f = live(h)
	assert.deepEqual([f.data.ch.start, f.x, f.w], ['2014', -160, 960 + 160 + 240])
	// in from the left: at most to the event (2014 → 2020 is 6 units)
	intent(h, { type: 'chExtend', id: F, side: 'left', k: -50 })
	await opsAfter(h, 0)
	f = live(h)
	assert.equal(f.data.ch.start, '2020')
	assert.deepEqual([f.x, live(h, ID('E1')).data.at], [yx(2020), '2020'], 'the line starts at the event, which keeps its date')
	assert.equal(h.s.undoStack.done.length, 3)
	h.s.undo()
	await opsAfter(h, 0)
	assert.equal(live(h).data.ch.start, '2014')
})

test('AK4: a logarithmic line has no "later"; "earlier" adds steps there', async () => {
	const h = await open({ items: [chrono({}, { start: '2016', unit: 'year', scale: 'log' })] })
	const n = h.tr.calls.length
	intent(h, { type: 'chExtend', id: F, side: 'right', k: 1 })
	assert.equal((await opsAfter(h, n)).length, 0)
	intent(h, { type: 'chExtend', id: F, side: 'left', k: 1 })
	await opsAfter(h, n)
	assert.ok(live(h).w > 960)
})

test('AK5: ← → move an event one unit; a period both ends, with Shift its end only (never before its start)', async () => {
	const h = await open({ items: [chrono(), event(1, '2018', { x: yx(2018) - 80 }), period(1, '2019', '2021', { x: yx(2019), w: 160 })] })
	intent(h, { type: 'chStep', id: ID('E1'), dir: 1 })
	await opsAfter(h, 0)
	assert.equal(live(h, ID('E1')).data.at, '2019')
	intent(h, { type: 'chStep', id: ID('P1'), dir: -1 })
	await opsAfter(h, 0)
	assert.deepEqual([live(h, ID('P1')).data.from, live(h, ID('P1')).data.to], ['2018', '2020'])
	intent(h, { type: 'chStep', id: ID('P1'), dir: 1, shift: true })
	await opsAfter(h, 0)
	assert.deepEqual([live(h, ID('P1')).data.from, live(h, ID('P1')).data.to], ['2018', '2021'])
	for (let i = 0; i < 5; i++) intent(h, { type: 'chStep', id: ID('P1'), dir: -1, shift: true })
	await opsAfter(h, 0)
	assert.deepEqual([live(h, ID('P1')).data.from, live(h, ID('P1')).data.to], ['2018', '2018'], 'the end stops at the start')
})

test('AK6: the event\'s bar: kind, a new category (next colour, set on the event), symbol, source; one undo step each; the selection shows them', async () => {
	const h = await open({ items: [chrono(), event(1, '2020', { x: yx(2020) - 80 })] })
	const E = ID('E1')
	h.s.select([E])
	assert.equal(h.s.chronoEdit(E, 'kind', 'big'), true)
	await opsAfter(h, 0)
	assert.equal(live(h, E).data.evKind, 'big')
	assert.equal(h.s.chronoEdit(E, 'cat-new', '  Politics '), true)
	await opsAfter(h, 0)
	assert.deepEqual(live(h).data.ch.cats, [{ id: 'c1', name: 'Politics', color: 'hellblau' }])
	assert.equal(live(h, E).data.cat, 'c1')
	h.s.chronoEdit(F, 'cat-add', 'Science')
	await opsAfter(h, 0)
	assert.deepEqual(live(h).data.ch.cats.at(-1), { id: 'c2', name: 'Science', color: 'tuerkis' })
	assert.equal(h.s.chronoEdit(E, 'cat', 'c2'), true)
	assert.equal(h.s.chronoEdit(E, 'cat', 'c9'), false, 'no such category')
	assert.equal(h.s.chronoEdit(E, 'icon', 'lightbulb'), true)
	assert.equal(h.s.chronoEdit(E, 'icon', 'skull'), false)
	assert.equal(h.s.chronoEdit(E, 'src', ' https://example.org/a?b=1 '), true)
	await opsAfter(h, 0)
	assert.deepEqual([live(h, E).data.cat, live(h, E).data.icon, live(h, E).data.src], ['c2', 'lightbulb', 'https://example.org/a?b=1'])
	h.s.emitSelection()
	const it = h.sels.at(-1).chItem
	assert.deepEqual([it.evKind, it.cat, it.icon, it.src, it.link, it.img], ['big', 'c2', 'lightbulb', 'https://example.org/a?b=1', 'https://example.org/a?b=1', false])
	assert.equal(it.cats.length, 2)
	assert.equal(h.s.chronoEdit(E, 'src', 'x'.repeat(301)), false)
	assert.equal(h.infos.at(-1)[1], 'ch-src-long')
	h.s.chronoEdit(E, 'src', 'javascript:alert(1)')
	await opsAfter(h, 0)
	h.s.emitSelection()
	assert.equal(h.sels.at(-1).chItem.link, null, 'only http(s) is a link')
	h.s.chronoEdit(E, 'icon', 'circle')
	h.s.chronoEdit(E, 'src', '')
	await opsAfter(h, 0)
	assert.deepEqual([live(h, E).data.icon, live(h, E).data.src], [undefined, undefined], 'the default symbol and no source: the fields go')
	const steps = h.s.undoStack.done.length
	h.s.undo()
	await opsAfter(h, 0)
	assert.equal(live(h, E).data.src, 'javascript:alert(1)')
	assert.equal(h.s.undoStack.done.length, steps - 1)
})

test('AK7: the chronology\'s bar: "To" moves the right end (never in past a child), categories renamed, recoloured, deleted (gone from their events)', async () => {
	const h = await open({ items: [chrono({}, { start: '2016', unit: 'year', scale: 'even', cats: [{ id: 'c1', name: 'A', color: 'gelb' }] }), event(1, '2024', { x: yx(2024) - 80 }, { cat: 'c1' })] })
	h.s.select([F])
	assert.equal(h.sels.at(-1).chrono.end, '2028')
	assert.equal(h.s.chronoEdit(F, 'to', '2030'), true)
	await opsAfter(h, 0)
	assert.equal(live(h).w, 960 + 160)
	assert.equal(h.s.chronoEdit(F, 'to', '2018'), false, 'before the event')
	assert.equal(h.infos.at(-1)[1], 'ch-to-outside')
	assert.equal(h.s.chronoEdit(F, 'to', 'soon'), false)
	h.s.chronoEdit(F, 'cat-name', 'c1', 'Art')
	h.s.chronoEdit(F, 'cat-color', 'c1', 'lila')
	await opsAfter(h, 0)
	assert.deepEqual(live(h).data.ch.cats, [{ id: 'c1', name: 'Art', color: 'lila' }])
	h.s.chronoEdit(F, 'cat-delete', 'c1')
	await opsAfter(h, 0)
	assert.equal(live(h).data.ch.cats, undefined)
	assert.equal(live(h, ID('E1')).data.cat, undefined)
	h.s.undo()
	await opsAfter(h, 0)
	assert.equal(live(h, ID('E1')).data.cat, 'c1', 'undo brings both back')
	assert.equal(live(h).data.ch.cats.length, 1)
})

test('AK8: a PNG dropped on the line makes a picture card at that date; on the selected event it becomes its picture; another type: a notice, nothing sent', async () => {
	fakeImage()
	const h = await open({ items: [chrono(), event(1, '2020', { x: yx(2020) - 80 })] })
	const png = new Blob([PNG], { type: 'image/png' })
	assert.equal(await h.s.chronoPicture(null, { chrono: F, at: '2023' }, png), true)
	const e = puts(await opsAfter(h, 0)).at(-1)
	assert.deepEqual([e.p.data.at, e.p.data.evKind, e.p.data.imgR], ['2023', 'image', 750])
	assert.match([].concat(e.p.data.img).join(''), /^data:image\/png;base64,/)
	assert.equal(await h.s.chronoPicture(ID('E1'), null, png), true)
	await opsAfter(h, 0)
	assert.equal(live(h, ID('E1')).data.evKind, 'image')
	h.s.chronoEdit(ID('E1'), 'img-remove')
	await opsAfter(h, 0)
	assert.deepEqual([live(h, ID('E1')).data.img, live(h, ID('E1')).data.evKind], [undefined, undefined])
	const n = h.tr.calls.length
	assert.equal(await h.s.chronoPicture(ID('E1'), null, new Blob(['<svg/>'], { type: 'image/svg+xml' })), false)
	assert.equal(h.infos.at(-1)[1], 'ch-img-type')
	assert.equal(await h.s.chronoPicture(ID('E1'), null, new Blob(['nope'], { type: 'image/png' })), false)
	assert.equal(h.infos.at(-1)[1], 'ch-img-read')
	assert.equal((await opsAfter(h, n)).length, 0)
})

test('locked chronology, locked event, mode view: nothing', async () => {
	const h = await open({ items: [chrono({ lock: { by: 'x' } }), event(1, '2020')] })
	const n = h.tr.calls.length
	intent(h, { type: 'chCreate', id: F, kind: 'chEvent', at: '2020' })
	intent(h, { type: 'chExtend', id: F, side: 'left', k: 1 })
	intent(h, { type: 'chStep', id: ID('E1'), dir: 1 })
	assert.equal(h.s.chronoEdit(ID('E1'), 'kind', 'big'), false)
	assert.equal((await opsAfter(h, n)).length, 0)
	const g = await open({ items: [chrono(), event(1, '2020', { lock: { by: 'x' } })] })
	assert.equal(g.s.chronoEdit(ID('E1'), 'icon', 'star'), false)
	g.s.setClientMode?.('view')
})

test('AK6: a date typed 5 years before the start grows the line, the point on it, one undo step; AK4: a GIF is refused with a notice', async () => {
	const h = await open({ items: [chrono(), event(1, '2020', { x: yx(2020) - 80 })] })
	assert.equal(h.s.setChronoDate(ID('E1'), 'at', '2011'), true)
	await opsAfter(h, 0)
	const f = live(h)
	assert.equal(f.data.ch.start <= '2011', true, f.data.ch.start)
	assert.equal(live(h, ID('E1')).data.at, '2011')
	// (job 550) it starts earlier; its end follows the content (2020 to 2012, at least four units)
	assert.ok(f.x < 0)
	assert.equal(h.s.undoStack.done.length, 1)
	h.s.undo()
	await opsAfter(h, 0)
	assert.deepEqual([live(h).data.ch.start, live(h).x, live(h).w, live(h, ID('E1')).data.at], ['2016', 0, 960, '2020'])
	const n = h.tr.calls.length
	assert.equal(await h.s.chronoPicture(ID('E1'), null, new Blob(['GIF89a'], { type: 'image/gif' })), false)
	assert.equal(h.infos.at(-1)[1], 'ch-img-type')
	assert.equal((await opsAfter(h, n)).length, 0)
})

test('AK8: the chronology\'s bar: Even/Logarithmic, Event and Period as E and R', async () => {
	const h = await open()
	assert.equal(h.s.chronoEdit(F, 'event'), true)
	assert.equal(h.s.chronoEdit(F, 'period'), true)
	const ps = puts(await opsAfter(h, 0))
	assert.deepEqual(ps.map((p) => p.p.data.kind), ['chEvent', 'chPeriod'])
	assert.equal(h.s.chronoEdit(F, 'scale', 'log'), true)
	await opsAfter(h, 0)
	assert.equal(live(h).data.ch.scale, 'log')
	h.s.select([F])
	assert.equal(h.sels.at(-1).chrono.end, null, 'no "To" on a logarithmic line')
	assert.equal(h.s.chronoEdit(F, 'to', '2030'), false)
})

test('job 570 AK3: "Fit to content" shortens a line lengthened by hand to its content, one undo step; locked, mode view: not offered', async () => {
	const h = await open({ items: [chrono(), event(1, '2024', { x: yx(2024) - 80 })] })
	h.s.select([F])
	assert.equal(h.sels.at(-1).chrono.end, '2028')
	assert.equal(h.sels.at(-1).chrono.fit, true, 'the line reaches past 2025 (2024 + 7 days, the next whole year)')
	const n = h.tr.calls.length
	const steps = h.s.undoStack.done.length
	assert.equal(h.s.chronoEdit(F, 'fit', null, null), true)
	const ops = await opsAfter(h, n)
	assert.equal(ops.filter((o) => o.id === F).length, 1)
	assert.equal(h.s.undoStack.done.length, steps + 1, 'one undo step')
	h.s.emitSelection()
	assert.equal(h.sels.at(-1).chrono.end, '2025')
	assert.equal(h.sels.at(-1).chrono.fit, false, 'nothing left to shorten')
	assert.equal(h.s.chronoEdit(F, 'fit', null, null), false, 'a second click sends nothing')
	h.s.undo()
	await opsAfter(h, 0)
	assert.equal(live(h).w, 960)
	h.s.emitSelection()
	assert.deepEqual([h.sels.at(-1).chrono.end, h.sels.at(-1).chrono.fit], ['2028', true])
	// a line that starts and (job 631) ends by its content: nothing to offer
	const e = await open({ items: [chrono(), event(1, '2027', { x: yx(2027) - 80 }), event(2, '2016')] })
	e.s.select([F])
	assert.equal(e.sels.at(-1).chrono.fit, false)
	// locked, mode view, logarithmic: not offered, nothing sent
	const l = await open({ items: [chrono({ lock: { by: 'x' } }), event(1, '2024')] })
	l.s.select([F])
	assert.equal(l.sels.at(-1).chrono.fit, false)
	assert.equal(l.s.chronoFit(F), false)
	const v = await open({ items: [chrono(), event(1, '2024', { x: yx(2024) - 80 })] })
	v.s.clientMode = 'view'
	v.s.select([F])
	assert.equal(v.sels.at(-1).chrono.fit, false)
	assert.equal(v.s.chronoFit(F), false)
	const g = await open({ items: [chrono({}, { start: '1900', unit: 'year', scale: 'log' }), event(1, '2000')] })
	g.s.select([F])
	assert.equal(g.sels.at(-1).chrono.fit, false)
})

test('job 631 AK4: "shorten" at one end (intent chFit) and "Fit to content" at both: one undo step each, dates and places stay', async () => {
	const items = () => [chrono(), event(1, '2019', { x: yx(2019) - 80 }), event(2, '2024', { x: yx(2024) - 80 })]
	const line = (h) => [live(h).data.ch.start, h.s.chronoEnd(h.model.get(F))]
	for (const [run, want] of [
		[(h) => intent(h, { type: 'chFit', id: F, side: 'left' }), ['2019', '2028']],
		[(h) => intent(h, { type: 'chFit', id: F, side: 'right' }), ['2016', '2025']],
		[(h) => h.s.chronoEdit(F, 'fit', null, null), ['2019', '2025']],
	]) {
		const h = await open({ items: items() })
		h.s.select([F])
		const before = [F, ID('E1'), ID('E2')].map((id) => structuredClone(live(h, id)))
		run(h)
		await opsAfter(h, 0)
		assert.deepEqual(line(h), want)
		assert.equal(h.s.undoStack.done.length, 1, 'one undo step')
		assert.deepEqual([live(h, ID('E1')).data.at, live(h, ID('E2')).data.at], ['2019', '2024'])
		const n = h.tr.calls.length
		run(h)
		assert.equal((await opsAfter(h, n)).length, 0, 'a second time nothing')
		h.s.undo()
		await opsAfter(h, 0)
		assert.deepEqual([F, ID('E1'), ID('E2')].map((id) => [live(h, id).x, live(h, id).w, live(h, id).data]), before.map((i) => [i.x, i.w, i.data]))
	}
	// only the left end is too long: offered
	const l = await open({ items: [chrono(), event(1, '2019', { x: yx(2019) - 80 }), event(2, '2027', { x: yx(2027) - 80 })] })
	l.s.select([F])
	assert.equal(l.sels.at(-1).chrono.fit, true)
	assert.equal(l.s.chronoEdit(F, 'fit', null, null), true)
	await opsAfter(l, 0)
	assert.deepEqual(line(l), ['2019', '2028'])
	l.s.emitSelection()
	assert.equal(l.sels.at(-1).chrono.fit, false)
})

test('job 631 AK4: a locked event holds the left end: a notice; "Fit to content" still shortens the right one; locked, mode view: nothing', async () => {
	// as the layout lays them, so a locked card has no reason to move on the right
	const laid = async () => {
		const h = await open({ items: [chrono(), event(1, '2019', { x: yx(2019) - 80 }), event(2, '2024', { x: yx(2024) - 80 })] })
		h.s.chronoExtend(F, 'right', 1)
		await opsAfter(h, 0)
		return [...h.srv.live.values()].map((i) => structuredClone(i.id === ID('E1') ? { ...i, lock: { by: 'x' } } : i))
	}
	const h = await open({ items: await laid() })
	intent(h, { type: 'chFit', id: F, side: 'left' })
	assert.equal((await opsAfter(h, 0)).length, 0)
	assert.equal(h.infos.at(-1)[1], 'ch-locked')
	const said = h.infos.length
	assert.equal(h.s.chronoEdit(F, 'fit', null, null), true)
	await opsAfter(h, 0)
	assert.deepEqual([live(h).data.ch.start, h.s.chronoEnd(h.model.get(F))], ['2016', '2025'])
	assert.equal(h.infos.length, said)
	assert.equal(h.s.chronoEdit(F, 'fit', null, null), false, 'only the left end is left')
	assert.equal(h.infos.at(-1)[1], 'ch-locked')
	for (const [extra, mode] of [[{ lock: { by: 'x' } }, 'edit'], [{}, 'view']]) {
		const v = await open({ items: [chrono(extra), event(1, '2019'), event(2, '2024')] })
		v.s.clientMode = mode
		for (const side of ['left', 'right', null]) assert.equal(v.s.chronoFit(F, side), false)
		assert.equal((await opsAfter(v, 0)).length, 0)
	}
})

test('job 631: the bar of the selected chronology follows the dates others give its events, the frame as it was', async () => {
	const h = await open({ items: [chrono(), event(1, '2019', { x: yx(2019) - 80 }), event(2, '2027', { x: yx(2027) - 80 })] })
	h.s.select([F])
	assert.equal(h.sels.at(-1).chrono.fit, true)
	const other = async (at) => {
		h.srv.apply([{ o: 'patch', id: ID('E1'), p: { 'data.at': at } }])
		await h.clock.advance(10000)
		assert.equal(h.model.get(ID('E1')).data.at, at)
	}
	await other('2016')
	assert.equal(h.sels.at(-1).chrono.fit, false, 'the content fills the line')
	const n = h.sels.length
	await other('2016-03-01')
	assert.equal(h.sels.length, n, 'nothing new to say')
	await other('2018')
	assert.equal(h.sels.at(-1).chrono.fit, true)
})

test('job 582 AK1/AK4: Alt+→ and Alt+← on an event (intent neighbour r, l): the next event one unit later, earlier, in the chronology; one undo step each', async () => {
	const h = await open({ items: [chrono({}, { start: '2016-01-01', unit: 'month', scale: 'even' }), event(1, '2016-05-10', { x: 300 })] })
	const before = structuredClone(live(h))
	intent(h, { type: 'neighbour', id: ID('E1'), side: 'r' })
	const a = puts(await opsAfter(h, 0))
	assert.equal(a.length, 1)
	assert.deepEqual([a[0].p.parent, a[0].p.data.kind, a[0].p.data.at], [F, 'chEvent', '2016-06-10'])
	assert.deepEqual(h.s.selection, [a[0].id])
	assert.deepEqual(h.scene.callsOf('openTextEditor').at(-1).slice(0, 2), ['openTextEditor', a[0].id])
	assert.equal(h.s.undoStack.done.length, 1)
	h.s.undo()
	await opsAfter(h, 0)
	assert.equal(h.srv.live.has(a[0].id), false, 'undo removes it')
	assert.deepEqual(live(h), before, 'and restores the chronology')
	intent(h, { type: 'neighbour', id: ID('E1'), side: 'l' })
	const b = puts(await opsAfter(h, 0)).at(-1)
	assert.deepEqual([b.p.parent, b.p.data.at], [F, '2016-04-10'])
	assert.ok([...h.srv.live.values()].every((it) => it.id === F || it.parent === F), 'nothing outside the chronology')
})

test('job 582 AK2/AK7: ↑ ↓ on an event, any side on a period, a locked chronology: nothing; an event outside a chronology keeps its neighbour', async () => {
	const h = await open({ items: [chrono(), event(1, '2018', { x: yx(2018) - 80 }), period(1, '2019', '2021', { x: yx(2019), w: 160 })] })
	const n = h.tr.calls.length
	for (const side of ['t', 'b']) intent(h, { type: 'neighbour', id: ID('E1'), side })
	for (const side of ['t', 'r', 'b', 'l']) intent(h, { type: 'neighbour', id: ID('P1'), side })
	for (const side of ['t', 'b']) intent(h, { type: 'neighbour', id: ID('E1'), side, connect: { route: 'straight', endCap: 'arrow' } })
	assert.equal((await opsAfter(h, n)).length, 0)
	assert.equal(h.srv.live.size, 3)
	const k = await open({ items: [chrono({ lock: { by: 'x' } }), event(1, '2018', { x: yx(2018) - 80 })] })
	for (const side of ['t', 'r', 'b', 'l']) intent(k, { type: 'neighbour', id: ID('E1'), side })
	assert.equal((await opsAfter(k, 0)).length, 0, 'locked')
	const f = await open({ items: [event(1, '2018', { parent: null, x: 2000, y: 2000 })] })
	intent(f, { type: 'neighbour', id: ID('E1'), side: 'r' })
	const p = puts(await opsAfter(f, 0))
	assert.deepEqual([p.length, p[0].p.x, p[0].p.parent], [1, 2180, null], 'free on the board: as before')
})

test('job 582 AK3: besideDate on a logarithmic line: a point right (later) and left (earlier) of the event; null for a period and for ↑ ↓ of nothing', async () => {
	const { besideDate } = await import('../../../src/model/chronoEdit.js')
	const { xOf } = await import('../../../src/model/chrono.js')
	const ch = { start: '1900', unit: 'year', scale: 'log' }
	const h = await open({ items: [chrono({}, ch), event(1, '1990', { x: 300 }), period(1, '1950', '1960')] })
	const today = '2026-12-09'
	const x = (d) => xOf(ch, d, 960, today)
	const later = besideDate(h.model, F, ID('E1'), 1, today)
	const earlier = besideDate(h.model, F, ID('E1'), -1, today)
	assert.ok(later !== null && x(later) > x('1990'), 'later: ' + later)
	assert.ok(earlier !== null && x(earlier) < x('1990'), 'earlier: ' + earlier)
	assert.equal(besideDate(h.model, F, ID('P1'), 1, today), null)
	assert.equal(besideDate(h.model, F, 'nope', 1, today), null)
	intent(h, { type: 'neighbour', id: ID('E1'), side: 'l' })
	const p = puts(await opsAfter(h, 0))
	assert.deepEqual([p.length, p[0].p.parent, p[0].p.data.kind], [1, F, 'chEvent'])
})

test('job 582 (round 1): a click on "+" right of an event: the next event and a connector to it in one undo step; the new event is panned into view', async () => {
	const h = await open({ items: [chrono(), event(1, '2018', { x: yx(2018) - 80 })] })
	const before = structuredClone([...h.srv.live.values()])
	intent(h, { type: 'neighbour', id: ID('E1'), side: 'r', connect: { route: 'straight', endCap: 'arrow' } })
	const made = puts(await opsAfter(h, 0))
	const n = made.find((o) => o.t === 'shape')
	const c = made.find((o) => o.t === 'connector')
	assert.equal(made.length, 2)
	assert.deepEqual([n.p.parent, n.p.data.kind, n.p.data.at], [F, 'chEvent', '2019'])
	assert.deepEqual([c.p.data.start.item, c.p.data.end.item, c.p.parent], [ID('E1'), n.id, null])
	assert.deepEqual(h.s.selection, [n.id])
	assert.deepEqual(h.scene.callsOf('panIntoView').at(-1), ['panIntoView', n.id])
	assert.equal(h.s.undoStack.done.length, 1, 'one step')
	h.s.undo()
	await opsAfter(h, 0)
	assert.deepEqual([...h.srv.live.values()], before, 'undo: the server as before')
})

// ---- factory job 583: arrow keys in a chronology like in a project plan (intents chStep, chNudge)

const LOG = { start: '2016', unit: 'year', scale: 'log', ref: '2026-06-01' }
const NOTE = { id: ID('N1'), t: 'sticky', x: 3000, y: 40, w: 200, h: 200, r: 0, z: 'n1', parent: null, data: { text: 'n' }, style: {}, group: null, lock: null }
const at = (h, n) => live(h, ID('E' + n)).data.at
const span = (h, n) => [live(h, ID('P' + n)).data.from, live(h, ID('P' + n)).data.to]
/** An arrow key on ids as the scene sends it (intent chNudge). */
const keys = async (h, ids, ux, uy, shift = false) => {
	const m = h.model
	intent(h, { type: 'chNudge', ids, ux, uy, shift, origin: new Map(ids.map((id) => [id, { x: m.get(id).x, y: m.get(id).y, parent: m.get(id).parent ?? null }])) })
	await h.clock.advance(1200)
}

test('job 583 AK2: one event of a logarithmic line: → makes "2019" "2020" (no day date), ← ← "2018"; a period both ends, with Shift its end only', async () => {
	const h = await open({ items: [chrono({}, LOG), event(1, '2019'), period(1, '2000', '2010')] })
	intent(h, { type: 'chStep', id: ID('E1'), dir: 1 })
	await opsAfter(h, 0)
	assert.equal(at(h, 1), '2020')
	intent(h, { type: 'chStep', id: ID('E1'), dir: -1 })
	intent(h, { type: 'chStep', id: ID('E1'), dir: -1 })
	await opsAfter(h, 0)
	assert.equal(at(h, 1), '2018')
	intent(h, { type: 'chStep', id: ID('P1'), dir: 1 })
	await opsAfter(h, 0)
	assert.deepEqual(span(h, 1), ['2001', '2011'], 'both ends by the smaller step: 16 years back go 1 towards the reference')
	intent(h, { type: 'chStep', id: ID('P1'), dir: 1, shift: true })
	await opsAfter(h, 0)
	assert.deepEqual(span(h, 1), ['2001', '2012'])
	assert.equal(live(h, ID('E1')).parent, F)
})

test('job 583 AK3: two events and a period of a month line move one month together, and back; on a logarithmic line each by its step', async () => {
	const ids = [ID('E1'), ID('E2'), ID('P1')]
	const h = await open({ items: [chrono({}, { start: '2024-01-01', unit: 'month', scale: 'even' }), event(1, '2024-02-10'), event(2, '2024-05-31', { x: 300 }), period(1, '2024-03-01', '2024-04-01')] })
	await keys(h, ids, 1, 0)
	assert.deepEqual([at(h, 1), at(h, 2), span(h, 1)], ['2024-03-10', '2024-06-30', ['2024-04-01', '2024-05-01']])
	await keys(h, ids, -1, 0, true)
	assert.deepEqual([at(h, 1), span(h, 1)], ['2024-02-10', ['2024-03-01', '2024-04-01']], 'Shift changes nothing')
	const g = await open({ items: [chrono({}, LOG), event(1, '2019'), event(2, '1926', { x: 300 }), period(1, '-3000', '-2000')] })
	await keys(g, ids, -1, 0)
	assert.deepEqual([at(g, 1), at(g, 2), span(g, 1)], ['2018', '1826', ['-4000', '-3000']])
	await keys(g, ids, 1, 0)
	assert.deepEqual([at(g, 1), at(g, 2), span(g, 1)], ['2019', '1926', ['-3000', '-2000']])
	for (const id of ids) assert.equal(live(g, id).parent, F)
})

test('job 583 AK4: ↑ ↓ on an event, on several and on an event with a note: nothing changes, no op, no undo step', async () => {
	const h = await open({ items: [chrono({}, LOG), event(1, '2019'), event(2, '1990', { x: 300 }), structuredClone(NOTE)] })
	const before = structuredClone([...h.srv.live.values()])
	const n = h.tr.calls.length
	for (const ids of [[ID('E1')], [ID('E1'), ID('E2')], [ID('E1'), NOTE.id]]) {
		await keys(h, ids, 0, 1)
		await keys(h, ids, 0, -1, true)
	}
	assert.equal((await opsAfter(h, n)).length, 0)
	assert.equal(h.s.undoStack.done.length, 0)
	assert.deepEqual([...h.srv.live.values()], before)
	// a wrong direction, no ids, no event among them
	intent(h, { type: 'chNudge', ids: [ID('E1')], ux: 3, uy: 'x', origin: new Map() })
	intent(h, { type: 'chNudge', ids: null, ux: 1, uy: 0 })
	intent(h, { type: 'chNudge', ids: [NOTE.id], ux: 1, uy: 0, origin: new Map([[NOTE.id, { x: 3000, y: 40, parent: null }]]) })
	assert.equal((await opsAfter(h, n)).length, 0)
	assert.equal(h.s.undoStack.done.length, 0)
})

test('job 583 AK5: a series of three → on two events is one undo step; undo brings both dates back', async () => {
	const h = await open({ items: [chrono(), event(1, '2018', { x: yx(2018) - 80 }), event(2, '2020', { x: yx(2020) - 80 })] })
	const ids = [ID('E1'), ID('E2')]
	const origin = new Map(ids.map((id) => [id, { x: h.model.get(id).x, y: h.model.get(id).y, parent: F }]))
	for (let i = 0; i < 3; i++) intent(h, { type: 'chNudge', ids, ux: 1, uy: 0, origin })
	await opsAfter(h, 0)
	assert.deepEqual([at(h, 1), at(h, 2)], ['2021', '2023'])
	assert.equal(h.s.undoStack.done.length, 1)
	h.s.undo()
	await opsAfter(h, 0)
	assert.deepEqual([at(h, 1), at(h, 2)], ['2018', '2020'])
})

test('job 583 AK6: a locked chronology refuses with the notice; an event at the year 9999 stops the other one too; no undo step', async () => {
	const h = await open({ items: [chrono({ lock: { by: 'x' } }), event(1, '2018'), event(2, '2020', { x: 300 })] })
	const n = h.tr.calls.length
	await keys(h, [ID('E1'), ID('E2')], 1, 0)
	assert.equal((await opsAfter(h, n)).length, 0)
	assert.equal(h.infos.at(-1)[1], 'ch-locked')
	const g = await open({ items: [chrono({}, LOG), event(1, '9999'), event(2, '2019', { x: 300 })] })
	const k = g.tr.calls.length
	await keys(g, [ID('E1'), ID('E2')], 1, 0)
	assert.equal((await opsAfter(g, k)).length, 0)
	assert.deepEqual([at(g, 1), at(g, 2), g.s.undoStack.done.length, g.infos.length], ['9999', '2019', 0, 0])
})

test('job 583 risk: events of two chronologies, one of them locked: neither moves; both unlocked: both move in one undo step', async () => {
	const F2 = ID('F2')
	const two = (lock) => [chrono(), event(1, '2018', { x: yx(2018) - 80 }), chrono({ id: F2, x: 0, y: 1000, z: 'a1', lock }), event(2, '2020', { parent: F2, x: yx(2020) - 80 })]
	const h = await open({ items: two({ by: 'x' }) })
	const n = h.tr.calls.length
	await keys(h, [ID('E1'), ID('E2')], 1, 0)
	assert.equal((await opsAfter(h, n)).length, 0)
	assert.deepEqual([at(h, 1), at(h, 2)], ['2018', '2020'])
	const g = await open({ items: two(null) })
	await keys(g, [ID('E1'), ID('E2')], 1, 0)
	assert.deepEqual([at(g, 1), at(g, 2), live(g, ID('E2')).parent], ['2019', '2021', F2])
	assert.equal(g.s.undoStack.done.length, 1)
})

test('job 583 AK7: an event and a note: → moves the event one unit and the note by 1 (Shift: 10), one undo step; a held key lets the line grow, the event stays its child', async () => {
	const h = await open({ items: [chrono(), event(1, '2018', { x: yx(2018) - 80 }), structuredClone(NOTE)] })
	const ids = [ID('E1'), NOTE.id]
	await keys(h, ids, 1, 0)
	assert.deepEqual([at(h, 1), live(h, NOTE.id).x, live(h, NOTE.id).y, live(h, NOTE.id).parent], ['2019', 3001, 40, null])
	assert.equal(h.s.undoStack.done.length, 1)
	await keys(h, ids, -1, 0, true)
	assert.deepEqual([at(h, 1), live(h, NOTE.id).x], ['2018', 2991])
	h.s.undo()
	h.s.undo()
	await opsAfter(h, 0)
	assert.deepEqual([at(h, 1), live(h, NOTE.id).x], ['2018', 3000])
	const origin = new Map([[ID('E1'), { x: h.model.get(ID('E1')).x, y: 60, parent: F }]])
	for (let i = 0; i < 30; i++) intent(h, { type: 'chNudge', ids: [ID('E1'), ID('E1')].slice(0, 1), ux: 1, uy: 0, origin })
	await opsAfter(h, 0)
	assert.deepEqual([at(h, 1), live(h, ID('E1')).parent], ['2048', F])
	assert.ok(live(h).w > 960, 'the line grew')
})

test('job 583: mode view: an arrow key moves nothing', async () => {
	const h = await open({ items: [chrono(), event(1, '2018'), event(2, '2020', { x: 300 })] })
	h.s.clientMode = 'view'
	const n = h.tr.calls.length
	await keys(h, [ID('E1'), ID('E2')], 1, 0)
	assert.equal((await opsAfter(h, n)).length, 0)
})

/** Factory job 633: the stored items as a model, laid out once more without a change. */
function relayout(h) {
	const m = new SceneModel()
	m.load([...h.srv.live.values()].map((it) => structuredClone(it)))
	return layoutOps(m, F, { today: '2026-12-15' })
}

test('job 633 AK1/AK2: a picture dropped on the line gets the size of a picture card at once, above the line; the next layout leaves it where it is', async () => {
	fakeImage()
	const h = await open({ items: [chrono(), event(1, '2020', { x: yx(2020) - 80 })] })
	assert.equal(await h.s.chronoPicture(null, { chrono: F, at: '2023' }, new Blob([PNG], { type: 'image/png' })), true)
	const put = puts(await opsAfter(h, 0)).at(-1)
	const nid = put.id
	const it = live(h, nid)
	const size = eventSize(it.data)
	assert.equal(size.kind, 'image')
	assert.notEqual(size.w, CARD_W)
	assert.equal(it.w, size.w, 'the box has the width of a picture card')
	assert.ok(it.h >= size.h, 'its card fits: ' + it.h + ' ≥ ' + size.h)
	assert.equal(it.data.side, 'above')
	const again = relayout(h).ops.filter((o) => o.id === nid)
	for (const o of again) for (const k of ['x', 'y', 'w', 'h', 'data.side']) assert.equal(o.p[k], undefined, k + ' changes on the next layout: ' + JSON.stringify(o.p))
})

test('job 633 risk: a picture card at the end of the line widens it in the same step; one undo takes card and width back', async () => {
	fakeImage()
	const h = await open({ items: [chrono()] })
	assert.equal(await h.s.chronoPicture(null, { chrono: F, at: '2027' }, new Blob([PNG], { type: 'image/png' })), true)
	const nid = puts(await opsAfter(h, 0)).at(-1).id
	assert.equal(live(h, nid).w, eventSize(live(h, nid).data).w)
	assert.ok(live(h).w > 960 && live(h).data.ch.fw > 0, 'the line got room right of its end: ' + live(h).w)
	assert.deepEqual(relayout(h).ops.filter((o) => o.id === nid || o.id === F), [], 'nothing moves or grows afterwards')
	h.s.undo()
	await opsAfter(h, 0)
	assert.equal(live(h, nid), undefined)
	assert.deepEqual([live(h).w, live(h).data.ch.fw], [960, undefined])
})

// ---- job 638: the button "Category" for one or several events, the order of the categories ----

const CATS = [{ id: 'c1', name: 'Politik', color: 'gelb' }, { id: 'c2', name: 'Kunst', color: 'lila' }]

test('job 638 AK2: two or more events of one chronology give chEvents (common category, \'\' none, null mixed); with another item or another chronology none', async () => {
	const h = await open({ items: [chrono({}, { start: '2016', unit: 'year', scale: 'even', cats: CATS }), event(1, '2018', {}, { cat: 'c1' }), event(2, '2020', {}, { cat: 'c1' }), event(3, '2022')] })
	h.s.select([ID('E1'), ID('E2')])
	let x = h.sels.at(-1).chEvents
	assert.deepEqual([x.ids, x.cat, x.cats.length, x.locked], [[ID('E1'), ID('E2')], 'c1', 2, false])
	h.s.select([ID('E1'), ID('E3')])
	assert.equal(h.sels.at(-1).chEvents.cat, null, 'they differ')
	h.s.select([ID('E3')])
	assert.equal(h.sels.at(-1).chEvents, null, 'one event: chItem')
	assert.equal(h.sels.at(-1).chItem.cat, null)
	h.s.select([ID('E1'), F])
	assert.equal(h.sels.at(-1).chEvents, null, 'with the chronology itself')
})

test('job 638 AK3: chronoCatSet sets the category of two events in one undo step; \'+\' makes a new one for both; \'\' none; a locked one refuses', async () => {
	const h = await open({ items: [chrono({}, { start: '2016', unit: 'year', scale: 'even', cats: CATS }), event(1, '2018', { x: yx(2018) - 80 }, { cat: 'c1' }), event(2, '2022', { x: yx(2022) - 80 })] })
	const both = [ID('E1'), ID('E2')]
	assert.equal(h.s.chronoCatSet(both, 'c2'), true)
	await opsAfter(h, 0)
	assert.deepEqual([live(h, ID('E1')).data.cat, live(h, ID('E2')).data.cat], ['c2', 'c2'])
	assert.equal(h.s.chronoCatSet(both, 'c2'), false, 'nothing changes')
	assert.equal(h.s.chronoCatSet(both, 'c9'), false, 'no such category')
	h.s.undo()
	await opsAfter(h, 0)
	assert.deepEqual([live(h, ID('E1')).data.cat, live(h, ID('E2')).data.cat], ['c1', undefined], 'one step back for both')
	assert.equal(h.s.chronoCatSet(both, '+', '  Wirtschaft '), true)
	await opsAfter(h, 0)
	assert.deepEqual(live(h).data.ch.cats.at(-1), { id: 'c3', name: 'Wirtschaft', color: 'hellblau' })
	assert.deepEqual([live(h, ID('E1')).data.cat, live(h, ID('E2')).data.cat], ['c3', 'c3'])
	assert.equal(h.s.chronoCatSet(both, '+', '   '), false, 'no name')
	assert.equal(h.s.chronoCatSet(both, ''), true)
	await opsAfter(h, 0)
	assert.deepEqual([live(h, ID('E1')).data.cat, live(h, ID('E2')).data.cat], [undefined, undefined])
	const g = await open({ items: [chrono({}, { start: '2016', unit: 'year', scale: 'even', cats: CATS }), event(1, '2018'), event(2, '2020', { lock: { by: 'x' } })] })
	const n = g.tr.calls.length
	assert.equal(g.s.chronoCatSet([ID('E1'), ID('E2')], 'c1'), false)
	assert.equal((await opsAfter(g, n)).length, 0, 'not even the unlocked one')
	assert.equal(g.s.chronoCatSet([ID('E1'), F], 'c1'), false, 'only events')
})

test('job 638 AK3: chronoCatSet in mode view or on a locked chronology sends nothing', async () => {
	const h = await open({ items: [chrono({ lock: { by: 'x' } }, { start: '2016', unit: 'year', scale: 'even', cats: CATS }), event(1, '2018')] })
	const n = h.tr.calls.length
	assert.equal(h.s.chronoCatSet([ID('E1')], 'c1'), false)
	const g = await open({ items: [chrono({}, { start: '2016', unit: 'year', scale: 'even', cats: CATS }), event(1, '2018')] })
	g.s.clientMode = 'view'
	assert.equal(g.s.chronoCatSet([ID('E1')], 'c1'), false)
	assert.equal((await opsAfter(h, n)).length, 0)
})

test('job 638 AK4: cat-move puts a category at another place of the list, one undo step; an unknown id or place nothing', async () => {
	const three = [...CATS, { id: 'c3', name: 'Sport', color: 'orange' }]
	const h = await open({ items: [chrono({}, { start: '2016', unit: 'year', scale: 'even', cats: three }), event(1, '2018', { x: yx(2018) - 80 }, { cat: 'c3' })] })
	assert.equal(h.s.chronoEdit(F, 'cat-move', 'c3', 0), true)
	await opsAfter(h, 0)
	assert.deepEqual(live(h).data.ch.cats.map((c) => c.id), ['c3', 'c1', 'c2'])
	assert.equal(live(h, ID('E1')).data.cat, 'c3', 'its events keep it')
	assert.equal(h.s.chronoEdit(F, 'cat-move', 'c3', 0), false, 'already there')
	assert.equal(h.s.chronoEdit(F, 'cat-move', 'c9', 1), false)
	assert.equal(h.s.chronoEdit(F, 'cat-move', 'c1', 3), false)
	assert.equal(h.s.chronoEdit(F, 'cat-move', 'c1', 1.5), false)
	assert.equal(h.s.chronoEdit(F, 'cat-move', 'c1', 2), true)
	await opsAfter(h, 0)
	assert.deepEqual(live(h).data.ch.cats.map((c) => c.id), ['c3', 'c2', 'c1'])
	h.s.undo()
	await opsAfter(h, 0)
	assert.deepEqual(live(h).data.ch.cats.map((c) => c.id), ['c3', 'c1', 'c2'])
})

test('job 644 AK3: the bar\'s pencil (renameSelected) opens the editor of the one event or period, like Enter; not when it or its chronology is locked, for two, or view-only', async () => {
	const LOCK = { by: 'pidbob0000000001', name: 'Bob' }
	const h = await open({ items: [chrono(), event(1, '2018'), period(1, '2019', '2022'), event(2, '2020', { lock: LOCK })] })
	const opened = () => h.scene.callsOf('openTextEditor').map((c) => c[1])
	h.s.select([ID('E1')])
	assert.equal(h.s.renameSelected(), true)
	h.s.select([ID('P1')])
	assert.equal(h.s.renameSelected(), true)
	assert.deepEqual(opened(), [ID('E1'), ID('P1')])
	h.s.select([ID('E2')])
	assert.equal(h.s.renameSelected(), false, 'a locked event')
	h.s.select([ID('E1'), ID('P1')])
	assert.equal(h.s.renameSelected(), false, 'two')
	h.s.select([F])
	assert.equal(h.s.renameSelected(), true, 'the chronology itself is a frame: its title, as "Rename" before')
	assert.equal(opened().length, 3)
	h.s.destroy()
	const l = await open({ items: [chrono({ lock: LOCK }), event(1, '2018')] })
	l.s.select([ID('E1')])
	assert.equal(l.s.renameSelected(), false, 'a locked chronology')
	assert.equal(l.scene.callsOf('openTextEditor').length, 0)
	l.s.destroy()
})

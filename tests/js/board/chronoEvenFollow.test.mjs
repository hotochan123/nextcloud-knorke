/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
/*
 * Factory job 569 (round 1 of the fresh review): a step that widens an even chronology (wider units) moves the
 * camera of the one who made it, so the new, dragged or changed event stays where it was on the screen and its
 * card and editor are in view; a step that does not widen leaves the camera alone.
 */
import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { BoardSession } from '../../../src/board/BoardSession.js'
import { chronoLine } from '../../../src/model/chronoFrame.js'
import { dateAt, lineEnd, xOf } from '../../../src/model/chrono.js'
import { FakeClock } from '../sync/fakeClock.mjs'
import { FakeScene, ID, RoutedModel, memoryStorage } from './fakes.mjs'

const T0 = 1760100000000
const ALICE = { pid: 'pidalice00000001', name: 'Alice Adler', role: 'owner', guest: false, mod: true, source: 'own' }
const F = ID('F1')
const TODAY = '2026-12-07'

/** A stored chronology at (0, 0): 12 years of 80 from 2016, 360 high. */
function chrono() {
	return { id: F, t: 'frame', x: 0, y: 0, w: 960, h: 360, r: 0, z: 'a0', parent: null, data: { title: 'History', ch: { start: '2016', unit: 'year', scale: 'even' } }, style: { fill: '#ffffff' }, group: null, lock: null }
}

function event(n, at, side = 'above') {
	return { id: ID('E' + n), t: 'shape', x: 0, y: 60, w: 184, h: 142, r: 0, z: 'i' + n, parent: F, data: { kind: 'chEvent', at, side, text: 'E' + n }, style: {}, group: null, lock: null }
}

async function open(items) {
	const clock = new FakeClock(10000)
	const live = new Map(items.map((it) => [it.id, structuredClone(it)]))
	// (job 617) items another participant changed: the next sync brings them
	const remote = []
	let rev = 5
	const tr = {
		kind: 'user',
		async snapshot() {
			return { proto: 2, epoch: 'k3x9a0b2', now: T0, rev, minRev: 0, board: { id: 7, title: 'B', role: 'owner', metaRev: 3, meta: {} }, me: ALICE, items: [...live.values()].map((it) => structuredClone(it)) }
		},
		async sync(body) {
			const out = { rev, items: [], removed: [], presence: {} }
			if (remote.length > 0) {
				out.items = remote.splice(0).map((it) => ({ ...it, rev: ++rev }))
				out.rev = rev
			}
			if (body.ops) out.acks = { seq: body.seq, rev: ++rev, res: body.ops.map(() => 'ok') }
			return out
		},
	}
	const s = new BoardSession({
		container: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }) },
		mode: 'user',
		boardId: 7,
		ui: {},
		deps: { SceneModel: RoutedModel, SceneManager: FakeScene, transport: tr, storage: memoryStorage(), now: clock.now, sleep: clock.sleep, rand: () => 0.5, win: null, toast: () => {}, info: () => {}, wall: () => T0 - 10000 + clock.now() },
	})
	await s.open()
	await clock.advance(0)
	return { s, clock, scene: s.scene, model: s.model, remote }
}

let h = null
afterEach(() => {
	h?.s.close?.()
	h = null
})

/** Five events in 2020 (a dense spot of compact cards that still fits) and two far apart. */
const dense = () => [chrono(), event(1, '2017'), ...['2020-02-01', '2020-03-01', '2020-04-01', '2020-05-01', '2020-06-01'].map((at, i) => event(10 + i, at, i % 2 ? 'below' : 'above')), event(2, '2026')]

/** The screen x of a date on the chronology now. */
function screenX(h, at) {
	const a = h.model.abs(F)
	const cam = h.scene.getCamera()
	return (a.x + xOf(chronoLine(h.model, F), at, a.w, TODAY) - cam.x) * cam.scale
}

test('job 569: a new event that widens the line stays where it was clicked on the screen, its card in view', async () => {
	h = await open(dense())
	h.scene.setCamera({ x: 0, y: -200, scale: 1 })
	const w0 = h.model.get(F).w
	const at = '2020-03-15'
	const before = screenX(h, at)
	h.scene.callbacks.onIntent({ type: 'chCreate', id: F, kind: 'chEvent', at })
	await h.clock.advance(0)
	const f = h.model.get(F)
	assert.ok(f.w > w0, `widened: ${w0} → ${f.w}`)
	assert.ok(f.data.chUnitW?.w > 80, JSON.stringify(f.data.chUnitW))
	assert.ok(Math.abs(screenX(h, at) - before) < 1, `${before} → ${screenX(h, at)}`)
	// the new card lies in the viewport (1280 wide)
	const nid = [...h.model.childrenOf(F)].find((id) => h.model.get(id).data.at === at)
	const a = h.model.abs(nid)
	const cam = h.scene.getCamera()
	const l = (a.x - cam.x) * cam.scale
	assert.ok(l >= 0 && l + a.w * cam.scale <= 1280, `card at ${l}`)
})

test('job 569: a typed date into the dense spot keeps that event in place on the screen', async () => {
	h = await open([...dense(), event(3, '2021-06-01')])
	h.scene.setCamera({ x: 100, y: -200, scale: 0.8 })
	const at = '2020-03-20'
	const before = screenX(h, at)
	assert.equal(h.s.setChronoDate(ID('E3'), 'at', at), true)
	assert.ok(h.model.get(F).data.chUnitW?.w > 80, 'widened')
	assert.ok(Math.abs(screenX(h, at) - before) < 1, `${before} → ${screenX(h, at)}`)
})

test('job 569: a step that does not widen leaves the camera alone', async () => {
	h = await open([chrono(), event(1, '2017'), event(2, '2023')])
	h.scene.setCamera({ x: 10, y: -200, scale: 1 })
	h.scene.callbacks.onIntent({ type: 'chCreate', id: F, kind: 'chEvent', at: '2020' })
	await h.clock.advance(0)
	assert.equal(h.model.get(F).data.chUnitW, undefined)
	assert.deepEqual(h.scene.getCamera(), { x: 10, y: -200, scale: 1 })
})

test('job 569 round 2: undo and redo of a widening step keep the chronology in view', async () => {
	h = await open(dense())
	// the fake scene maps the screen through its camera, as the real one does
	h.scene.screenToWorld = (x, y) => ({ x: h.scene.camera.x + x / h.scene.camera.scale, y: h.scene.camera.y + y / h.scene.camera.scale })
	h.scene.setCamera({ x: 0, y: -200, scale: 1 })
	const w0 = h.model.get(F).w
	const at = '2020-03-15'
	h.scene.callbacks.onIntent({ type: 'chCreate', id: F, kind: 'chEvent', at })
	await h.clock.advance(0)
	assert.ok(h.model.get(F).w > w0, 'widened')
	const inView = () => {
		const a = h.model.abs(F)
		const cam = h.scene.getCamera()
		return a.x < cam.x + 1280 / cam.scale && a.x + a.w > cam.x
	}
	const mid = () => {
		const v = h.s.viewportWorld()
		return v.x + v.w / 2
	}
	for (const step of ['undo', 'redo']) {
		const ch = chronoLine(h.model, F)
		const a = h.model.abs(F)
		// the date of the line in the middle of the view (at most its end) before the step stays where it was
		const x0 = Math.max(0, Math.min(lineEnd(ch, a.w), mid() - a.x))
		const d = dateAt(ch, x0, a.w, TODAY)
		const s0 = a.x + xOf(ch, d, a.w, TODAY) - h.scene.getCamera().x
		await h.s[step]()
		await h.clock.advance(0)
		assert.equal(h.model.get(F).w === w0, step === 'undo', `${step}: width ${h.model.get(F).w}`)
		assert.ok(inView(), `${step}: the chronology in view`)
		const a1 = h.model.abs(F)
		assert.ok(Math.abs(a1.x + xOf(chronoLine(h.model, F), d, a1.w, TODAY) - h.scene.getCamera().x - s0) < 1, `${step}: ${d} stays on the screen`)
	}
})

/** (Job 617) The dense line widened by one more event in 2020; the fake scene maps the screen through its camera. */
async function widened(extra = []) {
	const hh = await open([...dense(), ...extra])
	hh.scene.screenToWorld = (x, y) => ({ x: hh.scene.camera.x + x / hh.scene.camera.scale, y: hh.scene.camera.y + y / hh.scene.camera.scale })
	hh.scene.callbacks.onIntent({ type: 'chCreate', id: F, kind: 'chEvent', at: '2020-03-15' })
	await hh.clock.advance(0)
	assert.ok(hh.model.get(F).data.chUnitW?.w > 80, 'widened')
	return hh
}

/** The date of the line in the middle of the view (at most its end) and where it is on the screen. */
function midDate(h) {
	const ch = chronoLine(h.model, F)
	const a = h.model.abs(F)
	const v = h.s.viewportWorld()
	const d = dateAt(ch, Math.max(0, Math.min(lineEnd(ch, a.w), v.x + v.w / 2 - a.x)), a.w, TODAY)
	return { d, x: screenX(h, d) }
}

const in2020 = (h) => [...h.model.childrenOf(F)].filter((id) => h.model.get(id).data.at?.startsWith('2020'))

test('job 617 AK9: deleting the dense spot makes the line narrower; the date in the middle of the view stays on the screen, also after undo', async () => {
	h = await widened()
	const w1 = h.model.get(F).w
	// looking at the right end of the widened line
	h.scene.setCamera({ x: w1 - 1000, y: -200, scale: 1 })
	const m = midDate(h)
	h.s.deleteNow(in2020(h))
	await h.clock.advance(0)
	const f = h.model.get(F)
	assert.equal(f.data.chUnitW.w, 80)
	assert.ok(f.w < w1, `${w1} → ${f.w}`)
	assert.ok(Math.abs(screenX(h, m.d) - m.x) < 1, `${m.x} → ${screenX(h, m.d)}`)
	const inView = () => {
		const a = h.model.abs(F)
		const cam = h.scene.getCamera()
		return a.x < cam.x + 1280 / cam.scale && a.x + a.w > cam.x
	}
	assert.ok(inView(), 'the chronology in view')
	const m2 = midDate(h)
	await h.s.undo()
	await h.clock.advance(0)
	assert.equal(h.model.get(F).w, w1)
	assert.equal(in2020(h).length, 6)
	assert.ok(inView(), 'undo: the chronology in view')
	assert.ok(Math.abs(screenX(h, m2.d) - m2.x) < 1, `undo: ${m2.x} → ${screenX(h, m2.d)}`)
})

test('job 617 AK9: a typed date that takes an event out of the dense spot keeps that event in place on the screen', async () => {
	h = await widened()
	h.scene.setCamera({ x: 300, y: -200, scale: 0.8 })
	const w1 = h.model.get(F).data.chUnitW.w
	const ids = in2020(h)
	let moved = 0
	for (const [i, id] of ids.entries()) {
		const at = `${2018 + i}-06-01`.replace('2020', '2025')
		const before = screenX(h, at)
		const u = h.model.get(F).data.chUnitW.w
		assert.equal(h.s.setChronoDate(id, 'at', at), true)
		if (h.model.get(F).data.chUnitW.w !== u) {
			moved++
			assert.ok(Math.abs(screenX(h, at) - before) < 1, `${at}: ${before} → ${screenX(h, at)}`)
		}
	}
	assert.ok(moved > 0 && h.model.get(F).data.chUnitW.w < w1, 'narrower')
})

test('job 617: deleting on an even line of normal units lays nothing out and leaves the camera alone', async () => {
	h = await open([chrono(), event(1, '2017'), event(2, '2023')])
	h.scene.setCamera({ x: 10, y: -200, scale: 1 })
	h.s.deleteNow([ID('E2')])
	await h.clock.advance(0)
	assert.equal(h.model.get(F).w, 960)
	assert.equal(h.model.get(F).data.chUnitW, undefined)
	assert.deepEqual(h.scene.getCamera(), { x: 10, y: -200, scale: 1 })
})

test('job 617: a locked event on the widened line: the dense spot is deleted, the line stays as wide (only the delete)', async () => {
	// the widened board as stored, one of its events locked
	const made = await widened([event(3, '2018')])
	const stored = [F, ...made.model.childrenOf(F)].map((id) => structuredClone(made.model.get(id)))
	made.s.close?.()
	stored.find((i) => i.id === ID('E3')).lock = { by: ALICE.pid, at: 1 }
	h = await open(stored)
	const w1 = h.model.get(F).w
	assert.ok(h.model.get(F).data.chUnitW.w > 80)
	h.scene.setCamera({ x: 0, y: -200, scale: 1 })
	h.s.deleteNow(in2020(h))
	await h.clock.advance(0)
	assert.equal(in2020(h).length, 0)
	assert.equal(h.model.get(F).w, w1)
	assert.ok(h.model.has(ID('E3')))
	assert.deepEqual(h.scene.getCamera(), { x: 0, y: -200, scale: 1 })
})

test('job 617: a coarser unit on an even line makes it as wide as its cards need; the chronology stays in view', async () => {
	const months = { ...chrono(), w: 96 + 96 * 80, data: { title: 'History', ch: { start: '2016-01-01', unit: 'month', scale: 'even' } } }
	h = await open([months, event(1, '2016-06-01'), event(2, '2019-03-01', 'below'), event(3, '2023-11-01')])
	h.scene.screenToWorld = (x, y) => ({ x: h.scene.camera.x + x / h.scene.camera.scale, y: h.scene.camera.y + y / h.scene.camera.scale })
	h.scene.setCamera({ x: 6000, y: -200, scale: 1 })
	assert.equal(h.s.setChrono(F, 'unit', 'year'), true)
	const f = h.model.get(F)
	assert.deepEqual(f.data.chUnitW, { u: 'year', w: 80 })
	assert.ok(f.w < 2000, String(f.w))
	const cam = h.scene.getCamera()
	assert.ok(f.x < cam.x + 1280 && f.x + f.w > cam.x, `camera ${cam.x}, frame ${f.x} … ${f.x + f.w}`)
})

test('job 617 AK9: a line another participant made narrower leaves this camera alone', async () => {
	h = await widened()
	h.scene.setCamera({ x: 500, y: -200, scale: 1 })
	const f = structuredClone(h.model.get(F))
	h.remote.push({ ...f, w: 960, data: { ...f.data, chUnitW: { u: 'year', w: 80 } } })
	await h.clock.advance(30000)
	assert.equal(h.model.get(F).w, 960, 'the remote change arrived')
	assert.deepEqual(h.scene.getCamera(), { x: 500, y: -200, scale: 1 })
})

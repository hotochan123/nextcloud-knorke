/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 646: large new items land fully in view (src/board/placeNew.js,
 * BoardSession.createNow, insertDiagram, placeLanes):
 * - AK1 placeNew at scale 1: a chronology clicked 30 px from the left edge lies
 *   with its tab wholly in the free part, 16 px inside, as near the click as it
 *   can; a click in the middle moves nothing;
 * - AK2 at scale 2 it is wider than the free part: centred on the start point,
 *   a camera that zooms out (never in) shows box and tab in the free part;
 * - AK3 the session: the frame tool's four kinds clicked near the top-left corner
 *   and the six tiles of the gallery with a tool bar on the left lie wholly in the
 *   free part (tab included), one undo step, selected; a dragged box stays as drawn;
 * - AK4 placeLanes dropped at the right edge moves the pool inward, and it takes
 *   what lies wholly inside its final box, not what lay inside the old one;
 * - AK5 a frame clicked inside a large frame stays its child after the move;
 * - a view that cannot be measured places as before.
 * Factory job 656 (follow-up of 646):
 * - AK1 the six tiles of the gallery over a large frame holding a chronology, a
 *   plan and swimlanes are made on the top level, every new frame above every
 *   other frame (SceneModel.compareOrder), moving the large frame leaves them;
 * - AK2 a frame clicked into a large frame stays its child, above every frame;
 * - AK3/AK4 a chronology's end pills ("‹ earlier", "later ›") lie in the free
 *   part too (placeNew side, the session's gallery);
 * - a narrow view (phone): a new plan or chronology lies above its start card
 *   at the bottom (START_CARD_H); a wide one reserves nothing.
 * Factory job 660: an item from the middle (place 'centre') avoids what lies there (freeSpot,
 * avoidBoxes): AK1–AK6 and AK8 of its spec, at the end of this file.
 * Harness as tests/js/board/shapesPanel.test.mjs.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BoardSession } from '../../../src/board/BoardSession.js'
import { createItem } from '../../../src/board/actions.js'
import { FRAME_TITLE_BAND } from '../../../src/model/tokens.js'
import { CONTEXT_BAR_W_PX, CONTEXT_ROOM_PX, FREE_GAP_PX, FREE_MAX_OBSTACLES, PLACE_MARGIN_PX, avoidBoxes, endSides, freeInside, freeSpot, placeIntent, placeNew } from '../../../src/board/placeNew.js'
import { moveItems } from '../../../src/board/actions.js'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { freePart } from '../../../src/scene/Camera.js'
import { START_CARD_H, START_CARD_MARGIN } from '../../../src/model/startSetup.js'
import { applyPatch, itemFromPut } from '../../../src/model/paths.js'
import { FakeClock } from '../sync/fakeClock.mjs'
import { FakeModel, FakeScene, ID, memoryStorage, shape, sticky } from './fakes.mjs'

const T0 = 1760100000000
const ALICE = { pid: 'pidalice00000001', name: 'Alice Adler', role: 'owner', guest: false, mod: true, source: 'own' }
const M = PLACE_MARGIN_PX
const W = 1440
const H = 900

/** The box a new chronology gets at (0, 0) (as the session makes it). */
function chronoBox() {
	const p = createItem(new FakeModel([]), { t: 'frame', at: { x: 0, y: 0 }, rect: null, ch: { start: '2016', unit: 'year', scale: 'lens', v: 2 } }, () => 'x').ops[0].p
	return { x: p.x, y: p.y, w: p.w, h: p.h }
}

/**
 * @param {{x: number, y: number, w: number, h: number}} a world area
 * @param {{x: number, y: number, scale: number}} cam camera
 * @param {{x: number, y: number, w: number, h: number}} f free part (container px)
 */
function inside(a, cam, f, msg) {
	const s = cam.scale
	const sx = (a.x - cam.x) * s
	const sy = (a.y - cam.y) * s
	const e = 1e-6
	assert.ok(sx >= f.x - e && sy >= f.y - e && sx + a.w * s <= f.x + f.w + e && sy + a.h * s <= f.y + f.h + e,
		`${msg}: ${JSON.stringify([sx, sy, a.w * s, a.h * s])} in ${JSON.stringify(f)}`)
}

test('AK1: at scale 1 a chronology clicked near the left edge lies with its tab in the free part, as near the click as it can', () => {
	const vw = 1400
	const vh = 900
	const insets = { left: 56, top: 120, bottom: 60 }
	const cam = { x: 0, y: 0, scale: 1 }
	const c = chronoBox()
	const f = freeInside(vw, vh, insets)
	assert.deepEqual(f, { x: 56 + M, y: 120 + M, w: vw - 56 - 2 * M, h: vh - 180 - 2 * M })
	const at = { x: 30, y: 400 }
	const box = { x: at.x - c.w / 2, y: at.y - c.h / 2, w: c.w, h: c.h }
	const r = placeNew({ box, band: FRAME_TITLE_BAND, at, cam, vw, vh, insets })
	assert.equal(r.camera, null, 'it fits: the camera stays')
	const moved = { x: box.x + r.dx, y: box.y + r.dy - FRAME_TITLE_BAND, w: c.w, h: c.h + FRAME_TITLE_BAND }
	inside(moved, cam, f, 'box and tab')
	assert.equal(moved.x, f.x, 'moved only to the left edge of the free part')
	assert.equal(r.dy, 0, 'no vertical move: it already fitted there')
	// a click in the middle of the free part moves nothing
	const mid = { x: f.x + f.w / 2, y: f.y + f.h / 2 }
	const r2 = placeNew({ box: { x: mid.x - c.w / 2, y: mid.y - c.h / 2, w: c.w, h: c.h }, band: FRAME_TITLE_BAND, at: mid, cam, vw, vh, insets })
	assert.deepEqual(r2, { dx: 0, dy: 0, camera: null })
	// no start point: box and tab in the middle of the free part, not of the canvas
	const r3 = placeNew({ box: { x: -c.w / 2, y: -c.h / 2, w: c.w, h: c.h }, band: FRAME_TITLE_BAND, at: null, cam, vw, vh, insets })
	assert.deepEqual([r3.dx, r3.dy], [mid.x, mid.y + FRAME_TITLE_BAND / 2])
})

test('AK2: at scale 2 it is wider than the free part: centred on the start point, the view zooms out only', () => {
	const vw = 1400
	const vh = 900
	const insets = { left: 56, top: 120, bottom: 60 }
	const cam = { x: 100, y: 50, scale: 2 }
	const c = chronoBox()
	const at = { x: 300, y: 250 }
	const box = { x: at.x - c.w / 2, y: at.y - c.h / 2, w: c.w, h: c.h }
	const r = placeNew({ box, band: FRAME_TITLE_BAND, at, cam, vw, vh, insets })
	assert.deepEqual([r.dx, r.dy], [0, 0], 'centred on the start point')
	assert.ok(r.camera && r.camera.scale < 2, 'zoomed out')
	inside({ x: box.x, y: box.y - FRAME_TITLE_BAND, w: c.w, h: c.h + FRAME_TITLE_BAND }, r.camera, freeInside(vw, vh, insets), 'after the zoom')
	// never in: a small view at scale 0.1 that still does not fit keeps at most its scale
	const r2 = placeNew({ box, band: FRAME_TITLE_BAND, at, cam: { x: 0, y: 0, scale: 0.1 }, vw: 80, vh: 60, insets: null })
	assert.ok(r2.camera.scale <= 0.1)
	// a phone: 390 × 844, the tool bar at the bottom
	const r3 = placeNew({ box, band: FRAME_TITLE_BAND, at, cam: { x: 0, y: 0, scale: 1 }, vw: 390, vh: 844, insets: { top: 140, bottom: 70 } })
	inside({ x: box.x, y: box.y - FRAME_TITLE_BAND, w: c.w, h: c.h + FRAME_TITLE_BAND }, r3.camera, freeInside(390, 844, { top: 140, bottom: 70 }), 'phone')
	// nothing measurable: null
	assert.equal(placeNew({ box, at, cam, vw: 0, vh: 0 }), null)
})

class Scene extends FakeScene {
	setMode(mode) {
		this.log('setMode', mode)
		this.viewOnly = mode !== 'edit'
	}

	setVoteState() {}
}

function lwwServer(items) {
	const srv = { live: new Map(items.map((it) => [it.id, structuredClone(it)])), rev: 5, changed: [] }
	const apply = (op) => {
		if (op.o === 'put') srv.live.set(op.id, itemFromPut(op))
		else if (op.o === 'patch') applyPatch(srv.live.get(op.id), structuredClone(op.p))
		else if (op.o === 'remove') srv.live.delete(op.id)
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

const INSETS = { top: 56, left: 64, right: 0, bottom: 48 }

async function open({ items = [], ui = { viewInsets: () => INSETS, viewTop: () => 120, viewBottom: () => 60 }, measured = true } = {}) {
	const clock = new FakeClock(10000)
	const srv = lwwServer(items)
	const tr = {
		kind: 'user',
		calls: [],
		async snapshot() {
			return { proto: 2, epoch: 'k3x9a0b2', now: T0, rev: srv.rev, minRev: 0, board: { id: 7, title: 'Board', role: ALICE.role, metaRev: 3, meta: {} }, me: ALICE, items: structuredClone(items) }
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
		container: measured ? { getBoundingClientRect: () => ({ left: 0, top: 0, width: W, height: H }) } : null,
		mode: 'user',
		boardId: 7,
		ui,
		deps: {
			SceneModel: FakeModel,
			SceneManager: Scene,
			transport: tr,
			storage: memoryStorage(),
			now: clock.now,
			sleep: clock.sleep,
			rand: () => 0.5,
			win: null,
			toast: () => {},
			info: () => {},
			wall: () => T0,
		},
	})
	await s.open()
	await clock.advance(0)
	const opsSince = async (from = 0) => {
		await clock.advance(200)
		return tr.calls.slice(from).flatMap((b) => b.ops ?? [])
	}
	return { s, tr, scene: s.scene, opsSince }
}

/** The free part of the test canvas: the bars, viewTop 120 above, viewBottom 60 below, 16 px inside. */
const FREE = freeInside(W, H, { left: 64, right: 0, top: 120, bottom: 60 })

/** The put's box with a frame's tab, in container px (camera at 0, scale 1). */
const area = (put) => ({ x: put.p.x, y: put.p.y - (put.t === 'frame' ? FRAME_TITLE_BAND : 0), w: put.p.w, h: put.p.h + (put.t === 'frame' ? FRAME_TITLE_BAND : 0) })

test('AK3: the frame tool\'s four kinds clicked near the top-left corner lie wholly in the free part; one undo step, selected', async () => {
	for (const kind of [{}, { lanes: true }, { timeline: true }, { chrono: true }]) {
		const h = await open()
		const n = h.tr.calls.length
		h.scene.callbacks.onIntent({ type: 'create', t: 'frame', at: { x: 20, y: 20 }, rect: null, ...kind })
		const ops = await h.opsSince(n)
		const put = ops.find((o) => o.o === 'put')
		assert.ok(put, JSON.stringify(kind))
		inside(area(put), { x: 0, y: 0, scale: 1 }, FREE, JSON.stringify(kind))
		// (job 656) a chronology keeps room for its pill "‹ earlier" on the left
		assert.equal(put.p.x, FREE.x + (kind.chrono ? endSides(put.p.data.ch).left : 0), 'as near the click as it can')
		assert.equal(put.p.y - FRAME_TITLE_BAND, FREE.y)
		assert.equal(h.s.undoStack.done.length, 1)
		assert.deepEqual(h.s.selection, [put.id])
		assert.equal(h.scene.callsOf('setCamera').length, 0, 'it fits: the camera stays')
		h.s.destroy()
	}
})

test('AK3: the six tiles of the gallery lie in the middle of the free part, wholly in it', async () => {
	for (const key of ['table', 'mindmap', 'lanes', 'plan', 'chrono', 'org']) {
		const h = await open()
		const n = h.tr.calls.length
		const id = h.s.insertDiagram(key)
		const put = (await h.opsSince(n)).find((o) => o.id === id)
		const a = area(put)
		inside(a, { x: 0, y: 0, scale: 1 }, FREE, key)
		// centred in the free part (beside the tool bar), as far as it fits
		if (put.p.w <= FREE.w && put.p.h + 40 <= FREE.h) {
			assert.equal(put.p.x + put.p.w / 2, FREE.x + FREE.w / 2, key)
			assert.equal(a.y + a.h / 2, FREE.y + FREE.h / 2, key)
		}
		assert.equal(h.s.undoStack.done.length, 1)
		h.s.destroy()
	}
})

test('AK3: a dragged box stays as drawn, even half under the tool bar; a note keeps its click point', async () => {
	const h = await open()
	const n = h.tr.calls.length
	h.scene.callbacks.onIntent({ type: 'create', t: 'frame', at: { x: 0, y: 0 }, rect: { x: -100, y: -50, w: 400, h: 300 }, chrono: true })
	h.scene.callbacks.onIntent({ type: 'create', t: 'sticky', at: { x: 1000, y: 5 }, rect: null })
	const puts = (await h.opsSince(n)).filter((o) => o.o === 'put')
	assert.deepEqual([puts[0].p.x, puts[0].p.y], [-100, -50])
	assert.deepEqual([puts[1].p.x + puts[1].p.w / 2, puts[1].p.y + puts[1].p.h / 2], [1000, 5])
	h.s.destroy()
})

test('AK2 in the session: a chronology too wide for the canvas zooms the view out in the same step', async () => {
	const h = await open({ ui: { viewInsets: () => ({ left: 64 }), viewTop: () => 120, viewBottom: () => 60 } })
	h.s.container = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 844 }) }
	const n = h.tr.calls.length
	const id = h.s.insertDiagram('chrono')
	const put = (await h.opsSince(n)).find((o) => o.id === id)
	const cams = h.scene.callsOf('setCamera')
	assert.equal(cams.length, 1)
	const cam = cams[0][1]
	assert.ok(cam.scale < 1)
	inside(area(put), cam, freeInside(390, 844, { left: 64, top: 120, bottom: 60 }), 'zoomed out')
	assert.equal(h.s.undoStack.done.length, 1)
	h.s.destroy()
})

test('AK4: placeLanes dropped at the right edge moves the pool inward and takes what lies inside its final box', async () => {
	const IN = ID('I1')
	const OLD = ID('O1')
	// IN lies inside the moved pool, OLD only in the box at the drop point (right of the canvas)
	const h = await open({ items: [shape(IN, { x: 300, y: 400, w: 100, h: 80 }), shape(OLD, { x: 1500, y: 400, w: 100, h: 80 })] })
	const n = h.tr.calls.length
	const id = h.s.placeLanes({ x: 1200, y: 450 })
	const ops = await h.opsSince(n)
	const put = ops.find((o) => o.id === id)
	inside(area(put), { x: 0, y: 0, scale: 1 }, FREE, 'pool')
	assert.equal(put.p.x + put.p.w, FREE.x + FREE.w, 'only as far as it must')
	assert.deepEqual(ops.find((o) => o.id === IN)?.p?.parent, id, 'inside the final box: taken')
	assert.equal(ops.some((o) => o.id === OLD), false, 'only inside the box at the drop point: not taken')
	assert.equal(h.s.undoStack.done.length, 1)
	h.s.destroy()
})

test('AK5: a frame clicked inside a large frame near its edge stays its child after the move', async () => {
	const BIG = ID('F1')
	const big = { id: BIG, t: 'frame', x: -2000, y: -2000, w: 6000, h: 6000, r: 0, z: 'a0', parent: null, data: { title: 'Big' }, style: {}, group: null, lock: null }
	const h = await open({ items: [big] })
	const n = h.tr.calls.length
	h.scene.callbacks.onIntent({ type: 'create', t: 'frame', at: { x: 30, y: 30 }, rect: null })
	const put = (await h.opsSince(n)).find((o) => o.o === 'put')
	assert.equal(put.p.parent, BIG)
	inside({ x: put.p.x - 2000, y: put.p.y - 2000 - FRAME_TITLE_BAND, w: put.p.w, h: put.p.h + FRAME_TITLE_BAND }, { x: 0, y: 0, scale: 1 }, FREE, 'child')
	h.s.destroy()
})

test('round 1: an open start card is not measured as a bar: a plan fits beside it and the camera stays', async () => {
	// the view answers like BoardView.viewInsets: a start card in the middle would count as a top inset of 455
	const asked = []
	const viewInsets = (o) => { asked.push(o); return o?.placing ? INSETS : { ...INSETS, top: 455 } }
	const h = await open({ ui: { viewInsets, viewTop: () => 120, viewBottom: () => 60, onStartCard: () => {} } })
	const n = h.tr.calls.length
	asked.length = 0
	const C = h.s.insertDiagram('chrono')
	assert.ok(C)
	const P = h.s.insertDiagram('plan')
	const put = (await h.opsSince(n)).find((o) => o.id === P)
	assert.ok(asked.length >= 2 && asked.every((o) => o?.placing === true), JSON.stringify(asked))
	inside(area(put), { x: 0, y: 0, scale: 1 }, FREE, 'plan')
	assert.equal(h.scene.callsOf('setCamera').length, 0, 'it fits: no zoom-out')
	h.s.destroy()
})

test('a view without measures places as before: centred on the point', async () => {
	const h = await open({ measured: false })
	const n = h.tr.calls.length
	h.scene.callbacks.onIntent({ type: 'create', t: 'frame', at: { x: 20, y: 20 }, rect: null })
	const put = (await h.opsSince(n)).find((o) => o.o === 'put')
	assert.deepEqual([put.p.x + put.p.w / 2, put.p.y + put.p.h / 2], [20, 20])
	h.s.destroy()
})

/** (Job 656) A large frame with a chronology, a plan and swimlanes in it, and notes on it (all frames under 'a5'). */
function crowded() {
	const f = (id, x, y, w, h, z, parent, data = {}) => ({ id, t: 'frame', x, y, w, h, r: 0, z, parent, data: { title: id, ...data }, style: {}, group: null, lock: null })
	const items = [
		f('BIG', -3000, -3000, 8000, 8000, 'a0', null),
		f('CH', 2700, 2900, 1100, 300, 'a3', 'BIG', { ch: { start: '2016', unit: 'year', scale: 'lens', v: 2 } }),
		f('PL', 2600, 3300, 1200, 400, 'a4', 'BIG'),
		f('LA', 2600, 3800, 1200, 400, 'a5', 'BIG'),
	]
	for (let k = 0; k < 6; k++) items.push({ id: 'N' + k, t: 'sticky', x: 2700 + k * 150, y: 2950, w: 120, h: 120, r: 0, z: 'b' + k, parent: 'BIG', data: { text: '' }, style: {}, group: null, lock: null })
	return items
}

test('job 656 AK1: the six gallery tiles over a large frame: top level, every new frame above every frame, the large frame moves alone', () => {
	const intents = { table: { t: 'table' }, mindmap: { t: 'mindmap' }, org: { t: 'mindmap', style: { layout: 'org' } }, lanes: { t: 'frame', lanes: ['A', 'B', 'C'] },
		plan: { t: 'frame', lanes: ['A', 'B', 'C'], tl: { start: '2026-12-14', unit: 'week', v: 2 } }, chrono: { t: 'frame', ch: { start: '2016', unit: 'year', scale: 'lens', v: 2 } } }
	for (const [key, it] of Object.entries(intents)) {
		const m = new SceneModel()
		m.load(crowded())
		// the middle of the free part lies on the chronology, the plan and the notes inside BIG
		const view = { vw: 1440, vh: 900, cam: { x: 2600, y: 2800, scale: 1 }, insets: INSETS, pad: 40 }
		const placed = placeIntent(m, { type: 'create', at: { x: 3300, y: 3250 }, rect: null, place: 'centre', ...it }, view)
		assert.equal(placed.intent.root, true, key)
		const r = createItem(m, placed.intent, () => 'NEW', () => 0.5)
		const put = r.ops[0]
		assert.equal(put.p.parent, null, key + ': no foreign parent')
		m.load([...crowded(), itemFromPut(put)])
		if (put.t === 'frame') {
			for (const other of ['BIG', 'CH', 'PL', 'LA']) assert.ok(m.compareOrder('NEW', other) > 0, key + ' above ' + other)
		} else {
			for (let k = 0; k < 6; k++) assert.ok(m.compareOrder('NEW', 'N' + k) > 0, key + ' above the notes')
		}
		const mv = moveItems(m, { ids: ['BIG'], dx: 500, dy: 0 })
		assert.equal(mv.ops.some((o) => o.id === 'NEW'), false, key + ': moving BIG leaves it')
	}
})

test('job 656 AK2: a frame clicked into a large frame stays its child and lies above every frame, nested ones too', () => {
	const m = new SceneModel()
	m.load(crowded())
	const r = createItem(m, { t: 'frame', at: { x: 3300, y: 3100 }, rect: null }, () => 'NEW', () => 0.5)
	assert.equal(r.ops[0].p.parent, 'BIG')
	m.load([...crowded(), itemFromPut(r.ops[0])])
	for (const other of ['BIG', 'CH', 'PL', 'LA']) assert.ok(m.compareOrder('NEW', other) > 0, 'above ' + other)
})

test('job 656 AK3: placeNew with side: the end pills lie in the free part too, else the view zooms out', () => {
	const vw = 924
	const vh = 1300
	const insets = { top: 120, bottom: 70 }
	const f = freeInside(vw, vh, insets)
	const side = { left: 90, right: 80 }
	// fits alone and with the pills: the box with them inside, near the click at the right edge
	const w1 = f.w - side.left - side.right - 10
	const b1 = { x: 900 - w1 / 2, y: 500, w: w1, h: 300 }
	const r1 = placeNew({ box: b1, side, at: { x: 900, y: 650 }, cam: { x: 0, y: 0, scale: 1 }, vw, vh, insets })
	assert.equal(r1.camera, null)
	assert.ok(b1.x + r1.dx - side.left >= f.x - 1e-6 && b1.x + r1.dx + w1 + side.right <= f.x + f.w + 1e-6, 'pills inside')
	// the box alone fits, with the pills not: zoomed out until they do
	const w2 = f.w - 20
	const b2 = { x: 462 - w2 / 2, y: 500, w: w2, h: 300 }
	const r2 = placeNew({ box: b2, side, at: { x: 462, y: 650 }, cam: { x: 0, y: 0, scale: 1 }, vw, vh, insets })
	assert.ok(r2.camera && r2.camera.scale < 1)
	const c = r2.camera
	const L = (b2.x + r2.dx - c.x) * c.scale - side.left
	const R = (b2.x + r2.dx + w2 - c.x) * c.scale + side.right
	const g = freeInside(vw, vh, insets)
	assert.ok(L >= g.x - 1e-6 && R <= g.x + g.w + 1e-6, JSON.stringify([L, R, g]))
	// without side: as before (the box alone fits)
	assert.equal(placeNew({ box: b2, at: { x: 462, y: 650 }, cam: { x: 0, y: 0, scale: 1 }, vw, vh, insets }).camera, null)
})

test('job 656 AK4: a chronology from the gallery in a view where it fits only without its pills: the pills lie in the free part', async () => {
	const c = chronoBox()
	const sides = endSides({ scale: 'lens' })
	assert.ok(sides.left > 40 && sides.right > 40, JSON.stringify(sides))
	const h = await open({ ui: { viewInsets: () => ({ left: 64 }), viewTop: () => 120, viewBottom: () => 60 } })
	const vw = Math.round(c.w + 50 + 64 + 2 * M)
	h.s.container = { getBoundingClientRect: () => ({ left: 0, top: 0, width: vw, height: 1300 }) }
	const n = h.tr.calls.length
	const id = h.s.insertDiagram('chrono')
	const put = (await h.opsSince(n)).find((o) => o.id === id)
	const cam = h.scene.callsOf('setCamera')[0]?.[1] ?? { x: 0, y: 0, scale: 1 }
	const f = freeInside(vw, 1300, { left: 64, top: 120, bottom: 60 })
	const L = (put.p.x - cam.x) * cam.scale - sides.left
	const R = (put.p.x + put.p.w - cam.x) * cam.scale + sides.right
	assert.ok(L >= f.x - 1e-6 && R <= f.x + f.w + 1e-6, JSON.stringify([L, R, f]))
	h.s.destroy()
})

test('job 656: on a phone a new chronology and plan lie above the start card at the bottom; a wide view reserves nothing', async () => {
	for (const key of ['chrono', 'plan']) {
		const h = await open({ ui: { viewInsets: () => ({ top: 56, bottom: 48 }), viewTop: () => 120, viewBottom: () => 60, onStartCard: () => {} } })
		h.s.container = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 844 }) }
		const n = h.tr.calls.length
		const id = h.s.insertDiagram(key)
		const put = (await h.opsSince(n)).find((o) => o.id === id)
		const cam = h.scene.callsOf('setCamera')[0]?.[1] ?? { x: 0, y: 0, scale: 1 }
		inside(area(put), cam, freeInside(390, 844, { top: 120, bottom: 60 + START_CARD_H + 2 * START_CARD_MARGIN }), key + ' above the card')
		h.s.destroy()
	}
	// wide: a plan fits as before, no zoom-out (the round 1 test of job 646 covers the place)
	const h = await open({ ui: { viewInsets: () => INSETS, viewTop: () => 120, viewBottom: () => 60, onStartCard: () => {} } })
	h.s.insertDiagram('plan')
	assert.equal(h.scene.callsOf('setCamera').length, 0)
	h.s.destroy()
})

test('job 656 round 1: on a phone (390 × 844, tool bar left) the chronology from the gallery shows both pills, beside the tool bar', async () => {
	const h = await open({ ui: { viewInsets: () => ({ left: 60, top: 56 }), viewTop: () => 120, viewBottom: () => 60, onStartCard: () => {} } })
	h.s.container = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 844 }) }
	const n = h.tr.calls.length
	const id = h.s.insertDiagram('chrono')
	const put = (await h.opsSince(n)).find((o) => o.id === id)
	const cam = h.scene.callsOf('setCamera')[0]?.[1]
	assert.ok(cam && cam.scale < 1)
	const sides = endSides(put.p.data.ch)
	const f = freePart(390, 844, 0, { left: 60, top: 120, bottom: 60 })
	const L = (put.p.x - cam.x) * cam.scale - sides.left
	const R = (put.p.x + put.p.w - cam.x) * cam.scale + sides.right
	assert.ok(L >= f.x + M - 1e-6 && R <= f.x + f.w - M + 1e-6, JSON.stringify([L, R, f]))
	// as large as it can be: the pills with their margins fill the free width
	assert.ok(Math.abs(R - L - (f.w - 2 * M)) < 1, JSON.stringify([L, R, f.w]))
	h.s.destroy()
})

// ---- Factory job 660: new items from the middle avoid existing content ----

const G = FREE_GAP_PX
/** The free part of a wide test canvas (2560 × 1600), as FREE. */
const WIDE = freeInside(3000, 1800, { left: 64, right: 0, top: 120, bottom: 60 })
/** @return {boolean} a and b overlap (open) */
const hits = (a, b, gap = 0) => a.x < b.x + b.w + gap - 1e-6 && b.x < a.x + a.w + gap - 1e-6 && a.y < b.y + b.h + gap - 1e-6 && b.y < a.y + a.h + gap - 1e-6
const within = (a, r) => a.x >= r.x - 1e-6 && a.y >= r.y - 1e-6 && a.x + a.w <= r.x + r.w + 1e-6 && a.y + a.h <= r.y + r.h + 1e-6

test('job 660 AK1: freeSpot beside a note in the middle: in the region, the gap kept, the nearest valid spot', () => {
	const region = { x: 0, y: 0, w: 1200, h: 800 }
	const note = { x: 500, y: 300, w: 200, h: 200 }
	const w = 300
	const h = 150
	const at = { x: 450, y: 325 }
	const s = freeSpot({ w, h, region, at, avoid: [note], gap: G })
	const box = { x: s.x, y: s.y, w, h }
	assert.ok(within(box, region))
	assert.equal(hits(box, note, G), false)
	// brute force over a 1-px grid: nothing valid lies nearer to at
	const d = Math.hypot(s.x - at.x, s.y - at.y)
	for (let x = 0; x <= region.w - w; x += 5) {
		for (let y = 0; y <= region.h - h; y += 5) {
			if (!hits({ x, y, w, h }, note, G)) assert.ok(Math.hypot(x - at.x, y - at.y) >= d - 1e-6, JSON.stringify([x, y, s]))
		}
	}
	// above the note is the nearest: 325 → 300 − 24 − 150 = 126 (199 up) beats left (450 → 176, 274) and right
	assert.deepEqual(s, { x: 450, y: 126 })
	// nothing in the way: the wanted spot itself
	assert.deepEqual(freeSpot({ w, h, region, at, avoid: [], gap: G }), at)
})

test('job 660 AK1: freeSpot on many random boards: never on a box, never nearer than brute force finds', () => {
	let seed = 7
	const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
	for (let k = 0; k < 40; k++) {
		const region = { x: 0, y: 0, w: 1000, h: 700 }
		const avoid = Array.from({ length: 1 + Math.floor(rnd() * 8) }, () => ({ x: rnd() * 900, y: rnd() * 600, w: 40 + rnd() * 200, h: 40 + rnd() * 200 }))
		const w = 100 + rnd() * 300
		const h = 80 + rnd() * 200
		const at = { x: (region.w - w) / 2, y: (region.h - h) / 2 }
		const s = freeSpot({ w, h, region, at, avoid, gap: G })
		let found = null
		for (let x = 0; x <= region.w - w; x += 4) {
			for (let y = 0; y <= region.h - h; y += 4) {
				if (avoid.every((o) => !hits({ x, y, w, h }, o, G))) {
					const d = Math.hypot(x - at.x, y - at.y)
					if (found === null || d < found) found = d
				}
			}
		}
		if (s === null) {
			assert.equal(found, null, 'brute force finds none either: ' + k)
			continue
		}
		assert.ok(within({ ...s, w, h }, region), 'in the region: ' + k)
		for (const o of avoid) assert.equal(hits({ ...s, w, h }, o, G), false, 'clear of every box: ' + k)
		if (found !== null) assert.ok(Math.hypot(s.x - at.x, s.y - at.y) <= found + 1e-6, 'nearest: ' + k)
	}
})

test('job 660 AK2: placeNew from the middle: a full view and an empty one keep the middle; too large zooms out as before', () => {
	const cam = { x: 0, y: 0, scale: 1 }
	const box = { x: 0, y: 0, w: 400, h: 300 }
	const plain = placeNew({ box, cam, vw: 1440, vh: 900 })
	// the free part all covered: the middle on top, the camera stays
	assert.deepEqual(placeNew({ box, cam, vw: 1440, vh: 900, avoid: [{ x: -100, y: -100, w: 1700, h: 1100 }] }), plain)
	// nothing near: the middle
	assert.deepEqual(placeNew({ box, cam, vw: 1440, vh: 900, avoid: [{ x: 5000, y: 5000, w: 10, h: 10 }] }), plain)
	// larger than the free part: the same camera as without avoid
	const huge = { x: 0, y: 0, w: 3000, h: 300 }
	const z = placeNew({ box: huge, cam, vw: 1440, vh: 900, avoid: [{ x: 600, y: 400, w: 100, h: 100 }] })
	assert.deepEqual(z, placeNew({ box: huge, cam, vw: 1440, vh: 900 }))
	assert.ok(z.camera.scale < 1)
	// a start point (click) never avoids
	const at = { x: 700, y: 450 }
	assert.deepEqual(placeNew({ box, at, cam, vw: 1440, vh: 900, avoid: [{ x: 600, y: 400, w: 100, h: 100 }] }), placeNew({ box, at, cam, vw: 1440, vh: 900 }))
	// more than FREE_MAX_OBSTACLES in view: no search
	const many = Array.from({ length: FREE_MAX_OBSTACLES + 1 }, (_, k) => ({ x: 700 + (k % 3), y: 440, w: 20, h: 20 }))
	assert.deepEqual(placeNew({ box, cam, vw: 1440, vh: 900, avoid: many }), plain)
})

test('job 660 AK3/AK4: a chronology from the middle keeps pills and tab clear of a frame with its tab, notes and pills; connectors do not count', () => {
	const big = { id: 'FR', t: 'frame', x: 1200, y: 700, w: 400, h: 200, r: 0, z: 'a0', parent: null, data: { title: 'Mitte' }, style: {}, group: null, lock: null }
	const n1 = { ...sticky('N1'), x: 1000, y: 730, z: 'a1' }
	const kid = { ...sticky('K1'), x: 20, y: 20, z: 'a2', parent: 'FR' }
	const con = { id: 'C1', t: 'connector', x: 0, y: 0, w: 1440, h: 900, r: 0, z: 'a3', parent: null, data: { from: { x: 0, y: 0 }, to: { x: 1440, y: 900 } }, style: {}, group: null, lock: null }
	const m = new SceneModel()
	m.load([big, n1, kid, con])
	const boxes = avoidBoxes(m, 1)
	assert.equal(boxes.length, 2, 'the frame and the note; not its child, not the connector')
	assert.deepEqual(boxes.find((b) => b.x === 1200), { x: 1200, y: 700 - FRAME_TITLE_BAND, w: 400, h: 200 + FRAME_TITLE_BAND })
	// a wide screen (2560 × 1600): the chronology fits beside the frame
	const view = { vw: 2560, vh: 1600, cam: { x: 0, y: 0, scale: 1 }, insets: INSETS, pad: 40 }
	const placed = placeIntent(m, { type: 'create', t: 'frame', at: { x: 720, y: 450 }, rect: null, place: 'centre', ch: { start: '2016', unit: 'year', scale: 'lens', v: 2 } }, view)
	assert.equal(placed.camera, null)
	const put = createItem(m, placed.intent, () => 'NEW', () => 0.5).ops[0]
	const sides = endSides(put.p.data.ch)
	const a = { x: put.p.x - sides.left, y: put.p.y - FRAME_TITLE_BAND, w: put.p.w + sides.left + sides.right, h: put.p.h + FRAME_TITLE_BAND }
	for (const b of boxes) assert.equal(hits(a, b, G), false, JSON.stringify([a, b]))
	assert.ok(within(a, freeInside(2560, 1600, INSETS)), 'pills and tab in the free part')
	// an existing chronology's pills count too
	const ch = { ...big, id: 'CH', data: { title: 'Zeit', ch: { start: '2016', unit: 'year', scale: 'lens', v: 2 } } }
	m.load([ch])
	const [b] = avoidBoxes(m, 2)
	assert.equal(b.x, 1200 - endSides(ch.data.ch).left / 2)
})

test('job 660 AK5: the six tiles of the gallery avoid a note in the middle of the view: in view, selected, one undo step', async () => {
	// a wide screen (3000 × 1800): even the swimlanes (1200 × 600) fit beside the note
	const N = ID('N9')
	const note = sticky(N, { x: WIDE.x + WIDE.w / 2 - 100, y: WIDE.y + WIDE.h / 2 - 100 })
	for (const key of ['table', 'mindmap', 'lanes', 'plan', 'chrono', 'org']) {
		const h = await open({ items: [note], ui: { viewInsets: () => INSETS, viewTop: () => 120, viewBottom: () => 60, onStartCard: () => {} } })
		h.s.container = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 3000, height: 1800 }) }
		const n = h.tr.calls.length
		const id = h.s.insertDiagram(key)
		const put = (await h.opsSince(n)).find((o) => o.id === id)
		const a = area(put)
		if (put.p.data?.ch) {
			const sd = endSides(put.p.data.ch)
			a.x -= sd.left
			a.w += sd.left + sd.right
		}
		inside(a, { x: 0, y: 0, scale: 1 }, WIDE, key)
		assert.equal(hits(a, note, G), false, key + " clear of the note " + JSON.stringify([a, note.x, note.y]))
		assert.equal(hits({ ...a, y: a.y - CONTEXT_ROOM_PX, h: a.h + CONTEXT_ROOM_PX }, note, G), false, key + ': its context bar does not cover the note')
		assert.equal(h.scene.callsOf('setCamera').length, 0, key + ': the camera stays')
		assert.deepEqual(h.s.selection, [id])
		assert.equal(h.s.undoStack.done.length, 1)
		h.s.undo()
		assert.equal(h.s.model.has(id), false, key + ': one undo removes it')
		h.s.destroy()
	}
})

test('job 660 AK6: a click with the tool keeps its point on a note; placeLanes without a point avoids it', async () => {
	const N = ID('N8')
	const note = sticky(N, { x: 600, y: 400 })
	const h = await open({ items: [note] })
	let n = h.tr.calls.length
	h.scene.callbacks.onIntent({ type: 'create', t: 'table', at: { x: 700, y: 500 }, rect: null })
	h.scene.callbacks.onIntent({ type: 'create', t: 'frame', at: { x: 700, y: 500 }, rect: null, lanes: true })
	const puts = (await h.opsSince(n)).filter((o) => o.o === 'put')
	for (const put of puts) assert.equal(put.p.x + put.p.w / 2 + (put.p.parent ? h.s.model.abs(put.p.parent).x : 0), 700, put.t + ' at the click')
	h.s.destroy()
	const centre = sticky(N, { x: WIDE.x + WIDE.w / 2 - 100, y: WIDE.y + WIDE.h / 2 - 100 })
	const h2 = await open({ items: [centre] })
	h2.s.container = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 3000, height: 1800 }) }
	n = h2.tr.calls.length
	const id = h2.s.placeLanes()
	const put = (await h2.opsSince(n)).find((o) => o.id === id)
	assert.equal(hits(area(put), centre, G), false, 'the pool beside the note')
	inside(area(put), { x: 0, y: 0, scale: 1 }, WIDE, 'pool')
	h2.s.destroy()
})

test('job 660 AK8: freeSpot with FREE_MAX_OBSTACLES boxes in the region takes under 30 ms', () => {
	let seed = 3
	const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
	const avoid = Array.from({ length: FREE_MAX_OBSTACLES }, () => ({ x: rnd() * 3000, y: rnd() * 2000, w: 60 + rnd() * 120, h: 60 + rnd() * 120 }))
	const region = { x: 0, y: 0, w: 3000, h: 2000 }
	freeSpot({ w: 400, h: 300, region, at: { x: 1300, y: 850 }, avoid, gap: G })
	const t0 = performance.now()
	for (let k = 0; k < 5; k++) freeSpot({ w: 400, h: 300, region, at: { x: 1300, y: 850 }, avoid, gap: G })
	const ms = (performance.now() - t0) / 5
	assert.ok(ms < 30, `${ms.toFixed(1)} ms`)
})

test('job 660 round 1: a mind map beside a column of notes keeps its wider context bar off them (100 % and 40 %)', () => {
	const ins = { left: 64, top: 120, bottom: 60 }
	for (const scale of [1, 0.4]) {
		const f = freeInside(1440, 900, ins)
		const cam = { x: 0, y: 0, scale }
		// the middle of the free part in world units
		const cx = (f.x + f.w / 2) / scale
		const cy = (f.y + f.h / 2) / scale
		const notes = [0, 1, 2].map((k) => ({ ...sticky('N' + k), x: cx - 100, y: cy - 340 + k * 240, z: 'b' + k }))
		const m = new SceneModel()
		m.load(notes)
		for (const it of [{ t: 'mindmap' }, { t: 'mindmap', style: { layout: 'org' } }]) {
			const placed = placeIntent(m, { type: 'create', at: { x: cx, y: cy }, rect: null, place: 'centre', ...it }, { vw: 1440, vh: 900, cam, insets: ins, pad: 40 })
			const p = createItem(m, placed.intent, () => 'M', () => 0.5).ops[0].p
			// the bar: CONTEXT_BAR_W_PX wide, centred, CONTEXT_ROOM_PX above the item (screen px → world)
			const bar = { x: p.x + p.w / 2 - CONTEXT_BAR_W_PX / 2 / scale, y: p.y - CONTEXT_ROOM_PX / scale, w: CONTEXT_BAR_W_PX / scale, h: CONTEXT_ROOM_PX / scale }
			for (const n of notes) {
				assert.equal(hits({ x: p.x, y: p.y, w: p.w, h: p.h }, n, G / scale), false, `${scale} ${JSON.stringify(it)}: item clear of ${n.id}`)
				assert.equal(hits(bar, n), false, `${scale} ${JSON.stringify(it)}: its bar clear of ${n.id}: ${JSON.stringify(bar)}`)
			}
			inside({ x: p.x, y: p.y, w: p.w, h: p.h }, cam, f, 'in the free part')
			assert.equal(placed.camera, null)
		}
	}
})

test('job 774: beside a column a new org chart takes a spot where its bar fits between the tool bar and the notes', () => {
	const ins = { left: 60, top: 172, bottom: 60 }
	const cam = { x: -6400, y: -150, scale: 1 }
	const notes = [0, 1, 2].map((k) => ({ ...sticky('N' + k), x: -6060, y: 130 + k * 240, z: 'b' + k }))
	const m = new SceneModel()
	m.load(notes)
	const placed = placeIntent(m, { type: 'create', at: { x: -5960, y: 440 }, rect: null, place: 'centre', t: 'mindmap', style: { layout: 'org' } }, { vw: 820, vh: 1136, cam, insets: ins, pad: 40 })
	const p = createItem(m, placed.intent, () => 'M', () => 0.5).ops[0].p
	const w = CONTEXT_BAR_W_PX
	// where the bar goes: centred, pushed behind the tool bar (components/barPlace.js)
	const bar = { x: Math.max(p.x + p.w / 2 - w / 2, cam.x + ins.left + 8), y: p.y - CONTEXT_ROOM_PX, w, h: CONTEXT_ROOM_PX }
	for (const n of notes) assert.equal(hits(bar, n), false, n.id + ' ' + JSON.stringify(bar))
})

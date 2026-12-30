/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Bughunt job 774, session part: each test names its find (F<n>) and fails without its fix.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BoardSession } from '../../../src/board/BoardSession.js'
import { planChange } from '../../../src/board/aiChange.js'
import { flowPayload } from '../../../src/board/aiFlow.js'
import { decodeFile } from '../../../src/util/xmlRead.js'
import { describeDiagram, parseText, textFlow, textPlan } from '../../../src/board/processText.js'
import { PARTS } from '../../../src/util/parts.js'
import { HttpError } from '../../../src/sync/http.js'
import { userTransport } from '../../../src/sync/transport.js'
import { comeBack } from '../../../src/board/signedOut.js'
import { bannerFor } from '../../../src/components/banner.js'
import { FakeClock } from '../sync/fakeClock.mjs'
import { FakeScene, ID, RoutedModel, frame, memoryStorage, shape, sticky } from './fakes.mjs'
import { lwwServer } from './fakes774.mjs'

const S = ID(1)
const F = ID(2)
const T0 = 1760100000000
const ALICE = { pid: 'p1', name: 'Alice', role: 'owner', guest: false }

/**
 * A session on a small last-write-wins server; h.srv.write(ops) = another person's change.
 *
 * @param {object} [o] items, me, ui, storage, down: () => boolean (no network)
 * @return {Promise<object>}
 */
async function open({ items = [shape(S)], me = ALICE, ui = {}, storage = memoryStorage(), res = null, deps = {} } = {}) {
	const clock = new FakeClock(10000)
	const srv = lwwServer(items)
	const got = { selection: [], rescue: [], infos: [], toasts: [] }
	const net = { down: null }
	const tr = {
		kind: 'user',
		calls: [],
		async snapshot() {
			return { proto: 2, epoch: 'k3x9a0b2', now: T0, rev: srv.rev, minRev: 0, board: { id: 7, title: 'Board', role: me.role, metaRev: 3, meta: {} }, me, items: srv.items() }
		},
		async sync(body) {
			if (net.down) throw net.down
			tr.calls.push(structuredClone(body))
			const r = body.ops ? (res ?? srv.apply)(body.ops) : null
			const out = { rev: srv.rev, ...srv.since(body.since), presence: {} }
			if (r) out.acks = { seq: body.seq, rev: srv.rev, res: r }
			return out
		},
	}
	const s = new BoardSession({
		container: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }) },
		mode: 'user',
		boardId: 7,
		ui: { onSelection: (x) => got.selection.push(x), onRescue: (x) => got.rescue.push(x), ...ui },
		deps: {
			SceneModel: RoutedModel, SceneManager: FakeScene, transport: tr, storage,
			now: clock.now, sleep: clock.sleep, rand: () => 0.5, win: null,
			toast: (m) => got.toasts.push(m), info: (m) => got.infos.push(m), wall: () => T0 - 10000 + clock.now(), ...deps,
		},
	})
	await s.open()
	await clock.advance(0)
	return { s, clock, tr, srv, got, net, scene: s.scene, model: s.model }
}

test('F12 the bar hears of every change of a selected item it shows: undo, another person; a text alone reports nothing', async () => {
	const h = await open({ items: [shape(S, { style: { fill: '#ffffff' } })] })
	h.scene.callbacks.onSelection([S])
	h.s.setStyle('style.fill', '#faea89')
	assert.equal(h.got.selection.at(-1).fill, '#faea89')
	await h.clock.advance(1000)
	h.s.undo()
	await h.clock.advance(1000)
	assert.equal(h.got.selection.at(-1).fill, '#ffffff', 'after undo')
	h.srv.write([{ o: 'patch', id: S, p: { 'style.fill': '#ffadad', 'data.kind': 'diamond' } }])
	await h.clock.advance(5000)
	assert.deepEqual([h.got.selection.at(-1).fill, h.got.selection.at(-1).kind], ['#ffadad', 'diamond'], 'from another person')
	const n = h.got.selection.length
	h.srv.write([{ o: 'patch', id: S, p: { 'data.text': 'words of Bob' } }])
	await h.clock.advance(5000)
	assert.equal(h.got.selection.length, n)
	h.s.destroy()
})

test('F15 F16 an editor under "Not saved" says so to the bar and the start tiles; a take-over or its end lifts it', async () => {
	const h = await open({ items: [sticky(S)] })
	h.scene.callbacks.onSelection([S])
	h.scene.callbacks.onEditing(S, false)
	assert.deepEqual([h.got.selection.at(-1).richEditing, h.got.selection.at(-1).editorNotice], [true, false])
	h.s.loseLease(S, 'Not saved.')
	assert.equal(h.got.selection.at(-1).editorNotice, true)
	h.scene.callbacks.onEditing(S, true)
	assert.equal(h.got.selection.at(-1).editorNotice, false, 'taken over')
	h.s.loseLease(S, 'Not saved.')
	h.scene.callbacks.onEditing(null, false)
	assert.equal(h.got.selection.at(-1).editorNotice, false, 'closed')
	h.s.destroy()
})

const LANE = 'l00000001'
const COL = 'c00000001'
const laned = () => frame(F, { w: 800, h: 400, data: { title: 'T', lanes: { [LANE]: { o: 'a0', t: 'Old', h: 200 } }, cols: { [COL]: { o: 'a0', t: 'Col', w: 200 } } } })

test('F30 the offline name of a lane, a column or a group comes to the copy dialog when the frame is gone', async () => {
	for (const [path, text] of [['data.lanes.' + LANE + '.t', 'New lane'], ['data.cols.' + COL + '.t', 'New column'], ['data.lgroups.g00000001', 'New group']]) {
		const h = await open({ items: [laned()] })
		h.s.handleFailed([{ op: { o: 'patch', id: F, p: { [path]: text } }, code: 'gone' }])
		await h.clock.advance(0)
		assert.equal(h.got.rescue.length + h.scene.callsOf('openTextEditor').length, 1, path)
		assert.equal(h.got.rescue[0]?.text ?? h.scene.callsOf('openTextEditor')[0][2].text, text)
		h.s.destroy()
	}
})

test('F53 a new note refused because the right to edit went is not called deleted', async () => {
	const h = await open()
	const N = ID(9)
	h.s.handleFailed([{ op: { o: 'put', id: N, t: 'sticky', p: { data: { text: 'offline words' } } }, code: 'denied' }])
	await h.clock.advance(0)
	assert.deepEqual(h.got.rescue, [{ id: N, text: 'offline words', gone: false, denied: true }])
	h.s.destroy()
})

test('F18 the first view of a board fits into the part the bars leave free, once they are drawn; not over a view of the person', async () => {
	const bars = { top: 58, left: 0, bottom: 0, right: 0 }
	class S2 extends FakeScene {
		fit(rect, pad, insets) { this.camera = { x: insets?.left ?? 0, y: insets?.top ?? 0, scale: 0.5 }; this.log('fit', rect, pad, insets) }
	}
	const h = await open({ ui: { viewInsets: () => ({ ...bars }) }, deps: { SceneManager: S2 } })
	assert.deepEqual(h.scene.callsOf('fit').map((c) => c[3]), [{ ...bars }], 'as far as the bars are there')
	bars.left = 58
	h.s.fitOnOpen()
	assert.deepEqual(h.scene.callsOf('fit').at(-1)[3], { ...bars })
	bars.left = 80
	h.s.fitOnOpen()
	assert.equal(h.scene.callsOf('fit').length, 2, 'only once')
	h.s.destroy()
	const g = await open({ ui: { viewInsets: () => ({ ...bars }) }, deps: { SceneManager: S2 } })
	g.scene.setCamera({ x: 5, y: 5, scale: 1 })
	g.s.fitOnOpen()
	assert.equal(g.scene.callsOf('fit').length, 1, 'something moved the view: it stays')
	g.s.destroy()
})

const enc = (s, name) => (name === 'latin1' ? Uint8Array.from(s, (c) => c.charCodeAt(0)) : new TextEncoder().encode(s))
const bpmnXmlOf = (encoding) => '<?xml version="1.0" encoding="' + encoding + '"?>\n<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC"><process id="p"><task id="a" name="Prüfung für Müller"/></process><bpmndi:BPMNDiagram><bpmndi:BPMNPlane bpmnElement="p"><bpmndi:BPMNShape bpmnElement="a"><dc:Bounds x="0" y="0" width="140" height="80"/></bpmndi:BPMNShape></bpmndi:BPMNPlane></bpmndi:BPMNDiagram></definitions>'

test('F28 a BPMN file is read in the encoding it names', async () => {
	for (const [name, how] of [['ISO-8859-1', 'latin1'], ['windows-1252', 'latin1'], ['UTF-8', 'utf8'], ['x-made-up', 'utf8']]) {
		const h = await open({ items: [] })
		assert.equal(await h.s.insertBpmnFile(enc(bpmnXmlOf(name), how)), true, name)
		assert.equal([...h.model.ids()].map((id) => h.model.get(id).data.text)[0], 'Prüfung für Müller', name)
		h.s.destroy()
	}
	assert.equal(decodeFile(Uint8Array.of(0xff, 0xfe, 0x3c, 0, 0xfc, 0)), '<ü')
	assert.equal(decodeFile(Uint8Array.of(0, 0x3c, 0, 0xfc)), '<ü')
})

test('F34 an inserted process and a BPMN file cover nothing: a free spot of the view, else beside what is there', async () => {
	const over = (h, news) => news.some((a) => [...h.model.ids()].filter((id) => !news.includes(id)).some((b) => {
		const [p, q] = [h.model.abs(a), h.model.abs(b)]
		return h.model.get(a).t !== 'connector' && p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h
	}))
	for (const items of [[sticky(S, { x: 540, y: 300 })], Array.from({ length: 24 }, (_, i) => sticky(ID(i + 1), { x: (i % 6) * 220, y: Math.floor(i / 6) * 220 }))]) {
		const h = await open({ items })
		const before = new Set(h.model.ids())
		assert.equal(await h.s.insertBpmnFile(enc(bpmnXmlOf('UTF-8'), 'utf8')), true)
		assert.equal(over(h, [...h.model.ids()].filter((id) => !before.has(id))), false, items.length + ' notes, BPMN')
		const now = new Set(h.model.ids())
		assert.equal(await h.s.insertAiFlow({ nodes: [{ type: 'start', text: 'A' }, { type: 'step', text: 'B' }], edges: [{ from: 0, to: 1 }] }, 'flowchart'), true)
		assert.equal(over(h, [...h.model.ids()].filter((id) => !now.has(id))), false, items.length + ' notes, flow')
		h.s.destroy()
	}
})

test('F32 "yes" and "no" to the same step: the window takes its own text, both arrows stay, a new diagram gets both', () => {
	const A1 = ID(11)
	const B1 = ID(12)
	const conn = (id, label, ay) => ({ id, t: 'connector', x: 0, y: 0, w: 0, h: 0, r: 0, z: 'a5', parent: null, data: { route: 'elbow', start: { item: A1, ax: 1, ay }, end: { item: B1, ax: 0, ay }, label }, style: { endCap: 'arrow' } })
	const m = new RoutedModel()
	m.load([shape(A1, { data: { kind: 'diamond', text: 'OK?' } }), shape(B1, { x: 500, data: { kind: 'rect', text: 'Next' } }), conn(ID(13), 'yes', 0.5), conn(ID(14), 'no', 0.5)])
	const ids = [A1, B1, ID(13), ID(14)]
	const text = describeDiagram(m, ids)
	const parsed = parseText(text)
	assert.equal(parsed.ok, true, text)
	assert.deepEqual(parsed.edges.map((e) => e.label).sort(), ['no', 'yes'])
	const p = textPlan(m, ids, text)
	const r = planChange(m, p.ids, p.change)
	assert.deepEqual([r.ops, r.status.edges, r.status.removedEdges], [[], ['same', 'same'], []], 'applied unchanged: nothing changes')
	const twice = parseText(text.replace(/yes|no/g, 'yes'))
	assert.deepEqual([twice.ok, twice.error], [false, 'twice'])
	const made = flowPayload(textFlow(parsed).flow).items.filter((i) => i.t === 'connector')
	assert.equal(made.length, 2)
	assert.notDeepEqual([made[0].data.start, made[0].data.end], [made[1].data.start, made[1].data.end], 'not on top of each other')
})

test('F90 "Save in Files" runs once at a time and says so', async () => {
	let done
	const views = []
	const h = await open({ items: [shape(S)], ui: { onProcessText: (v) => views.push(v) }, deps: { parts: { ...PARTS, processText: async () => ({ describeDiagram: () => 'x', saveInFiles: () => new Promise((r) => { done = r }) }) } } })
	h.s.select([S])
	await h.s.processTextOpen()
	const first = h.s.processTextSave('text')
	await h.clock.advance(0)
	assert.equal(views.at(-1).saving, true)
	assert.equal(await h.s.processTextSave('text'), false, 'a second click')
	done({ ok: true, path: 'a.md' })
	assert.equal(await first, true)
	assert.equal(views.at(-1).saving, false)
	h.s.destroy()
})

test('F97 signed out while offline: the changes wait, a sign-in of the same person sends them, another account gets none', async () => {
	const h = await open()
	const gone401 = new HttpError(401, 'http_401', '')
	const realSnap = h.tr.snapshot
	h.net.down = gone401
	h.tr.snapshot = async () => { throw gone401 }
	h.s.commit({ ops: [{ o: 'patch', id: S, p: { x: 777 } }], inverse: [{ o: 'patch', id: S, p: { x: 0 } }] }, { urgent: true })
	await h.clock.advance(12000)
	assert.equal(h.s.status, 'logged_out')
	assert.equal(h.s.statusReason, 'unsent')
	assert.equal(bannerFor('logged_out', 'unsent').action, 'signin-tab')
	assert.equal(await h.s.prepareLeave(), false, 'leaving asks')
	assert.equal(await comeBack(h.s), false, 'still signed out')
	h.net.down = null
	h.tr.snapshot = async () => ({ ...await realSnap.call(h.tr), me: { ...ALICE, pid: 'p2' } })
	await h.clock.advance(6000)
	const calls = h.tr.calls.length
	assert.equal(await comeBack(h.s), false, 'another account')
	await h.clock.advance(6000)
	assert.equal(h.tr.calls.length, calls, 'nothing is sent in its name')
	h.tr.snapshot = realSnap
	assert.equal(await comeBack(h.s), true)
	await h.clock.advance(2000)
	assert.equal(h.srv.live.get(S).x, 777)
	assert.deepEqual([h.s.status, h.s.frozen, h.s.replica.pendingCount()], ['online', false, 0])
	assert.equal(await h.s.prepareLeave(), true)
})

test('F97 the access ended while a text was unsent: the text comes to the copy dialog and leaving asks', async () => {
	const h = await open({ items: [sticky(S)] })
	h.net.down = new HttpError(0, 'network', '')
	h.s.commit({ ops: [{ o: 'patch', id: S, p: { 'data.text': 'written offline' } }], inverse: [{ o: 'patch', id: S, p: { 'data.text': '' } }] }, { urgent: true })
	await h.clock.advance(3000)
	h.net.down = new HttpError(404, 'not_found', '', null, true)
	await h.clock.advance(20000)
	assert.equal(h.s.status, 'gone')
	assert.deepEqual(h.got.rescue.map((x) => x.text), ['written offline'])
	assert.equal(await h.s.prepareLeave(), false)
})

test('F97 nobody signed in yet: the way back asks the login page and loads no snapshot (no 401)', async () => {
	const tr = userTransport(7, { loginUrl: () => '/login', fetch: async () => ({ type: 'basic', status: 200 }) })
	assert.equal(await tr.signedIn(), false)
	assert.equal(await userTransport(7, { loginUrl: () => '/login', fetch: async () => ({ type: 'opaqueredirect', status: 0 }) }).signedIn(), true)
})

test('F11 the next note of a series asks the board to bring it into view', async () => {
	const h = await open({ items: [sticky(S)] })
	h.s.seriesNext(S)
	await Promise.resolve()
	assert.equal(h.scene.callsOf('openTextEditor').at(-1)[2].follow, true)
	h.s.destroy()
})

/** The fake scene's screen follows its camera, as the real one's. */
const realScreen = (scene) => { scene.screenToWorld = (x, y) => ({ x: scene.camera.x + x / scene.camera.scale, y: scene.camera.y + y / scene.camera.scale }) }

test('F34 an inserted process under the bars comes into the free part of the view, never larger; one clear of them moves nothing', async () => {
	const h = await open({ items: [sticky(S, { x: 500, y: 100 })], ui: { viewInsets: () => ({ top: 60, left: 60, right: 0, bottom: 60 }), viewTop: () => 110 } })
	const asked = []
	realScreen(h.scene)
	h.scene.cameraForRect = (...a) => { asked.push(a); return { x: 0, y: -50, scale: 1 } }
	h.scene.setCamera({ x: 0, y: 0, scale: 1 })
	h.s.showPasted([S])
	assert.equal(asked.length, 1)
	assert.deepEqual([asked[0][2].top, asked[0][3]], [110, 1])
	assert.equal(h.scene.getCamera().y, -50)
	h.scene.setCamera({ x: 0, y: -100, scale: 1 })
	h.s.showPasted([S])
	assert.equal(asked.length, 1)
	h.s.destroy()
})

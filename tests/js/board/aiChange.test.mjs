/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 341: "Change with AI".
 * - AK4 the offer (ok, many, locked, none) and the bar's greyed button
 * - AK5 planChange: new shapes beside their neighbours, the following ones
 *   move on, renamed, retyped, deleted, connectors by pair; one undo step
 * - AK6 planMindmapChange: add, rename, move, delete; the limits
 * Factory job 370: BPMN processes and flowcharts change through their
 *   process text (sessionAiChange.js mode text): the offer, the window,
 *   readable and unreadable answers with the second try, a question, a
 *   reload, Apply as "Process text"; the mind map stays frozen.
 * - AK8 the preview
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { BoardSession } from '../../../src/board/BoardSession.js'
import { changePreview, planChange, planMindmapChange } from '../../../src/board/aiChange.js'
import { MINDMAP_CHANGE_OFFERED, changeHint, diagramOf, fingerprint, offerChange } from '../../../src/board/aiChangeBase.js'
import { textCheck } from '../../../src/board/processText.js'
import { SessionAi } from '../../../src/board/sessionAi.js'
import { modelItems } from '../../../src/board/sessionConsts.js'
import { UndoStack } from '../../../src/board/undo.js'
import { HttpError } from '../../../src/sync/http.js'
import { barGroups, barItems, contextSections } from '../../../src/components/contextbar.js'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { applyMindmapPatch, checkMindmap, mindTree, nodeText, nodesOf } from '../../../src/model/mindmap.js'
import { FakeClock } from '../sync/fakeClock.mjs'
import { FakeScene, connector, memoryStorage, shape, sticky } from './fakes.mjs'

const id = (n) => '01JB' + String(n).padStart(22, '0')
const [A, B, C, D, N1] = [id(1), id(2), id(3), id(4), id(9)]
const [AB, BC, CD] = [id(11), id(12), id(13)]

/** A → B → C top to bottom, 100 apart; A is styled. */
function chain() {
	return [
		shape(A, { x: 0, y: 0, w: 160, h: 60, data: { kind: 'terminal', text: 'Start' }, style: { fill: '#fde68a', stroke: '#1a1a1a', strokeWidth: 2 }, z: 'i1' }),
		shape(B, { x: 0, y: 160, w: 200, h: 80, data: { kind: 'rect', text: '**Approve**' }, z: 'i2' }),
		shape(C, { x: 0, y: 340, w: 160, h: 60, data: { kind: 'terminal', text: 'End' }, z: 'i3' }),
		connector(AB, { item: A }, { item: B }, { data: { start: { item: A }, end: { item: B }, route: 'elbow' } }),
		connector(BC, { item: B }, { item: C }, { data: { start: { item: B }, end: { item: C }, route: 'elbow', label: 'ok' } }),
	]
}

function model(items) {
	const m = new SceneModel()
	m.load(structuredClone(items))
	return m
}

test('AK4 the offer: shapes with their connectors; too many, locked, other items; (job 370) only a diagram the process text reads, a mind map never', () => {
	const m = model([...chain(), sticky(D), shape(id(5), { data: { kind: 'image', text: '' } }), shape(id(6), { data: { kind: 'rect', text: 'plain' } })])
	assert.deepEqual(diagramOf(m, [A, B, C]), { mode: 'shapes', ids: [A, B, C, AB, BC], shapes: [A, B, C], connectors: [AB, BC] }, 'the connectors between them, by id')
	assert.deepEqual(diagramOf(m, [B, BC, C]).connectors, [BC], 'only connectors with both ends among the shapes')
	assert.equal(offerChange(m, [A, B, AB]), 'ok')
	assert.equal(offerChange(m, [A, D]), false, 'a note')
	assert.equal(offerChange(m, [id(5)]), false, 'a picture')
	assert.equal(offerChange(m, [AB]), false, 'connectors only')
	assert.equal(offerChange(m, [B, id(6)]), false, 'job 370: plain shapes are no process')
	const many = Array.from({ length: 51 }, (_, i) => shape(id(100 + i), { x: i * 10, data: { kind: 'terminal', text: 't' } }))
	assert.equal(offerChange(model(many), many.map((s) => s.id)), 'many')
	assert.equal(offerChange(model(many.slice(0, 50)), many.slice(0, 50).map((s) => s.id)), 'ok')
	const locked = chain()
	locked[1].lock = { by: 'pidalice00000001', at: 1 }
	assert.equal(offerChange(model(locked), [A, B, C]), 'locked')
	const mm = { id: id(7), t: 'mindmap', x: 0, y: 0, w: 100, h: 40, r: 0, z: 'i5', parent: null, data: { nodes: { ba: { naaaaaaaa: { o: 'i0' } } } }, style: {} }
	assert.equal(MINDMAP_CHANGE_OFFERED, false)
	assert.equal(offerChange(model([mm]), [id(7)]), false, 'job 369: a mind map stays frozen')
	assert.equal(offerChange(model([mm, ...chain()]), [id(7), A]), false, 'a mind map only alone')
	assert.equal(changeHint('many'), 'At most 50 shapes can be changed with AI.')
	assert.equal(changeHint('locked'), 'Unlock the items first.')
	assert.equal(changeHint('ok'), null)
	const bar = readFileSync(new URL('../../../src/components/ContextBar.vue', import.meta.url), 'utf8')
	assert.match(bar, /:aria-disabled="aiChangeHint \? 'true' : undefined"/)
	assert.doesNotMatch(bar, /data-knorke-action="ai-change"\s+:disabled/)
})

test('job 370 AK1 the bar offers "Change with AI" beside "Process text" only; greyed with its hint; a mind map never', () => {
	for (const change of ['ok', 'many', 'locked']) {
		const shapes = { count: 3, types: ['shape', 'connector'], ai: { change }, check: true, ptext: true }
		assert.ok(barItems(shapes).includes('ai-change'), change)
		assert.equal(contextSections(shapes).aiChange, change)
		assert.deepEqual(barItems(shapes).filter((x) => ['check-diagram', 'process-text'].includes(x)), ['check-diagram', 'process-text'], change)
		assert.ok(!barItems({ ...shapes, ptext: false, check: false }).includes('ai-change'), 'no process text, no AI change ' + change)
	}
	assert.ok(!barItems({ count: 3, types: ['shape'], ai: { change: false }, check: true, ptext: true }).includes('ai-change'), 'AI not available')
	const notes = { count: 3, types: ['sticky', 'shape'], ai: { summarise: true, cluster: true, change: false } }
	assert.deepEqual(barGroups(notes).find((g) => g.includes('ai-summarise')), ['ai-summarise', 'ai-cluster'])
	// a mind map: the session's offer is false (offerChange above), the bar shows nothing
	assert.ok(!barItems({ count: 1, types: ['mindmap'], ai: { change: false } }).includes('ai-change'))
})

test('job 370 AK1 aiChangeOpen opens the window "Process text" of the selection; a greyed button says its hint', () => {
	const opened = []
	const toasts = []
	const self = (offer) => ({
		ai: { change: { open: (sel) => offer === 'ok' && sel.length === 3, offer: () => offer } },
		selection: [A, B, C], model: model(chain()), toast: (m) => toasts.push(m), processTextOpen: (fresh, ids) => { opened.push([fresh, ids]); return Promise.resolve(true) },
	})
	assert.equal(BoardSession.prototype.aiChangeOpen.call(self('ok')), true)
	assert.deepEqual(opened, [[false, [A, B, C]]])
	assert.equal(BoardSession.prototype.aiChangeOpen.call(self('many')), false)
	assert.deepEqual(toasts, ['At most 50 shapes can be changed with AI.'])
	assert.equal(opened.length, 1)
})

/** The answer: A → N1 (Review) → B (renamed) ; C deleted. */
const ANSWER = {
	nodes: [{ ref: A, type: 'terminal', text: 'Start' }, { ref: null, type: 'rect', text: 'Review' }, { ref: B, type: 'rect', text: 'Approve now' }],
	edges: [{ from: 0, to: 1, label: '' }, { from: 1, to: 2, label: '' }],
}

test('AK5 planChange: a new step under its predecessor, the following ones move down, renamed, deleted, connectors by pair', () => {
	const m = model(chain())
	const r = planChange(m, [A, B, C, AB, BC], ANSWER, { newId: () => N1 + String(Math.random()).slice(2, 2) })
	assert.equal(r.full, false)
	const put = r.ops.find((o) => o.o === 'put' && o.t === 'shape')
	assert.deepEqual([put.p.w, put.p.h, put.p.style.fill, put.p.parent, put.p.data], [160, 60, '#fde68a', null, { kind: 'rect', text: 'Review' }], 'size, colour and parent of its neighbour A')
	// gap A → B is 100: the new one sits 100 below A, centred on it
	assert.deepEqual([put.p.x, put.p.y], [0, 160])
	const bPatch = r.ops.find((o) => o.o === 'patch' && o.id === B)
	assert.deepEqual(bPatch.p, { 'data.text': 'Approve now', x: 0, y: 320, parent: null }, 'B renamed and moved by 60 + 100, the whole placement group')
	assert.deepEqual(r.inverse.find((o) => o.o === 'patch' && o.id === B).p, { 'data.text': '**Approve**', x: 0, y: 160, parent: null })
	assert.ok(!r.ops.some((o) => o.id === A), 'A untouched')
	assert.ok(r.ops.some((o) => o.o === 'remove' && o.id === C), 'C deleted')
	assert.ok(r.ops.some((o) => o.o === 'remove' && o.id === BC), 'its connector too')
	assert.ok(r.ops.some((o) => o.o === 'remove' && o.id === AB), 'A → B is no pair of the answer')
	const conns = r.ops.filter((o) => o.o === 'put' && o.t === 'connector')
	assert.equal(conns.length, 2)
	assert.deepEqual(conns.map((c) => [c.p.data.start.item === A, c.p.data.end.item === put.id]), [[true, true], [false, false]])
	assert.deepEqual([conns[1].p.data.start.item, conns[1].p.data.end.item], [put.id, B])
	assert.deepEqual([conns[0].p.data.start.ay, conns[0].p.data.end.ay, conns[0].p.data.route], [1, 0, 'elbow'], 'bottom to top, the route of the diagram')
	assert.deepEqual(new Set(r.selectIds), new Set([put.id, B, ...conns.map((c) => c.id)]))
	// unchanged text with Markdown stays; a label of its own
	const same = planChange(m, [A, B, C, AB, BC], {
		nodes: [{ ref: A, type: 'terminal', text: 'Start' }, { ref: B, type: 'diamond', text: 'Approve' }, { ref: C, type: 'terminal', text: 'End' }],
		edges: [{ from: 0, to: 1, label: '' }, { from: 1, to: 2, label: 'yes' }],
	})
	assert.deepEqual(same.ops, [{ o: 'patch', id: B, p: { 'data.kind': 'diamond' } }, { o: 'patch', id: BC, p: { 'data.label': 'yes' } }], 'only the kind and the label')
	assert.deepEqual(same.inverse, [{ o: 'patch', id: B, p: { 'data.kind': 'rect' } }, { o: 'patch', id: BC, p: { 'data.label': 'ok' } }])
})

test('AK5 planChange: a row from left to right moves on to the right; a node before its successor takes its place', () => {
	const row = [
		shape(A, { x: 0, y: 0, w: 100, h: 60, z: 'i1' }), shape(B, { x: 160, y: 0, w: 100, h: 60, z: 'i2' }),
		connector(AB, { item: A }, { item: B }),
	]
	const m = model(row)
	let k = 0
	const r = planChange(m, [A, B, AB], { nodes: [{ ref: A, type: 'rect', text: 'a' }, { ref: null, type: 'rect', text: 'n' }, { ref: B, type: 'rect', text: 'b' }], edges: [{ from: 0, to: 1, label: '' }, { from: 1, to: 2, label: '' }] }, { newId: () => id(50 + ++k) })
	const put = r.ops.find((o) => o.o === 'put' && o.t === 'shape')
	assert.deepEqual([put.p.x, put.p.y], [160, 0], 'behind A on the x axis, gap 60')
	assert.deepEqual(r.ops.find((o) => o.id === B).p, { 'data.text': 'b', x: 320, y: 0, parent: null })
	const before = planChange(m, [A, B, AB], { nodes: [{ ref: null, type: 'rect', text: 'first' }, { ref: A, type: 'rect', text: '' }, { ref: B, type: 'rect', text: '' }], edges: [{ from: 0, to: 1, label: '' }, { from: 1, to: 2, label: '' }] }, { newId: () => id(70 + ++k) })
	const p2 = before.ops.find((o) => o.o === 'put' && o.t === 'shape')
	assert.deepEqual([p2.p.x, p2.p.y], [0, 0], 'it takes the place of A')
	assert.deepEqual(before.ops.find((o) => o.id === A).p, { x: 160, y: 0, parent: null })
	assert.deepEqual(before.ops.find((o) => o.id === B).p, { x: 320, y: 0, parent: null })
	// a node without neighbours lands right of the diagram
	const alone = planChange(m, [A, B, AB], { nodes: [{ ref: A, type: 'rect', text: '' }, { ref: B, type: 'rect', text: '' }, { ref: null, type: 'ellipse', text: 'x' }], edges: [{ from: 0, to: 1, label: '' }] }, { newId: () => id(90 + ++k) })
	assert.equal(alone.ops.find((o) => o.o === 'put').p.x, 260 + 60)
	assert.equal(planChange(m, [A, B, AB], { nodes: [{ ref: A, type: 'rect', text: '' }, { ref: B, type: 'rect', text: '' }, { ref: null, type: 'rect', text: 'x' }], edges: [{ from: 0, to: 1, label: '' }] }, { limits: { maxItems: 3 } }).full, true, 'a full board')
})

/** A board session with a fake transport and items. */
async function open(items, { ui = {}, ai = null } = {}) {
	const clock = new FakeClock(10000)
	const log = []
	const tr = {
		kind: 'user',
		calls: [],
		async snapshot() {
			return { proto: 2, epoch: 'k3x9a0b2', now: 1760100000000, rev: 5, minRev: 0, board: { id: 7, title: 'B', role: 'owner', metaRev: 3, meta: {} }, me: { pid: 'pidalice00000001', name: 'Alice', role: 'owner', guest: false, mod: true, source: 'own' }, items: structuredClone(items) }
		},
		async sync(body) {
			tr.calls.push(structuredClone(body))
			return { rev: body.since, presence: {} }
		},
		async aiState() {
			return {}
		},
	}
	const s = new BoardSession({
		container: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }) },
		mode: 'user',
		boardId: 7,
		ui,
		deps: {
			SceneModel, SceneManager: FakeScene, transport: tr, storage: memoryStorage(), now: clock.now, sleep: clock.sleep, rand: () => 0.5, win: null,
			toast: (msg) => log.push(msg), info: (msg) => log.push(msg),
			ai: ai ?? { aiState: async () => ({}), startAi: async () => 1, forgetAi: async () => {} },
		},
	})
	await s.open()
	await clock.advance(0)
	return { s, log }
}

const snap = (s) => [...modelItems(s.model)].map((it) => structuredClone(it)).sort((a, b) => (a.id < b.id ? -1 : 1))

test('AK5 Apply is one undo step; undo brings the diagram back as it was', async () => {
	const h = await open(chain())
	const before = snap(h.s)
	const steps = h.s.undoStack.done.length
	assert.equal(await h.s.applyAiChange('shapes', [A, B, C, AB, BC], ANSWER), true)
	assert.equal(h.s.undoStack.done.length, steps + 1)
	assert.ok(!h.s.model.has(C))
	assert.equal(h.s.model.get(B).data.text, 'Approve now')
	assert.equal([...modelItems(h.s.model)].filter((it) => it.t === 'shape').length, 3)
	h.s.undo()
	assert.deepEqual(snap(h.s), before)
	h.s.destroy()
})

/** Centre → First, Second; Second → Deep. */
function mind() {
	return {
		id: id(7), t: 'mindmap', x: 0, y: 0, w: 100, h: 40, r: 0, z: 'i5', parent: null, style: {},
		data: {
			nodes: { ba: { naaaaaaaa: { o: 'i0' }, naaaaaaab: { o: 'i1', p: 'naaaaaaaa', c: '#c2410c' } }, bb: { nbaaaaaaa: { o: 'i0', p: 'naaaaaaaa', c: '#0369a1' }, nbaaaaaab: { o: 'i0', p: 'naaaaaaab' } } },
			texts: { ba: { naaaaaaaa: 'Centre', naaaaaaab: 'Second' }, bb: { nbaaaaaaa: 'First', nbaaaaaab: 'Deep' } },
		},
	}
}

test('AK6 planMindmapChange: add at its place, rename, move, delete; every patch a valid mind map; the limits', () => {
	const it = mind()
	const r = planMindmapChange(it, {
		nodes: [
			{ ref: 'naaaaaaaa', parent: -1, text: 'Centre' },
			{ ref: null, parent: 0, text: 'Zero' },
			{ ref: 'nbaaaaaaa', parent: 0, text: 'First!' },
			{ ref: 'nbaaaaaab', parent: 2, text: 'Deep' },
		],
	}, { rand: () => 0.3 })
	assert.equal(r.full, false)
	let state = it
	for (const p of r.patches) {
		state = applyMindmapPatch(state, p)
		assert.ok(checkMindmap(state.data), 'valid after each patch')
	}
	const tree = mindTree(state)
	const root = tree.nodes.get(tree.root)
	assert.deepEqual(root.kids.map((k) => nodeText(state.data, k)), ['Zero', 'First!'], 'Zero before First; Second gone')
	assert.deepEqual(tree.nodes.get('nbaaaaaaa').kids, ['nbaaaaaab'], 'Deep moved under First')
	assert.ok(!nodesOf(state.data).has('naaaaaaab'))
	assert.ok(typeof nodesOf(state.data).get(root.kids[0]).c === 'string', 'a new main branch gets its colour as by hand')
	assert.deepEqual(r.status.removed, ['Second'])
	// undo: the inverse brings the old map back, valid on the way
	let back = state
	for (const p of r.inverse) {
		back = applyMindmapPatch(back, p)
		assert.ok(checkMindmap(back.data))
	}
	assert.deepEqual(nodesOf(back.data), nodesOf(it.data))
	assert.equal(planMindmapChange(it, { nodes: [{ ref: 'naaaaaaab', parent: -1, text: 'x' }] }), null, 'the centre stays')
	assert.equal(planMindmapChange(it, { nodes: [{ ref: 'naaaaaaaa', parent: -1, text: 'C' }, { ref: null, parent: 0, text: 'x'.repeat(200) }] }, { maxBytes: 300 }).full, true, 'over maxItemBytes')
})

/** sessionAi on a fake host, with a real model. */
function harness(items, { mode = 'edit', state = {} } = {}) {
	const log = { started: [], forgot: [], applied: [], views: [], opened: [] }
	let answer = { ready: true, reason: null, allowed: true, owner: true, notice: { text: null, url: '', hash: 'h', confirmed: true }, limit: { max: 30, used: 0 }, tasks: [], ...state }
	let wake = null
	const m = model(items)
	const s = {
		board: { id: 7, meta: {} }, boardId: 7, clientMode: mode, deps: {}, destroyed: false, frozen: false, mode: 'user', model: m,
		scene: {}, selection: [A, B, C], sync: { poke() {} }, undoStack: new UndoStack(50), viewOnly: false,
		ui: { onAi() {}, onAiDiagram() {}, onAiChange: (v) => log.views.push(v), onAiNotice: async () => true },
	}
	s.deps.ai = {
		aiState: async () => answer,
		startAi: async (b, body) => { log.started.push(body); return 41 + log.started.length - 1 },
		forgetAi: async (b, task) => { log.forgot.push(task) },
	}
	s.deps.aiSleep = () => new Promise((resolve) => { wake = resolve })
	const host = Object.fromEntries(Object.keys(s).map((k) => [k, () => s[k]]))
	Object.assign(host, {
		emitSelection() {}, emitUndo() {}, flushVisible() {}, info() {}, toast() {}, select() {},
		boundsOf: () => null, viewportWorld: () => null, reserveTop: (r) => r, viewTop: () => 0, zoomToRect() {}, insertAiDiagram: () => true,
		previewAiChange: async (md, ids, change) => changePreview(m, md, ids, change),
		applyAiChange: async (md, ids, change) => { log.applied.push([md, ids, change]); return true },
		aiTextCheck: async (text) => textCheck(text),
		openProcessText: async (ids) => { log.opened.push(ids); return true },
	})
	const ai = new SessionAi(host)
	return {
		ai, s, m, log,
		setAnswer: (a) => { answer = { ...answer, ...a } },
		tick: async () => { const w = wake; wake = null; w?.(); for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0)) },
		view: () => log.views.at(-1),
	}
}

/** (Job 370) The process text of chain(), a readable change of it and two unreadable ones. */
const PT = 'Flowchart\n1. Start "Start"\n2. Approve\n  ok → 3\n3. End "End"\n'
const GOOD = 'Flowchart\n1. Start "Start"\n2. Approve\n  ok → 3\n3. Review\n4. End "End"\n'
const BAD = 'Flowchart\n1. Start\n3. End\n'
const BAD2 = 'Flowchart\n1. Start\n2. Approve\n  ok → 9\n'

/** A done task of mode text for the last start. */
const textTask = (h, task, over) => ({ task, kind: 'change', status: 'done', at: 1, mode: 'text', ids: h.log.started.at(-1).ids, base: h.log.started.at(-1).base, ...over })

test('job 370 AK2 a readable AI text goes into the field; the request carries the text of the field', async () => {
	const h = harness(chain())
	await h.ai.load()
	assert.equal(h.ai.change.offer([A, B, C].map((x) => h.m.get(x))), 'ok')
	assert.equal(await h.ai.change.run('x', undefined, PT), false, 'not before the window is open')
	assert.equal(h.ai.change.open([A, B, C]), true)
	assert.equal(h.view().mode, 'text')
	assert.equal(await h.ai.change.run('  add a review step  ', undefined, '  ' + PT), true)
	const body = h.log.started[0]
	assert.deepEqual([body.kind, body.ids, body.prompt, body.text, 'fix' in body], ['change', [A, B, C, AB, BC], 'add a review step', PT.trim(), false])
	assert.equal(body.base, fingerprint(h.m, [A, B, C, AB, BC]))
	assert.equal(h.view().working, true)
	assert.equal(h.ai.change.offer([h.m.get(A)]), false, 'nothing else while it runs')
	h.setAnswer({ tasks: [textTask(h, 41, { text: GOOD })] })
	await h.tick()
	assert.deepEqual([h.view().working, h.view().answer?.text, h.view().error], [false, GOOD, null])
	assert.equal(h.log.started.length, 1)
	// a further request on top of the (hand-changed) text of the field
	const mine = GOOD.replace('Review', 'Review by HR')
	assert.equal(await h.ai.change.run('one more', undefined, mine), true)
	assert.equal(h.log.started[1].text, mine.trim())
	assert.deepEqual(h.log.forgot, [41], 'the old task forgotten first')
	// "Original text" / Close: the task forgotten, the view closed
	h.ai.change.close()
	assert.deepEqual(h.log.forgot, [41, 42])
	assert.equal(h.view().open, false)
	assert.equal(await h.ai.change.run('x', undefined, PT), false)
	// limits
	h.ai.change.open([A, B, C])
	assert.equal(await h.ai.change.run('x', undefined, '   '), false, 'no text')
	assert.equal(await h.ai.change.run('x', undefined, 'Process\n' + 'x'.repeat(20000)), false, 'over 20 000')
	assert.equal(await h.ai.change.run('x'.repeat(1001), undefined, PT), false)
})

test('job 370 AK2 an unreadable AI text is asked once more with its line; unreadable again it stays with the error', async () => {
	const h = harness(chain())
	await h.ai.load()
	h.ai.change.open([A, B, C])
	await h.ai.change.run('add a review step', undefined, PT)
	h.setAnswer({ tasks: [textTask(h, 41, { text: BAD })] })
	await h.tick()
	assert.equal(h.log.started.length, 2, 'the second try')
	assert.deepEqual(h.log.started[1].fix, { answer: BAD, error: 'Line 3: The steps must be numbered 1, 2, 3 … without a gap.' })
	assert.deepEqual([h.log.started[1].prompt, h.log.started[1].text], ['add a review step', PT.trim()])
	assert.deepEqual(h.log.forgot, [41])
	assert.deepEqual([h.view().working, h.view().answer], [true, null], 'the window keeps working')
	h.setAnswer({ tasks: [textTask(h, 42, { text: GOOD })] })
	await h.tick()
	assert.deepEqual([h.view().working, h.view().answer?.text], [false, GOOD], 'the second answer is readable')
	// both unreadable: no third try, the text stays for the field
	const g = harness(chain())
	await g.ai.load()
	g.ai.change.open([A, B, C])
	await g.ai.change.run('add a review step', undefined, PT)
	g.setAnswer({ tasks: [textTask(g, 41, { text: BAD })] })
	await g.tick()
	g.setAnswer({ tasks: [textTask(g, 42, { text: BAD2 })] })
	await g.tick()
	assert.equal(g.log.started.length, 2, 'no third try')
	assert.deepEqual([g.view().working, g.view().answer?.text, g.view().error], [false, BAD2, null])
	// the limit reached at the second try: the first text stays
	const l = harness(chain())
	await l.ai.load()
	l.ai.change.open([A, B, C])
	await l.ai.change.run('add a review step', undefined, PT)
	l.s.deps.ai.startAi = async () => { throw new HttpError(429, 'ai_limit', '', null, true, { max: 30 }) }
	l.setAnswer({ tasks: [textTask(l, 41, { text: BAD })] })
	await l.tick()
	assert.deepEqual([l.view().working, l.view().answer?.text], [false, BAD])
	// failed and the old change of shapes (before job 370): the message, forgotten
	const f = harness(chain())
	await f.ai.load()
	f.ai.change.open([A, B, C])
	await f.ai.change.run('x', undefined, PT)
	f.setAnswer({ tasks: [textTask(f, 41, { status: 'failed', error: 'ai_answer' })] })
	await f.tick()
	assert.equal(f.view().error, 'The AI answer could not be used. Try again.')
	assert.deepEqual(f.log.forgot, [41])
})

test('job 370 AK2 a question of the AI: the answer goes with request, question and the same text', async () => {
	const h = harness(chain())
	await h.ai.load()
	h.ai.change.open([A, B, C])
	assert.equal(await h.ai.change.run("Teile 'Approve' auf", undefined, PT), true)
	h.setAnswer({ tasks: [textTask(h, 41, { question: ' In welche <b>Schritte</b>? ' })] })
	await h.tick()
	assert.deepEqual([h.view().working, h.view().question, h.view().answer], [false, 'In welche <b>Schritte</b>?', null])
	assert.equal(await h.ai.change.run("Teile 'Approve' auf", '   ', PT), false, 'no answer: nothing starts')
	assert.equal(await h.ai.change.run("Teile 'Approve' auf", ' Prüfen und Freigeben ', PT), true)
	const body = h.log.started[1]
	assert.deepEqual([body.prompt, body.question, body.answer, body.text], ["Teile 'Approve' auf", 'In welche <b>Schritte</b>?', 'Prüfen und Freigeben', PT.trim()])
	assert.equal(h.view().question, null)
	// its second try keeps question and answer
	h.setAnswer({ tasks: [textTask(h, 42, { text: BAD })] })
	await h.tick()
	assert.deepEqual([h.log.started[2].question, h.log.started[2].answer, !!h.log.started[2].fix], ['In welche <b>Schritte</b>?', 'Prüfen und Freigeben', true])
})

test('job 370 AK2 a reload takes the newest task over: the window of its diagram opens again; an old change of shapes is forgotten', async () => {
	const ids = [A, B, C, AB, BC]
	const h = harness(chain(), { state: { tasks: [{ task: 9, kind: 'change', status: 'done', at: 1, mode: 'text', ids, base: '0123456789abcdef', text: GOOD }] } })
	await h.ai.load()
	await h.tick()
	assert.deepEqual(h.log.opened, [ids])
	assert.deepEqual([h.view().open, h.view().mode, h.view().answer?.text], [true, 'text', GOOD])
	const old = harness(chain(), { state: { tasks: [{ task: 9, kind: 'change', status: 'done', at: 1, mode: 'shapes', ids, base: '0123456789abcdef', change: ANSWER }] } })
	await old.ai.load()
	assert.deepEqual(old.log.opened, [])
	assert.equal(old.view().error, 'The AI answer could not be used. Try again.')
	assert.deepEqual(old.log.forgot, [9])
})

test('job 370 AK2 the session: "Change with AI" opens "Process text" with the AI; the AI text previews; Apply is one undo step', async () => {
	let started = []
	let answer = { ready: true, reason: null, allowed: true, owner: true, notice: { text: null, url: '', hash: 'h', confirmed: true }, limit: { max: 30, used: 0 }, tasks: [] }
	const views = []
	const ai = []
	const h = await open(chain(), {
		ui: { onProcessText: (v) => views.push(v), onAiChange: (v) => ai.push(v) },
		ai: { aiState: async () => answer, startAi: async (b, body) => { started.push(body); return 50 + started.length }, forgetAi: async () => {} },
	})
	const s = h.s
	await s.ai.load()
	s.select([A, B, C, AB, BC])
	assert.equal(s.aiChangeOpen(), true)
	await new Promise((r) => setTimeout(r, 0))
	await new Promise((r) => setTimeout(r, 0))
	assert.deepEqual([views.at(-1).ai, views.at(-1).start], [true, PT])
	assert.equal(await s.processTextAi('add a review step', undefined, views.at(-1).start), true)
	assert.equal(started[0].text, PT.trim())
	answer = { ...answer, tasks: [{ task: 51, kind: 'change', status: 'done', at: 1, mode: 'text', ids: started[0].ids, base: started[0].base, text: GOOD }] }
	await s.ai.load()
	for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0))
	assert.equal(ai.at(-1).answer.text, GOOD)
	// the window previews it (ProcessTextDialog emits preview), Apply as "Process text"
	assert.equal(await s.processTextPreview(GOOD), true)
	assert.equal(views.at(-1).preview.counts.added, 1)
	const before = s.undoStack.done.length
	assert.equal(await s.processTextApply(GOOD), true)
	assert.equal(s.undoStack.done.length, before + 1, 'one undo step')
	assert.ok([...modelItems(s.model)].some((it) => it.t === 'shape' && it.data.text === 'Review'))
	assert.equal(views.at(-1), null)
	assert.equal(ai.at(-1).open, false, 'the AI change closed with the window')
	s.undo()
	assert.ok(![...modelItems(s.model)].some((it) => it.t === 'shape' && it.data.text === 'Review'))
	// an unreadable text: the preview names its line
	assert.equal(await s.processTextOpen(false, [A, B, C, AB, BC]), true)
	assert.equal(await s.processTextPreview(BAD), false)
	assert.deepEqual([views.at(-1).line, views.at(-1).error], [3, 'Line 3: The steps must be numbered 1, 2, 3 … without a gap.'])
	s.destroy()
})

test('job 370 AK5 the window shows texts of the AI as text only; the marks and the AI field are wired', () => {
	const vue = readFileSync(new URL('../../../src/components/ProcessTextDialog.vue', import.meta.url), 'utf8')
	assert.doesNotMatch(vue, /v-html|innerHTML/)
	assert.match(vue, /\{\{ t\('knorke', 'The AI asks:'\) \}\} \{\{ question \}\}/)
	assert.match(vue, /class="knorke-ptext__line">\{\{ r\.text \}\}<\/component>/)
	assert.match(vue, /:data-knorke-diff="r\.status"/)
	assert.match(vue, /data-knorke-field="process-text-ai"/)
	assert.match(vue, /data-knorke-action="process-text-ai-run"/)
	assert.match(vue, /data-knorke-action="process-text-reset"/)
	assert.match(vue, /:readonly="working"/)
	// round 1: an answer that is there before the window mounts (a reload) goes into the field too
	assert.match(vue, /watch\(\(\) => props\.ai\?\.answer\?\.seq, \(seq\) => \{[\s\S]*?text\.value = a\.text[\s\S]*?preview\(\)\n\}, \{ immediate: true \}\)/)
	const view = readFileSync(new URL('../../../src/views/BoardView.vue', import.meta.url), 'utf8')
	assert.match(view, /@ai-run="\(prompt, answer, text\) => session\?\.processTextAi\(prompt, answer, text\)"/)
	assert.match(view, /<AiChangeDialog v-if="aiChange && aiChange\.open && aiChange\.mode !== 'text'"/)
})

test('AK8 the preview: statuses and counts, markup stays text', () => {
	const m = model(chain())
	const p = changePreview(m, 'shapes', [A, B, C, AB, BC], ANSWER)
	assert.deepEqual(p.counts, { added: 1, changed: 1, removed: 1 })
	assert.deepEqual(p.removed, ['End'], 'the removed shape also in the list below the picture (B moves onto its place)')
	assert.deepEqual(p.boxes.map((b) => b.status), ['removed', 'same', 'new', 'changed'], 'removed first: what moves onto its place lies above it')
	assert.equal(p.lines.findIndex((l) => l.status === 'removed'), 0)
	assert.ok(p.lines.some((l) => l.status === 'removed') && p.lines.filter((l) => l.status === 'new').length === 2)
	const x = changePreview(m, 'shapes', [A, B, C, AB, BC], { nodes: [{ ref: A, type: 'terminal', text: '<img src=x onerror=alert(1)>' }], edges: [] })
	assert.equal(x.boxes.find((b) => b.status !== 'removed').label, '<img src=x onerror=aler…')
	const mp = changePreview(model([mind()]), 'mindmap', [id(7)], { nodes: [{ ref: 'naaaaaaaa', parent: -1, text: 'Centre' }, { ref: 'nbaaaaaaa', parent: 0, text: 'First' }, { ref: null, parent: 1, text: 'New' }] })
	assert.deepEqual(mp.counts, { added: 1, changed: 0, removed: 2 })
	assert.deepEqual(mp.removed, ['Deep', 'Second'])
	const vue = readFileSync(new URL('../../../src/components/AiChangeDialog.vue', import.meta.url), 'utf8') + readFileSync(new URL('../../../src/components/ChangePreview.vue', import.meta.url), 'utf8') // job 361: the preview's SVG in its own component
	assert.doesNotMatch(vue, /v-html|innerHTML/)
	assert.match(vue, /@keydown\.esc\.stop\.prevent="\$emit\('close'\)"/)
	assert.match(vue, /:data-knorke-ai-status="b\.status"/)
	assert.match(vue, /\{\{ ln\.text \}\}<\/tspan><\/text>/)
	assert.match(vue, /class="knorke-aidialog__paper"[\s\S]*?fill="#f5f5f5"/, 'a light paper in both themes')
	assert.match(vue, /<span v-if="i > 0">, <\/span><s>\{\{ r \}\}<\/s>/, 'removed nodes apart')
})

test('job 357 AK6, AK7: the preview warns of a changed kind and of a shape left without arrows', () => {
	const m = model(chain())
	// (job 360) the warnings of "Check diagram" are tested in diagramCheck.test.mjs
	const own = (w) => w.filter((x) => x.type !== 'check')
	assert.deepEqual(own(changePreview(m, 'shapes', [A, B, C, AB, BC], ANSWER).warnings), [], 'an expected change: no warning')
	const p = changePreview(m, 'shapes', [A, B, C, AB, BC], {
		nodes: [{ ref: A, type: 'terminal', text: 'Start' }, { ref: B, type: 'rect', text: 'Approve' }, { ref: C, type: 'ellipse', text: 'End' }],
		edges: [{ from: 0, to: 1, label: '' }],
	})
	assert.deepEqual(own(p.warnings), [{ type: 'kind', label: 'End' }], 'End terminal → ellipse; one warning per shape, the kind first')
	const q = changePreview(m, 'shapes', [A, B, C, AB, BC], {
		nodes: [{ ref: A, type: 'terminal', text: 'Start' }, { ref: B, type: 'rect', text: 'Approve' }, { ref: C, type: 'terminal', text: '' }],
		edges: [{ from: 0, to: 1, label: '' }],
	})
	assert.deepEqual(own(q.warnings), [{ type: 'alone', label: 'End' }], 'End loses its only arrow; its old text names it')
	const mp = changePreview(model([mind()]), 'mindmap', [id(7)], { nodes: [{ ref: 'naaaaaaaa', parent: -1, text: 'Centre' }] })
	assert.deepEqual(mp.warnings, [])
	const vue = readFileSync(new URL('../../../src/components/AiChangeDialog.vue', import.meta.url), 'utf8') + readFileSync(new URL('../../../src/components/ChangePreview.vue', import.meta.url), 'utf8') // job 361: the preview's SVG in its own component
	assert.match(vue, /v-if="preview && !working && warnText\.length > 0"[^>]*role="status"[^>]*data-knorke-ai="change-warnings"/, 'only with warnings')
	assert.match(vue, /t\('knorke', 'Type changed: \{names\}'/)
	assert.match(vue, /t\('knorke', 'No arrows left: \{names\}'/)
})


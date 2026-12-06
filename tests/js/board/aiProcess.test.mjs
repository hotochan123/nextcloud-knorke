/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 340: a process (BPMN) and a flowchart with lanes from a prompt.
 * - AK4 laneLayout: columns left to right without overlap (label cells
 *   too), every node in the band of its lane, back arrows, kinds and sizes,
 *   lanes at least LANE_LEAST, one lane without a name and head 0,
 *   deterministic; risks: a cycle without a source, the limits
 * - AK5 Insert: one frame with lanes and title, its shapes as children in
 *   their lanes (laneMembers), bound elbow connectors (the association
 *   dotted), the hull in the middle of the view, selected, one undo step;
 *   a flowchart with lanes; the lane "Other"
 * - AK6 the chip, the tick (lanes: true to route 60), the pool preview,
 *   markup stays text, a reload with a finished flowchart task with lanes
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { BoardSession } from '../../../src/board/BoardSession.js'
import { FLOW_SHAPES, LANE_LEAST, LABEL_ROOM, PROCESS_SHAPES, laneLayout, lanePayload } from '../../../src/board/aiFlow.js'
import { SessionAi } from '../../../src/board/sessionAi.js'
import { aiPreview } from '../../../src/components/aiPreview.js'
import { hasLanes, laneMembers, orderedLanes } from '../../../src/model/lanes.js'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { SYMBOL_LABEL_WRAP_W } from '../../../src/model/tokens.js'
import { UndoStack } from '../../../src/board/undo.js'
import { modelItems } from '../../../src/board/sessionConsts.js'
import { FakeClock } from '../sync/fakeClock.mjs'
import { FakeScene, memoryStorage } from './fakes.mjs'

const T0 = 1760100000000
const OWNER = { pid: 'pidalice00000001', name: 'Alice Adler', role: 'owner', guest: false, mod: true, source: 'own' }
// HR: need → (team) interview → good? yes: hired (HR); no: again → back to interview; the CV (data) to the interview
const PROC = {
	title: 'Hiring',
	lanes: ['HR', 'Team'],
	nodes: [
		{ type: 'start', text: 'Need', lane: 0 }, { type: 'user_task', text: 'Interview', lane: 1 }, { type: 'exclusive', text: 'Good?', lane: 1 },
		{ type: 'end', text: 'Hired', lane: 0 }, { type: 'task', text: 'Again', lane: 1 }, { type: 'data', text: 'CV', lane: 0 },
	],
	edges: [
		{ from: 0, to: 1, label: '' }, { from: 1, to: 2, label: '' }, { from: 2, to: 3, label: 'yes' },
		{ from: 2, to: 4, label: 'no' }, { from: 4, to: 1, label: '' }, { from: 5, to: 1, label: '' },
	],
}

const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const cell = (nd) => {
	const below = ['bpmnStart', 'bpmnEnd', 'bpmnExclusive'].includes(nd.kind)
	const w = below ? Math.max(nd.w, SYMBOL_LABEL_WRAP_W) : nd.w
	return { x: nd.x + (nd.w - w) / 2, y: nd.y, w, h: nd.h + (below ? LABEL_ROOM : 0) }
}

test('AK4 laneLayout: columns left to right, nodes in their lanes, no overlap, back arrow, kinds and sizes, deterministic', () => {
	const l = laneLayout(PROC, 'process')
	assert.deepEqual(l.nodes.map((nd) => nd.kind), ['bpmnStart', 'bpmnUserTask', 'bpmnExclusive', 'bpmnEnd', 'bpmnTask', 'bpmnDataObject'])
	assert.deepEqual(l.nodes.map((nd) => [nd.w, nd.h]), PROC.nodes.map((nd) => [PROCESS_SHAPES[nd.type].w, PROCESS_SHAPES[nd.type].h]))
	assert.deepEqual(l.nodes.map((nd) => nd.layer), [0, 1, 2, 3, 3, 0])
	assert.ok(l.nodes[1].x > l.nodes[0].x && l.nodes[2].x > l.nodes[1].x && l.nodes[3].x > l.nodes[2].x, 'left to right')
	assert.deepEqual(l.edges.map((e) => e.back), [false, false, false, false, true, false])
	assert.deepEqual(l.lanes.map((ln) => ln.name), ['HR', 'Team'])
	assert.equal(l.head, 48)
	assert.equal(l.title, 'Hiring')
	assert.ok(l.lanes.every((ln) => ln.h >= LANE_LEAST))
	l.nodes.forEach((nd, i) => {
		const ln = l.lanes[PROC.nodes[i].lane]
		assert.ok(nd.y >= ln.y && cell(nd).y + cell(nd).h <= ln.y + ln.h, `node ${i} in its lane`)
		assert.ok(cell(nd).x >= l.head && cell(nd).x + cell(nd).w <= l.w, `node ${i} inside the frame`)
		l.nodes.forEach((o, j) => j > i && assert.ok(!overlap(cell(nd), cell(o)), `cells ${i} and ${j}`))
	})
	assert.deepEqual(laneLayout(PROC, 'process'), l, 'deterministic')
	// no roles: one lane without a name, no head
	const one = laneLayout({ ...PROC, lanes: [] }, 'process')
	assert.deepEqual([one.lanes.length, one.lanes[0].name, one.head], [1, '', 0])
	// a flowchart with lanes: flowchart shapes, unknown types steps
	const fc = laneLayout({ lanes: ['A'], nodes: [{ type: 'start', text: 'a', lane: 0 }, { type: 'what', text: 'b', lane: 0 }], edges: [{ from: 0, to: 1, label: '' }] }, 'flowchart')
	assert.deepEqual(fc.nodes.map((nd) => nd.kind), [FLOW_SHAPES.start.kind, FLOW_SHAPES.step.kind])
	// unknown process types are tasks; a lane beyond the names is "Other"
	const odd = laneLayout({ lanes: ['A'], nodes: [{ type: 'loop', text: 'a', lane: 0 }, { type: 'end', text: 'b', lane: 9 }], edges: [{ from: 0, to: 1, label: '' }] }, 'process', 'Sonstiges')
	assert.equal(odd.nodes[0].kind, 'bpmnTask')
	assert.deepEqual(odd.lanes.map((ln) => ln.name), ['A', 'Sonstiges'])
})

test('AK4 risk: a cycle without a source, 50 nodes, 8 lanes and broken input end', () => {
	const cyc = laneLayout({ lanes: ['A', 'B'], nodes: [{ text: 'a', lane: 0 }, { text: 'b', lane: 1 }, { text: 'c', lane: 0 }], edges: [{ from: 0, to: 1 }, { from: 1, to: 2 }, { from: 2, to: 0 }] }, 'process')
	assert.equal(cyc.nodes.length, 3)
	const nodes = Array.from({ length: 60 }, (_, i) => ({ type: 'task', text: 'n' + i, lane: i % 8 }))
	const edges = Array.from({ length: 59 }, (_, i) => ({ from: i, to: i + 1, label: '' }))
	const big = laneLayout({ lanes: Array.from({ length: 12 }, (_, i) => 'R' + i), nodes, edges }, 'process')
	assert.equal(big.nodes.length, 50)
	assert.equal(big.lanes.length, 8)
	assert.equal(laneLayout({ nodes: [], edges: [] }, 'process'), null)
	assert.equal(laneLayout(null, 'process'), null)
	assert.equal(laneLayout({ lanes: 'x', nodes: [{ text: 'a' }, { text: 'b' }], edges: [{ from: 0, to: 1 }] }, 'process').lanes.length, 1)
})

test('AK5 lanePayload: the frame with lanes, children in their lanes, bound connectors; the limits pass the paste check', () => {
	let k = 0
	const p = lanePayload(PROC, 'process', { newId: () => String(++k).padStart(26, '0'), rand: () => 0.5, other: 'Other' })
	const frame = p.items[0]
	assert.equal(frame.t, 'frame')
	assert.ok(hasLanes(frame))
	assert.equal(frame.data.title, 'Hiring')
	assert.deepEqual(orderedLanes(frame.data.lanes).map((ln) => ln.t), ['HR', 'Team'])
	const shapes = p.items.filter((it) => it.t === 'shape')
	const conns = p.items.filter((it) => it.t === 'connector')
	assert.equal(shapes.length, 6)
	assert.ok(shapes.every((s) => s.parent === frame.id))
	assert.equal(conns.length, 6)
	assert.ok(conns.every((c) => c.data.route === 'elbow'))
	assert.deepEqual(conns[0].data.start, { item: shapes[0].id, ax: 1, ay: 0.5 })
	assert.deepEqual(conns[0].data.end, { item: shapes[1].id, ax: 0, ay: 0.5 })
	assert.deepEqual([conns[4].data.start.ay, conns[4].data.end.ay], [0, 0], 'a back arrow: top to top (round 1: labels are below)')
	assert.deepEqual(conns.map((c) => c.data.label ?? null), [null, null, 'yes', 'no', null, null])
	assert.deepEqual([conns[5].style.dash, conns[5].style.startCap, conns[5].style.endCap], ['dotted', 'none', 'arrow'], 'the association')
	assert.deepEqual([conns[0].style.dash ?? 'solid', conns[0].style.endCap], ['solid', 'triangle'], 'a sequence flow')
	// risk: 50 nodes of 200 characters with markup, 8 lanes, 100 labelled arrows
	const text = '<img src=x onerror=alert(1)>'.padEnd(200, 'é')
	const nodes = Array.from({ length: 50 }, (_, i) => ({ type: ['start', 'task', 'exclusive', 'data', 'user_task', 'timer', 'message', 'parallel', 'end'][i % 9], text, lane: i % 8 }))
	const edges = []
	for (let i = 0; i < 50; i++) edges.push({ from: i, to: (i + 1) % 50, label: 'l'.repeat(50) }, { from: i, to: (i + 2) % 50, label: 'm'.repeat(50) })
	const big = lanePayload({ title: '<b>t</b>'.repeat(10), lanes: Array.from({ length: 8 }, (_, i) => '<i>' + 'r'.repeat(70)), nodes, edges }, 'process')
	assert.equal(big.items.length, 151)
	assert.equal(big.items[1].data.text, text, 'markup stays text')
	assert.equal(lanePayload({ nodes: [], edges: [] }, 'process'), null)
})

/** A board session with a fake transport (like aiFlow.test.mjs). */
async function open() {
	const clock = new FakeClock(10000)
	const tr = {
		kind: 'user',
		async snapshot() {
			return { proto: 2, epoch: 'k3x9a0b2', now: T0, rev: 5, minRev: 0, board: { id: 7, title: 'B', role: 'owner', metaRev: 3, meta: {} }, me: OWNER, items: [] }
		},
		async sync(body) {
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
		ui: {},
		deps: {
			SceneModel, SceneManager: FakeScene, transport: tr, storage: memoryStorage(), now: clock.now, sleep: clock.sleep, rand: () => 0.5, win: null,
			toast: () => {}, info: () => {},
			ai: { aiState: async () => ({}), startAi: async () => 1, forgetAi: async () => {} },
		},
	})
	await s.open()
	await clock.advance(0)
	return s
}

test('AK5 insertAiDiagram process: a pool in the middle of the view, shapes in their lanes, selected, one undo step', async () => {
	const s = await open()
	const before = s.undoStack.done.length
	assert.equal(await s.insertAiDiagram(PROC, 'process'), true)
	const all = [...modelItems(s.model)]
	const frame = all.find((it) => it.t === 'frame')
	const shapes = all.filter((it) => it.t === 'shape')
	const conns = all.filter((it) => it.t === 'connector')
	assert.equal(all.filter((it) => it.t === 'frame').length, 1)
	assert.equal(shapes.length, 6)
	assert.equal(conns.length, 6)
	assert.ok(shapes.every((it) => it.parent === frame.id))
	const ids = new Set(shapes.map((it) => it.id))
	assert.ok(conns.every((c) => ids.has(c.data.start.item) && ids.has(c.data.end.item)), 'bound to the new shapes')
	const keys = orderedLanes(frame.data.lanes).map((ln) => ln.key)
	const members = laneMembers(s.model, frame.id)
	const byText = new Map(shapes.map((it) => [it.data.text, it.id]))
	PROC.nodes.forEach((nd) => assert.ok(members.get(keys[nd.lane]).includes(byText.get(nd.text)), `${nd.text} in lane ${nd.lane}`))
	const c = s.viewportCenter()
	assert.ok(Math.abs(frame.x + frame.w / 2 - c.x) <= 1 && Math.abs(frame.y + frame.h / 2 - c.y) <= 1, 'the middle of the view')
	assert.deepEqual(new Set(s.selection), new Set(all.filter((it) => it.parent === null).map((it) => it.id)))
	assert.equal(s.undoStack.done.length, before + 1)
	s.undo()
	assert.equal([...modelItems(s.model)].length, 0)
	// a flowchart with lanes, and the lane "Other"
	const fc = { lanes: ['A'], title: '', nodes: [{ type: 'start', text: 'a', lane: 0 }, { type: 'step', text: 'b', lane: 1 }], edges: [{ from: 0, to: 1, label: '' }] }
	assert.equal(await s.insertAiDiagram(fc, 'flowchart'), true)
	const f2 = [...modelItems(s.model)].find((it) => it.t === 'frame')
	assert.deepEqual(orderedLanes(f2.data.lanes).map((ln) => ln.t), ['A', 'Other'])
	assert.deepEqual([...modelItems(s.model)].filter((it) => it.t === 'shape').map((it) => it.data.kind), ['terminal', 'rect'])
	assert.equal(await s.insertAiDiagram({ nodes: [], edges: [] }, 'process'), false)
	s.destroy()
})

/** sessionAi on a fake host (like aiFlow.test.mjs). */
function harness(state) {
	const log = { inserted: [], forgot: [], diagrams: [], started: [] }
	const model = new SceneModel()
	model.load([])
	const s = {
		board: { id: 7, meta: {} }, boardId: 7, clientMode: 'edit', deps: {}, destroyed: false, frozen: false, mode: 'user', model,
		scene: {}, selection: [], sync: { poke() {} }, undoStack: new UndoStack(50), viewOnly: false,
		ui: { onAi() {}, onAiDiagram: (v) => log.diagrams.push(v), onAiNotice: async () => true },
	}
	s.deps.ai = {
		aiState: async () => ({ ready: true, reason: null, allowed: true, owner: true, notice: { text: null, url: '', hash: 'h', confirmed: true }, limit: { max: 30, used: 0 }, ...state }),
		startAi: async (id, body) => { log.started.push(body); return 41 },
		forgetAi: async (id, task) => { log.forgot.push(task) },
	}
	s.deps.aiSleep = () => new Promise(() => {})
	const host = Object.fromEntries(Object.keys(s).map((k) => [k, () => s[k]]))
	Object.assign(host, {
		emitSelection() {}, emitUndo() {}, flushVisible() {}, info() {}, toast() {}, select() {},
		boundsOf: () => null, viewportWorld: () => null, reserveTop: (r) => r, viewTop: () => 0, zoomToRect() {},
		insertAiDiagram: async (tree, shape) => { log.inserted.push([tree, shape]); return true },
	})
	return { ai: new SessionAi(host), log, view: () => log.diagrams.at(-1) }
}

test('AK6 the tick sends lanes only with a flowchart; a reload with a finished task with lanes shows tick and pool', async () => {
	const h = harness({ tasks: [] })
	await h.ai.load()
	assert.equal(await h.ai.runDiagram('flowchart', 'Order', true), true)
	assert.equal(h.log.started.at(-1).lanes, true)
	assert.equal(h.view().lanes, true)
	assert.equal(await h.ai.runDiagram('process', 'Hire', true), false, 'one task at a time')
	const p = harness({ tasks: [] })
	await p.ai.load()
	assert.equal(await p.ai.runDiagram('process', 'Hire', true), true)
	assert.equal(p.log.started.at(-1).shape, 'process')
	assert.equal(p.log.started.at(-1).lanes, undefined, 'a process always has lanes')
	const fc = { ...PROC, nodes: PROC.nodes.map((nd) => ({ ...nd, type: 'step' })) }
	const r = harness({ tasks: [{ task: 9, kind: 'diagram', shape: 'flowchart', lanes: true, status: 'done', at: 1, flow: fc }] })
	await r.ai.load()
	assert.deepEqual([r.view().open, r.view().shape, r.view().lanes, r.view().tree], [true, 'flowchart', true, fc])
	assert.ok(aiPreview(r.view().tree, 'flowchart').pool, 'the pool preview')
	assert.equal(await r.ai.insertDiagram(), true)
	assert.deepEqual(r.log.inserted, [[fc, 'flowchart']])
	const q = harness({ tasks: [{ task: 9, kind: 'diagram', shape: 'process', status: 'done', at: 1, flow: PROC }] })
	await q.ai.load()
	assert.deepEqual([q.view().shape, q.view().tree], ['process', PROC])
})

test('AK6 the chip, the tick and the pool preview: frame, n nodes, lane names; markup stays text', () => {
	const p = aiPreview(PROC, 'process')
	assert.equal(p.boxes.length, 6)
	assert.equal(p.lines.length + p.dashed.length, 6)
	assert.equal(p.dashed.length, 1, 'the association dashed')
	assert.deepEqual(p.pool.lanes.map((ln) => ln.label), ['HR', 'Team'])
	assert.equal(p.pool.head, 48)
	assert.ok(p.boxes[0].ty > p.boxes[0].y + p.boxes[0].h, 'the label of an event below it')
	assert.equal(p.boxes[3].sw, 4, 'an end event thicker')
	const back = p.lines[4]
	assert.match(back, /^M[\d.]+ ([\d.]+)V([\d.]+)H/, 'the back arrow')
	const [, y0, y1] = back.match(/^M[\d.]+ ([\d.]+)V([\d.]+)H/)
	assert.ok(Number(y1) < Number(y0), 'round 1: the back arrow goes up, above the boxes, not through a label below')
	assert.deepEqual(p.labels.map((lb) => lb.text), ['yes', 'no'])
	const x = aiPreview({ title: '<script>', lanes: ['<img src=x onerror=alert(1)>'], nodes: [{ type: 'task', text: '<b>a</b>', lane: 0 }, { type: 'end', text: 'b', lane: 0 }], edges: [{ from: 0, to: 1, label: '<i>x</i>' }] }, 'process')
	assert.deepEqual([x.boxes[0].label, x.labels[0].text, x.pool.lanes[0].label], ['<b>a</b>', '<i>x</i>', '<img src=x onerror=aler…'])
	assert.equal(aiPreview({ nodes: [] }, 'process'), null)
	assert.equal(aiPreview({ nodes: PROC.nodes, edges: PROC.edges }, 'flowchart').pool, undefined, 'a flowchart without lanes as before')
	const vue = readFileSync(new URL('../../../src/components/AiDiagramDialog.vue', import.meta.url), 'utf8') + readFileSync(new URL('../../../src/components/FlowPreview.vue', import.meta.url), 'utf8') // job 361: the preview's SVG in its own component
	assert.match(vue, /\{ id: 'process', label: t\('knorke', 'Process \(BPMN\)'\) \}/)
	assert.match(vue, /<label v-if="shape === 'flowchart'" class="knorke-aidialog__lanes">/)
	assert.match(vue, /data-knorke-field="ai-lanes"/)
	assert.match(vue, /emit\('run', shape\.value, prompt\.value, shape\.value === 'flowchart' && lanes\.value\)/)
	assert.match(vue, /data-knorke-ai="diagram-lane">\{\{ ln\.label \}\}<\/text>/)
	assert.doesNotMatch(vue, /v-html|innerHTML/)
})

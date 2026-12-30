/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 658, the renderer with real Konva nodes: a frame lies above an
 * older frame together with everything inside it
 * - AK4 the static layer follows sortByOrder (a) after a newer frame B arrives
 *   over A, (b) after a note of A is dragged into B (its parent changes),
 *   (c) after A is brought to the front (its z changes: its notes come along),
 *   (d) with many items moved at once (one sort of the layer)
 */
import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import Konva from 'konva/lib/Core'
import 'konva/lib/shapes/Rect'
import 'konva/lib/shapes/Text'
import 'konva/lib/shapes/Line'
import { SceneManager } from '../../../src/scene/SceneManager.js'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { installDom } from './fakeDom.mjs'

const A = '01JQ6580000000000000000001'
const B = '01JQ6580000000000000000002'
const NA = '01JQ6580000000000000000003'
const SA = '01JQ6580000000000000000004'
const NB = '01JQ6580000000000000000005'
const L = '01JQ6580000000000000000006'
const frame = (id, x, z, p = {}) => ({ id, t: 'frame', x, y: 0, w: 800, h: 600, r: 0, z, parent: null, data: { title: 'Rahmen' }, style: { fill: '#ffffff' }, ...p })
const note = (id, x, y, z, parent, p = {}) => ({ id, t: 'sticky', x, y, w: 200, h: 200, r: 0, z, parent, data: { text: 'Idee' }, style: { fill: '#fff6b7' }, ...p })
/** @return {object} a 2D context that draws nothing */
function nullContext() {
	return new Proxy({}, {
		get(t, name) {
			if (name in t) return t[name]
			if (name === 'measureText') return (s) => ({ width: String(s).length * 5 })
			if (name === 'getImageData') return (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(0, w * h * 4)) })
			if (name === 'getTransform') return () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 })
			if (typeof name === 'string' && name.startsWith('create')) return () => ({ addColorStop() {} })
			return () => {}
		},
		set(t, name, v) {
			t[name] = v
			return true
		},
	})
}

let dom = null
let scene = null
let model = null
const browser = Konva.isBrowser
const savedStyle = Object.getOwnPropertyDescriptor(globalThis, 'getComputedStyle')
afterEach(() => {
	scene?.destroy()
	scene = null
	dom?.restore()
	dom = null
	Konva.isBrowser = browser
	if (savedStyle) Object.defineProperty(globalThis, 'getComputedStyle', savedStyle)
	else delete globalThis.getComputedStyle
})

function frames(n = 3) {
	for (let i = 0; i < n; i++) dom.frame()
}

function mount(items) {
	dom = installDom()
	Konva.isBrowser = true
	globalThis.window.document = dom.doc
	dom.doc.addEventListener = () => {}
	dom.doc.removeEventListener = () => {}
	Object.defineProperty(globalThis, 'getComputedStyle', { value: () => ({ getPropertyValue: () => '' }), configurable: true, writable: true })
	const create = dom.doc.createElement.bind(dom.doc)
	dom.doc.createElement = (tag) => {
		const el = create(tag)
		el.removeChild = (c) => {
			c.remove()
			return c
		}
		if (String(tag).toLowerCase() === 'canvas') {
			const ctx = nullContext()
			el.getContext = () => ctx
		}
		return el
	}
	const container = dom.doc.createElement('div')
	container.clientWidth = 1600
	container.clientHeight = 800
	dom.doc.body.appendChild(container)
	model = new SceneModel()
	model.load(items)
	scene = new SceneManager(container, model, {})
	scene.mount()
	scene.setCamera({ x: -100, y: -100, scale: 1 })
	frames()
	return scene
}

function change(c) {
	scene.update(model.apply(c))
	frames()
}

/** The layer order of the given ids, and that the whole layer is in the model's order. */
function order(...ids) {
	const all = scene.renderer.staticOrder()
	assert.deepEqual(all, model.sortByOrder(all), 'the layer follows compareOrder')
	for (const id of ids) assert.ok(all.includes(id), 'attached: ' + id)
	return all.filter((id) => ids.includes(id))
}

const boardA = () => [frame(A, 0, 'a0'), note(NA, 400, 300, 'z8', A), note(SA, 100, 100, 'z9', A), note(L, 1400, 100, 'a0', null)]

test('AK4 (a): a newer frame B with its note arrives over A: both lie above A and its notes', () => {
	mount(boardA())
	assert.deepEqual(order(A, NA, SA, L), [A, NA, SA, L])
	change({ upserts: [frame(B, 300, 'a1'), note(NB, 50, 50, 'a0', B)] })
	assert.deepEqual(order(A, NA, SA, B, NB, L), [A, NA, SA, B, NB, L])
})

test('AK4 (b): a note of A dragged into B takes its place in B', () => {
	mount([...boardA(), frame(B, 300, 'a1'), note(NB, 50, 50, 'a0', B)])
	change({ upserts: [note(NA, 100, 300, 'z8', B)] })
	assert.deepEqual(order(A, NA, SA, B, NB, L), [A, SA, B, NB, NA, L])
	change({ upserts: [note(NA, 400, 300, 'z8', A)] })
	assert.deepEqual(order(A, NA, SA, B, NB, L), [A, NA, SA, B, NB, L])
})

test('AK4 (c): A brought to the front takes its notes along above B; back again', () => {
	mount([...boardA(), frame(B, 300, 'a1'), note(NB, 50, 50, 'a0', B)])
	change({ upserts: [frame(A, 0, 'a2')] })
	assert.deepEqual(order(A, NA, SA, B, NB, L), [B, NB, A, NA, SA, L])
	change({ upserts: [frame(A, 0, 'a0')] })
	assert.deepEqual(order(A, NA, SA, B, NB, L), [A, NA, SA, B, NB, L])
})

test('AK4 (d): a frame with many notes brought to the front: the layer is sorted once and stays in order', () => {
	const many = Array.from({ length: 30 }, (_, i) => note('01JQ65800000000000000001' + String(i).padStart(2, '0'), 20 + (i % 6) * 120, 20 + Math.floor(i / 6) * 110, 'i' + String(i).padStart(2, '0'), A, { w: 100, h: 100 }))
	mount([frame(A, 0, 'a0'), ...many, frame(B, 300, 'a1'), note(NB, 50, 50, 'a0', B)])
	change({ upserts: [frame(A, 0, 'a2')] })
	const all = order(A, B, NB, ...many.map((x) => x.id))
	assert.equal(all[0], B)
	assert.equal(all[1], NB)
	assert.equal(all[2], A)
})

test('round 1: the label of a shape in A lies above A\'s items but below the newer frame B', () => {
	const S = '01JQ6580000000000000000007'
	const T = '01JQ6580000000000000000008'
	const ev = (sid, x, parent, z) => ({ id: sid, t: 'shape', x, y: 300, w: 64, h: 64, r: 0, z, parent, data: { kind: 'bpmnStart', text: 'Auftrag eingegangen' }, style: {} })
	mount([frame(A, 0, 'a0'), ev(S, 400, A, 'z9'), frame(B, 300, 'a1'), note(NB, 50, 50, 'a0', B), ev(T, 1400, null, 'a0')])
	const layer = Konva.stages[Konva.stages.length - 1].getChildren()[0]
	let seen = null
	layer.on('draw.job658', () => {
		seen = layer.getChildren().map((n) => (n.name() === 'knorke-labels' ? 'L:' + n.getChildren().length : n.getAttr('kid')))
	})
	change({ upserts: [note(NB, 60, 50, 'a0', B)] })
	assert.ok(seen, 'the static layer was drawn')
	// A, S, [labels of A's block], B, NB, T, [labels of the loose items]
	assert.deepEqual(seen, [A, S, 'L:1', B, NB, T, 'L:1'])
	assert.deepEqual(scene.renderer.staticOrder(), [A, S, B, NB, T], 'the label groups are off again after the draw')
})

test('round 2: in an export the label of a shape in A lies above A\'s items but below the newer frame B', async () => {
	const S = '01JQ6580000000000000000007'
	const T = '01JQ6580000000000000000008'
	const ev = (sid, x, parent, z) => ({ id: sid, t: 'shape', x, y: 300, w: 64, h: 64, r: 0, z, parent, data: { kind: 'bpmnStart', text: 'Auftrag eingegangen' }, style: {} })
	mount([frame(A, 0, 'a0'), ev(S, 400, A, 'z9'), frame(B, 300, 'a1'), note(NB, 50, 50, 'a0', B), ev(T, 1400, null, 'a0')])
	const toCanvas = Konva.Group.prototype.toCanvas
	let seen = null
	Konva.Group.prototype.toCanvas = function () {
		// the export's root: the background, then the nodes of #exportNodes
		// (the nodes carry no id: told apart by their x; a label sits at the x of its item, right after it)
		const at = new Map([[0, A], [400, S], [300, B], [350, NB], [1400, T]])
		seen = this.getChildren().slice(1).map((n, i, all) => (i > 0 && all[i - 1].x() === n.x() ? 'L' : at.get(n.x())))
		return null
	}
	try {
		await scene.renderer.renderImage({ ids: model.sortByOrder([A, S, B, NB, T]), frame: { x: 0, y: 0, w: 1600, h: 700 }, scale: 1, width: 1600, height: 700, plan: { reactions: [], badges: null } })
	} finally {
		Konva.Group.prototype.toCanvas = toCanvas
	}
	// A, S, [S's label], B, NB, T, [T's label]
	assert.deepEqual(seen, [A, S, 'L', B, NB, T, 'L'])
})

/*
 * Factory job 662: two inner frames on top of each other in one frame A. The labels of the older
 * inner frame's symbols and BPMN events lie below the newer inner frame (canvas and export).
 */
const I1 = '01JQ6620000000000000000001'
const I2 = '01JQ6620000000000000000002'
const S1 = '01JQ6620000000000000000003'
const U2 = '01JQ6620000000000000000004'
const N2 = '01JQ6620000000000000000005'
const LANES = { l00000001: { o: 'i0', h: 250, t: 'Vertrieb' }, l00000002: { o: 'i1', h: 250, t: 'Buchhaltung' } }
const bpmn = (sid, x, y, parent, z, kind = 'bpmnStart') => ({ id: sid, t: 'shape', x, y, w: 64, h: 64, r: 0, z, parent, data: { kind, text: 'Auftrag eingegangen und geprüft' }, style: {} })
const symbol = (sid, x, y, parent, z) => ({ id: sid, t: 'shape', x, y, w: 64, h: 64, r: 0, z, parent, data: { kind: 'iconPerson', text: 'Kundin aus der Buchhaltung' }, style: {} })
/** A (top level) with two swimlanes: I1 (older) at (20, 40), I2 (newer) at (200, 140) over it. */
const lanesBoard = (kid = bpmn) => [
	frame(A, 0, 'a0', { w: 1400, h: 900, data: { title: 'Prozess Auftragsannahme' } }),
	frame(I1, 20, 'a0', { y: 40, w: 900, h: 500, parent: A, data: { title: 'Swimlanes alt', lanes: LANES } }),
	kid(S1, 260, 200, I1, 'z9'),
	frame(I2, 200, 'a1', { y: 140, w: 900, h: 500, parent: A, data: { title: 'Swimlanes neu', lanes: LANES } }),
	bpmn(U2, 700, 420, I2, 'a0', 'bpmnEnd'),
	note(N2, 1150, 100, 'a0', A),
]

/** The static layer at the next draw, label groups as 'L:<count>'. */
function drawnLayer(c) {
	const layer = Konva.stages[Konva.stages.length - 1].getChildren()[0]
	let seen = null
	layer.on('draw.job662', () => {
		seen = layer.getChildren().map((n) => (n.name() === 'knorke-labels' ? 'L:' + n.getChildren().length : n.getAttr('kid')))
	})
	change(c)
	layer.off('draw.job662')
	assert.ok(seen, 'the static layer was drawn')
	return seen
}

test('job 662 AK1: the label of a BPMN event in the older swimlanes lies below the newer swimlanes', () => {
	mount(lanesBoard())
	const seen = drawnLayer({ upserts: [note(N2, 1160, 100, 'a0', A)] })
	// A, I1, S1, [S1's label], I2, U2, [U2's label], N2 (the loose note of A, no label)
	assert.deepEqual(seen, [A, I1, S1, 'L:1', I2, U2, 'L:1', N2])
	assert.deepEqual(scene.renderer.staticOrder(), [A, I1, S1, I2, U2, N2], 'the label groups are off again after the draw')
})

test('job 662 AK2: the label of a symbol in an older inner frame lies below a project plan over it', () => {
	const P = '01JQ6620000000000000000006'
	const BAR = '01JQ6620000000000000000007'
	const plan = frame(P, 200, 'a1', { y: 140, w: 900, h: 500, parent: A, data: { title: 'Projektplan Umzug', lanes: LANES, tl: { start: '2027-01-04', unit: 'week', v: 2 } } })
	const bar = { id: BAR, t: 'shape', x: 536, y: 220, w: 160, h: 48, r: 0, z: 'a0', parent: P, data: { kind: 'tlBar', text: 'Entwurf' }, style: { fill: '#a2d9fe' } }
	mount([frame(A, 0, 'a0', { w: 1400, h: 900 }), frame(I1, 20, 'a0', { y: 40, w: 900, h: 500, parent: A }), symbol(S1, 260, 200, I1, 'z9'), plan, bar])
	const seen = drawnLayer({ upserts: [symbol(S1, 262, 200, I1, 'z9')] })
	const at = (x) => seen.indexOf(x)
	assert.ok(at(S1) < at(P), 'the symbol lies below the plan')
	assert.equal(seen[at(S1) + 1], 'L:1', 'its label follows it directly')
	assert.ok(at(S1) + 1 < at(P), 'and lies below the plan too')
})

test('job 662 risk: a dragged symbol of the older swimlanes keeps its label, below the newer one once dropped', () => {
	mount(lanesBoard(symbol))
	const overlay = Konva.stages[Konva.stages.length - 1].getChildren()[1]
	let during = null
	overlay.on('draw.job662', () => {
		const last = overlay.getChildren()[0].getChildren().at(-1)
		during = last?.name() === 'knorke-labels' ? last.getChildren().length : 0
	})
	scene.renderer.beginDrag([S1])
	scene.renderer.flushDraws()
	overlay.off('draw.job662')
	assert.equal(during, 1, 'while dragged its label is drawn in the activeGroup')
	scene.renderer.endDrag()
	scene.renderer.flushDraws()
	const seen = drawnLayer({ upserts: [symbol(S1, 270, 210, I1, 'z9')] })
	assert.ok(seen.indexOf(S1) < seen.indexOf(I2) && seen[seen.indexOf(S1) + 1] === 'L:1', 'below I2 with its label: ' + seen.join(' '))
})

test('job 662 AK3: in the PNG export the label of a BPMN event in the older swimlanes lies below the newer swimlanes', async () => {
	mount(lanesBoard())
	const toCanvas = Konva.Group.prototype.toCanvas
	let seen = null
	Konva.Group.prototype.toCanvas = function () {
		// told apart by their world x; a label sits at the x of its item, right after it
		const at = new Map([[0, A], [20, I1], [280, S1], [200, I2], [900, U2], [1150, N2]])
		seen = this.getChildren().slice(1).map((n, i, all) => (i > 0 && all[i - 1].x() === n.x() ? 'L' : at.get(n.x())))
		return null
	}
	try {
		await scene.renderer.renderImage({ ids: model.sortByOrder([A, I1, S1, I2, U2, N2]), frame: { x: 0, y: 0, w: 1400, h: 900 }, scale: 1, width: 1400, height: 900, plan: { reactions: [], badges: null } })
	} finally {
		Konva.Group.prototype.toCanvas = toCanvas
	}
	assert.deepEqual(seen, [A, I1, S1, 'L', I2, U2, 'L', N2])
})

test('job 662 AK3: in the SVG export (and so the PDF) the label of the older swimlanes comes before the newer swimlanes', async () => {
	mount(lanesBoard())
	const out = await scene.renderer.renderVector({ ids: model.sortByOrder([A, I1, S1, I2, U2, N2]), frame: { x: 0, y: 0, w: 1400, h: 900 }, plan: null, format: 'svg' })
	assert.ok(out, 'an SVG')
	const svg = await out.blob.text()
	const ids = [...svg.matchAll(/<g id="([^"]+)"/g)].map((m) => m[1])
	assert.deepEqual(ids, [`item-${A}`, `item-${I1}`, `item-${S1}`, `item-label-${S1}`, `item-${I2}`, `item-${U2}`, `item-label-${U2}`, `item-${N2}`])
})

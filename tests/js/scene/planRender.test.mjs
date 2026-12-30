/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 524 (project plan, step 1), the renderer with real Konva nodes:
 * - AK8 a dependency whose bar B starts on the last day of bar A is coral and
 *   dashed with its warning sign; moving B (a model change of B only) draws the
 *   connector anew without them
 * - AK10 the flag of today hides when zoomed out to 0.25
 * - AK12 a plan of the old grid (no data.tl.v) loads and draws: no ISO weeks, its bar as stored
 */
import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import Konva from 'konva/lib/Core'
import { Shape } from 'konva/lib/Shape'
import 'konva/lib/shapes/Rect'
import 'konva/lib/shapes/Text'
import 'konva/lib/shapes/Line'
import { SceneManager } from '../../../src/scene/SceneManager.js'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { CONFLICT_COLOR } from '../../../src/scene/nodes/connector.js'
import { planViews } from '../../../src/model/planView.js'
import { boldLineWidth } from '../../../src/model/text.js'
import { dispatch, installDom } from './fakeDom.mjs'

const F = '01JPR00000000000000000000F'
const A = '01JPR00000000000000000000A'
const B = '01JPR00000000000000000000B'
const C = '01JPR00000000000000000000C'
const plan = (tl = { start: '2027-01-04', unit: 'week', v: 2 }) => ({
	id: F, t: 'frame', x: 0, y: 0, w: 176 + 12 * 80, h: 64 + 160, r: 0, z: 'a0', parent: null,
	data: { title: 'Plan', lanes: { l00000001: { o: 'i0', h: 80, t: 'Design' }, l00000002: { o: 'i1', h: 80, t: 'Build' } }, tl },
	style: { fill: '#ffffff' },
})
const bar = (id, x, y, text, z) => ({ id, t: 'shape', x, y, w: 160, h: 48, r: 0, z, parent: F, data: { kind: 'tlBar', text }, style: {} })
// A: units 2–3 (14 days); B starts on A's last day (one day = 80/7)
const barA = () => bar(A, 176 + 160, 64 + 16, 'Design', 'i1')
const barB = (x = 176 + 320 - 80 / 7) => bar(B, x, 64 + 80 + 16, 'Build', 'i2')
const dep = () => ({ id: C, t: 'connector', x: 0, y: 0, w: 0, h: 0, r: 0, z: 'k1', parent: null, data: { start: { item: A }, end: { item: B }, route: 'straight' }, style: {} })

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
let host = null
const browser = Konva.isBrowser
const savedStyle = Object.getOwnPropertyDescriptor(globalThis, 'getComputedStyle')
const drawScene = Shape.prototype.drawScene
afterEach(() => {
	Shape.prototype.drawScene = drawScene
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

function mount(items, now) {
	dom = installDom()
	if (now) {
		const D = globalThis.Date
		const t = new D(now).getTime()
		class Fixed extends D {
			constructor(...a) { if (a.length === 0) super(t); else super(...a) }
			static now() { return t }
		}
		globalThis.Date = Fixed
		const restore = dom.restore
		dom.restore = () => { globalThis.Date = D; restore() }
	}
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
	host = container
	model = new SceneModel()
	model.load(items)
	scene = new SceneManager(container, model, {})
	scene.mount()
	scene.setCamera({ x: -100, y: -100, scale: 1 })
	frames()
	return scene
}

/** @return {object[]} every Konva node of the item's entry */
function nodesOf(id) {
	const root = scene.renderer.stage.findOne((n) => n.getAttr('kid') === id)
	assert.ok(root, 'drawn: ' + id)
	return [root, ...root.find(() => true)]
}
const warnOf = (id) => nodesOf(id).filter((n) => n.getClassName() === 'Shape' && n.fill() === CONFLICT_COLOR && n.isVisible())
const linesOf = (id) => nodesOf(id).filter((n) => n.getAttr('stroke') === CONFLICT_COLOR && n.getAttr('dashEnabled'))
const texts = () => scene.renderer.stage.find('Text').filter((t) => t.isVisible()).map((t) => t.text())

test('AK8: in conflict coral, dashed, the sign; B moved after A: drawn anew without them', () => {
	mount([plan(), barA(), barB(), dep()])
	assert.equal(warnOf(C).length, 1, 'the warning sign')
	assert.equal(linesOf(C).length, 1, 'the coral dashed line')
	scene.update(model.apply({ upserts: [barB(176 + 320)] }))
	frames()
	assert.equal(warnOf(C).length, 0)
	assert.equal(linesOf(C).length, 0)
	scene.update(model.apply({ upserts: [barB()] }))
	frames()
	assert.equal(warnOf(C).length, 1, 'and back')
})

test('round 1: a local drag of B after A (the model moves without a summary): on release drawn anew without the conflict', () => {
	mount([plan(), barA(), barB(), dep()])
	assert.equal(warnOf(C).length, 1)
	const box = model.abs(B)
	// world → container: camera at (-100, -100), scale 1
	const at = { x: box.x + box.w / 2 + 100, y: box.y + box.h / 2 + 100 }
	const ev = (type, x, y) => dispatch(host, type, { clientX: x, clientY: y, button: 0, pointerId: 1, pointerType: 'mouse' })
	ev('pointerdown', at.x, at.y)
	for (let i = 1; i <= 8; i++) {
		ev('pointermove', at.x + i * 10, at.y)
		frames(1)
	}
	ev('pointerup', at.x + 80, at.y)
	frames()
	assert.ok(model.abs(B).x > box.x + 40, 'B moved: ' + model.abs(B).x)
	assert.equal(warnOf(C).length, 0, 'no sign after the release')
	assert.equal(linesOf(C).length, 0)
})

test('round 1: the renderer\'s drag (moveLocal, dragMoved, endDrag, no summary) draws the plan anew on endDrag', () => {
	mount([plan(), barA(), barB(), dep()])
	assert.equal(warnOf(C).length, 1)
	const r = scene.renderer
	r.beginDrag([B, C])
	r.dragMoved(model.moveLocal([B], 80, 0))
	r.endDrag()
	frames()
	assert.equal(warnOf(C).length, 0, 'no sign after endDrag')
	assert.equal(linesOf(C).length, 0)
})

test('AK9/AK10: the flag "Today" over a Z1 plan at 1, gone at 0.25', () => {
	mount([plan(), barA()], '2027-01-20T10:00:00')
	assert.ok(texts().includes('Today'))
	scene.setCamera({ x: -100, y: -100, scale: 0.25 })
	frames()
	assert.ok(!texts().includes('Today'))
})

test('AK12: a plan of the old grid loads and draws as before: no ISO week, its bar with its text', () => {
	mount([plan({ start: '2027-01-04', unit: 'week' }), { ...barA(), x: 48 + 160, y: 56 + 16, data: { kind: 'tlBar', text: 'Concept' } }])
	const t = texts()
	assert.ok(!t.some((s) => /^W\d+$/.test(s)), 'the old axis')
	assert.ok(t.includes('Concept'))
	assert.equal(model.abs(A).x, 48 + 160, 'the bar stays where it was')
})

test('(job 637) a month\'s name keeps clear of the flag of a milestone across all rows, also after the milestone moved', () => {
	const M = '01JPR00000000000000000000M'
	// "Referenz Projektplan": a long flag on Friday, March 5, 2027, near the start of March
	const flagMs = (x) => ({ id: M, t: 'shape', x, y: 64 + 29, w: 22, h: 22, r: 0, z: 'm1', parent: F, data: { kind: 'tlMilestone', text: 'Inbetriebnahme im ganzen Unternehmen', allRows: 'on' }, style: {} })
	const at = (units) => 176 + units * 80 - 11
	mount([plan(), flagMs(at(8.6))], '2026-12-07T12:00:00Z')
	const months = () => scene.renderer.stage.find('Text').filter((t) => t.isVisible() && /^(January|February|March)/.test(t.text()))
	const clear = () => {
		const flags = planViews(model, F).flags
		assert.equal(flags.length, 1)
		const [f0, f1] = flags[0]
		for (const t of months()) {
			// the name as drawn: from its left edge, as wide as its text (Konva cuts it with "…" to its width)
			const x0 = t.x()
			const x1 = x0 + Math.min(t.width(), boldLineWidth(t.text(), 14))
			assert.ok(x1 <= f0 || x0 >= f1, `${t.text()} clear of the flag: ${JSON.stringify([x0, x1, f0, f1])}`)
		}
	}
	clear()
	assert.ok(months().some((t) => t.text() === 'January 2027'), 'the other months stay')
	// moved to the middle of January: the flag there, March whole again
	scene.update(model.apply({ upserts: [flagMs(at(1.5))] }))
	frames()
	clear()
	assert.ok(months().some((t) => t.text() === 'March'), 'March back')
})

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 532, AK6: the empty states (scene/nodes/emptyHints.js):
 * - pure: an empty plan gets its ghost row in row 1 (unit 1 to 5, 48 high at
 *   +16), an empty chronology its hint box above the middle of its line with
 *   a stem; none with a bar, a milestone, an event or a period, none locked;
 *   no text below 7 screen px;
 * - the renderer with real Konva: drawn in mode edit, not in mode view; gone
 *   while the ghost of a bar shows; never in the SVG export.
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
import { dispatch, installDom } from './fakeDom.mjs'

const F = '01JPR00000000000000000000F'
const plan = (tl = { start: '2027-01-04', unit: 'week', v: 2 }) => ({
	id: F, t: 'frame', x: 0, y: 0, w: 176 + 12 * 80, h: 64 + 160, r: 0, z: 'a0', parent: null,
	data: { title: 'Plan', lanes: { l00000001: { o: 'i0', h: 80, t: 'Design' }, l00000002: { o: 'i1', h: 80, t: 'Build' } }, tl },
	style: { fill: '#ffffff' },
})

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

const ev = (type, x, y, o = {}) => dispatch(host, type, { clientX: x, clientY: y, button: 0, pointerId: 1, pointerType: 'mouse', ...o })

import { emptyHints, wrapBold } from '../../../src/scene/nodes/emptyHints.js'
import { setChronoTexts } from '../../../src/model/chrono.js'

const C = '01JPR00000000000000000000C'
const B = '01JPR00000000000000000000B'
const E = '01JPR00000000000000000000E'
const chrono = (o = {}) => ({ id: C, t: 'frame', x: 100, y: 300, w: 2 * 48 + 12 * 80, h: 420, r: 0, z: 'a1', parent: null, data: { title: 'History', ch: { start: '2016', unit: 'year', scale: 'even', v: 2 } }, style: { fill: '#ffffff' }, ...o })
const bar = () => ({ id: B, t: 'shape', x: 176 + 80, y: 64 + 16, w: 160, h: 48, r: 0, z: 'b0', parent: F, data: { kind: 'tlBar', text: 'Design' }, style: {} })
const event = () => ({ id: E, t: 'shape', x: 200, y: 40, w: 184, h: 78, r: 0, z: 'b1', parent: C, data: { kind: 'chEvent', at: '2020', text: 'X' }, style: {} })

function modelOf(items) {
	const m = new SceneModel()
	m.load(items)
	return m
}

test('job 532 AK6: an empty plan – its ghost row in row 1 from unit 1 to 5, 48 high at +16, with its text; an empty chronology – its box above the line with a stem', () => {
	const m = modelOf([plan(), chrono()])
	const list = emptyHints(m, [F, C], 1)
	assert.deepEqual(list.map((h) => [h.kind, h.id]), [['plan', F], ['chrono', C]])
	assert.deepEqual(list[0].box, { x: 176 + 80, y: 64 + 16, w: 4 * 80, h: 48 })
	assert.equal(list[0].text, 'Drag here to add a bar')
	const c = list[1]
	assert.equal(c.box.w, 300)
	assert.equal(c.box.x + c.box.w / 2, 100 + (96 + 960) / 2, 'centred on the line')
	assert.equal(c.stem.y1, 300 + 210, 'down to the line')
	assert.ok(c.box.y + c.box.h <= 300 + 210 - 12, 'above the line')
	assert.ok(c.lines.length >= 2, 'wrapped: ' + c.lines.join(' | '))
	assert.equal(c.lines.join(' '), 'Click the line to add an event. Drag along it to add a period')
})

test('job 532 AK6: none with a bar or an event, none locked, no text below 7 screen px', () => {
	assert.deepEqual(emptyHints(modelOf([plan(), bar()]), [F], 1), [])
	assert.deepEqual(emptyHints(modelOf([chrono(), event()]), [C], 1), [])
	assert.deepEqual(emptyHints(modelOf([{ ...plan(), lock: { by: 'u', at: 1 } }, chrono({ lock: { by: 'u', at: 1 } })]), [F, C], 1), [])
	const small = emptyHints(modelOf([plan(), chrono()]), [F, C], 0.3)
	assert.equal(small[0].text, null)
	assert.deepEqual(small[1].lines, [])
})

test('job 532 AK6: the German hint fits its box by word wrap', () => {
	setChronoTexts({ empty: 'Klick auf die Linie: Ereignis. Entlang ziehen: Zeitraum' })
	try {
		const c = emptyHints(modelOf([chrono()]), [C], 1)[0]
		assert.equal(c.lines.join(' '), 'Klick auf die Linie: Ereignis. Entlang ziehen: Zeitraum')
	} finally {
		setChronoTexts({ empty: 'Click the line to add an event. Drag along it to add a period' })
	}
	assert.deepEqual(wrapBold('a b', 15, 1), ['a', 'b'])
})

test('job 532 AK6: drawn in mode edit, none in mode view, none for the plan while the ghost of a bar shows; never in the SVG export', async () => {
	mount([plan(), chrono()])
	assert.equal(scene.renderer.stats().emptyHints, 2)
	scene.setMode('view')
	frames()
	assert.equal(scene.renderer.stats().emptyHints, 0, 'view')
	scene.setMode('edit')
	frames()
	assert.equal(scene.renderer.stats().emptyHints, 2)
	// the mouse over row 2 (world 176 + 250, 64 + 120): the ghost of a bar
	ev('pointermove', 176 + 250 + 100, 64 + 120 + 100)
	frames()
	assert.notEqual(scene.renderer.stats().planGhost, null)
	assert.equal(scene.renderer.stats().emptyHints, 1, 'only the chronology\'s')
	ev('pointermove', 50, 50)
	frames()
	assert.equal(scene.renderer.stats().emptyHints, 2, 'back without the ghost')
	const out = await scene.renderer.renderVector({ ids: [F, C], frame: { x: 0, y: 0, w: 1300, h: 800 }, plan: null, format: 'svg' })
	const svg = await out.blob.text()
	assert.ok(!svg.includes('Drag here to add a bar'), 'no ghost row')
	assert.ok(!svg.includes('Click the line'), 'no hint')
})

test('job 550 AK6: the stub "later" is drawn in mode edit, not in mode view, not for a locked chronology; never in the SVG export', async () => {
	mount([chrono(), event()])
	assert.equal(scene.renderer.stats().laterStubs, 1, 'edit')
	scene.setMode('view')
	frames()
	assert.equal(scene.renderer.stats().laterStubs, 0, 'view')
	scene.setMode('edit')
	frames()
	assert.equal(scene.renderer.stats().laterStubs, 1, 'edit again')
	const out = await scene.renderer.renderVector({ ids: [C], frame: { x: 0, y: 0, w: 1300, h: 800 }, plan: null, format: 'svg' })
	const svg = await out.blob.text()
	assert.ok(svg.includes('>History<'), 'the SVG holds the texts of the chronology')
	assert.ok(!svg.includes('>later<') && !svg.includes('later ›') && !svg.includes('Extend line'), 'no stub text, pill or zone in the SVG')
	scene.destroy()
	scene = null
	dom.restore()
	dom = null
	mount([chrono({ lock: { by: 'u', at: 1 } }), event()])
	assert.equal(scene.renderer.stats().laterStubs, 0, 'locked')
})

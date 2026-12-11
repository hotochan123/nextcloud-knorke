/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 530 (chronology, step 4: use), the renderer with real Konva (a
 * canvas that draws nothing):
 * - AK2 the plus, its date and the hint over the line, and the pills of the
 *   ends, live in the uiGroup, never in the nodes of the chronology (the
 *   image and vector export builds the items alone, renderImage/renderVector)
 * - risk: 300 events, a hover over the line builds nothing anew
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

const F = '01JCH00000000000000000000F'
/** 12 years of 80 from 2016 at (0, 0), the line at y 180. */
const chrono = () => ({ id: F, t: 'frame', x: 0, y: 0, w: 960, h: 360, r: 0, z: 'a0', parent: null, data: { title: 'History', ch: { start: '2016', unit: 'year', scale: 'even' } }, style: { fill: '#ffffff' } })
const ev = (i, at) => ({ id: '01JCH' + String(i).padStart(21, '0'), t: 'shape', x: 0, y: 60, w: 160, h: 120, r: 0, z: 'e' + String(i).padStart(4, '0'), parent: F, data: { kind: 'chEvent', at, side: 'above', text: 'E' + i, evKind: 'point' }, style: {} })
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

const pe = (type, x, y, o = {}) => dispatch(host, type, { clientX: x, clientY: y, button: 0, pointerId: 1, pointerType: 'mouse', ...o })
/** @return {object|null} the root node of the chronology's entry */
const chronoRoot = () => scene.renderer.stage.findOne((n) => n.getAttr('kid') === F)

test('AK2: the plus and the hint over the line in the uiGroup, never in the chronology\'s nodes; the pills of the selected one too', () => {
	mount([chrono()])
	const root = chronoRoot()
	const own = root.find(() => true).length
	// world (4 · 80 + 10, 180) → container: camera at (-100, -100)
	pe('pointermove', 330 + 100, 180 + 100)
	frames()
	const st = scene.renderer.stats().chronoUi
	assert.deepEqual(st.plus, { x: 320, y: 180 })
	assert.equal(st.badges.length, 2)
	assert.equal(chronoRoot(), root, 'the same entry')
	assert.equal(root.find(() => true).length, own, 'not in the chronology\'s nodes')
	pe('pointermove', 50, 50)
	frames()
	assert.equal(scene.renderer.stats().chronoUi, null)
	scene.setSelection([F])
	frames()
	assert.ok(scene.renderer.stats().chronoUi.ends.left, 'the pills')
	assert.equal(root.find(() => true).length, own)
	scene.setMode('view')
	frames()
	assert.equal(scene.renderer.stats().chronoUi, null, 'view: none')
})

test('risk: 300 events, a hover along the line builds nothing anew', () => {
	const items = [chrono()]
	for (let i = 1; i <= 300; i++) items.push(ev(i, String(2016 + (i % 12))))
	mount(items)
	const built = scene.renderer.stats().nodesBuilt
	for (let x = 0; x < 900; x += 37) {
		pe('pointermove', x + 100 + 20, 180 + 100 + 6)
		frames(1)
	}
	assert.equal(scene.renderer.stats().nodesBuilt, built)
})

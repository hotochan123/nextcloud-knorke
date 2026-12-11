/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 526 (project plan, step 2: using it), the renderer with real
 * Konva (a canvas that draws nothing):
 * - AK1/AK8 "+ Row" and the unit button of a plan are drawn without a
 *   selection in mode edit, not in mode view; the ghost of a bar under the
 *   mouse; both live in the uiGroup, never in the nodes of the plan (the
 *   image and vector export builds the items alone, renderImage/renderVector)
 * - Risiken: a hover over the rows does not build the plan anew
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
/** @return {object|null} the root node of the plan's entry */
const planRoot = () => scene.renderer.stage.findOne((n) => n.getAttr('kid') === F)

test('AK8: the controls in mode edit without a selection, gone in mode view; never in the plan\'s nodes', () => {
	mount([plan()])
	assert.deepEqual(scene.getSelection(), [])
	assert.ok(scene.renderer.stats().planControls >= 1, 'drawn: ' + scene.renderer.stats().planControls)
	const before = planRoot().find(() => true).length
	scene.setMode('view')
	frames()
	assert.equal(scene.renderer.stats().planControls, 0, 'view')
	scene.setMode('edit')
	frames()
	assert.ok(scene.renderer.stats().planControls >= 1, 'back in edit')
	assert.equal(planRoot().find(() => true).length, before, 'the plan\'s own nodes stay as they were')
})

test('AK1: the ghost of a bar under the mouse, in the uiGroup; gone off the rows; the hover never rebuilds the plan', () => {
	mount([plan()])
	const built = scene.renderer.stats().nodesBuilt
	const root = planRoot()
	const own = root.find(() => true).length
	// world (176 + 3 * 80 + 10, 64 + 80 + 40) → container: camera at (-100, -100)
	ev('pointermove', 176 + 250 + 100, 64 + 120 + 100)
	frames()
	const g = scene.renderer.stats().planGhost
	assert.deepEqual(g, { kind: 'bar', box: { x: 176 + 240, y: 64 + 80 + 16, w: 80, h: 48 } })
	assert.equal(planRoot(), root, 'the same entry')
	assert.equal(scene.renderer.stats().nodesBuilt, built, 'nothing built anew')
	assert.equal(root.find(() => true).length, own, 'not in the plan\'s nodes')
	ev('pointermove', 50, 50)
	frames()
	assert.equal(scene.renderer.stats().planGhost, null)
})

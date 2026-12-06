/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 363: connector labels and the labels below symbols, BPMN
 * events and gateways lie above every line (KonvaRenderer #drawStatic /
 * #drawOverlay, nodes/common.js place, the label groups of connector.js
 * and shape.js, the exports).
 */
import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import Konva from 'konva/lib/Core'
import { Shape } from 'konva/lib/Shape'
import { Rect } from 'konva/lib/shapes/Rect'
import { Text } from 'konva/lib/shapes/Text'
import { Line } from 'konva/lib/shapes/Line'
import { SceneManager } from '../../../src/scene/SceneManager.js'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { shape } from '../../../src/scene/nodes/shape.js'
import { place } from '../../../src/scene/nodes/common.js'
import { installDom } from './fakeDom.mjs'

const A = '01JA00000000000000000000A1'
const B = '01JA00000000000000000000B1'
const S = '01JA00000000000000000000S1'
const conn = (id, z, start, end, label) => ({
	id, t: 'connector', x: 0, y: 0, w: 0, h: 0, r: 0, z, parent: null,
	data: { start, end, route: 'straight', ...(label ? { label } : {}) }, style: { stroke: '#1a1a1a', strokeWidth: 2 },
})
// A (older) runs left to right, B (newer) top to bottom through A's label at (400, 300)
const connA = (label = 'LA') => conn(A, 'a0', { x: 100, y: 300 }, { x: 700, y: 300 }, label)
const connB = () => conn(B, 'a1', { x: 400, y: 50 }, { x: 400, y: 550 }, 'LB')
const symbol = (o = {}) => ({
	id: S, t: 'shape', x: 300, y: 100, w: 60, h: 60, r: 0, z: 'a2', parent: null,
	data: { kind: 'bpmnStart', text: 'Start' }, style: {}, ...o,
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
let drawn = []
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

/**
 * @param {object} node a drawn shape
 * @return {string} what it is: "line:<kid>" for a part of an entry root, "label:<text>" for a
 *   label text, "pill:<text of its sibling>" for a label pill, "?" otherwise
 */
function nameOf(node) {
	for (let n = node.getParent(); n; n = n.getParent()) {
		if (n.getAttr('kid')) return `item:${n.getAttr('kid')}`
	}
	if (node.getClassName() === 'Text') return `label:${node.text()}`
	if (node.getClassName() === 'Rect') {
		const t = node.getParent()?.getChildren().find((c) => c.getClassName() === 'Text')
		return `pill:${t ? t.text() : ''}`
	}
	return '?'
}

/**
 * @param {object[]} items board items
 * @return {SceneManager} mounted, camera at the origin, scale 1
 */
function mount(items) {
	dom = installDom()
	Konva.isBrowser = true
	globalThis.window.document = dom.doc
	dom.doc.addEventListener = () => {}
	dom.doc.removeEventListener = () => {}
	Object.defineProperty(globalThis, 'getComputedStyle', {
		value: () => ({ getPropertyValue: () => '' }), configurable: true, writable: true,
	})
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
	container.clientWidth = 1000
	container.clientHeight = 800
	dom.doc.body.appendChild(container)
	model = new SceneModel()
	model.load(items)
	Shape.prototype.drawScene = function (...args) {
		if (this.isVisible() && this.getLayer()) drawn.push({ name: nameOf(this), layer: this.getLayer() })
		return drawScene.apply(this, args)
	}
	scene = new SceneManager(container, model, {})
	scene.mount()
	scene.setCamera({ x: 0, y: 0, scale: 1 })
	frames()
	return scene
}

function frames(n = 3) {
	for (let i = 0; i < n; i++) dom.frame()
}

const layers = () => scene.renderer.stage.getChildren()
/** @return {string[]} the shapes the static layer drew last time it drew */
function staticDraw() {
	drawn = []
	scene.renderer.flushDraws?.()
	return drawn.filter((d) => d.layer === layers()[0]).map((d) => d.name)
}
/** Forces a draw of the static layer (a camera step) and returns what it drew, in order. */
function redrawStatic() {
	drawn = []
	scene.setCamera({ x: 1, y: 0, scale: 1 })
	frames()
	scene.setCamera({ x: 0, y: 0, scale: 1 })
	drawn = []
	scene.setCamera({ x: 2, y: 0, scale: 1 })
	frames()
	return drawn.filter((d) => d.layer === layers()[0]).map((d) => d.name)
}

test('AK1: the label of the older connector is drawn after the line of the newer one; labels keep the item order', () => {
	mount([connA(), connB()])
	const order = redrawStatic()
	const lineB = order.lastIndexOf(`item:${B}`)
	assert.ok(lineB >= 0, 'B drew its line')
	assert.ok(order.indexOf('pill:LA') > lineB, 'A\'s pill after B\'s line')
	assert.ok(order.indexOf('label:LA') > lineB, 'A\'s text after B\'s line')
	assert.ok(order.indexOf('label:LA') < order.indexOf('label:LB'), 'labels in the order of their items')
	assert.ok(order.indexOf('pill:LA') < order.indexOf('label:LA'), 'the text over its own pill')
})

test('AK1: a symbol\'s label lies above a connector drawn later; the label of a shape without one stays in the shape', () => {
	const later = conn(B, 'a9', { x: 330, y: 0 }, { x: 330, y: 400 }, null)
	mount([symbol(), later])
	const order = redrawStatic()
	assert.ok(order.indexOf('label:Start') > order.lastIndexOf(`item:${B}`))
})

test('AK2: between the draws the static layer holds only the entry roots', () => {
	mount([connA(), connB(), symbol()])
	redrawStatic()
	const kids = layers()[0].getChildren()
	assert.equal(kids.length, 3)
	assert.ok(kids.every((k) => k.getAttr('kid')), 'every child is an entry root')
	assert.equal(scene.renderer.stats().staticChildren, 3)
	assert.equal(layers()[1].find('.knorke-labels').length, 0, 'no label group left in the overlay')
})

test('AK3: the label group of a symbol lies where its root lies, turned and moved', () => {
	const ctx = { Group: Konva.Group, Rect, Text, Shape, Line, shadows: false }
	const it = symbol()
	const e = shape.build(ctx, it, { x: 300, y: 100, w: 60, h: 60, r: 0 }, 0)
	assert.ok(e.labels, 'a label group')
	assert.equal(e.parts.text.getParent(), e.labels, 'the label text is in it')
	assert.ok(!e.root.getChildren().includes(e.parts.text), 'not in the root')
	const pick = (n) => [n.x(), n.y(), n.offsetX(), n.offsetY(), n.rotation(), n.transformsEnabled()]
	place(e, { x: 400, y: 200, w: 60, h: 60, r: 30 })
	assert.deepEqual(pick(e.labels), pick(e.root))
	assert.equal(pick(e.labels)[4], 30)
	place(e, { x: 10, y: 20, w: 60, h: 60, r: 0 })
	assert.deepEqual(pick(e.labels), pick(e.root))
	assert.equal(pick(e.labels)[5], 'position')
	const task = shape.build(ctx, symbol({ data: { kind: 'bpmnTask', text: 'T' } }), { x: 0, y: 0, w: 120, h: 80, r: 0 }, 0)
	assert.equal(task.labels, undefined, 'a task keeps its text inside')
	assert.equal(task.parts.text.getParent(), task.root)
	assert.equal(shape.update(ctx, e, symbol({ data: { kind: 'bpmnTask', text: 'T' } }), { x: 0, y: 0, w: 60, h: 60, r: 0 }, new Set(['data'])), true, 'a kind change across the label rebuilds')
})

test('AK4: a dragged connector draws its label as the last child of the activeGroup, and back in the static layer after', () => {
	mount([connA(), connB()])
	const overlay = layers()[1]
	let during = null
	overlay.on('draw.t', () => {
		const active = overlay.getChildren()[0]
		const last = active.getChildren().at(-1)
		during = { name: last?.name(), labels: last ? last.find('Text').map((t) => t.text()) : [] }
	})
	scene.renderer.beginDrag([A])
	scene.renderer.flushDraws()
	assert.deepEqual(during, { name: 'knorke-labels', labels: ['LA'] })
	assert.equal(overlay.find('.knorke-labels').length, 0, 'taken off after the draw')
	scene.renderer.endDrag()
	scene.renderer.flushDraws()
	const order = redrawStatic()
	assert.ok(order.includes('label:LA') && order.includes('label:LB'))
})

test('AK5: a deleted connector takes its label along; the editor hides it; LOD 1 shows none', () => {
	mount([connA(), connB()])
	scene.renderer.setTextHidden(A, true)
	assert.ok(!redrawStatic().includes('label:LA'), 'hidden while edited')
	scene.renderer.setTextHidden(A, false)
	assert.ok(redrawStatic().includes('label:LA'), 'back after the editor')
	scene.update(model.apply({ upserts: [connA('NEU')] }))
	frames()
	let order = redrawStatic()
	assert.ok(order.includes('label:NEU') && !order.includes('label:LA'), 'a new label, no double')
	scene.update(model.apply({ removes: [A] }))
	frames()
	order = redrawStatic()
	assert.ok(!order.some((n) => n.endsWith(':NEU')), 'gone with its connector')
	assert.ok(order.includes('label:LB'))
	scene.setCamera({ x: 0, y: 0, scale: 0.2 })
	frames()
	drawn = []
	scene.setCamera({ x: 3, y: 0, scale: 0.2 })
	frames()
	assert.ok(drawn.some((d) => d.name === `item:${B}`), 'the lines still draw')
	assert.ok(!drawn.some((d) => d.name.startsWith('label:') || d.name.startsWith('pill:')), 'no label at LOD 1')
})

test('AK6: the SVG export draws the labels after every item, each in its own group, no id twice', async () => {
	mount([connA(), connB(), symbol()])
	const out = await scene.renderer.renderVector({ ids: [A, B, S], frame: { x: 0, y: 0, w: 800, h: 600 }, plan: null, format: 'svg' })
	assert.ok(out, 'an SVG')
	const svg = await out.blob.text()
	const ids = [...svg.matchAll(/<g id="([^"]+)"/g)].map((m) => m[1])
	assert.deepEqual(ids, [`item-${A}`, `item-${B}`, `item-${S}`, `item-label-${A}`, `item-label-${B}`, `item-label-${S}`])
	const after = (id) => svg.slice(svg.indexOf(`<g id="${id}"`))
	assert.ok(!after(`item-${A}`).split(`item-${B}`)[0].includes('>LA<'), 'A\'s group has no label text')
	assert.ok(after(`item-label-${A}`).includes('LA'), 'its label group has it')
})

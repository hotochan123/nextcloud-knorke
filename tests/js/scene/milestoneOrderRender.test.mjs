/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 615, the renderer with real Konva nodes: a milestone's node lies
 * above the nodes of the bars of its plan
 * - AK7 (a) a newer bar arrives over an attached milestone, (b) a bar is
 *   brought to the front by z, (c) undone again, (d) the bar leaves the plan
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

const F = '01JQ6150000000000000000001'
const M = '01JQ6150000000000000000002'
const B = '01JQ6150000000000000000003'
const N = '01JQ6150000000000000000004'
const M2 = '01JQ6150000000000000000005'
const plan = () => ({
	id: F, t: 'frame', x: 0, y: 0, w: 176 + 12 * 80, h: 64 + 160, r: 0, z: 'a0', parent: null,
	data: { title: 'Plan', lanes: { l00000001: { o: 'i0', h: 80, t: 'Design' }, l00000002: { o: 'i1', h: 80, t: 'Build' } }, tl: { start: '2027-01-04', unit: 'week', v: 2 } },
	style: { fill: '#ffffff' },
})
const bar = (z = 'i5', p = {}) => ({ id: B, t: 'shape', x: 176 + 160, y: 64 + 16, w: 160, h: 48, r: 0, z, parent: F, data: { kind: 'tlBar', text: 'Design' }, style: {}, ...p })
const ms = (id = M, z = 'i1') => ({ id, t: 'shape', x: 176 + 160 + 60, y: 64 + 40 - 11, w: 22, h: 22, r: 0, z, parent: F, data: { kind: 'tlMilestone', text: 'Go' }, style: {} })
// (job 658) in the plan: a loose note would lie above the whole plan (tree order)
const note = () => ({ id: N, t: 'sticky', x: 300, y: 100, w: 100, h: 100, r: 0, z: 'i3', parent: F, data: { text: 'n' }, style: {} })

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

test('AK7 (a): a bar that arrives over an attached milestone goes below its node', () => {
	mount([plan(), ms(), note()])
	assert.deepEqual(order(M, N), [M, N])
	change({ upserts: [bar()] })
	assert.deepEqual(order(M, N, B), [N, B, M])
})

test('AK7 (b, c): a bar brought to the front by z stays below the milestones; undone, they go back', () => {
	mount([plan(), ms(), ms(M2, 'i2'), bar('i0'), note()])
	assert.deepEqual(order(M, M2, N, B), [B, M, M2, N])
	change({ upserts: [bar('i9')] })
	assert.deepEqual(order(M, M2, N, B), [N, B, M, M2])
	change({ upserts: [bar('i0')] })
	assert.deepEqual(order(M, M2, N, B), [B, M, M2, N])
})

test('AK7 (d): the bar leaves the plan or is removed: the milestone lies by its own z again', () => {
	mount([plan(), ms(), bar(), note()])
	assert.deepEqual(order(M, N, B), [N, B, M])
	change({ upserts: [bar('i5', { parent: null })] })
	assert.deepEqual(order(M, N, B), [M, N, B])
	change({ upserts: [bar()] })
	assert.deepEqual(order(M, N, B), [N, B, M])
	change({ removes: [B] })
	assert.deepEqual(order(M, N), [M, N])
})

test('a milestone dropped onto a newer bar (geometry only) keeps its node above the bar', () => {
	mount([plan(), { ...ms(), x: 176 + 600 }, bar(), note()])
	change({ upserts: [ms()] })
	assert.deepEqual(order(M, N, B), [N, B, M])
})

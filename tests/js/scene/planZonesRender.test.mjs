/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 540 (design round 6b step 2, R3), the zones at the edge of a plan with the REAL KonvaRenderer (the
 * scaffold of timeBadgeRender.test.mjs):
 * - AK3 setPlanZones puts one group knorke-plan-zones (not listening) into the uiGroup: per zone a fill in the main
 *   colour at 6 % (hot 16 %), a dashed border 1.5 (hot 2) screen px, the label; null removes it
 * - AK6 an SVG export taken while the zones show holds none of them (no label, no zone)
 */
import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import Konva from 'konva/lib/Core'
import { SceneManager } from '../../../src/scene/SceneManager.js'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { PLAN_ZONE_COLOR, PLAN_ZONE_FILL_OPACITY, PLAN_ZONE_HOT_OPACITY } from '../../../src/model/tokens.js'
import { exportBounds, exportIds, exportPlan } from '../../../src/scene/exportImage.js'
import { installDom } from './fakeDom.mjs'

/** The fake context measures 5 px per character. */
const CHAR_PX = 5

/** @return {object} a 2D context that draws nothing */
function nullContext() {
	return new Proxy({}, {
		get(t, name) {
			if (name in t) return t[name]
			if (name === 'measureText') return (s) => ({ width: String(s).length * CHAR_PX })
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
let container = null
const browser = Konva.isBrowser
afterEach(() => {
	scene?.destroy()
	scene = null
	dom?.restore()
	dom = null
	Konva.isBrowser = browser
})

/**
 * A mounted scene with the real renderer, camera at the origin, scale 1.
 *
 * @param {object[]} items WireItems
 * @return {SceneManager}
 */
function mount(items) {
	dom = installDom()
	Konva.isBrowser = true
	globalThis.window.document = dom.doc
	dom.doc.addEventListener = () => {}
	dom.doc.removeEventListener = () => {}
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
	container = dom.doc.createElement('div')
	container.clientWidth = 1000
	container.clientHeight = 800
	dom.doc.body.appendChild(container)
	const model = new SceneModel()
	model.load(items)
	scene = new SceneManager(container, model, {})
	scene.mount()
	scene.setCamera({ x: 0, y: 0, scale: 1 })
	frames()
	return scene
}

/** Runs a few animation frames (the scene draws dirty layers in its frame). */

/** Runs a few animation frames (the scene draws dirty layers in its frame). */
function frames(n = 3) {
	for (let i = 0; i < n; i++) dom.frame()
}

/** @param {string} name node name @return {object[]} the nodes of that name on the stage */
const nodes = (name) => scene.renderer.stage.find('.' + name)

const F = '01JA00000000000000000000F1'
const L = ['l00000001', 'l00000002', 'l00000003']
const plan = () => ({
	id: F, t: 'frame', x: 100, y: 100, w: 176 + 8 * 80, h: 64 + 3 * 80, r: 0, z: 'a0', parent: null,
	data: { title: 'Plan', lanes: Object.fromEntries(L.map((k, i) => [k, { o: 'i' + i, h: 80, t: 'Row ' + i }])), tl: { start: '2027-01-04', unit: 'week', v: 2 } },
	style: { fill: '#ffffff' },
})
const zones = (hot) => ({
	scale: 1,
	zones: [
		{ side: 'end', x: 928, y: 164, w: 64, h: 240, hot: hot === 'end', label: 'Add 1 week' },
		{ side: 'row', x: 100, y: 408, w: 816, h: 72, hot: hot === 'row', label: 'New row: drop here' },
	],
})

test('AK3 the zones in the uiGroup: fill 6 % (hot 16 %), dashed border, their labels; null removes them', () => {
	mount([plan()])
	scene.renderer.setPlanZones(zones('end'))
	frames()
	const [g] = nodes('knorke-plan-zones')
	assert.ok(g, 'built')
	assert.equal(g.listening(), false)
	const ui = g.getParent()
	assert.ok(ui && !ui.findOne?.('#' + F), 'not in the items\' layer')
	const parts = nodes('knorke-plan-zone')
	assert.equal(parts.length, 2)
	const [fillEnd, strokeEnd] = parts[0].getChildren()
	assert.equal(fillEnd.fill(), PLAN_ZONE_COLOR)
	assert.equal(fillEnd.opacity(), PLAN_ZONE_HOT_OPACITY)
	assert.equal(strokeEnd.strokeWidth(), 2)
	assert.deepEqual(strokeEnd.dash(), [6, 4])
	const [fillRow, strokeRow] = parts[1].getChildren()
	assert.equal(fillRow.opacity(), PLAN_ZONE_FILL_OPACITY)
	assert.equal(strokeRow.strokeWidth(), 1.5)
	const texts = g.find('Text').map((t) => t.text())
	assert.deepEqual(texts, ['Add 1 week', 'New row: drop here'])
	scene.renderer.setPlanZones(null)
	assert.equal(nodes('knorke-plan-zones').length, 0)
})

test('AK6 an SVG export while the zones show holds none of them', async () => {
	mount([plan()])
	scene.renderer.setPlanZones(zones('end'))
	frames()
	const model = scene.model ?? null
	const m = model ?? (() => {
		const x = new SceneModel()
		x.load([plan()])
		return x
	})()
	const ids = exportIds(m)
	const ep = exportPlan(m, ids, null)
	const frame = exportBounds(m, ids, ep)
	const out = await scene.exportVector({ ids, frame, plan: ep, format: 'svg' })
	assert.ok(out?.blob, 'an SVG')
	const svg = await out.blob.text()
	assert.ok(svg.includes('<svg'), 'a document')
	assert.ok(!svg.includes('Add 1 week'), 'no label of a zone')
	assert.ok(!svg.includes('New row: drop here'))
	assert.equal(nodes('knorke-plan-zones').length, 1, 'the zones still show on the stage')
})

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (job 523) The date badge and the zoom rule with the REAL KonvaRenderer (the scaffold of
 * snapLabelsRender.test.mjs: Konva on the fake DOM, canvases whose 2D context records nothing
 * and measures 5 px per character):
 * - AK6 the badge (knorke-time-badge): a plate in TIME_BADGE_FILL, 28 high, radius 8, white bold
 *   13 px text, not listening; centred above its object at the same screen size at zoom 1, 2 and
 *   0.25 (re-placed on the scale change); null removes it
 * - (job 539, round 1) the badge stays inside the free width of the view: at the right edge, at the left edge
 *   beside the bars (viewInsets), also after a pan and at zoom 0.5
 * - AK8 a timeline zoomed to 50 % (LOD 0) hides its axis labels and keeps its title; back at
 *   100 % they show again
 */
import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import Konva from 'konva/lib/Core'
import { SceneManager } from '../../../src/scene/SceneManager.js'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { TIME_BADGE_FILL, TIME_BADGE_FONT_PX, TIME_BADGE_H_PX, TIME_BADGE_PAD_X_PX, TIME_BADGE_RADIUS_PX } from '../../../src/model/tokens.js'
import { TIME_BADGE_EDGE_PX, TIME_BADGE_OFFSET_PX, timeBadgePos } from '../../../src/scene/nodes/timeBadge.js'
import { installDom } from './fakeDom.mjs'

/** The fake context measures 5 px per character. */
const CHAR_PX = 5
const close = (a, b, msg) => assert.ok(Math.abs(a - b) <= 1e-9, `${msg ?? ''} ${a} ≈ ${b}`)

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
function frames(n = 3) {
	for (let i = 0; i < n; i++) dom.frame()
}

/** @param {string} name node name @return {object[]} the nodes of that name on the stage */
const nodes = (name) => scene.renderer.stage.find('.' + name)

for (const scale of [1, 2, 0.25]) {
	test(`the badge at zoom ${scale}: dark plate, white bold text, centred ${TIME_BADGE_OFFSET_PX} screen px above its object`, () => {
		mount([])
		scene.setCamera({ x: 0, y: -400, scale: 1 })
		frames()
		scene.renderer.setTimeBadge({ text: 'Nov 16–29', x: 400, top: 300, bottom: 340 })
		scene.setCamera({ x: 0, y: -400, scale })
		frames()
		const list = nodes('knorke-time-badge')
		assert.equal(list.length, 1)
		const [g] = list
		const [rect, text] = g.getChildren()
		assert.equal(rect.fill(), TIME_BADGE_FILL)
		assert.equal(rect.cornerRadius(), TIME_BADGE_RADIUS_PX)
		assert.equal(text.fill(), '#ffffff')
		assert.equal(text.fontStyle(), 'bold')
		assert.equal(text.fontSize(), TIME_BADGE_FONT_PX)
		assert.equal(g.listening(), false)
		const w = 'Nov 16–29'.length * CHAR_PX + 2 * TIME_BADGE_PAD_X_PX
		close(rect.width() * g.scaleX() * scale, w, 'screen width')
		close(rect.height() * g.scaleY() * scale, TIME_BADGE_H_PX, 'screen height')
		close(g.x() + w / 2 / scale, 400, 'centred')
		close((300 - (g.y() + TIME_BADGE_H_PX / scale)) * scale, TIME_BADGE_OFFSET_PX, 'above')
		scene.renderer.setTimeBadge(null)
		assert.equal(nodes('knorke-time-badge').length, 0)
	})
}

test('(job 539) the badge stays inside the free width of the view: right edge, left edge beside the bars, after a pan', () => {
	mount([])
	const text = 'End of plan · Feb 15–26, 2027'
	const w = text.length * CHAR_PX + 2 * TIME_BADGE_PAD_X_PX
	scene.renderer.setTimeBadge({ text, x: 990, top: 300, bottom: 340 })
	frames()
	let [g] = nodes('knorke-time-badge')
	close(g.x() + w, 1000 - TIME_BADGE_EDGE_PX, 'its right edge 8 px inside the right edge of the view')
	scene.renderer.setTimeBadgeInsets({ left: 60, right: 0, top: 50 })
	scene.renderer.setTimeBadge({ text, x: 20, top: 300, bottom: 340 })
	frames()
	;[g] = nodes('knorke-time-badge')
	close(g.x(), 60 + TIME_BADGE_EDGE_PX, 'clear of the left bar')
	scene.setCamera({ x: -300, y: 0, scale: 1 })
	frames()
	;[g] = nodes('knorke-time-badge')
	close(g.x(), 20 - w / 2, 'after the pan it fits centred again')
	scene.setCamera({ x: 200, y: 0, scale: 0.5 })
	frames()
	;[g] = nodes('knorke-time-badge')
	close(g.x(), 200 + (60 + TIME_BADGE_EDGE_PX) / 0.5, 'at 50 % in screen px from the bar')
	// narrower than the badge: its left edge first
	const p = timeBadgePos({ text, x: 50, top: 300, bottom: 340 }, 300, 1, -Infinity, { left: 0, right: 100 })
	close(p.x, TIME_BADGE_EDGE_PX)
})

test('(job 657) a badge that would lie under the bars at the top goes below its object; further down it stays above', () => {
	mount([])
	const text = 'Source: Bundesarchiv, Bild 183-1989-1110-018'
	scene.renderer.setTimeBadgeInsets({ left: 0, right: 0, top: 100 })
	// the object's top 30 px below the bars: above it the badge would reach into them
	scene.renderer.setTimeBadge({ text, x: 500, top: 130, bottom: 300 })
	frames()
	let [g] = nodes('knorke-time-badge')
	close(g.y(), 300 + TIME_BADGE_OFFSET_PX, 'below the object')
	// lower down: above as before
	scene.renderer.setTimeBadge({ text, x: 500, top: 400, bottom: 500 })
	frames()
	;[g] = nodes('knorke-time-badge')
	close(g.y(), 400 - TIME_BADGE_OFFSET_PX - TIME_BADGE_H_PX, 'above the object')
	// at 50 % the bars cover 200 world units
	scene.setCamera({ x: 0, y: 0, scale: 0.5 })
	scene.renderer.setTimeBadge({ text, x: 500, top: 230, bottom: 300 })
	frames()
	;[g] = nodes('knorke-time-badge')
	close(g.y(), 300 + TIME_BADGE_OFFSET_PX / 0.5, 'at 50 %: below too')
	// a source badge (stay) at the top: just below the bars, on its card, not below it
	scene.renderer.setTimeBadge({ text, x: 500, top: 230, bottom: 600, stay: true })
	frames()
	;[g] = nodes('knorke-time-badge')
	close(g.y(), (100 + TIME_BADGE_EDGE_PX) / 0.5, 'at 50 %: 8 px below the bars')
	// its card ends above the room the badge needs: below it as any other
	scene.renderer.setTimeBadge({ text, x: 500, top: 150, bottom: 220, stay: true })
	frames()
	;[g] = nodes('knorke-time-badge')
	close(g.y(), 220 + TIME_BADGE_OFFSET_PX / 0.5, 'a card mostly under the bars: below it')
	// without bars at the top only the edge of the view counts (as before)
	scene.setCamera({ x: 0, y: 0, scale: 1 })
	scene.renderer.setTimeBadgeInsets({ left: 0, right: 0 })
	scene.renderer.setTimeBadge({ text, x: 500, top: 130, bottom: 300 })
	frames()
	;[g] = nodes('knorke-time-badge')
	close(g.y(), 130 - TIME_BADGE_OFFSET_PX - TIME_BADGE_H_PX, 'above with no bar')
})

test('a timeline at 50 %: no axis labels, the title stays; at 100 % they are back', () => {
	const F = '01JA00000000000000000000F1'
	const now = new Date()
	const start = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-01'
	mount([{
		id: F, t: 'frame', x: 100, y: 100, w: 1008, h: 256, r: 0, z: 'a0', parent: null,
		data: { title: 'Plan', lanes: { l00000001: { o: 'i0', h: 100, t: 'Design' }, l00000002: { o: 'i1', h: 100, t: 'Build' } }, tl: { start, unit: 'month' } },
		style: { fill: '#ffffff' },
	}])
	const axisTexts = () => scene.renderer.stage.find('Text').filter((t) => t.fontSize() === 13)
	const visible = (list) => list.filter((t) => t.visible()).length
	assert.ok(visible(axisTexts()) >= 12, 'at 100 %')
	scene.setCamera({ x: 0, y: 0, scale: 0.5 })
	frames()
	assert.equal(visible(axisTexts()), 0, 'at 50 %: 6.5 px')
	const title = scene.renderer.stage.find('Text').find((t) => t.text() === 'Plan')
	assert.equal(title.visible(), true, 'the title at 11 px')
	scene.setCamera({ x: 0, y: 0, scale: 1 })
	frames()
	assert.ok(visible(axisTexts()) >= 12, 'back at 100 %')
})

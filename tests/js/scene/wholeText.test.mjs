/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 636, read cut texts without editing: the renderer with real
 * Konva (a canvas that draws nothing, every character 5 wide), as in
 * exportUncut.test.mjs:
 * - AK2 cutTextOf: a note, a shape (with Markdown too), a pad, a frame, an
 *   event, a period and a bar that show their text cut with an ellipsis are
 *   cut, the same with short texts are not; a bar that shows its name
 *   nowhere is not (it keeps its badge); an item whose editor is open is not
 * - AK1 wholeTextOf: the head and text from the item's view
 */
import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import Konva from 'konva/lib/Core'
import 'konva/lib/shapes/Text'
import 'konva/lib/shapes/Rect'
import 'konva/lib/shapes/Line'
import { SceneManager } from '../../../src/scene/SceneManager.js'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { installDom } from './fakeDom.mjs'

const LONG = 'Böhmisch-Pfälzischer Krieg und Schwedisch-Französischer Krieg mit sehr vielen Wörtern, die nicht passen. '.repeat(6).trim()
const id = (p, i) => '01JUC' + p + String(i).padStart(20, '0')
const note = (i, text, o = {}) => ({ id: id('N', i), t: 'sticky', x: 300 * i, y: 0, w: 200, h: 200, r: 0, z: 'n' + i, parent: null, data: { text }, style: { fill: '#faea89' }, ...o })
const rect = (i, text) => ({ id: id('S', i), t: 'shape', x: 300 * i, y: 400, w: 160, h: 80, r: 0, z: 's' + i, parent: null, data: { kind: 'rect', text }, style: {} })
const pad = (i, title) => ({ id: id('P', i), t: 'pad', x: 300 * i, y: 700, w: 200, h: 200, r: 0, z: 'p' + i, parent: null, data: { title }, style: { fill: '#faea89' } })
const frame = (i, title) => ({ id: id('F', i), t: 'frame', x: 300 * i, y: 1000, w: 200, h: 150, r: 0, z: 'f' + i, parent: null, data: { title }, style: { fill: '#ffffff' } })

const CH = '01JUCCH000000000000000000F'
const chrono = () => ({ id: CH, t: 'frame', x: 0, y: 2000, w: 960, h: 420, r: 0, z: 'c0', parent: null, data: { title: 'Dreißigjähriger Krieg', ch: { start: '1616', unit: 'year', scale: 'even', v: 2 } }, style: { fill: '#ffffff' } })
const ev = (i, at, text, evKind = 'card') => ({ id: id('E', i), t: 'shape', x: 0, y: 0, w: 184, h: 126, r: 0, z: 'e' + i, parent: CH, data: { kind: 'chEvent', at, side: 'above', text, evKind }, style: {} })
const per = (i, from, to, text) => ({ id: id('R', i), t: 'shape', x: 0, y: 0, w: 100, h: 20, r: 0, z: 'r' + i, parent: CH, data: { kind: 'chPeriod', from, to, text }, style: { fill: '#b3e8b3' } })

const PL = '01JUCPL000000000000000000F'
const L = (i) => 'l0000000' + i
const plan = () => ({
	id: PL, t: 'frame', x: 0, y: 3000, w: 176 + 16 * 80, h: 64 + 160, r: 0, z: 'q0', parent: null,
	data: { title: 'Plan', lanes: { [L(1)]: { o: 'i0', h: 80, t: 'Konzept' }, [L(2)]: { o: 'i1', h: 80, t: 'Design' } }, tl: { start: '2027-01-04', unit: 'week', v: 2 } },
	style: { fill: '#ffffff' },
})
// row 1 (y 64 … 144 in the plan): a bar of one week with a long name, the next bar right after it
const bar = (i, x, w, text) => ({ id: id('B', i), t: 'shape', x, y: 64 + 16, w, h: 48, r: 0, z: 'b' + i, parent: PL, data: { kind: 'tlBar', text }, style: {} })

/** @return {object} a 2D context that draws nothing, 5 per character */
function nullContext() {
	return new Proxy({}, {
		get(t, name) {
			if (name in t) return t[name]
			if (name === 'measureText') return (s) => ({ width: String(s).length * 5, fontBoundingBoxAscent: 8, fontBoundingBoxDescent: 2 })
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
	scene.setCamera({ x: 0, y: 0, scale: 1 })
	for (let i = 0; i < 3; i++) dom.frame()
	return scene
}


const items = () => [note(1, LONG), note(2, 'Kurz'), rect(1, LONG), rect(2, 'OK'), rect(3, '**Fett** und *kursiv* ' + LONG), pad(1, LONG), pad(2, 'Ideen'),
	frame(1, LONG), frame(2, 'Ziele'), chrono(), ev(1, '1618', LONG), ev(2, '1630', 'Prag'), per(1, '1618', '1619', LONG), per(2, '1620', '1640', 'Krieg'),
	plan(), bar(1, 176 + 80, 80, 'Ein sehr langer Name eines kurzen Balkens im Plan'), bar(2, 176 + 4 * 80, 240, 'Bau'),
	bar(3, 176 + 8 * 80, 8, 'Ein sehr langer Name'), bar(4, 176 + 8 * 80 + 8, 400, 'Danach')]
const look = (y) => {
	scene.setCamera({ x: 0, y, scale: 1 })
	for (let i = 0; i < 3; i++) dom.frame()
}

test('AK2: notes, shapes (Markdown too), pads and frames with a text cut show it cut; short ones do not', () => {
	mount(items())
	for (const it of [note(1), rect(1), rect(3), pad(1), frame(1)]) assert.equal(scene.cutTextOf(it.id), true, it.id)
	for (const it of [note(2), rect(2), pad(2), frame(2)]) assert.equal(scene.cutTextOf(it.id), false, it.id)
	assert.equal(scene.cutTextOf('nope'), false)
})

test('AK2: an event and a period with a long name are cut, short ones not; the chronology itself is not', () => {
	mount(items())
	look(1900)
	assert.equal(scene.cutTextOf(ev(1).id), true)
	assert.equal(scene.cutTextOf(per(1).id), true)
	assert.equal(scene.cutTextOf(ev(2).id), false)
	assert.equal(scene.cutTextOf(per(2).id), false)
	assert.equal(scene.cutTextOf(CH), false)
})

test('AK2: a bar whose name ends with an ellipsis is cut; a bar that shows its name nowhere keeps its badge (not cut)', () => {
	mount(items())
	look(2900)
	assert.equal(scene.cutTextOf(bar(1).id), true)
	assert.equal(scene.cutTextOf(bar(2).id), false)
	assert.ok(scene.renderer.exportCuts([bar(3).id]).has(bar(3).id), 'bar 3 shows its name nowhere (the export counts it)')
	assert.equal(scene.cutTextOf(bar(3).id), false)
})

test('AK2: an item whose text editor is open has no hint', () => {
	mount(items())
	assert.equal(scene.cutTextOf(note(1).id), true)
	scene.openTextEditor(note(1).id)
	assert.equal(scene.cutTextOf(note(1).id), false)
})

test('AK1: wholeTextOf gives the view\'s head: an event\'s date, a period\'s name and dates, a bar\'s dates', (t) => {
	// the head names the year only when it is not the current one
	t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-15T12:00:00') })
	mount(items())
	assert.deepEqual(scene.wholeTextOf(note(1).id), { head: '', text: LONG })
	assert.deepEqual(scene.wholeTextOf(ev(1).id), { head: '1618', text: LONG })
	assert.equal(scene.wholeTextOf(per(1).id).head, LONG + ' · 1618 – 1619')
	assert.deepEqual(scene.wholeTextOf(bar(1).id), { head: 'Jan 11–15, 2027', text: 'Ein sehr langer Name eines kurzen Balkens im Plan' })
	assert.equal(scene.wholeTextOf('nope'), null)
})

for (const cam of [{ x: 0, y: 0, scale: 1 }, { x: 250, y: 650, scale: 2 }]) test(`round 1: a frame and a pad count at a point only on their cut title, not on their area (camera ${cam.x}, ${cam.y}, ${cam.scale})`, () => {
	mount(items())
	scene.setCamera(cam)
	for (let i = 0; i < 3; i++) dom.frame()
	for (const it of [frame(1), pad(1)]) {
		const hits = []
		for (let y = it.y - 60; y <= it.y + it.h; y += 4) {
			for (let x = it.x; x <= it.x + it.w; x += 8) if (scene.cutTextOf(it.id, { x, y })) hits.push({ x, y })
		}
		assert.ok(hits.length > 0, it.id + ': its cut title counts')
		assert.ok(hits.every((p) => p.y < it.y + 48), it.id + ': only at its top, the title: ' + JSON.stringify(hits.at(-1)))
		assert.equal(scene.cutTextOf(it.id, { x: it.x + it.w / 2, y: it.y + it.h - 20 }), false, it.id + ': its inside does not')
		assert.equal(scene.cutTextOf(it.id), true, it.id + ': without a point it shows a cut text')
	}
	// a note counts on its whole area
	if (cam.scale === 1) assert.equal(scene.cutTextOf(note(1).id, { x: 300 + 195, y: 195 }), true)
})

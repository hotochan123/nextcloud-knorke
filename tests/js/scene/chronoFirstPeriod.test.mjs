/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 567: which period lies on the line, and its name stays visible.
 * - AK1/AK2: of overlapping periods the one created first (smallest id) lies on the line, display 'line' before the
 *   automatic ones, display 'bracket' always a bracket (model/chronoFrame.js periodPlaces)
 * - AK3: a new period that starts earlier becomes a bracket, the one there stays on the line (layoutOps o.add)
 * - AK4: a duplicated chronology shows the same period on the line, whatever order the new ids come in
 * - AK5: where the name lies in its band (scene/nodes/chronoParts.js nameX, paintPeriod)
 * - AK6: the real renderer: panned so that the band of "Bonner Republik" starts left of the view, its name is drawn
 *   right of the bar at the left (viewInsets) and inside its band; an export draws it at the band's start
 */
import { afterEach, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import Konva from 'konva/lib/Core'
import { BRACKET_H, CH_LINE_BAND_H, layoutOps, periodPlaces } from '../../../src/model/chronoFrame.js'
import { BAND_NAME_SIZE, BAND_PAD, chronoViews } from '../../../src/model/chronoView.js'
import { chronoRead } from '../../../src/model/timeViews.js'
import { chronoCsv } from '../../../src/model/chronoFrame.js'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { boldLineWidth } from '../../../src/model/text.js'
import { duplicateItems } from '../../../src/board/actions.js'
import { SceneManager } from '../../../src/scene/SceneManager.js'
import { ZOOM_NAME_SIZE, nameX, paintPeriod, viewLeftIn } from '../../../src/scene/nodes/chronoParts.js'
import { germanHistory } from '../../../dev/e2e/fixtures/boards6b.mjs'
import { installDom } from './fakeDom.mjs'

const T = '2026-12-08'
const places = (list) => Object.fromEntries([...periodPlaces(list).places].map(([id, p]) => [id, p.bracket ? 'bracket' : 'line']))

describe('job 567 AK1/AK2: the period created first lies on the line', () => {
	test('Bonner Republik created first lies on the line, Kalter Krieg (starts earlier) is a bracket; swapped ids: the other way', () => {
		const bonn = { from: '1949-05-23', to: '1990-10-03' }
		const cold = { from: '1947', to: '1991' }
		assert.deepEqual(places([{ id: 'A1', ...bonn }, { id: 'A2', ...cold }]), { A1: 'line', A2: 'bracket' })
		assert.deepEqual(periodPlaces([{ id: 'A1', ...bonn }, { id: 'A2', ...cold }]).places.get('A2'), { bracket: true, level: 0 })
		assert.deepEqual(places([{ id: 'A2', ...bonn }, { id: 'A1', ...cold }]), { A1: 'line', A2: 'bracket' })
		// the order of the list does not matter
		assert.deepEqual(places([{ id: 'A2', ...cold }, { id: 'A1', ...bonn }]), { A1: 'line', A2: 'bracket' })
	})

	test('display line before the automatic ones, display bracket makes room, a shared end is no overlap', () => {
		assert.deepEqual(places([{ id: 'A1', from: '1950', to: '1960' }, { id: 'A2', from: '1955', to: '1965', display: 'line' }]), { A1: 'bracket', A2: 'line' })
		assert.deepEqual(places([{ id: 'A1', from: '1950', to: '1960', display: 'line' }, { id: 'A2', from: '1955', to: '1965', display: 'line' }]), { A1: 'line', A2: 'bracket' })
		assert.deepEqual(places([{ id: 'A1', from: '1950', to: '1960', display: 'bracket' }, { id: 'A2', from: '1955', to: '1965' }]), { A1: 'bracket', A2: 'line' })
		assert.deepEqual(places([{ id: 'A2', from: '1945', to: '1949' }, { id: 'A1', from: '1949', to: '1990' }]), { A1: 'line', A2: 'line' })
		// three overlapping: the first created on the line, the two others brackets on two levels
		const three = periodPlaces([{ id: 'c', from: '1950', to: '1960' }, { id: 'b', from: '1951', to: '1961' }, { id: 'a', from: '1952', to: '1962' }])
		assert.deepEqual([...three.places].sort(), [['a', { bracket: false, level: 0 }], ['b', { bracket: true, level: 1 }], ['c', { bracket: true, level: 0 }]])
		assert.equal(three.levels, 2)
	})
})

/** A model of plain items (as tests/js/scene/chronoC1.test.mjs). */
function modelOf(items) {
	const map = new Map(items.map((i) => [i.id, i]))
	return {
		items,
		has: (id) => map.has(id),
		get: (id) => map.get(id),
		childrenOf: (id) => items.filter((i) => i.parent === id).map((i) => i.id),
		abs: (id) => ({ ...map.get(id), r: 0 }),
	}
}

test('job 567 AK3: a new period that starts earlier and overlaps becomes a bracket, the one there stays on the line', () => {
	const items = [
		{ id: 'f', t: 'frame', x: 0, y: 0, w: 96 + 60 * 80, h: 420, r: 0, z: 'a', parent: null, data: { title: 'T', ch: { start: '1940', unit: 'year', v: 2 } }, style: {} },
		{ id: 'p1', t: 'shape', x: 0, y: 0, w: 100, h: CH_LINE_BAND_H, r: 0, z: 'b', parent: 'f', data: { kind: 'chPeriod', from: '1949', to: '1990', text: 'Bonner Republik' }, style: {} },
	]
	const r = layoutOps(modelOf(items), 'f', { today: T, add: { kind: 'chPeriod', from: '1947', to: '1991', w: 160, h: CH_LINE_BAND_H } })
	assert.equal(r.added.h, BRACKET_H, 'the new one is a bracket')
	const p1 = r.ops.find((o) => o.id === 'p1').p
	assert.equal(p1.h ?? CH_LINE_BAND_H, CH_LINE_BAND_H, 'the one there keeps its band')
	assert.ok(p1.w > 40 * 80 - 1, 'its band spans 1949–1990')
})

test('job 567 round 1: a chronology laid out by the old rule keeps its look until its next layout, then the new rule', () => {
	// laid out before job 567: Kalter Krieg (starts earlier, created later) as the band on the line (y 166..194 around
	// the line at 180), Bonner Republik as a bracket below it
	const items = [
		{ id: 'f', t: 'frame', x: 0, y: 0, w: 96 + 60 * 80, h: 360, r: 0, z: 'a', parent: null, data: { title: 'T', ch: { start: '1940', unit: 'year', scale: 'even', v: 2, cats: [] } }, style: {} },
		{ id: 'A1', t: 'shape', x: 768, y: 230, w: 3280, h: BRACKET_H, r: 0, z: 'b', parent: 'f', data: { kind: 'chPeriod', from: '1949', to: '1990', text: 'Bonner Republik' }, style: {} },
		{ id: 'A2', t: 'shape', x: 608, y: 166, w: 3520, h: CH_LINE_BAND_H, r: 0, z: 'c', parent: 'f', data: { kind: 'chPeriod', from: '1947', to: '1991', text: 'Kalter Krieg' }, style: {} },
	]
	const shown = (list) => {
		const v = chronoViews(modelOf(list), 'f', { today: T })
		return { A1: v.items.get('A1').bracket ? 'bracket' : 'line', A2: v.items.get('A2').bracket ? 'bracket' : 'line' }
	}
	assert.deepEqual(shown(items), { A1: 'bracket', A2: 'line' }, 'drawn as its boxes lie')
	const read = chronoRead(modelOf(items), 'f', { today: T })
	assert.ok(read, 'the vertical view reads it')
	assert.ok(chronoCsv(modelOf(items), 'f').includes('Kalter Krieg'))
	// its next layout takes the new rule and moves the boxes
	const r = layoutOps(modelOf(items), 'f', { today: T })
	const after = structuredClone(items)
	for (const op of r.ops) Object.assign(after.find((i) => i.id === op.id), op.p)
	assert.deepEqual(shown(after), { A1: 'line', A2: 'bracket' })
	const a1 = after.find((i) => i.id === 'A1')
	assert.ok(a1.y < 180 && a1.y + a1.h > 180, 'the band of Bonner Republik lies around the line')
})

test('job 567 AK4: a duplicated chronology shows the same period on the line, the new ids in any order', () => {
	const F = '01JA0000000000000000000010'
	const P1 = '01JA0000000000000000000011'
	const P2 = '01JA0000000000000000000012'
	const m = new SceneModel()
	m.load([
		{ id: F, t: 'frame', x: 0, y: 0, w: 2000, h: 420, r: 0, z: 'a0', parent: null, data: { title: 'T', ch: { start: '1940', unit: 'year', v: 2 } }, style: { fill: '#ffffff' } },
		{ id: P1, t: 'shape', x: 100, y: 196, w: 400, h: CH_LINE_BAND_H, r: 0, z: 'a1', parent: F, data: { kind: 'chPeriod', from: '1949', to: '1990', text: 'Bonner Republik' }, style: {} },
		{ id: P2, t: 'shape', x: 80, y: 260, w: 420, h: 20, r: 0, z: 'a2', parent: F, data: { kind: 'chPeriod', from: '1947', to: '1991', text: 'Kalter Krieg' }, style: {} },
	])
	// ids handed out from the largest to the smallest (as ids made in one millisecond may sort)
	let n = 99
	const r = duplicateItems(m, [F], { board: 1 }, () => '01JB00000000000000000000' + String(n--))
	const puts = r.ops.filter((o) => o.o === 'put' && o.p.data?.kind === 'chPeriod')
	assert.equal(puts.length, 2)
	const line = places(puts.map((o) => ({ id: o.id, from: o.p.data.from, to: o.p.data.to })))
	const byText = Object.fromEntries(puts.map((o) => [o.p.data.text, line[o.id]]))
	assert.deepEqual(byText, { 'Bonner Republik': 'line', 'Kalter Krieg': 'bracket' })
	assert.deepEqual(places([{ id: P1, from: '1949', to: '1990' }, { id: P2, from: '1947', to: '1991' }]), { [P1]: 'line', [P2]: 'bracket' })
})

describe('job 567 AK5: the name stays at the left edge of the visible part of its band', () => {
	const w = 3000
	const nw = 120
	test('nameX: start in view → pad; start left of the view → its edge + pad; near the end → w − pad − nameW; no view → pad', () => {
		assert.equal(nameX(-200, w, nw, BAND_PAD), BAND_PAD)
		assert.equal(nameX(null, w, nw, BAND_PAD), BAND_PAD)
		assert.equal(nameX(500 + 60, w, nw, BAND_PAD), 560 + BAND_PAD)
		assert.equal(nameX(2950, w, nw, BAND_PAD), w - BAND_PAD - nw)
		// a band hardly wider than its name: the name stays at its start
		assert.equal(nameX(50, nw + 2 * BAND_PAD, nw, BAND_PAD), BAND_PAD)
	})

	test('paintPeriod below CARD_STEP: the name inside the band follows the view, a bracket does not', () => {
		const texts = []
		const c = new Proxy({}, {
			get: (t, k) => (k === 'fillText' ? (s, x) => texts.push({ s, x }) : () => {}),
		})
		const view = { bracket: false, name: 'Bonner Republik', strong: '#4c55b0', ly: 14, range: '1949–1990', frame: { H: 400, lineY: 200 } }
		const s = 0.5
		const k = 1 / s
		paintPeriod(c, view, { w, h: 28 }, { step: 'label', s }, 800)
		assert.equal(texts.length, 1)
		assert.equal(texts[0].x, 800 + BAND_PAD * k)
		texts.length = 0
		paintPeriod(c, view, { w, h: 28 }, { step: 'label', s })
		assert.equal(texts[0].x, BAND_PAD * k, 'no view: at the start')
		texts.length = 0
		paintPeriod(c, view, { w, h: 28 }, { step: 'label', s }, w)
		assert.ok(Math.abs(texts[0].x - (w - BAND_PAD * k - boldLineWidth(view.name, ZOOM_NAME_SIZE) * k)) < 1e-9, 'never beyond the band')
	})
})

/** @return {object} a 2D context that draws nothing and measures 5 px per character */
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

describe('job 567 AK6: the real renderer keeps the name in view', () => {
	let dom = null
	let scene = null
	const browser = Konva.isBrowser
	afterEach(() => {
		scene?.destroy()
		scene = null
		dom?.restore()
		dom = null
		Konva.isBrowser = browser
	})

	function mount(items, insets) {
		dom = installDom()
		Konva.isBrowser = true
		globalThis.window.document = dom.doc
		dom.doc.addEventListener = () => {}
		dom.doc.removeEventListener = () => {}
		const create = dom.doc.createElement.bind(dom.doc)
		dom.doc.createElement = (tag) => {
			const el = create(tag)
			el.removeChild = (ch) => {
				ch.remove()
				return ch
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
		const model = new SceneModel()
		model.load(items)
		scene = new SceneManager(container, model, { callbacks: { viewInsets: () => insets } })
		scene.mount()
		return model
	}
	const frames = (n = 3) => {
		for (let i = 0; i < n; i++) dom.frame()
	}

	/** The x the name's text node is drawn at, world units (its sceneFunc with a context that records the shift). */
	function drawnX(node) {
		let dx = 0
		const own = node._sceneFunc
		node._sceneFunc = () => {}
		node.getSceneFunc().call(node, { translate: (x) => { dx += x } }, node)
		node._sceneFunc = own
		return node.getAbsolutePosition().x + dx * node.getAbsoluteScale().x
	}

	test('panned so that the band of "Bonner Republik" starts left of the view: its name right of the bar, inside its band', () => {
		const { items } = germanHistory()
		const model = mount(items, { top: 50, right: 0, bottom: 0, left: 60 })
		const bonn = items.find((i) => i.data?.text === 'Bonner Republik')
		const a = model.abs(bonn.id)
		const scale = 1
		// the band's start 500 world units left of the view
		scene.setCamera({ x: a.x + 500, y: a.y - 300, scale })
		frames()
		const node = scene.renderer.stage.find((n) => n.getClassName() === 'Text' && n.text() === 'Bonner Republik')[0]
		assert.ok(node, 'the name is a text node')
		const nw = boldLineWidth('Bonner Republik', BAND_NAME_SIZE)
		const sx = drawnX(node)
		// stage px → world: the stage lies at −cam.x · scale + the overscan; the bar covers 60 px of the view
		const world = (sx - scene.renderer.stage.x()) / scale
		assert.ok(Math.abs(world - (a.x + 500 + 60 / scale + BAND_PAD)) < 1e-6, `name at the bar's edge + pad: ${world}`)
		assert.ok(world + nw <= a.x + a.w - BAND_PAD + 1e-6, 'inside its band')
		// panned back so that the band's start is in view: the name at its start
		scene.setCamera({ x: a.x - 200, y: a.y - 300, scale })
		frames()
		assert.ok(Math.abs((drawnX(node) - scene.renderer.stage.x()) / scale - (a.x + BAND_PAD)) < 1e-6, 'at the start of its band')
		// an export builds with viewLeft null: no view, the name at the band's start (nameX)
		assert.equal(viewLeftIn({ viewLeft: null }, node), null)
		assert.equal(viewLeftIn(null, node), null)
	})
})

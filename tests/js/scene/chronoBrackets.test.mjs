/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 626: every period of a chronology is a bracket below the line (job 567 had the first one as a band on it).
 * - AK1: the levels (model/chronoFrame.js periodPlaces), display means nothing any more
 * - AK4: the label (model/chronoView.js periodLabel, labelRoom; scene/nodes/chronoParts.js paintPeriod), in the middle
 *   of the visible part of its bracket; the real renderer between the bars, an export without a view
 * - AK5: a chronology stored with bands shows brackets (SceneModel load and apply), the same in any order of loading
 * - AK7: what a tap takes at every zoom step (the hit test of SceneModel)
 */
import { afterEach, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import Konva from 'konva/lib/Core'
import { BOTTOM_PAD, BRACKET_H, BRACKET_STEP, BRACKET_Y, EV_BELOW, EV_BELOW_ROWS, layoutOps, lineYOf, periodPlaces } from '../../../src/model/chronoFrame.js'
import { chronoViews, labelRoom, periodLabel } from '../../../src/model/chronoView.js'
import { bracketRow, labelLayout } from '../../../src/model/chronoZoom.js'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { boldLineWidth } from '../../../src/model/text.js'
import { duplicateItems } from '../../../src/board/actions.js'
import { SceneManager } from '../../../src/scene/SceneManager.js'
import { paintPeriod, viewSpanIn } from '../../../src/scene/nodes/chronoParts.js'
import { germanHistory } from '../../../dev/e2e/fixtures/boards6b.mjs'
import { installDom } from './fakeDom.mjs'

const T = '2026-12-13'
const levels = (list) => Object.fromEntries(periodPlaces(list).places)

describe('job 626 AK1: the levels', () => {
	test('a single period and periods side by side at level 0, a shared end is no overlap, overlapping ones stack; display does not matter', () => {
		assert.deepEqual([levels([{ id: 'a', from: '1949', to: '1990' }]), periodPlaces([{ id: 'a', from: '1949', to: '1990' }]).levels], [{ a: 0 }, 1])
		assert.deepEqual([levels([]), periodPlaces([]).levels], [{}, 0])
		assert.deepEqual(levels([{ id: 'b', from: '1945', to: '1949' }, { id: 'a', from: '1949', to: '1990' }]), { b: 0, a: 0 })
		const three = [{ id: 'c', from: '1950', to: '1960' }, { id: 'b', from: '1951', to: '1961', display: 'line' }, { id: 'a', from: '1952', to: '1962', display: 'bracket' }]
		assert.deepEqual([levels(three), periodPlaces(three).levels], [{ c: 0, b: 1, a: 2 }, 3])
		// without a duration: it holds its date, none lies on another
		assert.deepEqual(levels([{ id: 'a', from: '1990', to: '1990' }, { id: 'b', from: '1990', to: '1990' }, { id: 'c', from: '1990', to: '2000' }]), { a: 0, b: 1, c: 2 })
		assert.deepEqual(levels([{ id: 'a', from: '1980', to: '1990' }, { id: 'b', from: '1990', to: '1990' }]), { a: 0, b: 0 })
		assert.deepEqual(levels(three), levels(three.map(({ id, from, to }) => ({ id, from, to })).reverse()))
	})
})

/** What paintPeriod draws: its texts (bold, their left edge and width) and the rectangles of the bracket. */
function painted(view, w, st, span) {
	const out = { texts: [], rects: [], ground: [], order: [] }
	const a = {}
	const c = {
		setAttr(k, v) { a[k] = v }, beginPath() {}, fill() { out.order.push('bracket') }, rect(x, y, rw, h) { out.rects.push({ x, y, w: rw, h }) },
		fillRect(x, y, rw, h) { out.order.push('ground'); out.ground.push({ x, y, w: rw, h, fill: a.fillStyle }) },
		fillText(s, x, y) { const size = Number(/([\d.]+)px/.exec(a.font)[1]); const tw = boldLineWidth(s, Math.round(size * st.s)) / st.s; out.texts.push({ s, x: a.textAlign === 'center' ? x - tw / 2 : x, y, size, w: tw }) },
	}
	paintPeriod(c, view, { w, h: BRACKET_H }, st, span)
	return out
}
const viewOf = (o = {}) => ({ level: 0, name: 'Bonner Republik', range: '1949 – 1990', strong: '#4c55b0', room: 3000, ly: -BRACKET_Y + BRACKET_H / 2, frame: { H: 500, lineY: 200 }, ...o })
const CARD = { step: 'card', s: 1 }

describe('job 626 AK4: the label of a bracket', () => {
	test('wide: "name · years" on the line of the bracket, in its middle, on a white ground', () => {
		const p = painted(viewOf(), 1000, CARD)
		assert.equal(p.texts.length, 1)
		const tx = p.texts[0]
		assert.equal(tx.s, 'Bonner Republik · 1949 – 1990')
		assert.ok(Math.abs(tx.x + tx.w / 2 - 500) < 1e-6, 'in the middle')
		assert.ok(Math.abs(tx.y - BRACKET_H / 2) < 1e-6, 'on the line')
		assert.ok(p.ground[0].fill === '#ffffff' && p.ground[0].x < tx.x && p.ground[0].x + p.ground[0].w > tx.x + tx.w)
		assert.deepEqual([p.rects[0].x, p.rects[0].w], [0, 1000])
		assert.deepEqual(p.order, ['bracket', 'ground'], 'the line does not run through the label')
	})

	test('wider than the bracket: under it, as far as the room goes; then the name alone, then cut with "…", at last none', () => {
		const full = boldLineWidth('Bonner Republik · 1949 – 1990', 13)
		const name = boldLineWidth('Bonner Republik', 13)
		const at = (w, room) => periodLabel(viewOf({ room }), w, 13, 1)
		assert.deepEqual(at(full + 28, full + 28), { text: 'Bonner Republik · 1949 – 1990', w: full, under: false })
		assert.deepEqual(at(60, full + 6), { text: 'Bonner Republik · 1949 – 1990', w: full, under: true })
		assert.deepEqual(at(60, name + 6), { text: 'Bonner Republik', w: name, under: true })
		const cut = at(60, name - 10)
		assert.ok(cut.text.endsWith('…') && cut.w <= name - 16 && cut.under)
		assert.equal(at(12, 12), null)
		assert.equal(periodLabel(viewOf({ name: '' }), 400, 13, 1).text, '1949 – 1990')
		const p = painted(viewOf({ room: full + 6 }), 60, CARD)
		assert.ok(p.rects[0].y + p.rects[0].h < p.texts[0].y - 13 * 0.5, 'the line of the bracket over its label')
	})

	test('while the name is edited the line stands over the text, as with a narrow bracket', () => {
		const p = painted(viewOf(), 1000, { ...CARD, text: false })
		assert.deepEqual([p.texts.length, p.rects[0].y + p.rects[0].h], [0, BRACKET_H / 2 - 6])
	})

	test('panning: the label keeps to the middle of the visible part, inside its bracket', () => {
		const w = 3000
		const mid = (span, st = CARD) => {
			const { x, w: tw } = painted(viewOf(), w, st, span).texts[0]
			return x + tw / 2
		}
		const half = boldLineWidth('Bonner Republik · 1949 – 1990', 13) / 2 + 12
		assert.ok(Math.abs(mid(null) - 1500) < 1e-6, 'without a view (an export) in the middle of the bracket')
		assert.ok(Math.abs(mid([-100, 900]) - 450) < 1e-6)
		assert.ok(Math.abs(mid([2000, 4000]) - 2500) < 1e-6)
		assert.ok(Math.abs(mid([2990, 4000]) - (w - half)) < 1e-6, 'never beyond its end')
		assert.ok(Math.abs(mid([-900, 5]) - half) < 1e-6, 'nor before its start')
		assert.ok(Math.abs(mid([1000, 2000], { step: 'label', s: 0.5 }) - 1500) < 1e-6)
	})

	test('many short periods side by side: no label over another, at every zoom step', () => {
		const items = [{ id: 'F', t: 'frame', x: 0, y: 0, w: 1600, h: 500, r: 0, z: 'a', parent: null, data: { title: 'T', ch: { start: '1940', unit: 'year', scale: 'even', v: 2 } }, style: {} }]
		for (let n = 0; n < 12; n++) items.push({ id: 'P' + String(n).padStart(2, '0'), t: 'shape', x: n * 80 + (n % 3) * 4, y: 250, w: 60 + (n % 2) * 10, h: 20, r: 0, z: 'b' + n, parent: 'F', data: { kind: 'chPeriod', from: String(1940 + n), to: String(1941 + n), text: 'Legislatur ' + n }, style: {} })
		const m = new SceneModel()
		m.load(items)
		const v = chronoViews(m, 'F', { today: T })
		for (const st of [CARD, { step: 'label', s: 0.45 }, { step: 'over', s: 0.3 }]) {
			const boxes = items.slice(1).flatMap((it) => painted(v.items.get(it.id), it.w, st, null).texts.map((t) => ({ a: it.x + t.x, b: it.x + t.x + t.w }))).sort((p, q) => p.a - q.a)
			if (st === CARD) assert.ok(boxes.length > 0)
			for (let k = 1; k < boxes.length; k++) assert.ok(boxes[k].a >= boxes[k - 1].b - 1e-6, st.step + ' ' + k)
		}
		// the labels of the events below (from 35 %) start under the last bracket
		const evs = [{ id: 'a', x: 100, title: 'Abc', date: '1949' }, { id: 'b', x: 110, title: 'Abc', date: '1949' }]
		for (const rows of [1, 2, 3, 4]) {
			for (const H of [300, 360, 420, 900]) {
				for (const s of [0.35, 0.4, 0.45, 0.55]) {
					for (const lab of labelLayout({ W: 2000, H, lineY: 200, rows }, evs, s).values()) {
						assert.ok(lab.up || (lab.y - 200 >= bracketRow(rows - 1, s, 700).y + 7 / s && lab.y + lab.h <= H), [rows, H, s].join())
					}
				}
			}
			assert.equal(labelLayout({ W: 2000, H: 900, lineY: 200, rows }, evs, 0.45).get('b').up, false, 'with room it lies below')
		}
		assert.equal(labelRoom({ x: 100, w: 50 }, [{ x: 190, w: 10 }, { x: 0, w: 80 }], 1000), 70, 'half the gap to the nearer one on both sides')
		assert.equal(labelRoom({ x: 5, w: 50 }, [], 1000), 60, 'all of it to the edge')
	})
})

const F = '01JA0000000000000000000010'
const P1 = '01JA0000000000000000000011'
const P2 = '01JA0000000000000000000012'
const E1 = '01JA0000000000000000000021'
const E2 = '01JA0000000000000000000022'
const N1 = '01JA0000000000000000000031'
const LY = 210
/** As a chronology was laid out before job 626: the first period a band on the line, the card below 60 under it. */
const before = () => [
	{ id: F, t: 'frame', x: 1000, y: 500, w: 2000, h: LY + EV_BELOW + 78 + BOTTOM_PAD, r: 0, z: 'a0', parent: null, data: { title: 'T', ch: { start: '1940', unit: 'year', scale: 'even', v: 2 }, chLine: { y: LY, h: LY + EV_BELOW + 78 + BOTTOM_PAD } }, style: { fill: '#ffffff' } },
	{ id: P1, t: 'shape', x: 208, y: LY - 14, w: 800, h: 28, r: 0, z: 'a1', parent: F, data: { kind: 'chPeriod', from: '1942', to: '1952', text: 'Bonner Republik', display: 'line' }, style: {} },
	{ id: E1, t: 'shape', x: 608 - 92, y: LY, w: 184, h: EV_BELOW + 78, r: 0, z: 'a2', parent: F, data: { kind: 'chEvent', at: '1947', side: 'below', text: 'E' }, style: {} },
	{ id: E2, t: 'shape', x: 768 - 92, y: LY - 64 - 78, w: 184, h: 64 + 78, r: 0, z: 'a3', parent: F, data: { kind: 'chEvent', at: '1949', side: 'above', text: 'E' }, style: {} },
	{ id: N1, t: 'sticky', x: 1500, y: 20, w: 60, h: 60, r: 0, z: 'a4', parent: F, data: { text: 'n' }, style: {} },
]
const modelWith = (items) => {
	const m = new SceneModel()
	m.load(structuredClone(items))
	return m
}
const yh = (m, id) => [m.get(id).y, m.get(id).h]
const shown = (m) => Object.fromEntries([F, P1, E1, E2, N1].filter((id) => m.has(id)).map((id) => [id, yh(m, id)]))

describe('job 626 AK5: a chronology stored with a band shows a bracket', () => {
	const H = LY + EV_BELOW_ROWS + 78 + BOTTOM_PAD
	const want = { [F]: [500, H], [P1]: [LY + BRACKET_Y - 10, BRACKET_H], [E1]: [LY, EV_BELOW_ROWS + 78], [E2]: [LY - 142, 142], [N1]: [20, 60] }

	test('load: the bracket in its row, the card under it, the frame high enough; line, corner, card above and note stay; stored() keeps what is stored', () => {
		const items = before()
		const m = modelWith(items)
		assert.deepEqual(shown(m), want)
		assert.equal(lineYOf(m.get(F).data, m.get(F).h), LY, 'the line does not move')
		for (const it of items) assert.deepEqual([m.stored(it.id).y, m.stored(it.id).h], [it.y, it.h])
		assert.deepEqual(m.stored(F).data, items[0].data)
		assert.equal(m.get(F).data.chLine.y, LY)
	})

	test('apply: in any order, one by one, the same as loaded', () => {
		const items = before()
		for (const order of [[0, 1, 2, 3, 4], [4, 3, 2, 1, 0], [2, 0, 4, 1, 3], [1, 2, 0, 3, 4]]) {
			const m = new SceneModel()
			m.load([])
			for (const i of order) m.apply({ upserts: structuredClone([items[i]]), removes: [] })
			assert.deepEqual(shown(m), want, order.join())
		}
	})

	test('the band deleted: as stored again; a new one over the wire is settled; a chronology laid out new is left alone', () => {
		const items = before()
		const m = modelWith(items)
		m.apply({ upserts: [], removes: [P1] })
		const raw = Object.fromEntries(items.filter((i) => i.id !== P1).map((i) => [i.id, [i.y, i.h]]))
		assert.deepEqual(shown(m), raw)
		assert.equal(m.stored(F), m.get(F))
		m.apply({ upserts: structuredClone([items[1]]), removes: [] })
		assert.deepEqual(shown(m), want)
		// saved as shown: the same, nothing kept aside
		m.apply({ upserts: [F, P1, E1].map((id) => structuredClone(m.get(id))), removes: [] })
		assert.deepEqual(shown(m), want)
		assert.equal(m.stored(P1), m.get(P1))
	})

	test('two floors of cards below stay apart', () => {
		const items = before()
		const E3 = '01JA0000000000000000000023'
		items.push({ ...structuredClone(items[2]), id: E3, h: EV_BELOW + 78 + 20 + 78, data: { kind: 'chEvent', at: '1947', side: 'below', text: 'F' } })
		const m = modelWith(items)
		const v = chronoViews(m, F, { today: T }).items
		const a = v.get(E1).card
		const b = v.get(E3).card
		assert.ok(a.y >= EV_BELOW_ROWS - 1e-6 && b.y >= a.y + a.h, [a.y, a.h, b.y].join())
		assert.ok(m.get(F).h >= LY + b.y + b.h, 'the frame holds both')
	})

	test('AK6: the next layout saves every child that shows elsewhere, then nothing is left to do', () => {
		const m = modelWith(before())
		const r = layoutOps(m, F, { today: T })
		const ids = r.ops.map((o) => o.id)
		for (const id of [F, P1, E1]) assert.ok(ids.includes(id), id)
		const p = r.ops.find((o) => o.id === P1).p
		assert.equal(p.h, BRACKET_H)
		const next = [F, P1, E1, E2, N1].map((id) => structuredClone(m.stored(id)))
		for (const op of r.ops) {
			const it = next.find((i) => i.id === op.id)
			for (const [k, v] of Object.entries(op.p)) {
				if (k.startsWith('data.')) it.data[k.slice(5)] = v
				else it[k] = v
			}
		}
		const n = modelWith(next)
		for (const it of next) assert.equal(n.stored(it.id), n.get(it.id), 'nothing shows elsewhere')
		assert.deepEqual(layoutOps(n, F, { today: T }).ops, [])
	})

	test('a duplicated old chronology has its periods at the same places, whatever order the new ids come in', () => {
		const items = before()
		items.push({ ...structuredClone(items[1]), id: P2, y: LY + 50, h: 20, x: 80, data: { kind: 'chPeriod', from: '1941', to: '1953', text: 'Kalter Krieg' } })
		const m = modelWith(items)
		let n = 99
		const r = duplicateItems(m, [F], { board: 1 }, () => '01JB00000000000000000000' + String(n--))
		const puts = r.ops.filter((o) => o.o === 'put' && o.p.data?.kind === 'chPeriod')
		assert.deepEqual(Object.fromEntries(puts.map((o) => [o.p.data.text, o.p.y])), { 'Bonner Republik': m.get(P1).y, 'Kalter Krieg': m.get(P2).y })
		assert.equal(m.get(P1).y, LY + 50 + BRACKET_STEP)
	})
})

describe('job 626 AK7: what a tap takes', () => {
	test('three brackets one under the other: a mouse and a finger on the middle of each take it', () => {
		const items = before()
		for (const [n, from] of [[2, '1943'], [3, '1944']]) items.push({ ...structuredClone(items[1]), id: P1.slice(0, -1) + '9' + n, z: 'b' + n, data: { kind: 'chPeriod', from, to: '1952', text: 'P' } })
		const m = modelWith(items.map((i) => ({ ...i, id: i.id.slice(-26).padStart(26, '0') })))
		const v = chronoViews(m, F, { today: T }).items
		const pers = [...v.values()].filter((p) => p.kind === 'chPeriod')
		assert.deepEqual(pers.map((p) => p.level).sort(), [0, 1, 2])
		for (const s of [0.36, 0.4, 0.5, 0.6, 1, 2]) {
			for (const tol of [0, 4, 12]) {
				for (const p of pers) assert.equal(m.hitTest(1000 + 600 + 10, 500 + LY + bracketRow(p.level, s, 1e9).y, tol / s, { scale: s }), p.id, [s, tol, p.level].join())
			}
		}
	})

	for (const s of [0.4, 0.5, 1, 2]) {
		test(`at ${s * 100} %: the bracket where it is drawn, the point of an event above it and the card below keep theirs`, () => {
			const m = modelWith(before())
			const tol = 8 / s
			const line = 500 + LY
			const row = bracketRow(0, s, m.get(F).h - LY)
			const hit = (x, y, t = tol) => m.hitTest(1000 + x, y, t, { scale: s })
			assert.equal(hit(250, line + row.y), P1)
			assert.equal(hit(250, line + row.y + 5 / s), P1, 'a finger a little under it')
			assert.equal(hit(608, line), E1, 'the point of an event over the bracket')
			assert.equal(hit(768, line), E2)
			if (s >= 0.6) assert.equal(hit(608, line + EV_BELOW_ROWS + 30), E1, 'the card below')
			assert.notEqual(hit(250, line - 30 / s), P1, 'no band on the line')
			assert.notEqual(hit(250, line, 0), P1)
		})
	}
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

describe('job 626 AK4: the real renderer keeps the label in view', () => {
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

	/** What the node of a period paints as its label while the layer draws (its label group is attached only then): world x. */
	function labelAt(model, id) {
		const a = model.abs(id)
		const layer = scene.renderer.stage.getLayers()[0]
		const { draw } = layer
		let out = null
		layer.draw = function(...args) {
			for (const node of this.find('.knorke-ch-period-zoom')) {
				if (Math.abs(node.getAbsolutePosition().x - this.getStage().x() - a.x) > 1e-6 || Math.abs(node.getAbsolutePosition().y - this.getStage().y() - a.y) > 1e-6) continue
				const at = {}
				const c = new Proxy({ setAttr(k, v) { at[k] = v }, fillText(s, x) { out = { node, text: s, mid: a.x + x } } }, { get: (t, k) => t[k] ?? (() => {}) })
				node.getSceneFunc().call(node, c, node)
			}
			return draw.apply(this, args)
		}
		scene.setCamera({ x: a.x + 500, y: a.y - 300, scale: 1 })
		frames()
		delete layer.draw
		assert.ok(out, 'the node of the period')
		return out
	}

	test('the frame and the handles of a selected period lie around its bracket as drawn, at every zoom, and leave its neighbours their tap', () => {
		const items = before()
		const ids = [P1]
		for (const [n, from] of [[2, '1943'], [3, '1944']]) {
			ids.push(P1.slice(0, -1) + '9' + n)
			items.push({ ...structuredClone(items[1]), id: ids.at(-1).slice(-26).padStart(26, '0'), z: 'b' + n, data: { kind: 'chPeriod', from, to: '1952', text: 'P' } })
			ids[ids.length - 1] = items.at(-1).id
		}
		const model = mount(items, null)
		for (const s of [0.36, 0.4, 0.5, 1, 2]) {
			scene.setCamera({ x: 1608 - 500 / s, y: 500 + LY - 400 / s, scale: s })
			const rows = ids.map((id, n) => ({ id, y: bracketRow(n, s, 1e9).y * s }))
			for (const r of rows) {
				scene.setSelection([r.id])
				frames()
				const at = s + ' ' + r.id
				const node = scene.renderer.stage.find('Rect').find((q) => q.strokeWidth() > 0 && q.stroke() && Math.abs(q.width() - model.abs(r.id).w) < 20 / s)
				const top = (node.y() - node.offsetY() - 500 - LY) * s
				const bottom = top + node.height() * s
				const inside = rows.filter((q) => q.y > top && q.y < bottom).map((q) => q.id)
				assert.deepEqual(inside, [r.id], at)
				const hs = scene.handles()
				assert.deepEqual(hs.map((h) => h.name).sort(), ['bl', 'br', 'plus-l', 'plus-r', 'tl', 'tr'], at)
				for (const h of hs) {
					assert.ok(Math.abs(h.y - 400 - r.y) <= (s < 0.6 ? 10 : 10 * s + 4) + 1e-6, [at, h.name, h.y - 400 - r.y].join())
					for (const q of rows) assert.ok(Math.hypot(h.x - 500, h.y - 400 - q.y) > 22, 'a pen on the middle of a bracket')
				}
			}
		}
	})

	test('the name of a long period is edited in the middle of its visible part, in its row, at a readable size', () => {
		mount(before(), { top: 50, right: 100, bottom: 0, left: 60 })
		const find = (n) => (String(n.className).includes('knorke-editor') && String(n.tagName).toLowerCase() === 'textarea' ? n : [...(n.children ?? [])].map(find).find(Boolean))
		for (const s of [0.4, 1, 3]) {
			// its start 100 world units left of the view
			scene.setCamera({ x: 1308, y: 500 + LY - 400 / s, scale: s })
			frames()
			assert.equal(scene.openTextEditor(P1), true)
			frames()
			const el = find(dom.doc.body)
			const [, x, y] = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(el.style.getPropertyValue('transform')).map(Number)
			const [w, h] = ['width', 'height'].map((p) => parseFloat(el.style.getPropertyValue(p)))
			assert.ok(Math.abs(x + w / 2 - (60 + Math.min(900, (2008 - 1308) * s)) / 2) < 1, s + ': ' + (x + w / 2))
			assert.ok(Math.abs(y + h / 2 - 400 - bracketRow(0, s, 1e9).y * s) < 5 * Math.max(1, s), s + ': its row')
			assert.ok(parseFloat(el.style.getPropertyValue('font-size')) >= 12)
		}
	})

	test('a long period whose start is 500 left of the view: its label in the middle of its part between the bars; an export has no view', () => {
		const { items } = germanHistory()
		const model = mount(items, { top: 50, right: 100, bottom: 0, left: 60 })
		const bonn = items.find((i) => i.data?.text === 'Bonner Republik')
		const a = model.abs(bonn.id)
		const r = labelAt(model, bonn.id)
		assert.ok(r.text.startsWith('Bonner Republik'))
		const right = Math.min(a.x + a.w, a.x + 500 + 1000 - 100)
		assert.ok(Math.abs(r.mid - (a.x + 560 + right) / 2) < 1, `${r.mid} in the visible part ${a.x + 560}..${right}`)
		assert.equal(viewSpanIn({ viewSpan: null }, r.node), null)
		assert.equal(viewSpanIn(null, r.node), null)
	})
})

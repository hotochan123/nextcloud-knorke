/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Job 782: a dependency's line leaves out the texts of its project plan it runs through (it lies above the plan's
 * labels): the gaps of its view (model/planView.js), the drawing (nodes/connector.js) on the canvas and in every
 * export, the zoom rule, and what follows a change.
 */
import { test, describe, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import Konva from 'konva/lib/Core'
import 'konva/lib/shapes/Rect'
import 'konva/lib/shapes/Text'
import 'konva/lib/shapes/Line'
import { SceneManager } from '../../../src/scene/SceneManager.js'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { VectorContext } from '../../../src/scene/vectorContext.js'
import { layoutRects } from '../../../src/scene/layoutCheck.js'
import { CONFLICT_COLOR, drawConnector, lineAttrs } from '../../../src/scene/nodes/connector.js'
import { planViews } from '../../../src/model/planView.js'
import { TL_UNIT_W } from '../../../src/model/timeline.js'
import { projectPlan } from '../../../dev/e2e/fixtures/refboards.mjs'
import { linesOverTexts } from '../../../dev/e2e/lib/layout.mjs'
import { installDom } from './fakeDom.mjs'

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
}

const F = '01JQ782000000000000000000F'
let n = 0
const id = () => '01JQ7820000000000000000' + String(++n).padStart(3, '0')
const plan = (o = {}) => ({
	id: F, t: 'frame', x: 1000, y: 500, w: 176 + 16 * TL_UNIT_W, h: 64 + 80 * 4, r: 0, z: 'a0', parent: null,
	data: { title: 'Plan', lanes: Object.fromEntries([0, 1, 2, 3].map((i) => ['l0000000' + (i + 1), { o: 'i' + i, h: 80, t: 'Row ' + i }])), tl: { start: '2027-01-04', unit: 'week', v: 2 } }, style: { fill: '#ffffff' }, ...o,
})
const bar = (text, u, w, row) => ({
	id: id(), t: 'shape', x: 176 + u * TL_UNIT_W, y: 64 + 80 * row + 16, w: w * TL_UNIT_W, h: 48, r: 0, z: 'i' + String(n).padStart(3, '0'), parent: F,
	data: { kind: 'tlBar', text }, style: { fill: '#a2d9fe', stroke: '#0275a9', strokeWidth: 1 },
})
const ms = (text, u, row, data = {}) => ({
	id: id(), t: 'shape', x: 176 + u * TL_UNIT_W - 11, y: 64 + 80 * row + 29, w: 22, h: 22, r: 0, z: 'm' + String(n).padStart(3, '0'), parent: F,
	data: { kind: 'tlMilestone', text, ...data }, style: {},
})
const conn = (a, b, route = 'straight') => ({
	id: id(), t: 'connector', x: 0, y: 0, w: 0, h: 0, r: 0, z: 'k' + String(n).padStart(3, '0'), parent: null,
	data: { start: { item: a.id, ax: 1, ay: 0.5 }, end: { item: b.id, ax: 0, ay: 0.5 }, route }, style: { strokeWidth: 2, endCap: 'arrow' },
})
const load = (items) => {
	const m = new SceneModel()
	m.load(items)
	return m
}
const viewOf = (m, c) => planViews(m, F).connectors.get(c.id)
/** Whether some gap of the view covers the middle of the box [x0, y0, x1, y1]. */
const covers = (v, r) => (v?.gaps ?? []).some((g) => g.x < (r[0] + r[2]) / 2 && g.x + g.w > (r[0] + r[2]) / 2 && g.y < (r[1] + r[3]) / 2 && g.y + g.h > (r[1] + r[3]) / 2)

describe('the tip of a dependency', () => {
	/** A bar with a long name, cut before the bar the dependency enters. */
	const items = (sw, route) => {
		n = 0
		const a = bar('Start', 1, 3, 0)
		const prev = bar('Vorgänger mit sehr langem Namen, der abgeschnitten wird', 4, 1, 1)
		const b = bar('Nachfolger', 7, 3, 1)
		const d = conn(a, b, route)
		d.style.strokeWidth = sw
		return { a, prev, b, d }
	}
	const free = async () => {
		const r = await scene.renderer.layoutBoxes(true)
		assert.ok(r.lines.length > 0)
		assert.deepEqual(linesOverTexts(r.lines, r.boxes), [])
	}

	test('the text before the bar it enters leaves it room, at every width and kind of line', async () => {
		for (const sw of [1, 2, 4, 8]) for (const route of ['elbow', 'straight', 'curved']) {
			const s = items(sw, route)
			mount([plan(), s.a, s.prev, s.b, s.d])
			await free()
			const end = planViews(model, F).items.get(s.prev.id).label[2]
			assert.ok(1000 + s.b.x - end >= 6 + 4 * Math.sqrt(sw) - 1e-9, sw + ' ' + route)
			if (route === 'elbow') assert.equal(viewOf(model, s.d)?.gaps, undefined, 'the whole tip is drawn')
			scene.destroy()
			scene = null
			dom.restore()
			dom = null
		}
	})

	test('without a dependency the text keeps its room; drawing and deleting one lays it anew', async () => {
		const s = items(2, 'elbow')
		mount([plan(), s.a, s.prev, s.b])
		// what the canvas really shows: the widths of the drawn texts of the bar before (its labels hang in the layer
		// only while it is drawn)
		let last = []
		for (const l of scene.renderer.stage.getLayers()) {
			l.on('draw', () => {
				const now = l.find('Text').filter((t) => t.isVisible() && /^Vorg/.test(t.text())).map((t) => t.width())
				if (now.length > 0) last = now
			})
		}
		const drawn = () => last
		scene.setCamera({ x: 900, y: 400, scale: 1 })
		frames()
		const before = drawn()
		assert.equal(before.length, 1)
		scene.update(model.apply({ upserts: [s.d] }))
		frames()
		const tight = drawn()
		assert.ok(Math.max(...tight) < Math.max(...before), String([before, tight]))
		await free()
		// another dependency routed past the same text: as in a model loaded fresh
		const c = bar('Unten', 8, 1, 2)
		const e = conn(s.a, c, 'elbow')
		const same = (what) => {
			const m = load([...model.ids()].map((i) => model.get(i)))
			assert.deepEqual(model.routeOf(e.id).geom.hitPts, m.routeOf(e.id).geom.hitPts, what)
		}
		scene.update(model.apply({ removes: [s.d.id] }))
		scene.update(model.apply({ upserts: [c, e] }))
		scene.update(model.apply({ upserts: [s.d] }))
		same('added')
		scene.update(model.apply({ upserts: [{ ...s.d, style: { ...s.d.style, strokeWidth: 8 } }] }))
		same('wider')
		scene.update(model.apply({ removes: [s.d.id] }))
		same('deleted')
		frames()
		assert.deepEqual(drawn(), before)
	})
})

describe('AK1: the texts a line runs through', () => {
	/** A (row 0) to B (row 2) straight down through the text beside C (row 1). */
	const scene1 = (route) => {
		n = 0
		const a = bar('Kurz', 1, 2, 0)
		const b = bar('Nutzertests', 9, 4, 2)
		const c = bar('Ein langer Name daneben', 5, 1, 1)
		const d = conn(a, b, route)
		return { a, b, c, d, items: [plan(), a, b, c, d] }
	}

	test('beside a bar, for a straight and a curved line; the elbow finds its way: no view at all', () => {
		for (const route of ['straight', 'curved']) {
			const s = scene1(route)
			const m = load(s.items)
			const v = viewOf(m, s.d)
			assert.ok(covers(v, planViews(m, F).items.get(s.c.id).label), route)
			assert.equal(v.conflict, undefined)
			const attrs = lineAttrs(s.d, { ...m.routeOf(s.d.id), plan: v })
			assert.notEqual(attrs.stroke, CONFLICT_COLOR, 'no colour of a conflict')
			assert.equal(attrs.dashEnabled, false)
		}
		const s = scene1('elbow')
		assert.equal(viewOf(load(s.items), s.d), undefined)
	})

	test('beside and under a milestone, in a bar, a flag; from a milestone too', () => {
		n = 0
		const a = bar('Kurz', 1, 2, 0)
		const b = bar('Ziel', 10, 3, 3)
		const free = ms('Abnahme des ganzen Entwurfs', 3.5, 1)
		const host = bar('Ein Balken mit einem Namen darin', 5, 6, 2)
		const under = ms('Zwischenstand', 6, 0)
		const under0 = bar('Lang genug für den Meilenstein', 4, 4, 0)
		const flag = ms('Go-live im ganzen Unternehmen', 7, 3, { allRows: 'on' })
		const up = bar('Oben', 9, 2, 0)
		const d1 = conn(a, b)
		const d2 = conn(under, b)
		const items = [plan(), a, b, free, host, under0, under, flag, up, d1, d2]
		const m = load(items)
		const v = planViews(m, F)
		const at = (it) => v.labels.find((l) => l.id === it.id).rect
		assert.ok(covers(viewOf(m, d1), at(free)), 'beside a milestone')
		assert.ok(v.items.get(under.id).under)
		assert.ok(covers(viewOf(m, d2), at(under)), 'under a bar, from the milestone itself')
		const inBar = [1000 + host.x + 12, 500 + host.y + 7, 1000 + host.x + 12 + 230, 500 + host.y + 41]
		assert.ok(viewOf(m, d1).gaps.concat(viewOf(m, d2).gaps).some((g) => g.x < inBar[2] && g.x + g.w > inBar[0] && g.y >= inBar[1] - 1 && g.y + g.h <= inBar[3] + 1), 'in a bar')
		// a flag: a line over it (its ends moved up, as a free bend could)
		const route = m.routeOf.bind(m)
		const f = at(flag)
		m.routeOf = (cid) => (cid === d1.id ? { geom: { hitPts: [f[0] - 20, f[1] + 8, f[2] + 20, f[1] + 8], bbox: [f[0] - 20, f[1] + 8, f[2] + 20, f[1] + 8.01] } } : route(cid))
		assert.ok(covers(viewOf(m, d1), f), 'the flag')
		assert.equal(planViews(m, F).items.get(flag.id).ground, undefined, 'it has a ground of its own')
	})

	test('a line out of the plan or into another one has no view', () => {
		const s = scene1('straight')
		const note = { id: id(), t: 'sticky', x: 3000, y: 500, w: 200, h: 200, r: 0, z: 'n1', parent: null, data: { text: 'x' }, style: {} }
		const out = conn(s.a, note)
		const other = plan({ id: id(), x: 1000, y: 1200 })
		const o1 = { ...bar('Dort', 9, 2, 2), parent: other.id }
		const cross = conn(s.a, o1)
		const m = load([...s.items, note, out, other, o1, cross])
		assert.equal(viewOf(m, out), undefined)
		assert.equal(viewOf(m, cross), undefined)
	})

	test('AK6: renamed, moved and back: as in a model loaded fresh', () => {
		const s = scene1('straight')
		const m = load(s.items)
		const first = viewOf(m, s.d)
		const same = (what) => assert.deepEqual(viewOf(m, s.d), viewOf(load([...m.ids()].map((i) => m.get(i))), s.d), what)
		for (const c of [{ ...s.c, data: { ...s.c.data, text: 'Ein noch viel längerer Name' } }, { ...s.c, x: s.c.x - TL_UNIT_W }, { ...s.c, x: s.c.x + 6 * TL_UNIT_W }]) {
			m.apply({ upserts: [c] })
			same(c.data.text + ' ' + c.x)
		}
		assert.equal(viewOf(m, s.d), undefined, 'moved out of the way')
		m.apply({ upserts: [s.c] })
		assert.deepEqual(viewOf(m, s.d), first)
	})
})

describe('AK2: the drawing', () => {
	const gaps = [{ x: 40, y: -10, w: 60, h: 20, size: 14 }, { x: 90, y: -8, w: 40, h: 16, size: 12 }]
	/** What drawConnector draws of a line from 0 to 200 with an arrow, at a camera scale (null: an export). */
	const draw = (scale, g = gaps) => {
		const ctx = new VectorContext({ measure: () => ({ width: 0 }), resolveColor: (c) => c })
		const attrs = { pts: [0, 0, 200, 0], startCap: 'none', endCap: 'arrow', startAngle: Math.PI, endAngle: 0, gaps: g }
		const shape = {
			getAttr: (k) => attrs[k], strokeWidth: () => 2, stroke: () => '#1a1a1a',
			getLayer: () => (scale === null ? null : {}), getAbsoluteScale: () => ({ x: scale, y: scale }),
		}
		ctx.setAttr = (k, v) => { ctx[k] = v }
		ctx.strokeShape = () => { ctx.strokeStyle = '#1a1a1a'; ctx.lineWidth = 2; ctx.stroke() }
		drawConnector(ctx, shape)
		return ctx.ops.filter((o) => o.op === 'path').map((o) => ({ owner: 'D', d: o.d, clip: o.clip }))
	}
	const box = (x, w) => ({ owner: 'T', kind: 'text', x, y: -8, w, h: 16, text: 'T' })

	test('nothing of the line in the boxes, also where two lie over each other; the rest and the arrow stay', () => {
		const ops = draw(null)
		assert.deepEqual(linesOverTexts(ops, [box(42, 56), box(92, 36)]), [])
		assert.equal(linesOverTexts(ops, [box(5, 30)]).length, 1, 'before')
		assert.equal(linesOverTexts(ops, [box(135, 30)]).length, 1, 'behind')
		assert.equal(linesOverTexts(ops.slice(-1), [box(185, 20)]).length, 1, 'the arrow')
		assert.equal(draw(null, null).every((o) => o.clip.length === 0), true, 'without gaps no clip')
	})

	test('a text too small at the camera\'s scale leaves no gap; an export draws them all', () => {
		const n = (s) => draw(s)[0].clip.length
		assert.equal(n(null), 2)
		assert.equal(n(1), 2)
		assert.equal(n(0.55), 1, '12 px are gone, 14 px are not')
		assert.equal(n(0.45), 0)
		assert.equal(n(0.1), 0)
	})
})

describe('AK3: on the canvas and in the exports', () => {
	const BOARD = projectPlan()
	const inPlan = (o) => o === BOARD.id || model.get(o)?.parent === BOARD.id
	const lines = (ops) => {
		const out = []
		let owner = null
		for (const op of ops) {
			if (op.op === 'group') owner = op.id
			else if (op.op === 'path' && model.get(owner)?.t === 'connector') out.push({ owner, d: op.d, clip: op.clip })
		}
		return out
	}

	test('"Referenz Projektplan": no line over a text, and one line that would be', async () => {
		mount(BOARD.items)
		for (const live of [true, false]) {
			const r = await scene.renderer.layoutBoxes(live)
			assert.deepEqual(r.failed, [])
			assert.ok(r.lines.length >= 2)
			const texts = r.boxes.filter((b) => inPlan(b.owner))
			assert.deepEqual(linesOverTexts(r.lines, texts), [])
			const bare = linesOverTexts(r.lines.map((l) => ({ ...l, clip: [] })), texts)
			assert.ok(bare.some((h) => /Freigabe durch die/.test(h.text)), 'without the gaps it runs through the milestone\'s name')
		}
	})

	test('SVG and PDF, "As seen" and "Uncut"', async () => {
		mount(BOARD.items)
		const ids = model.sortByOrder(BOARD.items.map((i) => i.id))
		const own = (await scene.renderer.exportUncut(ids)).model
		assert.ok(own && own !== model, 'an export with uncut texts has a model of its own')
		const end = VectorContext.prototype.endGroup
		for (const format of ['svg', 'pdf']) {
			for (const uncut of [false, true]) {
				let ops = null
				VectorContext.prototype.endGroup = function () {
					ops = this.ops
					return end.call(this)
				}
				let out
				try {
					out = await scene.renderer.renderVector({ ids, frame: { x: 0, y: 0, w: 1400, h: 900 }, plan: null, format, ...(uncut ? { uncut, model: own } : {}) })
				} finally {
					VectorContext.prototype.endGroup = end
				}
				const what = format + (uncut ? ' uncut' : '')
				assert.ok(out, what)
				const ls = lines(ops)
				assert.ok(ls.length >= 2, what)
				assert.deepEqual(linesOverTexts(ls, layoutRects(ops).filter((b) => inPlan(b.owner))), [], what)
				if (format === 'svg') assert.equal((await out.blob.text()).includes('clip-rule="evenodd"'), ls.some((l) => l.clip.length > 0), what)
			}
		}
	})
})

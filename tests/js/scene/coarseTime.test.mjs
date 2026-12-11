/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 568: a chronology and a project plan at LOD 2 (below LOD2_ENTER), pure in Node with the real
 * SceneModel, planViews and a recording 2D context, and once through the real renderer:
 * - AK1 a chronology paints its overview after its frame: the line in CH_LINE, the periods on the line as bands in
 *   their light tone, the density strip of overviewLayout; its events and periods no box, outline or border, and no
 *   text but the frame's title
 * - AK2 the line at least LINE_MIN screen px thick at 5 %
 * - AK3 a project plan paints its rows as strips in their palette tone and its bars and milestones as boxes in their
 *   strong tone, no outline, no stroke
 * - AK4 without views nothing changes (the children as shapes, as before job 568)
 * - AK5 the real renderer at 5 %: the chronology's children are not painted, the line is
 * - AK6 skipped ids (activeGroup) stay out: a dragged chronology paints no overview
 */
import { afterEach, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import Konva from 'konva/lib/Core'
import { TODAY, autumn1989, germanHistory, websiteRelaunch } from '../../../dev/e2e/fixtures/boards6b.mjs'
import { isChShape } from '../../../src/model/chrono.js'
import { LINE_MIN, halfBand } from '../../../src/model/chronoZoom.js'
import { planViews, rowColor } from '../../../src/model/planView.js'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { isTlShape } from '../../../src/model/timeline.js'
import { CH_LINE } from '../../../src/model/tokens.js'
import { coarseOrder, paintCoarse, planCoarse } from '../../../src/scene/nodes/coarse.js'
import { SceneManager } from '../../../src/scene/SceneManager.js'
import { installDom } from './fakeDom.mjs'

const S = 0.05

function boardOf(build) {
	const b = build()
	const m = new SceneModel()
	m.load(b.items)
	const cache = new Map()
	const views = (id) => {
		if (!cache.has(id)) cache.set(id, planViews(m, id, { today: TODAY, lang: 'de' }))
		return cache.get(id)
	}
	return { ...b, m, views }
}

const all = (m) => m.query(-1e9, -1e9, 1e9, 1e9)

/** A 2D context that records fills, strokes and texts. */
function recorder() {
	const calls = []
	const ctx = {
		fillStyle: null, strokeStyle: null, lineWidth: null, font: '10px sans-serif',
		fillRect: (...a) => calls.push(['fillRect', ctx.fillStyle, ...a]),
		strokeRect: (...a) => calls.push(['strokeRect', ctx.strokeStyle, ...a]),
		fillText: (...a) => calls.push(['fillText', ...a]),
		measureText: (s) => ({ width: Array.from(s).length * parseFloat(ctx.font) * 0.5 }),
		fill: () => calls.push(['fill', ctx.fillStyle]),
		stroke: () => calls.push(['stroke', ctx.strokeStyle]),
	}
	for (const k of ['beginPath', 'moveTo', 'lineTo', 'bezierCurveTo', 'quadraticCurveTo', 'arcTo', 'arc', 'ellipse', 'rect',
		'closePath', 'save', 'restore', 'translate', 'rotate', 'setLineDash', 'setAttr']) ctx[k] = () => {}
	return { ctx, calls }
}

describe('job 568: a chronology at LOD 2', () => {
	test('AK1: the overview after the frame (line, bands, strip); no box, outline or border of an event or period', () => {
		const { m, id, views } = boardOf(germanHistory)
		const kids = m.childrenOf(id).filter((c) => isChShape(m.get(c)))
		assert.ok(kids.length > 20)
		const plan = planCoarse(m, all(m), () => false, coarseOrder(m), null, S, views)
		const f = plan.frames.find((x) => x.id === id)
		assert.ok(f.chrono, 'the overview')
		for (const c of kids) assert.equal(plan.painted.includes(c), false, 'child not painted: ' + c)
		assert.equal(plan.groups.size, 0, 'no boxes')
		assert.equal(plan.shapes.size, 0, 'no outlines')
		assert.equal(plan.lines.size, 0, 'no borders')
		const fv = views(id).items.get(id)
		const ov = fv.overview(S)
		assert.ok(ov.bins.length > 5)
		assert.equal(f.chrono.strip.length, ov.bins.reduce((n, b) => n + b.boxes.length, 0))
		const onLine = kids.filter((c) => views(id).items.get(c)?.kind === 'chPeriod' && !views(id).items.get(c).bracket)
		assert.ok(onLine.length > 0)
		assert.equal(f.chrono.bands.length, onLine.length)
		const { ctx, calls } = recorder()
		paintCoarse(ctx, plan, S)
		const a = m.abs(id)
		const ly = a.y + fv.lineY
		const line = calls.find((c) => c[0] === 'fillRect' && c[1] === CH_LINE)
		assert.ok(line, 'the line')
		assert.ok(Math.abs(line[3] + line[5] / 2 - ly) < 1e-6, 'centred on the line')
		const hb = halfBand(S, 'over')
		for (const c of onLine) {
			const pv = views(id).items.get(c)
			assert.ok(calls.some((x) => x[0] === 'fillRect' && x[1] === pv.light && Math.abs(x[3] - (ly - hb)) < 1e-6 && Math.abs(x[5] - 2 * hb) < 1e-6), 'band of ' + pv.name)
		}
		const colours = new Set(ov.bins.flatMap((b) => b.boxes))
		for (const col of colours) assert.ok(calls.some((x) => x[0] === 'fillRect' && x[1] === col && x[4] < ly), 'strip box in ' + col)
		// the line before the bands, both before nothing else of the frame's children
		assert.ok(calls.indexOf(line) < calls.findIndex((x) => x[0] === 'fillRect' && x[1] === views(id).items.get(onLine[0]).light))
		assert.deepEqual(calls.filter((c) => c[0] === 'fillText').map((c) => c[1]), ['Deutsche Geschichte seit 1945'])
		assert.deepEqual(calls.filter((c) => c[0] === 'stroke' || c[0] === 'fill'), [])
		assert.deepEqual(calls.filter((c) => c[0] === 'strokeRect').length, 1, 'only the frame border')
	})

	test('AK2: the line at least LINE_MIN screen px thick at 5 %', () => {
		const { m, id, views } = boardOf(germanHistory)
		const plan = planCoarse(m, all(m), () => false, coarseOrder(m), null, S, views)
		const ln = plan.frames.find((x) => x.id === id).chrono.line
		assert.ok(ln.h * S >= LINE_MIN - 1e-9, String(ln.h * S))
		assert.ok(ln.w > 0)
	})

	test('AK4: without views (or without a scale) the children are shapes as before', () => {
		const { m, id, views } = boardOf(germanHistory)
		const kids = m.childrenOf(id).filter((c) => isChShape(m.get(c)))
		for (const plan of [planCoarse(m, all(m), () => false, coarseOrder(m), null, S), planCoarse(m, all(m), () => false, coarseOrder(m), null, 0, views)]) {
			assert.equal(plan.frames.find((x) => x.id === id).chrono, undefined)
			assert.ok(kids.some((c) => plan.painted.includes(c)))
		}
	})

	test('AK6: a dragged chronology paints no overview; a dragged period is left out of it', () => {
		const { m, id, views } = boardOf(germanHistory)
		const kids = m.childrenOf(id)
		const plan = planCoarse(m, all(m), (x) => x === id || kids.includes(x), coarseOrder(m), null, S, views)
		assert.equal(plan.frames.some((x) => x.id === id), false)
		assert.deepEqual(plan.painted, [])
		const per = kids.find((c) => views(id).items.get(c)?.kind === 'chPeriod' && !views(id).items.get(c).bracket)
		const one = planCoarse(m, all(m), (x) => x === per, coarseOrder(m), null, S, views)
		const full = planCoarse(m, all(m), () => false, coarseOrder(m), null, S, views)
		assert.equal(one.frames[0].chrono.bands.length, full.frames[0].chrono.bands.length - 1)
	})

	test('job 606 AK5: no box of the strip above the frame; a chronology without room for it has none', () => {
		for (const [build, s, some] of [[germanHistory, 0.05, true], [germanHistory, 0.02, false], [autumn1989, 0.05, false], [autumn1989, 0.08, true]]) {
			const { m, id, views } = boardOf(build)
			const plan = planCoarse(m, all(m), () => false, coarseOrder(m), null, s, views)
			const f = plan.frames.find((x) => x.id === id)
			const a = m.abs(id)
			assert.equal(f.chrono.strip.length > 0, some, `strip at ${s}`)
			for (const r of f.chrono.strip) assert.ok((r.y - a.y) * s >= 1 - 1e-6 && r.h > 0, `box ${(r.y - a.y) * s} px below the edge at ${s}`)
			assert.ok(f.chrono.line.w > 0, 'the line stays')
		}
	})
})

describe('job 568: a project plan at LOD 2', () => {
	test('AK3: rows as strips in their tone, bars and milestones as boxes in their strong tone, no outline, no stroke', () => {
		const { m, id, views } = boardOf(websiteRelaunch)
		const plan = planCoarse(m, all(m), () => false, coarseOrder(m), null, S, views)
		const f = plan.frames.find((x) => x.id === id)
		assert.deepEqual(f.rows.map((r) => r.color), [0, 1, 2, 3, 4].map((i) => rowColor(i).light))
		const a = m.abs(id)
		for (const r of f.rows) {
			assert.equal(r.x, a.x)
			assert.equal(r.w, a.w)
			assert.ok(Math.abs(r.h - (80 - 1 / S)) < 1e-6, 'a gap of 1 screen px')
		}
		const kids = m.childrenOf(id).filter((c) => isTlShape(m.get(c)))
		assert.equal(kids.length, 9)
		for (const c of kids) assert.ok(plan.painted.includes(c))
		assert.equal(plan.shapes.size, 0, 'no outlines')
		const bar = kids.find((c) => m.get(c).data.kind === 'tlBar')
		const strong = views(id).items.get(bar).strong
		const b = m.abs(bar)
		assert.ok(plan.groups.get(strong).join().includes([b.x, b.y, b.w, b.h].join()))
		const ms = kids.find((c) => m.get(c).data.kind === 'tlMilestone' && m.get(c).data.text === 'Design-Freigabe')
		const mb = m.abs(ms)
		assert.ok(plan.groups.get(rowColor(1).strong).join().includes([mb.x, mb.y, mb.w, mb.h].join()), 'milestone in the strong tone of its row')
		// only the dependency connectors are lines
		const lineIds = [...plan.lines.values()].flatMap((l) => l.list)
		assert.equal(lineIds.length, 2)
		const { ctx, calls } = recorder()
		paintCoarse(ctx, plan, S)
		const firstRow = calls.findIndex((c) => c[0] === 'fillRect' && c[1] === rowColor(0).light)
		const firstBar = calls.findIndex((c) => c[0] === 'fillRect' && c[1] === strong)
		assert.ok(firstRow >= 0 && firstRow < firstBar, 'rows under the bars')
		assert.deepEqual(calls.filter((c) => c[0] === 'strokeRect').length, 1, 'only the frame border')
	})

	test('a bar thinner than one screen px is drawn 1 px', () => {
		const { m, id, views } = boardOf(websiteRelaunch)
		const bar = m.childrenOf(id).find((c) => m.get(c).data?.kind === 'tlBar')
		const plan = planCoarse(m, all(m), () => false, coarseOrder(m), null, 0.001, views)
		const box = plan.groups.get(views(id).items.get(bar).strong)
		assert.ok(box[2] >= 1000 - 1e-9 && box[3] >= 1000 - 1e-9)
	})
})

describe('job 568 AK5: the real renderer at 5 %', () => {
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

	test('a chronology paints its line, not its events and periods', () => {
		const fills = []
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
				const ctx = new Proxy({}, {
					get(t, name) {
						if (name in t) return t[name]
						if (name === 'fillRect') return () => fills.push(String(t.fillStyle).toLowerCase())
						if (name === 'measureText') return (s) => ({ width: String(s).length * 5 })
						if (name === 'getImageData') return (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(0, w * h * 4)) })
						if (name === 'getTransform') return () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 })
						if (typeof name === 'string' && name.startsWith('create')) return () => ({ addColorStop() {} })
						return () => {}
					},
				})
				el.getContext = () => ctx
			}
			return el
		}
		const container = dom.doc.createElement('div')
		container.clientWidth = 1000
		container.clientHeight = 800
		dom.doc.body.appendChild(container)
		const b = germanHistory()
		const model = new SceneModel()
		model.load(b.items)
		scene = new SceneManager(container, model, {})
		scene.mount()
		scene.setCamera({ x: 0, y: 0, scale: S })
		for (let i = 0; i < 3; i++) dom.frame()
		const p = scene.renderer.coarsePainted()
		assert.ok(p.paints > 0, 'painted at LOD 2')
		assert.deepEqual(p.ids, [b.id])
		assert.ok(fills.includes(CH_LINE.toLowerCase()), 'the line')
	})
})

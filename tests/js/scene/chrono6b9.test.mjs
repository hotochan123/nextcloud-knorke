/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 551 (design round 6b step 9: the zoom steps):
 * - AK1 the steps: cards from 60 %, labels from 25 % (job 651: was 35 %), the overview below
 * - AK2 the labels of "Deutsche Geschichte" (even and with magnifier) and "Herbst 1989" at 45 % and 35 %: none over
 *   another, all inside the frame, long titles cut with "…", key events and the picture card above
 * - AK3 "Deutsche Geschichte" fitted: the strip (years, quarters in the magnifier), the names, the sign "1989–1990 · 11"
 * - AK4 the nodes at 45 % (a label in screen size, no card), at 20 % (nothing of the event, no count), at 100 %
 * - AK5 the line and the band in screen size, the axis in 11 px without overlap, "Magnifier 6×" in the overview
 * - AK6 the export draws the card step (level 0: no label, no overview)
 * - AK7 200 events on one day: labels and overview of a zoom level in well under 50 ms
 * - risks: a small chronology (300 high) at 35 %, a logarithmic one at 30 %, a picture not loaded yet
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { assertFast } from '../timeLimit.mjs'
import { TODAY, autumn1989, germanHistory } from '../../../dev/e2e/fixtures/boards6b.mjs'
import { setChronoTexts } from '../../../src/model/chrono.js'
import { layoutOps } from '../../../src/model/chronoFrame.js'
import { chronoViews } from '../../../src/model/chronoView.js'
import {
	CARD_STEP, LABEL_MAX, LABEL_STEP, cutTitle, fitRow, halfBand, labelAt, labelLayout, lineAt, overviewLayout, sectionsOf, stripClasses, zoomAxis, zoomStep,
} from '../../../src/model/chronoZoom.js'
import { applyPatch } from '../../../src/model/paths.js'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { boldLineWidth } from '../../../src/model/text.js'
import { zoomLevel } from '../../../src/model/timeFormat.js'
import { anchorOf, paintLabel, paintPeriod } from '../../../src/scene/nodes/chronoParts.js'
import { frame as frameSpec } from '../../../src/scene/nodes/frame.js'
import { shape as shapeSpec } from '../../../src/scene/nodes/shape.js'

class Node {
	constructor(a = {}) {
		this.attrs = { ...a }
		this.kids = []
		this.className = new.target.name
	}

	setAttrs(a) { Object.assign(this.attrs, a) }
	visible(v) { this.attrs.visible = v }
	strokeWidth(w) { this.attrs.strokeWidth = w }
	getAttr(k) { return this.attrs[k] }
	transformsEnabled() {}
	add(...k) { this.kids.push(...k) }
	destroy() {}
}
class Group extends Node {}
class Rect extends Node {}
class Text extends Node {}
class Shape extends Node {}
const ctx = { Group, Rect, Text, Shape }

function modelOf(items) {
	const map = new Map(items.map((i) => [i.id, i]))
	return { items, has: (id) => map.has(id), get: (id) => map.get(id), childrenOf: (id) => items.filter((i) => i.parent === id).map((i) => i.id), abs: (id) => ({ ...map.get(id), r: 0 }) }
}

function board(build, scale = 'even') {
	const b = build({ scale })
	const m = modelOf(b.items)
	const views = chronoViews(m, b.id, { today: TODAY, lang: 'de' })
	return { ...b, m, f: m.get(b.id), views, fv: views.items.get(b.id) }
}

/** What a sceneFunc paints: texts with their font and place, filled rectangles, strokes. */
function paint(fn) {
	const out = { texts: [], rects: [], strokes: [], images: [] }
	const st = {}
	let path = []
	const c = {
		beginPath() { path = [] }, moveTo(x, y) { path.push([x, y]) }, lineTo(x, y) { path.push([x, y]) }, arc() {}, arcTo() {}, rect(x, y, w, h) { path.push([x, y, w, h]) }, closePath() {},
		setAttr(k, v) { st[k] = v }, save() {}, restore() {}, setLineDash() {}, translate() {}, clip() {},
		fill() { out.rects.push({ fill: st.fillStyle, path }) }, stroke() { out.strokes.push({ stroke: st.strokeStyle, width: st.lineWidth, path }) },
		fillRect(x, y, w, h) { out.rects.push({ fill: st.fillStyle, x, y, w, h }) },
		fillText(t, x, y) { out.texts.push({ t, x, y, font: st.font, fill: st.fillStyle }) },
		drawImage(...a) { out.images.push(a) },
		fillShape() {}, strokeShape() {}, fillStrokeShape() {},
	}
	fn(c)
	return out
}

const overlap = (a, b, gap = 0) => a.x < b.x + b.w + gap - 1e-6 && a.x + a.w + gap > b.x + 1e-6 && a.y < b.y + b.h - 1e-6 && a.y + a.h > b.y + 1e-6

describe('job 551 AK1: the zoom steps', () => {
	test('cards from 60 %, labels from 25 % (job 651), below the overview', () => {
		assert.deepEqual([1, 0.6, 0.59, 0.45, 0.35, 0.31, 0.3, 0.26, 0.25, 0.249, 0.1].map(zoomStep), ['card', 'card', 'label', 'label', 'label', 'label', 'label', 'label', 'label', 'over', 'over'])
		assert.deepEqual([CARD_STEP, LABEL_STEP], [0.6, 0.25])
		// a chronology's level 0 (everything at 100 %) only from 60 % on: below it the zoom level
		const { f } = board(germanHistory)
		assert.equal(frameSpec.levelOf(f, 0, 0.59), zoomLevel(0.59))
		assert.equal(frameSpec.levelOf(f, 0, 1), 0)
	})
})

describe('job 551 AK2: the labels', () => {
	for (const [name, build, scale] of [['Deutsche Geschichte', germanHistory, 'even'], ['Deutsche Geschichte', germanHistory, 'lens'], ['Herbst 1989', autumn1989, 'even'], ['Herbst 1989', autumn1989, 'lens']]) {
		test(`"${name}" (${scale}) at 45 % and 35 %: none over another, all inside the frame, cut at 150 px, key events above`, () => {
			const { f, fv, items } = board(build, scale)
			for (const s of [0.45, 0.35]) {
				const L = [...fv.labels(s).values()]
				assert.ok(L.length >= Math.min(8, fv.points.length), `${L.length} labels`)
				for (const l of L) {
					assert.ok(l.x >= 0 && l.x + l.w <= f.w + 1e-6 && l.y >= 0 && l.y + l.h <= f.h + 1e-6, 'inside the frame')
					assert.ok(boldLineWidth(l.title, 12) <= LABEL_MAX + 1e-6, 'at most 150 px')
				}
				for (const up of [true, false]) {
					const row = L.filter((l) => l.up === up).sort((p, q) => p.x - q.x)
					for (let i = 1; i < row.length; i++) assert.ok(row[i].x >= row[i - 1].x + row[i - 1].w + 10 / s - 1e-6, 'gap 10 screen px')
				}
				for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) assert.ok(!overlap(L[i], L[j]), 'no label over another')
				const keys = items.filter((i) => i.data?.evKind === 'big' || i.data?.evKind === 'image').map((i) => i.id)
				for (const id of keys) assert.equal(fv.labels(s).get(id)?.up, true, 'a key event or picture card: above, never left out')
			}
		})
	}

	test('a long title ends in "…" within 150 px; a short one stays', () => {
		const t = cutTitle('Grenzöffnung für Geflüchtete aus Ungarn und Österreich')
		assert.ok(t.endsWith('…') && boldLineWidth(t, 12) <= 150)
		assert.equal(cutTitle('Mauerfall'), 'Mauerfall')
	})

	test('a row longer than the room is thinned where it is densest, the preferred ones last', () => {
		const row = [0, 10, 20, 200, 400].map((px, i) => ({ id: 'e' + i, px, want: px - 40, w: 80, pref: i === 1 }))
		const kept = fitRow(row, 10, 0, 300)
		assert.deepEqual(kept.map((c) => c.id), ['e1', 'e3', 'e4'].slice(0, kept.length))
		assert.ok(kept.some((c) => c.id === 'e1'), 'the preferred one stays')
	})
})

describe('job 551 AK3: the overview', () => {
	for (const scale of ['even', 'lens']) {
		test(`"Deutsche Geschichte" (${scale}) fitted: the strip, the names of the key events, the sign of the dense spot`, () => {
			const { f, fv } = board(germanHistory, scale)
			const s = 1360 / f.w
			const ov = fv.overview(s)
			assert.ok(ov.bins.length > 10 && ov.bins.every((b) => b.boxes.length > 0))
			assert.ok(ov.bh >= 2 && ov.bh <= 5)
			const texts = ov.items.map((i) => i.text)
			assert.ok(texts.includes('Mauerfall · 1989'), texts.join(' | '))
			assert.ok(texts.includes('1989–1990 · 11 events'), texts.join(' | '))
			for (const it of ov.items) assert.ok(it.x >= 0 && it.x + it.w <= f.w && it.y >= 0, 'inside the frame')
			for (let i = 0; i < ov.items.length; i++) for (let j = i + 1; j < ov.items.length; j++) assert.ok(!overlap(ov.items[i], ov.items[j]))
			// the classes: years outside the magnifier, quarters in it (a year 80 · 6 · s ≥ 60 px wide there)
			const cls = stripClasses(fv.line, f.w, s, TODAY)
			const widths = cls.map((c) => Math.round((c.x1 - c.x0) * s))
			if (scale === 'lens') {
				const lens = fv.lenses[0]
				const inside = cls.filter((c) => c.x0 >= lens.x0 - 1e-6 && c.x1 <= lens.x1 + 1e-6)
				assert.equal(inside.length, 8, '2 years, 4 quarters each')
			} else assert.ok(widths.every((w) => w <= Math.ceil(80 * s)), 'years')
		})
	}

	test('the sign uses the translated text; "Herbst 1989" its dates', () => {
		const { fv } = board(autumn1989, 'lens')
		setChronoTexts({ cluster: '{range} · {n} Ereignisse' })
		try {
			const ov = overviewLayout({ W: fv.W, H: fv.H, lineY: fv.lineY, line: fv.line, cats: fv.cats }, fv.points, 0.3, TODAY, 'de')
			assert.ok(ov.items.some((i) => i.kind === 'sign' && /Ereignisse$/.test(i.text) && /1989/.test(i.text)))
		} finally {
			setChronoTexts({ cluster: '{range} · {n} events' })
		}
	})
})

describe('job 551 AK4: the nodes of the steps', () => {
	test('45 %: the label in screen size instead of the card, its stem and anchor; 20 %: nothing of the event; 100 %: the card', () => {
		const { m, views, items, fv } = board(germanHistory)
		const ev = items.find((i) => i.data?.text?.startsWith('Mauerfall'))
		const build = (lod) => shapeSpec.build(ctx, ev, { ...m.abs(ev.id), plan: views.items.get(ev.id) }, lod, false)
		const at45 = build(zoomLevel(0.45))
		const p = at45.parts.chrono
		assert.ok(p.cardParts.every((n) => n.attrs.visible === false) && p.texts.every((n) => n.attrs.visible === false), 'no empty box')
		assert.equal(p.zoom.attrs.visible, true)
		const drawn = paint((c) => paintLabel(c, views.items.get(ev.id), p.state))
		const title = drawn.texts.find((t) => t.t === 'Mauerfall')
		const px = (t) => Number(/([\d.]+)px/.exec(t.font)[1]) * 0.45
		assert.ok(title && title.font.startsWith('bold ') && Math.abs(px(title) - 12) < 1e-9, 'title 12 bold on the screen')
		assert.ok(drawn.texts.some((t) => !t.font.startsWith('bold') && Math.abs(px(t) - 11) < 1e-9), 'date 11')
		assert.ok(drawn.rects.some((r) => r.fill === '#ffffff'), 'its white ground')
		assert.ok(Math.abs(drawn.strokes[0].width * 0.45 - 1.5) < 1e-9, 'its stem 1.5 screen px')
		// the label in the chronology's coordinates is where paintLabel draws it (less the box)
		const lab = fv.labels(0.45).get(ev.id)
		const a = anchorOf(views.items.get(ev.id), p.state)
		assert.ok(Math.abs(a.r * 0.45 - 3.5) < 1e-9)
		assert.ok(lab.up === !a.below)
		const at30 = build(zoomLevel(0.2))
		const q = at30.parts.chrono
		assert.ok([...q.cardParts, ...q.texts, q.zoom, q.dot].every((n) => n.attrs.visible === false))
		const at100 = build(0)
		assert.ok(at100.parts.chrono.cardParts.every((n) => n.attrs.visible === true))
		assert.equal(at100.parts.chrono.zoom.attrs.visible, false)
	})

	test('the frame at 20 %: no count, the overview painted (strip, names, sign); a picture not loaded yet draws no image', () => {
		const { m, f, fv, views, items } = board(germanHistory)
		const fe = frameSpec.build(ctx, f, { ...m.abs(f.id), plan: fv }, zoomLevel(0.2), false)
		const o = fe.parts.chronoOut
		assert.equal(o.clusters, undefined)
		assert.equal(o.zoom.attrs.visible, true)
		const drawn = paint((c) => o.zoom.attrs.sceneFunc(c))
		assert.ok(drawn.texts.some((t) => t.t === 'Mauerfall · 1989'))
		assert.ok(drawn.texts.some((t) => t.t === '1989–1990 · 11 events'))
		assert.ok(!drawn.texts.some((t) => /^\d+$/.test(t.t) && t.font.includes('14')), 'no count circle')
		const pic = items.find((i) => i.data?.evKind === 'image')
		const pe = shapeSpec.build(ctx, pic, { ...m.abs(pic.id), plan: views.items.get(pic.id) }, zoomLevel(0.45), false)
		const pd = paint((c) => paintLabel(c, views.items.get(pic.id), pe.parts.chrono.state))
		assert.equal(pd.images.length, 0, 'not loaded: no picture, no error')
		assert.ok(pd.texts.some((t) => t.t === 'Mauerfall'))
	})
})

describe('job 551 AK5: line, brackets and axis in screen size', () => {
	test('at 30 % and 45 % (both labels since job 651) the line at least 3 screen px, the bracket of "Bonner Republik" 2 wide, its label 11 (10) px; the axis 11 px, none over another', () => {
		const { m, f, fv, views, items } = board(germanHistory, 'lens')
		for (const s of [0.3, 0.45]) {
			const fe = frameSpec.build(ctx, f, { ...m.abs(f.id), plan: fv }, zoomLevel(s), false)
			assert.ok(fe.parts.chronoOut.lines.every((n) => n.attrs.strokeWidth * s >= 3 - 1e-9))
			assert.ok(2 * halfBand(s) * s >= 16 - 1e-9)
			const bonn = items.find((i) => i.data?.text === 'Bonner Republik')
			const be = shapeSpec.build(ctx, bonn, { ...m.abs(bonn.id), plan: views.items.get(bonn.id) }, zoomLevel(s), false)
			assert.ok(be.parts.chrono.zoom.attrs.visible !== false)
			const band = paint((c) => paintPeriod(c, views.items.get(bonn.id), { w: bonn.w, h: bonn.h }, be.parts.chrono.state))
			assert.deepEqual(band.rects.find((r) => r.path?.length === 3).path.map(([, , w, h]) => [Math.round(w * s), Math.round(h * s)]), [[Math.round(bonn.w * s), 2], [2, 8], [2, 8]])
			assert.equal(Math.round(Number(/([\d.]+)px/.exec(band.texts[0].font)[1]) * s * 1e6) / 1e6, s < LABEL_STEP ? 10 : 11)
			const ax = zoomAxis(fv.line, f.w, s, TODAY, 'de')
			assert.ok(ax.length > 5)
			const k = 1 / s
			const boxes = ax.map((t) => ({ x: t.x - boldLineWidth(t.text, 11) * k / 2, w: boldLineWidth(t.text, 11) * k, y: 0, h: 1 }))
			for (let i = 1; i < boxes.length; i++) assert.ok(!overlap(boxes[i - 1], boxes[i]), 'no label over the next')
			assert.ok(boxes.every((b) => b.x >= 0 && b.x + b.w <= f.w))
		}
		assert.equal(lineAt(1, 6), 6)
		// the overview names the magnifier in the row of the years
		const fe = frameSpec.build(ctx, f, { ...m.abs(f.id), plan: fv }, zoomLevel(0.2), false)
		const drawn = paint((c) => fe.parts.chronoOut.zoom.attrs.sceneFunc(c))
		assert.ok(drawn.texts.some((t) => t.t === 'Magnifier 6×'))
	})

	test('the stretches of a line: the magnifier between two even parts', () => {
		const { f, fv } = board(germanHistory, 'lens')
		const secs = sectionsOf(fv.line, f.w, TODAY)
		assert.deepEqual(secs.map((s) => s.k), [1, 6, 1])
		assert.deepEqual([secs[1].a, secs[1].b], ['1989', '1991'])
	})
})

describe('job 551 round 1: the tablet fit (11 %)', () => {
	for (const scale of ['even', 'lens']) {
		test(`"Deutsche Geschichte" (${scale}) at 11 %: no text of the frame or a period below the frame`, () => {
			const { m, f, fv, views, items } = board(germanHistory, scale)
			const s = 0.11
			const fe = frameSpec.build(ctx, f, { ...m.abs(f.id), plan: fv }, zoomLevel(s), false)
			const drawn = paint((c) => fe.parts.chronoOut.zoom.attrs.sceneFunc(c))
			for (const tx of drawn.texts) assert.ok(tx.y <= f.h + 1e-6, `${tx.t} at ${tx.y}`)
			for (const per of items.filter((i) => i.data?.kind === 'chPeriod')) {
				const pe = shapeSpec.build(ctx, per, { ...m.abs(per.id), plan: views.items.get(per.id) }, zoomLevel(s), false)
				const pd = paint((c) => paintPeriod(c, views.items.get(per.id), { w: per.w, h: per.h }, pe.parts.chrono.state))
				for (const tx of pd.texts) assert.ok(per.y - f.y + tx.y <= f.h + 1e-6, `${per.data.text}: ${tx.t}`)
			}
		})
	}

	test('the row of names and signs never lies over the strip, the strip never above the frame', () => {
		for (const scale of ['even', 'lens']) {
			const { f, fv } = board(germanHistory, scale)
			for (const s of [0.11, 0.15, 1360 / f.w, 0.3, 0.34]) {
				const ov = fv.overview(s)
				assert.ok(ov.top >= -1e-6, `strip inside at ${s}`)
				for (const it of ov.items) assert.ok(it.y >= 0 && it.y + it.h <= ov.top + 1e-6, `${it.text} at ${s}`)
			}
		}
	})
})

describe('job 551 round 2: what a click hits below the card step', () => {
	for (const scale of ['even', 'lens']) {
		test(`"Deutsche Geschichte" (${scale}) at 45 %: a click on a label gives its event, never a neighbour; at 20 % no event`, () => {
			const { items, f, fv } = board(germanHistory, scale)
			const m = new SceneModel()
			m.load(items.map((it, i) => ({ ...it, r: 0, z: 'i' + String(i).padStart(3, '0'), group: null, lock: null })))
			const events = new Set(items.filter((i) => i.data?.kind === 'chEvent').map((i) => i.id))
			const s = 0.45
			const L = fv.labels(s)
			assert.ok(L.size > 5)
			let crossed = 0
			for (const [id, l] of L) {
				for (const [fx, fy] of [[0.5, 0.5], [0.1, 0.2], [0.9, 0.8]]) {
					const x = l.x + l.w * fx
					const y = l.y + l.h * fy
					// the scene asks the labels first (KonvaRenderer.chronoLabelAt)
					assert.equal(labelAt(L, x, y), id)
					// the model alone: never another event's hidden card
					const wx = f.x + x
					const wy = f.y + y
					const old = m.hitTest(wx, wy, 4 / s)
					if (events.has(old) && old !== id) crossed++
					const got = m.hitTest(wx, wy, 4 / s, { scale: s })
					assert.ok(!events.has(got) || got === id, `${id}: ${got}`)
				}
			}
			assert.ok(crossed > 0, 'without the scale a hidden card lies under some label (the case of the review)')
			// the anchor on the line still hits its event; in the overview no event at all
			const ev = [...events][0]
			const v = fv.points.find((p) => p.id === ev)
			const line = { x: f.x + v.x, y: f.y + fv.lineY }
			const near = m.hitTest(line.x, line.y, 4 / s, { scale: s })
			assert.ok(near === ev || !events.has(near))
			for (const e of events) {
				const b = m.abs(e)
				assert.ok(!events.has(m.hitTest(b.x + b.w / 2, b.y + b.h / 2, 4 / 0.2, { scale: 0.2 })))
			}
		})
	}

	test('labelAt: beside every label null, the tolerance widens a label', () => {
		const L = new Map([['a', { x: 10, y: 10, w: 20, h: 10 }], ['b', { x: 40, y: 10, w: 20, h: 10 }]])
		assert.equal(labelAt(L, 35, 15), null)
		assert.equal(labelAt(L, 37, 15, 4), 'b')
		assert.equal(labelAt(L, 15, 15), 'a')
		assert.equal(labelAt(new Map(), 0, 0), null)
	})
})

describe('job 551 AK6: the export', () => {
	test('level 0 (the export) draws the card step: the zoom parts hidden, the cards and year labels shown', () => {
		const { m, f, fv, views, items } = board(germanHistory, 'lens')
		const fe = frameSpec.build(ctx, f, { ...m.abs(f.id), plan: fv }, 0, false)
		assert.equal(fe.parts.chronoOut.zoom.attrs.visible, false)
		assert.equal(fe.parts.chronoOut.zoomBack.attrs.visible, false)
		assert.equal(paint((c) => fe.parts.chronoOut.zoom.attrs.sceneFunc(c)).texts.length, 0)
		const ev = items.find((i) => i.data?.kind === 'chEvent')
		const e = shapeSpec.build(ctx, ev, { ...m.abs(ev.id), plan: views.items.get(ev.id) }, 0, false)
		assert.equal(e.parts.chrono.zoom.attrs.visible, false)
		assert.ok(e.parts.chrono.cardParts.every((n) => n.attrs.visible === true))
	})
})

describe('job 551 AK7 and risks', () => {
	test('200 events on one day: labels and overview of a zoom level in under 50 ms', () => {
		const items = [{ id: 'f', t: 'frame', x: 0, y: 0, w: 2000, h: 600, parent: null, data: { title: 'T', ch: { start: '2000', unit: 'year', scale: 'lens', v: 2 } }, style: {} }]
		for (let i = 0; i < 200; i++) items.push({ id: 'e' + String(i).padStart(3, '0'), t: 'shape', x: 0, y: 0, w: 160, h: 120, parent: 'f', data: { kind: 'chEvent', at: '2005-03-01', side: 'above', text: 'Ereignis ' + i }, style: {} })
		const r = layoutOps(modelOf(items), 'f', { today: TODAY })
		const after = structuredClone(items)
		for (const op of r.ops) applyPatch(after.find((i) => i.id === op.id), op.p)
		// labels and overview are kept per zoom level: each try gets a fresh model and view
		const { fv, L, ov } = assertFast(50, (fv) => ({ fv, L: fv.labels(0.45), ov: fv.overview(0.3) }), {
			setup: () => chronoViews(modelOf(after), 'f', { today: TODAY, lang: 'de' }).items.get('f'),
			label: 'labels and overview of 200 events',
		}).result
		assert.ok(L.size > 0 && ov.items.some((i) => i.kind === 'sign'))
		assert.equal(fv.labels(0.45), L, 'kept per zoom level')
	})

	test('a small chronology (300 high) at 35 %: its labels stay inside the frame', () => {
		const items = [{ id: 'f', t: 'frame', x: 0, y: 0, w: 1200, h: 300, parent: null, data: { title: 'T', ch: { start: '2000', unit: 'year', scale: 'even', v: 2 } }, style: {} }]
		for (const [i, at] of ['2001', '2003', '2005', '2007'].entries()) items.push({ id: 'e' + i, t: 'shape', x: 100 + i * 200, y: 0, w: 160, h: 100, parent: 'f', data: { kind: 'chEvent', at, side: i % 2 ? 'below' : 'above', text: 'Ein Ereignis ' + i }, style: {} })
		const fv = chronoViews(modelOf(items), 'f', { today: TODAY, lang: 'de' }).items.get('f')
		const L = labelLayout({ W: 1200, H: 300, lineY: 150, rows: false }, fv.points, 0.35)
		for (const l of L.values()) assert.ok(l.y >= 0 && l.y + l.h <= 300 + 1e-6 && l.x >= 0 && l.x + l.w <= 1200 + 1e-6)
	})

	test('a logarithmic chronology at 30 %: overview and axis without error, inside the frame', () => {
		const ch = { start: '1945', unit: 'year', scale: 'log', ref: '2026', v: 2, fw: 300 }
		const W = 96 + 8 * 128 + 300
		const items = [{ id: 'f', t: 'frame', x: 0, y: 0, w: W, h: 400, parent: null, data: { title: 'Erdgeschichte', ch }, style: {} },
			{ id: 'a', t: 'shape', x: 100, y: 0, w: 160, h: 120, parent: 'f', data: { kind: 'chEvent', at: '1990', side: 'above', text: 'A', evKind: 'big' }, style: {} }]
		const m = modelOf(items)
		const fv = chronoViews(m, 'f', { today: TODAY, lang: 'de' }).items.get('f')
		const fe = frameSpec.build(ctx, items[0], { ...m.abs('f'), plan: fv }, zoomLevel(0.3), false)
		const drawn = paint((c) => fe.parts.chronoOut.zoom.attrs.sceneFunc(c))
		assert.ok(drawn.texts.length > 0)
		const ov = fv.overview(0.3)
		assert.ok(ov.items.every((i) => i.x >= 0 && i.x + i.w <= W))
	})
})

describe('job 606: the strip of density stays inside the frame', () => {
	/** The overview of a fixture with `room` screen px between the frame's upper edge and the band at scale s. */
	const withRoom = (fv, s, room) => overviewLayout({ W: fv.W, H: fv.H, lineY: room / s + halfBand(s), line: fv.line, cats: fv.cats }, fv.points, s, TODAY, 'de')
	/** The upper edge of the highest box (screen px below the frame's upper edge), as both painters stack them. */
	const highest = (ov, lineY, s) => {
		const n = Math.max(0, ...ov.bins.map((b) => b.boxes.length))
		return (lineY - halfBand(s)) * s - ov.gap - n * (ov.bh + 1) + 1
	}

	test('AK1: "Herbst 1989" at 5 % (the visual test): no box above the frame, here no strip at all', () => {
		const { fv } = board(autumn1989)
		const ov = fv.overview(0.05)
		assert.deepEqual(ov.bins, [])
		assert.deepEqual(ov.items, [])
		const gh = board(germanHistory).fv
		const og = gh.overview(0.05)
		assert.ok(og.bins.length > 5, 'a little more room: flatter, nearer to the band')
		assert.ok(og.gap < 5 && og.gap >= 2)
		assert.ok(highest(og, gh.lineY, 0.05) >= 1 - 1e-9)
	})

	test('AK2: over zooms and frame heights the strip and its row stay inside the frame', () => {
		for (const build of [autumn1989, germanHistory]) {
			for (const scale of ['even', 'lens']) {
				const { fv } = board(build, scale)
				for (const lineY of [40, 120, fv.lineY, fv.lineY + 400]) {
					for (let s = 0.02; s < LABEL_STEP; s += 0.005) {
						const ov = overviewLayout({ W: fv.W, H: fv.H, lineY, line: fv.line, cats: fv.cats }, fv.points, s, TODAY, 'de')
						const at = `lineY ${lineY} at ${s.toFixed(3)}`
						assert.ok(Number.isFinite(ov.bh) && ov.bh >= 1 && Number.isFinite(ov.gap) && Number.isFinite(ov.top), at)
						if (ov.bins.length === 0) {
							assert.deepEqual(ov.items, [], at)
							continue
						}
						assert.ok(ov.bins.every((b) => b.boxes.length >= 1), at)
						assert.ok(highest(ov, lineY, s) >= 1 - 1e-9, 'box inside: ' + at)
						assert.ok(ov.top * s >= 1 - 1e-9, 'top inside: ' + at)
						for (const it of ov.items) assert.ok(it.y >= 0 && it.y + it.h <= ov.top + 1e-6, `${it.text}: ${at}`)
					}
				}
			}
		}
	})

	test('AK3: a low room gives one flatter box per class and no row; below that no strip', () => {
		const { fv } = board(germanHistory)
		const s = 0.1
		const wide = withRoom(fv, s, 9)
		assert.equal(wide.bh, 2)
		assert.equal(wide.gap, 5)
		for (const room of [5, 5.5, 6, 7, 8, 8.9]) {
			const ov = withRoom(fv, s, room)
			assert.ok(ov.bins.length > 0, 'strip at ' + room)
			assert.ok(ov.bins.every((b) => b.boxes.length === 1), 'one box at ' + room)
			assert.ok(ov.bh >= 1 && ov.bh <= 2, 'flat at ' + room)
			assert.ok(ov.gap >= 2 && ov.gap <= 5, 'gap at ' + room)
			assert.ok(room - ov.gap - ov.bh >= 1 - 1e-9, 'inside at ' + room)
			assert.deepEqual(ov.items, [])
		}
		assert.ok(withRoom(fv, s, 5).bh < 2, 'flatter')
		for (const room of [4.9, 3, 0, -4]) {
			const ov = withRoom(fv, s, room)
			assert.deepEqual(ov.bins, [], 'no strip at ' + room)
			assert.deepEqual(ov.items, [])
		}
	})

	test('AK4: where the strip had its room it stays as it was (30 %, the tablet fit)', () => {
		const { f, fv } = board(germanHistory)
		const a = fv.overview(0.3)
		assert.equal(a.gap, 5)
		assert.equal(a.bh, 5)
		assert.equal(Math.max(...a.bins.map((b) => b.boxes.length)), 6)
		assert.equal(a.items.length, 4)
		const fit = fv.overview(1360 / f.w)
		assert.equal(fit.gap, 5)
		assert.ok(fit.bins.length > 5 && fit.items.length > 0)
	})

	test('the frame paints the boxes where the layout puts them (LOD 1)', () => {
		const { m, f, fv } = board(germanHistory)
		for (const s of [0.05, 0.02]) {
			const fe = frameSpec.build(ctx, f, { ...m.abs(f.id), plan: fv }, zoomLevel(s), false)
			const drawn = paint((c) => fe.parts.chronoOut.zoom.attrs.sceneFunc(c))
			const ov = fv.overview(s)
			const tones = new Set(ov.bins.flatMap((b) => b.boxes))
			const boxes = drawn.rects.filter((r) => r.y !== undefined && tones.has(r.fill) && r.y < fv.lineY - halfBand(s))
			assert.equal(boxes.length > 0, s === 0.05)
			for (const r of boxes) assert.ok(r.y * s >= 1 - 1e-6, `box at ${r.y * s} px (${s})`)
		}
	})
})

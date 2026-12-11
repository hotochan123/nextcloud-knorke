/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 528 (chronology, step 3: the C1 drawing of design round 6):
 * - AK2 the geometry of version 2 (margin 48, a power of ten 128), version 1 unchanged
 * - AK3 the floors of "German history after 1945": no card over another, all
 *   inside the frame, which grew around its line; undo restores every box
 * - AK4 epochs on the line and brackets; no epoch over a label of the years
 * - AK5 the drawing of the line, the labels, the four kinds, stems, points, legend
 * - AK6 the zoom ((job 551) its steps: cards, labels, overview; no counts)
 * - AK7 logarithmic: steps of 128, numbers, the future area
 * - AK9 the CSV's Look and Category
 * - risks: 200 events on one day, a locked event in the way, an old event's box
 * - (round 1) a click on a card of an inner floor selects that event, not the
 *   one whose stem on an outer floor reaches over it
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { CH_PAD, dateAt, padOf, ticks, xOf, yearsText } from '../../../src/model/chrono.js'
import {
	CARD_H, CARD_W, CH_H_MAX, FLOOR_GAP, chronoCsv, chronoMetrics, eventSize, layoutOps, lineYOf, periodPlaces,
} from '../../../src/model/chronoFrame.js'
import { chronoViews } from '../../../src/model/chronoView.js'
import { applyPatch } from '../../../src/model/paths.js'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { shownAt, zoomLevel } from '../../../src/model/timeFormat.js'
import { dotRadius, stemPoints } from '../../../src/scene/nodes/chronoParts.js'
import { LEGEND_SIZE, frame as frameSpec } from '../../../src/scene/nodes/frame.js'
import { flatAt } from '../../../src/scene/nodes/planParts.js'
import { shape as shapeSpec } from '../../../src/scene/nodes/shape.js'

const T = '2026-12-06'
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
const CATS = [{ id: 'politik', name: 'Politik', color: 'koralle' }, { id: 'ges', name: 'Gesellschaft', color: 'salbei' }, { id: 'tech', name: 'Technik', color: 'indigo' }]
const CH = { start: '1945', unit: 'year', scale: 'even', v: 2, cats: CATS }

class Node {
	constructor(a = {}) {
		this.attrs = { ...a }
		this.kids = []
		this.className = new.target.name
	}

	setAttrs(a) { Object.assign(this.attrs, a) }
	visible(v) { this.attrs.visible = v }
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

/** Every node under a node, depth first. */
function all(n, out = []) {
	for (const k of n?.kids ?? []) {
		out.push(k)
		all(k, out)
	}
	return out
}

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

function apply(items, ops) {
	const out = structuredClone(items)
	for (const op of ops) applyPatch(out.find((i) => i.id === op.id), op.p)
	return out
}

const chrono = (ch = CH, w = 96 + 81 * 80, h = 420) => ({ id: 'f', t: 'frame', x: 0, y: 0, w, h, parent: null, data: { title: 'Deutsche Geschichte nach 1945', ch }, style: { fill: '#ffffff' } })
const ev = (id, at, side, text, data = {}) => ({ id, t: 'shape', x: 0, y: 0, w: 160, h: 120, parent: 'f', data: { kind: 'chEvent', at, side, text, ...data }, style: {} })
const per = (id, from, to, text, fill, data = {}) => ({ id, t: 'shape', x: 0, y: 0, w: 160, h: 20, parent: 'f', data: { kind: 'chPeriod', from, to, text, ...data }, style: { fill } })

/** §7 of design round 6: 8 events of the four kinds in 3 categories, 3 periods. */
function history() {
	return [
		chrono(),
		ev('e1', '1945-05-08', 'above', 'Kriegsende\nBedingungslose Kapitulation der Wehrmacht', { evKind: 'big', cat: 'politik' }),
		ev('e2', '1949-05-23', 'below', 'Grundgesetz', { cat: 'politik' }),
		ev('e3', '1961-08-13', 'above', 'Mauerbau', { evKind: 'card', cat: 'politik' }),
		ev('e4', '1969-07-20', 'below', 'Mondlandung', { evKind: 'image', cat: 'tech', img: [PNG], imgR: 750 }),
		ev('e5', '1989-11-09', 'above', 'Mauerfall', { evKind: 'big', cat: 'politik', img: [PNG], imgR: 667 }),
		ev('e6', '1990-10-03', 'below', 'Wiedervereinigung', { cat: 'politik' }),
		ev('e7', '2002-01-01', 'above', 'Euro als Bargeld', { evKind: 'point', cat: 'ges' }),
		ev('e8', '2020-03-22', 'below', 'Corona-Lockdown', { evKind: 'point', cat: 'ges' }),
		per('p1', '1945-06-05', '1949-05-23', 'Besatzungszeit', '#e1ceb0'),
		per('p2', '1949-05-23', '1990-10-03', 'Teilung', '#8fe7e1'),
		per('p3', '1947', '1991', 'Kalter Krieg', '#d9b9ee'),
	]
}

/** The laid-out history and its views. */
function laidOut(items = history()) {
	const m0 = modelOf(items)
	const r = layoutOps(m0, 'f', { today: T })
	const after = apply(items, r.ops)
	const m = modelOf(after)
	return { r, items, after, m, views: chronoViews(m, 'f', { today: T, lang: 'de' }) }
}

/** A card's rectangle in the frame. */
function cardRect(m, views, id) {
	const c = m.get(id)
	const v = views.items.get(id)
	return { x: c.x + v.card.x, y: c.y + v.card.y, w: v.card.w, h: v.card.h }
}

/**
 * (Job 545) What a Shape's sceneFunc paints: each fill and stroke with its colour and the path traced before it
 * (arcs {arc: [x, y, r]}, rects {rect: [x, y, w, h]}).
 */
function paint(node) {
	const out = []
	let path = []
	const st = {}
	const c = {
		beginPath() { path = [] }, moveTo(x, y) { path.push({ move: [x, y] }) }, lineTo(x, y) { path.push({ line: [x, y] }) },
		arc(x, y, r) { path.push({ arc: [x, y, r] }) }, rect(x, y, w, h) { path.push({ rect: [x, y, w, h] }) }, closePath() {}, arcTo() {},
		setAttr(k, v) { st[k] = v }, save() {}, restore() {}, translate() {}, clip() {},
		fill() { out.push({ fill: st.fillStyle, path }) }, stroke() { out.push({ stroke: st.strokeStyle, width: st.lineWidth, path }) },
		fillShape() { out.push({ fill: node.attrs.fill, path }) }, strokeShape() { out.push({ stroke: node.attrs.stroke, path }) },
		fillStrokeShape() { out.push({ fill: node.attrs.fill, stroke: node.attrs.stroke, path }) },
	}
	node.attrs.sceneFunc(c, node)
	return out
}

const meets = (a, b, gap = 0) => a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y

describe('job 528 AK2: the geometry of version 2', () => {
	test('a margin of 48 at both ends, a power of ten 128 wide; dateAt gives every date back; version 1 unchanged', () => {
		assert.equal(padOf(CH), CH_PAD)
		assert.equal(xOf(CH, '1945', 6576, T), 48)
		assert.equal(xOf(CH, '1990', 6576, T), 48 + 45 * 80)
		for (const d of ['1945', '1961', '2025']) assert.equal(dateAt(CH, xOf(CH, d, 6576, T), 6576, T), d)
		const v1 = { start: '1945', unit: 'year', scale: 'even' }
		assert.equal(xOf(v1, '1990', 6576, T), 45 * 80)
		const log = { start: '1945', unit: 'year', scale: 'log', ref: '2026', v: 2 }
		const tk = ticks(log, 96 + 8 * 128, T).filter((k) => !k.future)
		assert.ok(tk.length >= 7)
		for (let i = 1; i < 6; i++) assert.ok(Math.abs((tk[i - 1].x - tk[i].x) - 128 * Math.log10((1 + 10 ** i) / (1 + 10 ** (i - 1)))) < 1e-9)
		assert.ok(tk.every((k) => k.x >= 48))
		const old = { ...log, v: undefined }
		delete old.v
		assert.equal(xOf(old, '2016', 960, T), 960 - 160 * Math.log10(11))
		// the marks of a year line start at the margin, a decade is major
		const tl = ticks(CH, 6576, T)
		assert.equal(tl[0].x, 48)
		assert.deepEqual(tl.slice(4, 7).map((k) => [k.date, k.major]), [['1949', false], ['1950', true], ['1951', false]])
	})
})

describe('job 528 AK3: floors without overlap', () => {
	test('German history after 1945: no card over another (12 apart), every box inside the frame, the frame grew around its line; undo restores', () => {
		const { r, items, after, m, views } = laidOut()
		const f = after.find((i) => i.id === 'f')
		assert.ok(f.h > 420, 'it grew: ' + f.h)
		assert.equal(f.y + lineYOf(f.data, f.h), 210, 'the line stays where it was in the world')
		const ids = ['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7', 'e8']
		const rects = ids.map((id) => cardRect(m, views, id))
		for (let i = 0; i < rects.length; i++) {
			for (let j = i + 1; j < rects.length; j++) assert.ok(!meets(rects[i], rects[j], FLOOR_GAP - 1e-6), ids[i] + ' and ' + ids[j])
		}
		for (const c of after.filter((i) => i.parent === 'f')) {
			assert.ok(c.x >= 0 && c.y >= 0 && c.x + c.w <= f.w + 1e-9 && c.y + c.h <= f.h + 1e-9, c.id + ' inside the frame')
		}
		// (job 547) the side as stored; a key event and a picture card always above
		for (const id of ids) {
			const k = after.find((i) => i.id === id).data.evKind
			assert.equal(after.find((i) => i.id === id).data.side, k === 'big' || k === 'image' ? 'above' : items.find((i) => i.id === id).data.side, 'the side of ' + id)
		}
		// each card hangs on its stem at its point on the line
		for (const id of ids) {
			const v = views.items.get(id)
			const c = m.get(id)
			assert.equal(c.y + v.point.y, lineYOf(f.data, f.h), id + ': the point on the line')
			const pts = stemPoints(v)
			assert.equal(pts.at(-1).x, v.point.x)
			assert.equal(pts[0].y, v.below ? v.card.y : v.card.y + v.card.h)
		}
		// the kinds' sizes
		assert.deepEqual([rects[1].w, rects[1].h], [CARD_W, CARD_H])
		assert.deepEqual([rects[3].w, rects[3].h], [168, 126 + 58])
		assert.deepEqual([rects[0].w, rects[0].h], [248, 104])
		assert.deepEqual([rects[4].w, rects[4].h], [248, Math.round(248 * 0.667) + 78])
		// undo: the inverse brings every box back
		const back = apply(after, r.inverse)
		assert.deepEqual(back, items)
	})

	test('the same items give the same boxes on every client (the order of the children does not matter)', () => {
		const a = laidOut().after
		const items = history()
		const b = laidOut([items[0], ...items.slice(1).reverse()]).after
		for (const it of a) assert.deepEqual(b.find((i) => i.id === it.id), it, it.id)
	})

	test('risk: 200 events on one day end, (job 547) one row on each side: the frame grows wider, not higher, in well under a second', () => {
		const items = [chrono(), ...Array.from({ length: 200 }, (_, i) => ev('x' + String(i).padStart(3, '0'), '1990-10-03', i % 2 ? 'above' : 'below', 'E' + i))]
		const t0 = performance.now()
		const r = layoutOps(modelOf(items), 'f', { today: T })
		const ms = performance.now() - t0
		assert.ok(ms < 500, ms + ' ms')
		assert.ok(r.h <= CH_H_MAX)
		assert.ok(r.h <= 420, 'one row on each side: ' + r.h)
		assert.ok(r.w > 100 * (140 + FLOOR_GAP), 'the rows of compact cards fit: ' + r.w)
	})

	test('risk: a locked event that would have to move refuses the layout, nothing half done', () => {
		const items = history()
		items.find((i) => i.id === 'e3').lock = { pid: 'bob' }
		assert.deepEqual(layoutOps(modelOf(items), 'f', { today: T }), { error: 'locked' })
	})
})

describe('job 528 AK4: epochs', () => {
	test('Besatzungszeit and Teilung on the line (they share an end), Kalter Krieg a bracket; display bracket forces one', () => {
		const pl = periodPlaces([
			{ id: 'p1', from: '1945-06-05', to: '1949-05-23' }, { id: 'p2', from: '1949-05-23', to: '1990-10-03' }, { id: 'p3', from: '1947', to: '1991' },
		])
		assert.deepEqual([...pl.places.entries()].sort(), [['p1', { bracket: false, level: 0 }], ['p2', { bracket: false, level: 0 }], ['p3', { bracket: true, level: 0 }]])
		assert.equal(pl.levels, 1)
		const forced = periodPlaces([{ id: 'p1', from: '1945', to: '1949', display: 'bracket' }])
		assert.deepEqual(forced.places.get('p1'), { bracket: true, level: 0 })
		const three = periodPlaces([{ id: 'a', from: '1950', to: '1960' }, { id: 'b', from: '1951', to: '1961' }, { id: 'c', from: '1952', to: '1962' }])
		assert.equal(three.levels, 2)
		// (job 545) the years right under the line, the rows of the brackets under them, the cards below after them
		assert.deepEqual([0, 1, 2, 3].map((n) => chronoMetrics(n).yearY), [36, 36, 36, 36])
		assert.deepEqual([0, 1, 2, 3].map((n) => chronoMetrics(n).belowStart), [60, 108, 108, 130])
		assert.equal(chronoMetrics(0, true).belowStart, 108, 'a name under its band takes the first row')
	})

	test('no band, name under a band or bracket badge covers a label of the years (one and two levels of brackets)', () => {
		for (const extra of [[], [per('p4', '1950', '1985', 'Wirtschaftswunder', '#faea89')]]) {
			const { m, views } = laidOut([...history(), ...extra])
			const f = m.get('f')
			const fe = frameSpec.build(ctx, f, { ...m.abs('f'), plan: views.items.get('f') }, 0, false)
			const lineY = lineYOf(f.data, f.h)
			const years = all(fe.labels).filter((n) => n.className === 'Text' && Math.abs(n.attrs.y + 9 - (lineY + views.items.get('f').metrics.yearY)) < 1e-9)
			assert.ok(years.length > 20, 'the labels of the years')
			const pids = ['p1', 'p2', 'p3', ...extra.map((e) => e.id)]
			for (const pid of pids) {
				const c = m.get(pid)
				const pe = shapeSpec.build(ctx, c, { ...m.abs(pid), plan: views.items.get(pid) }, 0, false)
				const parts = [...all(pe.root), ...all(pe.labels)].filter((n) => n.attrs.width !== undefined || n.className === 'Shape')
				const rects = [{ x: c.x, y: c.y, w: c.w, h: c.h }, ...parts.filter((n) => n.attrs.width !== undefined).map((n) => ({ x: c.x + n.attrs.x, y: c.y + n.attrs.y, w: n.attrs.width, h: n.attrs.height }))]
				for (const y of years) {
					const yr = { x: y.attrs.x, y: y.attrs.y, w: y.attrs.width, h: y.attrs.height }
					for (const rr of rects) assert.ok(!meets(rr, yr), pid + ' over the label ' + y.attrs.text)
				}
			}
		}
	})
})

describe('job 528 AK5: the drawing', () => {
	test('line, labels of the years, legend', () => {
		const { m, views } = laidOut()
		const f = m.get('f')
		const fe = frameSpec.build(ctx, f, { ...m.abs('f'), plan: views.items.get('f') }, 0, false)
		const kids = [...all(fe.parts.chrono), ...all(fe.labels)]
		const line = kids.find((k) => k.attrs.stroke === '#3d4044' && k.attrs.strokeWidth === 6)
		const xs = []
		line.attrs.sceneFunc({ beginPath() {}, moveTo: (x, y) => xs.push([x, y]), lineTo: (x, y) => xs.push([x, y]), strokeShape() {} })
		assert.deepEqual(xs, [[48, lineYOf(f.data, f.h)], [f.w - 48, lineYOf(f.data, f.h)]])
		const label = (t) => kids.find((k) => k.attrs.text === t)
		assert.deepEqual([label('1950').attrs.fontSize, label('1950').attrs.fontStyle, label('1950').attrs.fill], [13, 'bold', '#191b1d'])
		assert.deepEqual([label('1955').attrs.fontSize, label('1955').attrs.fontStyle, label('1955').attrs.fill], [12, 'normal', '#5c5f63'])
		assert.equal(label('1955').attrs.y + 9, lineYOf(f.data, f.h) + 36, '(job 545) the labels at 36, whatever the brackets')
		// the legend: three categories, right at the top
		const legend = fe.parts.chronoOut.legend
		assert.equal(legend.filter((n) => n.className === 'Text').map((n) => n.attrs.text).join(','), 'Politik,Gesellschaft,Technik')
		assert.ok(legend.filter((n) => n.className === 'Text').every((n) => n.attrs.y + 9 === 28 && n.attrs.x + n.attrs.width <= f.w - 20 + 4))
		// one category: no legend
		const one = chrono({ ...CH, cats: [CATS[0]] })
		const oe = frameSpec.build(ctx, one, { ...one, r: 0 }, 0, false)
		assert.equal(oe.parts.chronoOut.legend.length, 0)
	})

	test('the four kinds: card, picture card, key event, point; stems and points', () => {
		const { m, views } = laidOut()
		const build = (id) => shapeSpec.build(ctx, m.get(id), { ...m.abs(id), plan: views.items.get(id) }, 0, false)
		const card = build('e2')
		const body = all(card.root).find((n) => n.attrs.fill === '#ffffff' && n.attrs.strokeWidth === 1)
		assert.equal(body.attrs.stroke, 'rgba(196,62,69,0.22)', 'the border in the strong tone of Politik at 22 %')
		const texts = all(card.root).filter((n) => n.className === 'Text').map((n) => [n.attrs.text, n.attrs.fontSize, n.attrs.fontStyle])
		assert.deepEqual(texts, [['23. Mai 1949', 12, 'normal'], ['Grundgesetz', 15, 'bold']])
		const big = build('e1')
		assert.ok(all(big.root).some((n) => n.attrs.fill === '#ffaaa7'), 'a key event in the light tone')
		assert.deepEqual(all(big.root).filter((n) => n.className === 'Text').map((n) => [n.attrs.text, n.attrs.fontSize]),
			[['8. Mai 1945', 12], ['Kriegsende', 22], ['Bedingungslose Kapitulation der Wehrmacht', 13]])
		assert.equal(views.items.get('e4').ph, 126, 'the picture over the whole width in its proportions')
		assert.equal(views.items.get('e4').ek, 'image')
		const point = build('e7')
		assert.deepEqual(all(point.root).filter((n) => n.className === 'Text').map((n) => [n.attrs.text, n.attrs.fontSize]), [['Euro als Bargeld', 13], ['1. Jan. 2002', 12]])
		assert.deepEqual(['e1', 'e7', 'e2', 'e4'].map((id) => dotRadius(views.items.get(id))), [6, 4.5, 4.5, 6])
		// (round 1) the point lies in the labels above every item: no band of a period covers it, whatever its z
		assert.ok(all(card.labels).includes(card.parts.chrono.dot), 'the point in the labels')
		assert.ok(!all(card.root).includes(card.parts.chrono.dot), 'not in the item itself')
		// a picture card without a picture is a card
		assert.equal(eventSize({ evKind: 'image' }).kind, 'card')
	})

	test('(job 545) a card kept inside the frame: its stem 8 straight out, slanted to 6 before the edge, then to the anchor', () => {
		const items = [chrono({ start: '1945', unit: 'year', scale: 'even' }, 960, 360), ev('e', '1945', 'above', 'Am Rand')]
		const { m, views } = laidOut(items)
		const v = views.items.get('e')
		assert.equal(m.get('e').x + v.card.x, 12, 'the card 12 inside the frame')
		const pts = stemPoints(v)
		assert.equal(pts.length, 4)
		assert.deepEqual(pts.map((q) => q.y), [v.card.y + v.card.h, v.card.y + v.card.h + 8, v.point.y - 3 - 6, v.point.y - 3])
		assert.equal(pts[0].x, v.card.x + 12, 'the start kept 12 inside the card')
		assert.deepEqual([pts[2].x, pts[3].x], [v.point.x, v.point.x])
	})

	test('risk: an event stored before job 528 (160 × 120, no kind) builds in its box', () => {
		const items = [chrono({ start: '2016', unit: 'year', scale: 'even' }, 960, 360), { ...ev('e', '2020', 'below', 'Alt'), x: 240, y: 180, style: { fill: '#fff3bf', stroke: '#b35c00' } }]
		const m = modelOf(items)
		const views = chronoViews(m, 'f', { today: T })
		const v = views.items.get('e')
		assert.deepEqual([v.card.w, v.card.h, v.card.y], [160, CARD_H, 120 - CARD_H])
		const e = shapeSpec.build(ctx, m.get('e'), { ...m.abs('e'), plan: v }, 0, false)
		assert.ok(e.parts.chrono)
	})
})

describe('job 528 round 1: what a click hits', () => {
	// (job 547) no floors any more: the box of a card moved aside in its row reaches over its neighbour's card
	test('the card and the point of an event hit it, the stem area of a card moved aside lets the click through to its neighbour', () => {
		// three cards wanting one place: the middle one stays, the third moves right, its box from its point over the second card
		const items = [chrono(), ev('z', '1989-12-15', 'above', 'Z'), ev('a', '1990', 'above', 'A'), ev('b', '1990-01-15', 'above', 'B')]
		const { after, views } = laidOut(items)
		const m = new SceneModel()
		m.load(after.map((it, i) => ({ ...it, r: 0, z: 'i' + i, group: null, lock: null })))
		const box = (id) => m.abs(id)
		const at = (id, x, y) => [box(id).x + x, box(id).y + y]
		const va = views.items.get('a')
		const vb = views.items.get('b')
		assert.ok(vb.card.x > vb.point.x, 'b moved aside to the right of its point')
		// the right end of a's card lies inside b's box (its stem area), b is on top: still a
		const [ax, ay] = at('a', va.card.x + va.card.w - 6, va.card.y + va.card.h / 2)
		assert.ok(ay >= box('b').y && ay <= box('b').y + box('b').h && ax >= box('b').x && ax <= box('b').x + box('b').w, 'inside b\'s box')
		assert.equal(m.hitTest(ax, ay, 0), 'a')
		assert.equal(m.hitTest(...at('b', vb.card.x + 10, vb.card.y + 10), 0), 'b')
		assert.equal(m.hitTest(...at('b', vb.point.x, vb.point.y - 1), 0), 'b', 'its point on the line')
		// under b's card in its stem area, beside a's card: no event (the chronology's empty inside)
		const [sx, sy] = at('b', vb.card.x + vb.card.w - 4, vb.card.y + vb.card.h + 20)
		assert.ok(![ 'z', 'a', 'b' ].includes(m.hitTest(sx, sy, 0)), 'the stem area is empty')
	})
})

describe('job 528 AK6, (job 551) the zoom steps', () => {
	test('from 60 % cards; 35–60 % a label and its anchor, no card; below 35 % nothing of the event, no count anywhere', () => {
		const items = [chrono(), ev('a', '1990', 'above', 'A'), ev('b', '1990-07-01', 'below', 'B'), ev('c', '1991', 'above', 'C'), ev('d', '2010', 'below', 'D')]
		const { m, views } = laidOut(items)
		const fv = views.items.get('f')
		const build = (id, lod) => shapeSpec.build(ctx, m.get(id), { ...m.abs(id), plan: views.items.get(id) }, lod, false)
		const full = build('a', 0)
		assert.ok(full.parts.chrono.cardParts.every((n) => n.attrs.visible === true))
		assert.equal(full.parts.chrono.zoom.attrs.visible, false)
		const label = build('a', zoomLevel(0.45))
		assert.ok(label.parts.chrono.cardParts.every((n) => n.attrs.visible === false), 'no card')
		assert.ok(label.parts.chrono.texts.every((n) => n.attrs.visible === false), 'no text of the card')
		assert.equal(label.parts.chrono.zoom.attrs.visible, true, 'its label')
		assert.equal(label.parts.chrono.dot.attrs.visible, true)
		const over = build('a', zoomLevel(0.3))
		assert.ok([...over.parts.chrono.cardParts, ...over.parts.chrono.texts, over.parts.chrono.zoom, over.parts.chrono.dot].every((n) => n.attrs.visible === false), 'nothing')
		const fe = frameSpec.build(ctx, m.get('f'), { ...m.abs('f'), plan: fv }, zoomLevel(0.3), false)
		assert.equal(fe.parts.chronoOut.clusters, undefined, 'no count')
		assert.equal(fe.parts.chronoOut.zoom.attrs.visible, true)
		assert.equal(fe.parts.chronoOut.ticks.attrs.visible, false)
		frameSpec.setLod(ctx, fe, m.get('f'), m.abs('f'), 0)
		assert.equal(fe.parts.chronoOut.zoom.attrs.visible, false)
		assert.equal(fe.parts.chronoOut.ticks.attrs.visible, true)
		// 10 %: no legend
		const ff = frameSpec.build(ctx, m.get('f'), { ...m.abs('f'), plan: fv }, zoomLevel(0.1), false)
		assert.ok(ff.parts.chronoOut.legend.every((n) => n.attrs.visible === false))
		assert.ok(ff.parts.small.every((n) => n.attrs.visible === false))
	})
})

describe('job 528 AK7: logarithmic', () => {
	test('"Erdgeschichte": steps 128 apart, the powers of ten as bold numbers, the future area grey at 70 % with a dashed line', () => {
		const ch = { start: '1945', unit: 'year', scale: 'log', ref: '2026', v: 2, fw: 300 }
		const W = 96 + 8 * 128 + 300
		const f = { id: 'f', t: 'frame', x: 0, y: 0, w: W, h: 420, parent: null, data: { title: 'Erdgeschichte', ch }, style: { fill: '#ffffff' } }
		const fe = frameSpec.build(ctx, f, { ...f, r: 0 }, 0, false, T)
		const kids = [...all(fe.parts.chrono), ...all(fe.labels)]
		const ten = kids.find((k) => k.attrs.text === yearsText(1e4))
		assert.deepEqual([ten.attrs.fontSize, ten.attrs.fontStyle], [13, 'bold'])
		const tint = kids.find((k) => k.attrs.opacity === 0.7)
		assert.deepEqual([tint.attrs.fill, tint.attrs.x, tint.attrs.width], ['#e0e0dd', W - 48 - 300, 300])
		const dashed = kids.find((k) => k.attrs.dashEnabled === true && k.attrs.strokeWidth === 6)
		assert.deepEqual(dashed.attrs.dash, [8, 6])
	})
})

describe('job 528 AK9: CSV', () => {
	test('Look and Category', () => {
		const { m } = laidOut()
		const csv = chronoCsv(m, 'f')
		const lines = csv.slice(1).split('\r\n')
		assert.equal(lines[0], 'Kind,Text,Start date,End date,Look,Category')
		assert.ok(lines.includes('Event,Mauerbau,1961-08-13,,Card,Politik'))
		assert.ok(lines.includes('Event,Euro als Bargeld,2002-01-01,,Dot,Gesellschaft'))
		assert.ok(lines.includes('Event,Mondlandung,1969-07-20,,Picture card,Technik'))
		assert.ok(lines.some((l) => l.startsWith('Event,"Kriegsende') && l.endsWith(',Key event,Politik')))
		assert.ok(lines.includes('Period,Kalter Krieg,1947,1991,Bracket,'))
		assert.ok(lines.includes('Period,Teilung,1949-05-23,1990-10-03,On the line,'))
	})
})

describe('job 530 AK7: the symbol of a card', () => {
	/** The canvas calls of every drawn shape of a built event. */
	function drawn(icon) {
		const items = history().map((i) => (i.id === 'e2' ? { ...i, data: { ...i.data, ...(icon ? { icon } : {}) } } : i))
		const { m, views } = laidOut(items)
		assert.equal(views.items.get('e2').icon, icon)
		const b = shapeSpec.build(ctx, m.get('e2'), { ...m.abs('e2'), plan: views.items.get('e2') }, 0, false)
		const calls = []
		const c = new Proxy({}, { get: (t, k) => (k === 'canvas' ? { width: 1, height: 1 } : (...a) => { calls.push([k, ...a]); return { addColorStop() {}, width: 10 } }) })
		for (const n of all(b.root)) if (n.className === 'Shape' && typeof n.attrs.sceneFunc === 'function') n.attrs.sceneFunc(c, n)
		return calls
	}
	test('a card with icon "star" draws the star instead of the circle', () => {
		const plain = drawn(null)
		const star = drawn('star')
		const arcs = (cs) => cs.filter((x) => x[0] === 'arc').length
		assert.equal(arcs(star), arcs(plain) - 1, 'no circle')
		assert.ok(star.filter((x) => x[0] === 'lineTo' || x[0] === 'bezierCurveTo').length > plain.filter((x) => x[0] === 'lineTo' || x[0] === 'bezierCurveTo').length, 'the star\'s outline')
	})
})

describe('job 600: the legend hides as a whole', () => {
	const built = (lod) => {
		const { m, views } = laidOut()
		const fe = frameSpec.build(ctx, m.get('f'), { ...m.abs('f'), plan: views.items.get('f') }, lod, false)
		return { m, fe, legend: fe.parts.chronoOut.legend }
	}
	const shown = (legend) => legend.map((n) => n.attrs.visible)

	test('AK1 at 25 % the names are too small and the frame is not flat yet: no dot either', () => {
		const level = zoomLevel(0.25)
		assert.equal(shownAt(level, LEGEND_SIZE), false, 'the names are not readable')
		assert.equal(flatAt(level), false, 'not flat yet')
		const { legend } = built(level)
		assert.equal(legend.filter((n) => n.className !== 'Text').length, 3)
		assert.equal(legend.length, 6)
		assert.ok(shown(legend).every((v) => v === false))
	})

	test('AK2 at level 0 and at 100 % dots and names show', () => {
		for (const lod of [0, zoomLevel(1)]) {
			const { legend } = built(lod)
			assert.equal(legend.length, 6)
			assert.ok(shown(legend).every((v) => v === true), 'level ' + lod)
		}
		// level 1 (no text): nothing of the legend
		assert.ok(shown(built(1).legend).every((v) => v === false))
	})

	test('AK3 from 5 % to 200 % never a dot without its name; both switch at the same step', () => {
		const seen = new Set()
		for (let pm = 50; pm <= 2000; pm += 1) {
			// around the threshold of the names every step, else every 25th
			if (pm % 25 !== 0 && (pm < 520 || pm > 560)) continue
			const level = zoomLevel(pm / 1000)
			const v = new Set(shown(built(level).legend))
			assert.equal(v.size, 1, 'one visibility at ' + pm / 10 + ' %')
			assert.equal([...v][0], shownAt(level, LEGEND_SIZE) && !flatAt(level), 'the rule of the names at ' + pm / 10 + ' %')
			seen.add([...v][0])
		}
		assert.deepEqual([...seen].sort(), [false, true])
	})

	test('AK4 setLod hides and shows the legend as a whole', () => {
		const { m, fe, legend } = built(0)
		frameSpec.setLod(ctx, fe, m.get('f'), m.abs('f'), zoomLevel(0.25))
		assert.ok(shown(legend).every((v) => v === false))
		frameSpec.setLod(ctx, fe, m.get('f'), m.abs('f'), 0)
		assert.ok(shown(legend).every((v) => v === true))
	})

	test('risk: one category (no legend) follows the zoom without an error', () => {
		const one = chrono({ ...CH, cats: [CATS[0]] })
		const oe = frameSpec.build(ctx, one, { ...one, r: 0 }, zoomLevel(0.25), false)
		assert.equal(oe.parts.chronoOut.legend.length, 0)
		frameSpec.setLod(ctx, oe, one, { ...one, r: 0 }, 0)
	})
})

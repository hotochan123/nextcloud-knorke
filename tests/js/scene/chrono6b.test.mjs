/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 545, design round 6b step 5: the anchor A1 on the edge, the
 * stems, the rows under the line and the white ground of their labels, on the
 * test boards of dev/e2e/fixtures/boards6b.mjs.
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { yearValue } from '../../../src/model/chrono.js'
import { EV_ABOVE, layoutOps, chronoMetrics, lineYOf } from '../../../src/model/chronoFrame.js'
import { ANCHOR_BAND_EDGE, ANCHOR_EDGE, chronoViews } from '../../../src/model/chronoView.js'
import { applyPatch } from '../../../src/model/paths.js'
import { checkField, isKnownType } from '../../../src/model/registry.js'
import { isImageUri } from '../../../src/model/shapeImage.js'
import { ULID_RE } from '../../../src/model/ids.js'
import { isValidKey } from '../../../src/model/zorder.js'
import { zoomLevel } from '../../../src/model/timeFormat.js'
import { checkTimeline } from '../../../src/model/timeline.js'
import { isChrono } from '../../../src/model/chronoFrame.js'
import { DOT_R, PLATE_PAD, SEL_FILL, anchorTight, stemPoints } from '../../../src/scene/nodes/chronoParts.js'
import { frame as frameSpec } from '../../../src/scene/nodes/frame.js'
import { shape as shapeSpec } from '../../../src/scene/nodes/shape.js'
import fs from 'node:fs'
import { AUTUMN_1989, BOARDS_6B, GERMAN_HISTORY, MAUERFALL_SRC, SNAPSHOT, TODAY, autumn1989, germanHistory, snapshot, websiteRelaunch } from '../../../dev/e2e/fixtures/boards6b.mjs'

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

function all(n, out = []) {
	for (const k of n?.kids ?? []) {
		out.push(k)
		all(k, out)
	}
	return out
}

function modelOf(items) {
	const map = new Map(items.map((i) => [i.id, i]))
	return { items, has: (id) => map.has(id), get: (id) => map.get(id), childrenOf: (id) => items.filter((i) => i.parent === id).map((i) => i.id), abs: (id) => ({ ...map.get(id), r: 0 }) }
}

/** What a Shape's sceneFunc paints: each fill and stroke with its colour and the path before it. */
function paint(node) {
	const out = []
	let path = []
	const st = {}
	const c = {
		beginPath() { path = [] }, moveTo(x, y) { path.push({ move: [x, y] }) }, lineTo(x, y) { path.push({ line: [x, y] }) },
		arc(x, y, r) { path.push({ arc: [x, y, r] }) }, rect(x, y, w, h) { path.push({ rect: [x, y, w, h] }) },
		setAttr(k, v) { st[k] = v }, fill() { out.push({ fill: st.fillStyle, path }) }, stroke() { out.push({ stroke: st.strokeStyle, width: st.lineWidth, path }) },
	}
	node.attrs.sceneFunc(c, node)
	return out
}

/** A board of the fixture with its model and views. */
function board(build) {
	const b = build()
	const m = modelOf(b.items)
	return { ...b, m, views: chronoViews(m, b.id, { today: TODAY, lang: 'de' }) }
}

const buildEvent = (m, views, id, lod = 0) => shapeSpec.build(ctx, m.get(id), { ...m.abs(id), plan: views.items.get(id) }, lod, false)

/** A plain chronology of 12 years with the given children (boxes from layoutOps). */
function laid(kids, ch = { start: '2000', unit: 'year', scale: 'even', v: 2 }) {
	const items = [{ id: 'f', t: 'frame', x: 0, y: 0, w: 96 + 12 * 80, h: 420, parent: null, data: { title: 'T', ch }, style: { fill: '#ffffff' } }, ...kids.map((k) => ({ x: 0, y: 0, w: 184, h: 120, parent: 'f', t: 'shape', style: {}, ...k }))]
	const r = layoutOps(modelOf(items), 'f', { today: TODAY })
	const out = structuredClone(items)
	for (const op of r.ops) applyPatch(out.find((i) => i.id === op.id), op.p)
	const m = modelOf(out)
	return { m, items: out, views: chronoViews(m, 'f', { today: TODAY, lang: 'de' }) }
}
const ev = (id, at, side, data = {}) => ({ id, data: { kind: 'chEvent', at, side, text: id, ...data } })
const per = (id, from, to, text, data = {}) => ({ id, h: 28, data: { kind: 'chPeriod', from, to, text, ...data }, style: { fill: '#b9c8fc' } })

describe('job 545 AK1: the rows under the line', () => {
	const cardY = (r, id) => {
		const c = r.m.get(id)
		const v = r.views.items.get(id)
		return c.y + v.card.y
	}
	test('a card above ends 64 over the line; below at 60 without rows, 108 with a bracket or a name under its band, 130 with three bracket levels', () => {
		const plain = laid([ev('a', '2003', 'above'), ev('b', '2005', 'below')])
		const ly = lineYOf(plain.m.get('f').data, plain.m.get('f').h)
		assert.equal(EV_ABOVE, 64)
		assert.equal(cardY(plain, 'a') + plain.views.items.get('a').card.h, ly - 64)
		assert.equal(cardY(plain, 'b'), ly + 60)
		const bracket = laid([ev('b', '2005', 'below'), per('p', '2001', '2004', 'Klammer', { display: 'bracket' })])
		assert.equal(cardY(bracket, 'b'), lineYOf(bracket.m.get('f').data, bracket.m.get('f').h) + 108)
		// one year of 80 is too narrow for its name: the name lies in the first row under the years
		const named = laid([ev('b', '2005', 'below'), per('p', '2001', '2002', 'Ein sehr langer Name')])
		assert.equal(named.views.items.get('p').inside, false)
		assert.equal(cardY(named, 'b'), lineYOf(named.m.get('f').data, named.m.get('f').h) + 108)
		const fits = laid([ev('b', '2005', 'below'), per('p', '2001', '2008', 'Kurz')])
		assert.equal(cardY(fits, 'b'), lineYOf(fits.m.get('f').data, fits.m.get('f').h) + 60, 'a name inside its band takes no row')
		const three = laid([ev('b', '2010', 'below'), per('p', '2001', '2004', 'A', { display: 'bracket' }), per('q', '2002', '2005', 'B', { display: 'bracket' }), per('r', '2003', '2006', 'C', { display: 'bracket' })])
		assert.equal(cardY(three, 'b'), lineYOf(three.m.get('f').data, three.m.get('f').h) + 130)
		for (const r of [plain, bracket, named, fits, three]) {
			const pids = r.items.filter((i) => i.data?.kind === 'chPeriod')
			// the view and the layout take the same decision
			assert.equal(r.views.items.get('f').metrics.belowStart, cardY(r, 'b') - lineYOf(r.m.get('f').data, r.m.get('f').h))
			assert.equal(r.views.items.get('f').metrics.yearY, 36)
			if (pids.length === 0) assert.equal(r.views.items.get('f').metrics.rows, false)
		}
	})

	test('the brackets at 60 and 82 under the line, the years at 36', () => {
		const r = laid([per('p', '2001', '2004', 'A', { display: 'bracket' }), per('q', '2002', '2005', 'B', { display: 'bracket' })])
		const ly = lineYOf(r.m.get('f').data, r.m.get('f').h)
		assert.deepEqual(['p', 'q'].map((id) => r.m.get(id).y + r.m.get(id).h / 2 - ly), [60, 82])
		assert.deepEqual(chronoMetrics(2), { shift: 0, yearY: 36, belowStart: 108, rows: true })
	})
})

describe('job 545 AK2: the anchor A1 on the test boards', () => {
	for (const [build, band] of [[germanHistory, 'Bonner Republik'], [autumn1989, 'Egon Krenz Generalsekretär']]) {
		test(`${band}: the anchor on the edge (14 on the band, else 3), no stem point on the band`, () => {
			const { m, views, items, id } = board(build)
			const p = items.find((i) => i.data?.text === band)
			const [a, b] = [yearValue(p.data.from), yearValue(p.data.to)]
			let onBand = 0
			for (const it of items.filter((i) => i.data?.kind === 'chEvent')) {
				const v = views.items.get(it.id)
				const Y = yearValue(it.data.at)
				const edge = Y >= a && Y <= b ? ANCHOR_BAND_EDGE : ANCHOR_EDGE
				if (edge === 14) onBand++
				const s = v.below ? 1 : -1
				assert.equal(v.anchor.y - v.point.y, s * edge, it.data.text + ': the anchor on the edge towards its card')
				assert.equal(v.anchor.x, v.point.x)
				for (const q of stemPoints(v)) assert.ok((q.y - v.point.y) * s >= edge - 1e-9, it.data.text + ': no stem point nearer to the line than the edge')
				// radius by kind, filled in its strong tone over a white rim of 1.5
				const e = buildEvent(m, views, it.id)
				const r = v.ek === 'big' || v.ek === 'image' ? 6 : 4.5
				const drawn = paint(e.parts.chrono.dot)
				if (!e.parts.chrono.state.tight) {
					assert.deepEqual(drawn.map((d) => [d.fill, d.path[0].arc]), [['#ffffff', [v.anchor.x, v.anchor.y, r + 1.5]], [v.strong, [v.anchor.x, v.anchor.y, r]]])
				}
			}
			assert.ok(onBand >= 4, 'events on the band: ' + onBand)
			assert.ok(isChrono(m.get(id)))
		})
	}

	test('the radii: 4.5, a key event and a picture card 6', () => {
		assert.deepEqual(DOT_R, { big: 6, image: 6, other: 4.5 })
	})
})

describe('job 545 AK3: the stem', () => {
	test('above: from the card\'s bottom (kept 12 inside), 8 straight down, slanted to 6 before the edge, straight to the anchor', () => {
		const v = { ek: 'card', below: false, card: { x: 0, y: 0, w: 184, h: 78 }, point: { x: 300, y: 142 }, anchor: { x: 300, y: 139 } }
		assert.deepEqual(stemPoints(v), [{ x: 172, y: 78 }, { x: 172, y: 86 }, { x: 300, y: 133 }, { x: 300, y: 139 }])
	})
	test('below on a band: the same, mirrored, ending 14 under the line', () => {
		const v = { ek: 'big', below: true, card: { x: 40, y: 108, w: 248, h: 78 }, point: { x: 20, y: 0 }, anchor: { x: 20, y: 14 } }
		assert.deepEqual(stemPoints(v), [{ x: 52, y: 108 }, { x: 52, y: 100 }, { x: 20, y: 20 }, { x: 20, y: 14 }])
	})
	test('a point event: straight from its text to its anchor', () => {
		const v = { ek: 'point', below: false, card: { x: 0, y: 0, w: 160, h: 38 }, point: { x: 9, y: 102 }, anchor: { x: 9, y: 99 } }
		assert.deepEqual(stemPoints(v), [{ x: 9, y: 38 }, { x: 9, y: 99 }])
	})
})

describe('job 545 AK4: anchors close together', () => {
	test('two cards 10 apart: marks 3 × 8 from the edge outwards at 100 %, points at 200 %; a key event stays a point', () => {
		// a month line: 80 a month, ten units ≈ four days
		const r = laid([ev('a', '2000-03-01', 'above'), ev('b', '2000-03-05', 'below'), ev('k', '2000-03-09', 'above', { evKind: 'big' })], { start: '2000-01-01', unit: 'month', scale: 'even', v: 2 })
		const va = r.views.items.get('a')
		assert.ok(va.gap < 12 && va.gap > 6, 'about 10 apart: ' + va.gap)
		const a1 = buildEvent(r.m, r.views, 'a', zoomLevel(1))
		assert.equal(a1.parts.chrono.state.tight, true)
		const marks = paint(a1.parts.chrono.dot)
		assert.deepEqual(marks.map((d) => [d.fill, d.path[0].rect]), [
			['#ffffff', [va.anchor.x - 1.5 - 1, va.anchor.y - 8 - 1, 5, 10]],
			[va.strong, [va.anchor.x - 1.5, va.anchor.y - 8, 3, 8]],
		], 'above: from the edge up, towards the card')
		const vb = r.views.items.get('b')
		const b1 = buildEvent(r.m, r.views, 'b', zoomLevel(1))
		assert.deepEqual(paint(b1.parts.chrono.dot)[1].path[0].rect, [vb.anchor.x - 1.5, vb.anchor.y, 3, 8], 'below: from the edge down')
		const a2 = buildEvent(r.m, r.views, 'a', zoomLevel(2))
		assert.equal(a2.parts.chrono.state.tight, false)
		assert.ok(paint(a2.parts.chrono.dot)[1].path[0].arc)
		// the zoom switches it without a rebuild
		shapeSpec.setLod(ctx, a2, r.m.get('a'), r.m.abs('a'), zoomLevel(1))
		assert.equal(a2.parts.chrono.state.tight, true)
		assert.equal(anchorTight(r.views.items.get('k'), 1), false, 'a key event never a mark')
	})
})

describe('job 545 AK5: the selected anchor', () => {
	test('the main colour with a ring of 2 at 5; back in its tone when deselected', () => {
		const r = laid([ev('a', '2003', 'above', { cat: 'x' })])
		const v = r.views.items.get('a')
		const e = buildEvent(r.m, r.views, 'a')
		assert.equal(shapeSpec.setTint(e, '#0082c9'), true)
		assert.equal(shapeSpec.setTint(e, '#0082c9'), false, 'no change')
		const on = paint(e.parts.chrono.dot)
		assert.deepEqual(on.map((d) => d.fill ?? d.stroke), ['#ffffff', SEL_FILL, SEL_FILL])
		assert.deepEqual([on[2].width, on[2].path[0].arc], [2, [v.anchor.x, v.anchor.y, 4.5 + 5]])
		assert.equal(shapeSpec.setTint(e, null), true)
		assert.deepEqual(paint(e.parts.chrono.dot).map((d) => d.fill), ['#ffffff', v.strong])
	})
})

describe('job 545 AK6: labels on a white ground above the stems', () => {
	test('the years, a bracket\'s badge and a name under its band lie in the label groups, each on a white ground; the stems in the items', () => {
		const { m, views, items, id } = board(germanHistory)
		const f = m.get(id)
		const fe = frameSpec.build(ctx, f, { ...m.abs(id), plan: views.items.get(id) }, 0, false)
		// (job 551) the label groups; the zoom part lies there too
		const groups = fe.labels.kids.filter((g) => g.className === 'Group')
		assert.ok(groups.length > 10)
		for (const g of groups) {
			const [ground, t] = g.kids
			assert.equal(ground.attrs.fill, '#ffffff')
			assert.equal(t.className, 'Text')
			assert.equal(t.attrs.y + 9, lineYOf(f.data, f.h) + 36)
			assert.ok(ground.attrs.width > 0 && ground.attrs.height >= t.attrs.fontSize * 1.24, 'its white ground')
		}
		const ww = items.find((i) => i.data?.text === 'Wirtschaftswunder')
		const we = shapeSpec.build(ctx, ww, { ...m.abs(ww.id), plan: views.items.get(ww.id) }, 0, false)
		assert.ok(all(we.labels).some((n) => n.className === 'Rect' && n.attrs.fill === '#ffffff'), 'the badge of a bracket')
		// a period on the line whose name does not fit: its name in the first row, on a white ground of 3
		const short = laid([per('p', '2001', '2002', 'Ein sehr langer Name')])
		const pe = shapeSpec.build(ctx, short.m.get('p'), { ...short.m.abs('p'), plan: short.views.items.get('p') }, 0, false)
		const ground = all(pe.labels).find((n) => n.className === 'Rect')
		const name = all(pe.labels).find((n) => n.className === 'Text')
		assert.equal(name.attrs.y + 9, short.m.get('p').h / 2 + 60)
		assert.deepEqual([ground.attrs.fill, ground.attrs.x], ['#ffffff', -PLATE_PAD])
		// the stems are items: the renderer draws every label group after every item (job 363)
		const ev1 = items.find((i) => i.data?.kind === 'chEvent')
		const e = buildEvent(m, views, ev1.id)
		assert.ok(all(e.root).includes(e.parts.chrono.cardParts[0]), 'the stem in the item')
		assert.ok(!all(e.labels).includes(e.parts.chrono.cardParts[0]))
	})
})

describe('job 545 AK7: the loose 1960s', () => {
	// (job 547, round 6b step 6) one row on each side: the boards are laid anew, the values are those of the rows
	test('the eight events of 1961–1972 keep side and x of their cards (values of job 547); no two cards of a side overlap', () => {
		const { m, views, items } = board(germanHistory)
		const before = [['Mauerbau', 'above', 1261.84], ['Spiegel-Affäre', 'below', 1381.32], ['Kennedy in Berlin', 'above', 1457.84], ['Farbfernsehen startet', 'above', 1745.89],
			['Attentat auf Dutschke', 'below', 1818.08], ['Mondlandung im Fernsehen', 'above', 1941.89], ['Kniefall von Warschau', 'below', 2030.52], ['Olympia-Attentat München', 'above', 2170.21]]
		const sixties = items.filter((i) => i.data?.kind === 'chEvent' && i.data.at >= '1961' && i.data.at < '1973')
		assert.deepEqual(sixties.map((i) => [i.data.text, i.data.side, Math.round((i.x + views.items.get(i.id).card.x) * 100) / 100]), before)
		const cards = items.filter((i) => i.data?.kind === 'chEvent').map((i) => {
			const v = views.items.get(i.id)
			return { side: v.below, x: i.x + v.card.x, y: i.y + v.card.y, w: v.card.w, h: v.card.h }
		})
		for (let i = 0; i < cards.length; i++) {
			for (let j = i + 1; j < cards.length; j++) {
				const [a, b] = [cards[i], cards[j]]
				assert.ok(a.side !== b.side || !(a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y), 'cards ' + i + ' and ' + j)
			}
		}
		assert.ok(m.get(items[0].id))
	})
})

describe('job 545 AK9: the test boards', () => {
	test('every put passes the field rules of the client, every item under the size limit of the server; the counts of §4', () => {
		const counts = new Map()
		for (const b of BOARDS_6B) {
			const { ops } = b.build()
			for (const o of ops) {
				assert.ok(isKnownType(o.t))
				for (const [k, v] of Object.entries(o.p)) {
					if (k === 'data' || k === 'style') for (const [kk, vv] of Object.entries(v)) assert.ok(checkField(o.t, k + '.' + kk, vv), b.title + ' ' + o.t + ' ' + k + '.' + kk)
					else assert.ok(checkField(o.t, k, v), b.title + ' ' + o.t + ' ' + k)
				}
				assert.ok(Buffer.byteLength(JSON.stringify(o.p)) < 65536, 'Limits::MAX_ITEM_BYTES')
				// the rules of the server's OpValidator::cleanPut: a z key of ZOrder, ULIDs
				assert.ok(isValidKey(o.p.z), 'z ' + o.p.z)
				assert.ok(ULID_RE.test(o.id) && (o.p.parent === null || ULID_RE.test(o.p.parent)), 'ids')
			}
			const kinds = {}
			for (const o of ops) {
				const k = o.p.data?.kind ?? o.t
				kinds[k] = (kinds[k] ?? 0) + 1
			}
			counts.set(b.title, kinds)
		}
		assert.deepEqual(counts.get('Deutsche Geschichte seit 1945'), { frame: 1, chPeriod: 3, chEvent: GERMAN_HISTORY.length })
		assert.equal(GERMAN_HISTORY.length, 40)
		assert.deepEqual(counts.get('Herbst 1989'), { frame: 1, chPeriod: 1, chEvent: AUTUMN_1989.length })
		assert.equal(AUTUMN_1989.length, 16)
		assert.deepEqual(counts.get('Website-Relaunch'), { frame: 1, tlBar: 7, tlMilestone: 2, connector: 2 })
		const plan = websiteRelaunch()
		assert.ok(checkTimeline(plan.items[0].data.tl))
		assert.equal(Object.keys(plan.items[0].data.lanes).length, 5)
		// the snapshot the E2E scenario seeds is what the fixture builds now (node dev/e2e/fixtures/boards6b.mjs --write)
		assert.deepEqual(JSON.parse(fs.readFileSync(SNAPSHOT, 'utf8')), JSON.parse(JSON.stringify(snapshot())))
		const wall = germanHistory().items.find((i) => i.data?.text === 'Mauerfall')
		assert.deepEqual([wall.data.evKind, wall.data.src, isImageUri(wall.data.img.join(''))], ['image', MAUERFALL_SRC, true])
	})
})

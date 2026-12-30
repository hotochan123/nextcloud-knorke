/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 547, design round 6b step 6: one row of cards on each side of
 * the line, compact cards in dense spots, the frame wider and never higher,
 * on the test boards of dev/e2e/fixtures/boards6b.mjs.
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import {
	BOTTOM_PAD, BRACKET_STEP, CARD_H, COMPACT_H, COMPACT_W, EDGE, EV_ABOVE, EV_BELOW_ROWS, FLOOR_GAP, TOP_LEGEND, alwaysAbove, cardSize, denseIds, layoutOps, lineYOf, pav,
} from '../../../src/model/chronoFrame.js'
import { chronoViews, denseEvents, eventCardOf } from '../../../src/model/chronoView.js'
import { applyPatch } from '../../../src/model/paths.js'
import { menuEntries } from '../../../src/components/contextbar.js'
import { COMPACT_ICON, COMPACT_ICON_Y, COMPACT_PAD, COMPACT_TITLE, COMPACT_LINE, stemPoints } from '../../../src/scene/nodes/chronoParts.js'
import { shape as shapeSpec, shapeTextBox } from '../../../src/scene/nodes/shape.js'
import { TODAY, autumn1989, germanHistory } from '../../../dev/e2e/fixtures/boards6b.mjs'

class Node {
	constructor(a = {}) {
		this.attrs = { ...a }
		this.kids = []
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

function modelOf(items) {
	const map = new Map(items.map((i) => [i.id, i]))
	return { items, has: (id) => map.has(id), get: (id) => map.get(id), childrenOf: (id) => items.filter((i) => i.parent === id).map((i) => i.id), abs: (id) => ({ ...map.get(id), r: 0 }) }
}

function board(build) {
	const b = build()
	const m = modelOf(b.items)
	return { ...b, m, f: m.get(b.id), views: chronoViews(m, b.id, { today: TODAY, lang: 'de' }) }
}

/** Every event's card in the frame: side, rectangle, its point's x, its stem (in the frame). */
function cardsOf({ items, views }) {
	return items.filter((i) => i.data?.kind === 'chEvent').map((i) => {
		const v = views.items.get(i.id)
		return {
			id: i.id, text: i.data.text, at: i.data.at, below: v.below, compact: v.compact,
			x: i.x + v.card.x, y: i.y + v.card.y, w: v.card.w, h: v.card.h, px: i.x + v.point.x,
			stem: stemPoints(v).map((q) => ({ x: i.x + q.x, y: i.y + q.y })),
		}
	})
}

const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y

/** Whether the segment p–q crosses the inside of the rectangle r (Liang–Barsky). */
function crosses(p, q, r) {
	let t0 = 0
	let t1 = 1
	const dx = q.x - p.x
	const dy = q.y - p.y
	for (const [pp, qq] of [[-dx, p.x - r.x], [dx, r.x + r.w - p.x], [-dy, p.y - r.y], [dy, r.y + r.h - p.y]]) {
		if (pp === 0) {
			if (qq <= 0) return false
			continue
		}
		const t = qq / pp
		if (pp < 0) t0 = Math.max(t0, t)
		else t1 = Math.min(t1, t)
		if (t0 >= t1) return false
	}
	return t1 - t0 > 1e-9
}

/** Whether two segments cross (touching ends do not count). */
function segCross(a, b, c, d) {
	const o = (p, q, r) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x))
	return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0
}

describe('job 547 AK1, job 564 AK1: the height', () => {
	test('(job 564) the line off the middle: "Deutsche Geschichte" 521 high (job 626: three levels of brackets), "Herbst 1989" by the same rule and at most 412; both even', () => {
		const dg = board(germanHistory)
		assert.equal(dg.f.data.ch.scale, 'even')
		const up = TOP_LEGEND + 165 + EV_ABOVE
		assert.equal(dg.f.h, up + EV_BELOW_ROWS + BRACKET_STEP + CARD_H + BOTTOM_PAD)
		assert.equal(dg.f.h, 521)
		assert.deepEqual(dg.f.data.chLine, { y: up, h: 521 })
		assert.equal(lineYOf(dg.f.data, dg.f.h), 285)
		const hb = board(autumn1989)
		assert.equal(hb.f.data.ch.scale, 'even')
		const below = Math.max(...cardsOf(hb).filter((c) => c.below).map((c) => c.h))
		const hbUp = TOP_LEGEND + 78 + EV_ABOVE
		assert.equal(hb.f.h, hbUp + EV_BELOW_ROWS + below + BOTTOM_PAD)
		assert.ok(hb.f.h <= 412, String(hb.f.h))
		assert.equal(lineYOf(hb.f.data, hb.f.h), 198)
	})
})

describe('job 547 AK2, AK3: one row on each side, stems', () => {
	for (const build of [germanHistory, autumn1989]) {
		test(build.name + ': one row each side, in the order of the points, 12 apart, inside the frame; no stem crosses a card or a stem', () => {
			const b = board(build)
			const line = lineYOf(b.f.data, b.f.h)
			const cards = cardsOf(b)
			for (const below of [false, true]) {
				const row = cards.filter((c) => c.below === below).sort((p, q) => p.px - q.px || p.x - q.x)
				for (const c of row) {
					if (below) assert.equal(c.y, line + EV_BELOW_ROWS + (build === germanHistory ? BRACKET_STEP : 0), c.text)
					else assert.equal(Math.round((c.y + c.h) * 100) / 100, line - EV_ABOVE, c.text)
					assert.ok(c.x >= EDGE - 1e-6 && c.x + c.w <= b.f.w - EDGE + 0.01, c.text + ' inside the frame')
				}
				for (let i = 1; i < row.length; i++) {
					assert.ok(row[i].x >= row[i - 1].x + row[i - 1].w + FLOOR_GAP - 0.02, row[i - 1].text + ' | ' + row[i].text)
				}
			}
			for (const a of cards) {
				for (const c of cards) {
					if (a === c) continue
					assert.ok(!overlap(a, c), a.text + ' over ' + c.text)
					for (let k = 1; k < a.stem.length; k++) {
						assert.ok(!crosses(a.stem[k - 1], a.stem[k], c), 'the stem of ' + a.text + ' crosses ' + c.text)
						if (a.below !== c.below) continue
						for (let l = 1; l < c.stem.length; l++) assert.ok(!segCross(a.stem[k - 1], a.stem[k], c.stem[l - 1], c.stem[l]), a.text + ' × ' + c.text)
					}
				}
			}
		})
	}
})

describe('job 547 AK4: compact cards in dense spots', () => {
	test('denseIds: 4 points 35 apart are dense; 3, or a gap of 36, are not', () => {
		const pts = (xs) => xs.map((x, i) => ({ id: 'p' + i, x }))
		assert.deepEqual([...denseIds(pts([0, 35, 70, 105]))].sort(), ['p0', 'p1', 'p2', 'p3'])
		assert.equal(denseIds(pts([0, 35, 70])).size, 0)
		assert.equal(denseIds(pts([0, 36, 72, 108])).size, 0)
		assert.deepEqual([...denseIds(pts([0, 35, 70, 105, 500]))].sort(), ['p0', 'p1', 'p2', 'p3'])
		assert.deepEqual([cardSize({ evKind: 'card' }, true).w, cardSize({ evKind: 'card' }, true).h], [COMPACT_W, COMPACT_H])
		assert.equal(cardSize({ evKind: 'big' }, true).w, 248, 'a key event keeps its size')
		assert.equal(cardSize({ evKind: 'point' }, true).w, 160, 'a point keeps its size')
	})

	test('"Herbst 1989": 30 Sept.–18 Oct. and 4–13 Nov. compact (not the Mauerfall), the others not; view and layout agree', () => {
		const b = board(autumn1989)
		const compact = cardsOf(b).filter((c) => c.compact).map((c) => c.at).sort()
		assert.deepEqual(compact, ['1989-09-30', '1989-10-07', '1989-10-09', '1989-10-16', '1989-10-18', '1989-11-04', '1989-11-07', '1989-11-08', '1989-11-10', '1989-11-13'])
		for (const c of cardsOf(b)) {
			if (c.compact) assert.deepEqual([c.w, c.h], [COMPACT_W, COMPACT_H], c.text)
			else assert.notEqual(c.w, COMPACT_W, c.text)
		}
		assert.deepEqual([...denseEvents(b.m, b.id, TODAY)].sort(), [...compact.map((at) => b.items.find((i) => i.data?.at === at && i.data.kind === 'chEvent').id), b.items.find((i) => i.data?.text === 'Mauerfall').id].sort())
		// the layout sized each box for the card the view draws: nothing would move on the next layout (job 569: laid as before it)
		const again = layoutOps(b.m, b.id, { today: TODAY, widen: false })
		assert.deepEqual(again.ops, [])
	})
})

describe('job 547 AK5: a new event moves its neighbours aside only', () => {
	test('"Herbst 1989" + an event on 7 Nov 1989: no card changes its side or y, only x; the inverse restores all', () => {
		const b = autumn1989()
		const m = modelOf(b.items)
		// (job 569) the rows of a line laid as before job 569: it does not widen
		const r = layoutOps(m, b.id, { today: TODAY, add: { kind: 'chEvent', at: '1989-11-07', side: 'auto', w: 184, h: 142, data: { text: 'Neu' } }, widen: false })
		assert.ok(!r.error)
		assert.ok(r.added)
		const after = structuredClone(b.items)
		for (const op of r.ops) applyPatch(after.find((i) => i.id === op.id), op.p)
		const fb = b.items.find((i) => i.id === b.id)
		const fa = after.find((i) => i.id === b.id)
		for (const it of b.items.filter((i) => i.data?.kind === 'chEvent')) {
			const a = after.find((i) => i.id === it.id)
			assert.equal(a.data.side, it.data.side, it.data.text)
			// its card in the same row: the same height of the box, from the line (which stays in the world)
			assert.equal(a.h, it.h, it.data.text)
			const near = (x, y) => Math.abs(x - y) < 0.02
			const lineW = fb.y + lineYOf(fb.data, fb.h)
			assert.ok(near(fa.y + lineYOf(fa.data, fa.h), lineW))
			assert.ok(near(it.data.side === 'below' ? fa.y + a.y : fa.y + a.y + a.h, lineW), it.data.text)
		}
		for (const op of r.ops) {
			if (op.id === b.id) continue
			assert.ok(!('data.side' in op.p), 'no side changes: ' + op.id)
		}
		const back = structuredClone(after)
		for (const op of r.inverse) applyPatch(back.find((i) => i.id === op.id), op.p)
		assert.deepEqual(back, b.items)
	})
})

describe('job 547 AK6: key events and picture cards always above', () => {
	test('a key event stored below lies above after the layout; ch-flip only for other events', () => {
		const items = [{ id: 'f', t: 'frame', x: 0, y: 0, w: 1056, h: 420, parent: null, data: { title: 'T', ch: { start: '2000', unit: 'year', scale: 'even', v: 2 } }, style: {} },
			{ id: 'k', t: 'shape', x: 0, y: 0, w: 248, h: 120, parent: 'f', data: { kind: 'chEvent', at: '2004', side: 'below', evKind: 'big', text: 'Key' }, style: {} }]
		const r = layoutOps(modelOf(items), 'f', { today: TODAY })
		const p = r.ops.find((o) => o.id === 'k').p
		assert.equal(p['data.side'], 'above')
		assert.equal(r.inverse.find((o) => o.id === 'k').p['data.side'], 'below')
		assert.ok(alwaysAbove('big') && alwaysAbove('image') && !alwaysAbove('card') && !alwaysAbove('point'))
		const sh = { ids: ['id1'], count: 1, types: new Set(['shape']), fields: ['data.text'], mixed: [], canConnect: true, box: null, unlocked: 1, kind: 'chEvent' }
		assert.ok(menuEntries(sh, 'id1', { chEvent: { locked: false, evKind: 'card' } }).includes('ch-flip'))
		assert.ok(!menuEntries(sh, 'id1', { chEvent: { locked: false, evKind: 'big' } }).includes('ch-flip'))
		assert.ok(!menuEntries(sh, 'id1', { chEvent: { locked: false, evKind: 'image' } }).includes('ch-flip'))
	})
})

describe('job 547 AK7: wider, never higher', () => {
	const frame = (h = 420) => ({ id: 'f', t: 'frame', x: 0, y: 0, w: 96 + 12 * 80, h, parent: null, data: { title: 'T', ch: { start: '2000', unit: 'year', scale: 'even', v: 2 } }, style: {} })
	const event = (id, at, side = 'above') => ({ id, t: 'shape', x: 0, y: 0, w: 184, h: 142, parent: 'f', data: { kind: 'chEvent', at, side, text: id }, style: {} })

	test('12 cards on 12 days in a row: the frame grows wider by whole units, its height that of one row each side', () => {
		const items = [frame(), ...Array.from({ length: 12 }, (_, i) => event('e' + i, `2010-03-${String(i + 1).padStart(2, '0')}`, i % 2 ? 'below' : 'above'))]
		// (job 569) the room of fanned cards, as laid before job 569 (today the line widens: chronoEvenStems)
		const r = layoutOps(modelOf(items), 'f', { today: TODAY, widen: false })
		assert.ok(r.w > 96 + 12 * 80, 'wider: ' + r.w)
		assert.equal((r.w - 96) % 80, 0, 'whole units')
		assert.equal(r.h, 360, 'one row of compact cards each side: ' + r.h)
	})

	test('a chronology of old floors shrinks to its rows on its next change; a note in it stays inside and in its world place', () => {
		const items = [frame(1400), event('a', '2004'), event('b', '2004-02-01'), { id: 'n', t: 'sticky', x: 100, y: 500, w: 100, h: 100, parent: 'f', data: {}, style: {} }]
		items[1].y = 100
		items[2].y = 300
		const r = layoutOps(modelOf(items), 'f', { today: TODAY, drop: new Set(['b']) })
		const after = structuredClone(items)
		for (const op of r.ops) applyPatch(after.find((i) => i.id === op.id), op.p)
		const f = after[0]
		const n = after.find((i) => i.id === 'n')
		assert.ok(f.h < 1400 && f.h >= 360, String(f.h))
		assert.equal(f.y + lineYOf(f.data, f.h), 700, 'the line stays in the world')
		assert.deepEqual([f.x + n.x, f.y + n.y], [100, 500], 'the note keeps its world place')
		assert.ok(n.y >= 0 && n.y + n.h <= f.h, 'the note inside')
	})

	test('pav: a row keeps its order, each card as near as it can; clamped at both ends', () => {
		const row = pav([{ want: 0, w: 10 }, { want: 0, w: 10 }, { want: 0, w: 10 }], 2)
		assert.deepEqual(row.map((c) => c.x), [-12, 0, 12])
		assert.deepEqual(pav([{ want: 0, w: 10 }, { want: 0, w: 10 }], 2, 5).map((c) => c.x), [5, 17])
		assert.deepEqual(pav([{ want: 100, w: 10 }, { want: 100, w: 10 }], 2, 0, 50).map((c) => c.x), [28, 40])
	})
})

describe('job 547 AK8: the compact card as drawn', () => {
	test('140 × 64, radius 8, symbol 14 at (10, 9), date 12 #5c5f63, title 13 bold in up to two lines', () => {
		const b = board(autumn1989)
		const ev = b.items.find((i) => i.data?.text === 'Kohl in Berlin')
		const v = b.views.items.get(ev.id)
		assert.equal(v.compact, true)
		assert.deepEqual([v.card.w, v.card.h], [140, 64])
		const e = shapeSpec.build(ctx, ev, { ...b.m.abs(ev.id), plan: v }, 0, false)
		const texts = e.parts.chrono.texts
		const date = texts.find((t) => t.attrs.text === v.date)
		const title = texts.find((t) => t.attrs.text === v.title)
		assert.deepEqual([date.attrs.fontSize, date.attrs.fill, date.attrs.y], [12, '#5c5f63', v.card.y + COMPACT_ICON_Y])
		assert.equal(date.attrs.x, v.card.x + COMPACT_PAD + COMPACT_ICON + 6)
		assert.deepEqual([title.attrs.fontSize, title.attrs.fontStyle, title.attrs.wrap, title.attrs.height], [COMPACT_TITLE, 'bold', 'word', 2 * COMPACT_LINE])
		assert.equal(title.attrs.x, v.card.x + COMPACT_PAD)
		assert.ok(title.attrs.y + title.attrs.height <= v.card.y + v.card.h - 8 + 1e-9, 'inside the card')
		assert.deepEqual([COMPACT_PAD, COMPACT_ICON, COMPACT_ICON_Y], [10, 14, 9])
	})
})

describe('job 547 round 1: the text editor of an event lies on its card', () => {
	test('a compact card moved aside and a full card: the editor box is the card below its date line, not the whole box', () => {
		const b = board(autumn1989)
		for (const text of ['Modrow Ministerpräsident', 'Brandenburger Tor', 'Erste Montagsdemo']) {
			const ev = b.items.find((i) => i.data?.text === text)
			const v = b.views.items.get(ev.id)
			const card = eventCardOf(b.m, ev.id, TODAY)
			assert.deepEqual(card, v.card, text)
			const box = shapeTextBox(ev, b.m.abs(ev.id), ev.data.text, card)
			assert.deepEqual([box.x, box.w, box.y, box.h], [v.card.x, v.card.w, v.card.y + 20, v.card.h - 20], text)
			assert.ok(box.fontSize <= 20, text + ': ' + box.fontSize)
		}
		const moved = b.items.find((i) => i.data?.text === 'Modrow Ministerpräsident')
		assert.ok(moved.w > 400, 'its box reaches far beyond its card')
		assert.equal(eventCardOf(b.m, b.id, TODAY), null, 'no event')
	})
})

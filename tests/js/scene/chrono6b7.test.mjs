/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 549, design round 6b step 7 (D3): the scale "lens" (With
 * magnifier). Dense spots are stretched 2 to 8 times over whole years or
 * weeks; the magnifiers are computed from the events (lensOf), never stored,
 * and drawn as a grey area with its name, dashed borders with a gap around
 * the band and a break sign at the top, with a finer axis inside. On the test
 * boards of dev/e2e/fixtures/boards6b.mjs.
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { CH_SCALES, checkChrono, dateAt, lensLevel, lensTicks, lensUnits, snapAt, ticks, xOf } from '../../../src/model/chrono.js'
import { EDGE, chronoLine, layoutOps, lensOf, snapDrag, lineYOf, storedCh } from '../../../src/model/chronoFrame.js'
import { chronoViews, denseEvents } from '../../../src/model/chronoView.js'
import { endRoom, extendPlan } from '../../../src/model/chronoEdit.js'
import { applyPatch } from '../../../src/model/paths.js'
import { buildChrono } from '../../../src/scene/nodes/frame.js'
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

function board(build, scale) {
	const b = build({ scale })
	const m = modelOf(b.items)
	return { ...b, m, f: m.get(b.id), views: chronoViews(m, b.id, { today: TODAY, lang: 'de' }) }
}

function cardsOf({ items, views }) {
	return items.filter((i) => i.data?.kind === 'chEvent').map((i) => {
		const v = views.items.get(i.id)
		return { id: i.id, text: i.data.text, ek: v.ek, x: i.x + v.card.x, y: i.y + v.card.y, w: v.card.w, h: v.card.h, px: i.x + v.point.x }
	})
}

const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y

/** Every node of a built group, depth first. */
function nodes(n, out = []) {
	out.push(n)
	for (const k of n.kids ?? []) nodes(k, out)
	return out
}

/** The segments a sceneFunc draws (moveTo … lineTo). */
function segments(shape) {
	const segs = []
	let at = null
	const c = {
		beginPath() {},
		moveTo(x, y) { at = { x, y } },
		lineTo(x, y) { segs.push([at, { x, y }]); at = { x, y } },
		strokeShape() {},
		fillShape() {},
		arc() {},
		setAttr() {},
		fillText() {},
	}
	shape.attrs.sceneFunc(c, shape)
	return segs
}

function built(b) {
	const v = b.views.items.get(b.id)
	const out = {}
	const g = buildChrono(ctx, b.f, b.f.w, b.f.h, TODAY, [], v, out)
	return { g, out, v, all: nodes(g) }
}

describe('job 549 AK1, AK2: the magnifiers of the test boards', () => {
	test('"Deutsche Geschichte": one magnifier 1989–1990, k = 6', () => {
		const b = board(germanHistory, 'lens')
		assert.deepEqual(chronoLine(b.m, b.id).lens, [{ a: '1989', b: '1991', k: 6 }])
	})
	test('"Herbst 1989": 25 Sept.–23 Oct. k = 6 and 30 Oct.–20 Nov. k = 8 (Monday to Monday)', () => {
		const b = board(autumn1989, 'lens')
		assert.deepEqual(chronoLine(b.m, b.id).lens, [{ a: '1989-09-25', b: '1989-10-23', k: 6 }, { a: '1989-10-30', b: '1989-11-20', k: 8 }])
	})
	test('none on "Even" and "Logarithmic"; the dense spots found without the magnifier', () => {
		const ch = { start: '1989-09-01', unit: 'month', scale: 'even' }
		assert.deepEqual(lensOf(ch, [{ id: 'a', at: '1989-10-01', data: {} }]).lens, [])
		const b = board(autumn1989, 'lens')
		const e = board(autumn1989, 'even')
		assert.deepEqual([...denseEvents(b.m, b.id, TODAY)].sort(), [...denseEvents(e.m, e.id, TODAY)].sort(), 'the same compact cards')
	})
	test('two overlapping spots become one; k at least 2, at most 8; a pure function of the dates', () => {
		const ch = { start: '2000', unit: 'year', scale: 'lens' }
		// four events in a week each, two weeks apart on a year line: one spot of 4 + one of 4 in the same year
		const evs = ['2005-01-01', '2005-01-03', '2005-01-05', '2005-01-07', '2005-06-01', '2005-06-03', '2005-06-05', '2005-06-07']
			.map((at, i) => ({ id: 'e' + i, at, data: {} }))
		const r = lensOf(ch, evs)
		assert.deepEqual(r.lens.map((l) => [l.a, l.b]), [['2005', '2006']])
		// 8 compact cards: (8 × 152) / 2 / 80 = 7.6 → 8
		assert.equal(r.lens[0].k, 8)
		assert.deepEqual(lensOf(ch, [...evs].reverse()).lens, r.lens, 'the order of the children does not matter')
		const four = evs.slice(0, 4)
		// 4 × 152 / 2 / 80 = 3.8 → 4
		assert.equal(lensOf(ch, four).lens[0].k, 4)
		const wide = { start: '2000', unit: 'year', scale: 'lens' }
		const spread = ['2005-01-01', '2005-02-15', '2005-04-01', '2005-05-15'].map((at, i) => ({ id: 's' + i, at, data: {} }))
		assert.equal(lensOf(wide, spread).lens[0].k, 4)
	})
})

describe('job 549 AK3: the line with magnifiers', () => {
	const ch = { start: '1945', unit: 'year', scale: 'lens', v: 2, lens: [{ a: '1989', b: '1991', k: 6 }] }
	const even = { start: '1945', unit: 'year', scale: 'even', v: 2 }
	test('a date after the magnifier lies (k − 1) · its width further right; before it as even', () => {
		assert.equal(xOf(ch, '1970', 7000, TODAY), xOf(even, '1970', 7000, TODAY))
		assert.equal(xOf(ch, '1989', 7000, TODAY), xOf(even, '1989', 7000, TODAY))
		assert.equal(xOf(ch, '2020-03-22', 7000, TODAY) - xOf(even, '2020-03-22', 7000, TODAY), 5 * 2 * 80)
		assert.equal(xOf(ch, '1990', 7000, TODAY) - xOf(ch, '1989', 7000, TODAY), 6 * 80, 'a year inside is k units wide')
	})
	test('dateAt inverts xOf: whole days inside (a year line reads days there), whole years outside', () => {
		for (const d of ['1989-11-09', '1990-10-03', '1989-01-01', '1990-12-31']) assert.equal(dateAt(ch, xOf(ch, d, 7000, TODAY), 7000, TODAY), d, d)
		for (const d of ['1970', '2001']) assert.equal(dateAt(ch, xOf(ch, d, 7000, TODAY), 7000, TODAY), d, d)
		assert.equal(snapAt(ch, xOf(ch, '1989-11-09', 7000, TODAY), 7000, TODAY), '1989-11-09', 'snap to the day in a magnifier')
	})
	test('a month line: the stretch and its inverse on whole days', () => {
		const m = { start: '1989-09-01', unit: 'month', scale: 'lens', v: 2, lens: [{ a: '1989-09-25', b: '1989-10-23', k: 6 }, { a: '1989-10-30', b: '1989-11-20', k: 8 }] }
		for (const d of ['1989-09-04', '1989-10-09', '1989-10-27', '1989-11-09', '1989-12-22']) assert.equal(dateAt(m, xOf(m, d, 2000, TODAY), 2000, TODAY), d, d)
	})
	test('without lens a "lens" line is even (an older client, or no dense spot)', () => {
		const bare = { start: '1945', unit: 'year', scale: 'lens', v: 2 }
		for (const d of ['1970', '1989-11-09', '2020']) assert.equal(xOf(bare, d, 7000, TODAY), xOf(even, d, 7000, TODAY))
		assert.deepEqual(lensUnits(bare), [])
	})
})

describe('job 549 AK4: the test boards with the magnifier', () => {
	test('"Deutsche Geschichte": the dates after 1990 lie 800 further right, the frame reaches its content, as high as even', () => {
		const e = board(germanHistory, 'even')
		const l = board(germanHistory, 'lens')
		assert.equal(l.f.h, e.f.h)
		const after = l.items.find((i) => i.data?.text === 'Erster Lockdown')
		const before = e.items.find((i) => i.data?.text === 'Erster Lockdown')
		assert.equal(l.views.items.get(after.id).point.x + after.x - (e.views.items.get(before.id).point.x + before.x), 800)
		const cards = cardsOf(l)
		assert.ok(Math.max(...cards.map((c) => c.x + c.w)) + EDGE <= l.f.w + 0.5, 'every card inside')
		assert.ok(l.f.w >= e.f.w)
	})
	for (const [name, build] of [['Deutsche Geschichte', germanHistory], ['Herbst 1989', autumn1989]]) {
		test(`"${name}": no two cards overlap, not higher than even`, () => {
			const l = board(build, 'lens')
			const cards = cardsOf(l)
			for (const a of cards) for (const c of cards) if (a !== c) assert.ok(!overlap(a, c), a.text + ' / ' + c.text)
			assert.ok(l.f.h <= board(build, 'even').f.h)
		})
	}
	test('"Deutsche Geschichte": no stem longer than 110 aside (key events and picture cards no worse than even)', () => {
		const l = cardsOf(board(germanHistory, 'lens'))
		const e = new Map(cardsOf(board(germanHistory, 'even')).map((c) => [c.text, c]))
		for (const c of l) {
			const d = Math.abs(c.x + c.w / 2 - c.px)
			if (c.ek === 'big' || c.ek === 'image') {
				const o = e.get(c.text)
				assert.ok(d <= Math.max(110, Math.abs(o.x + o.w / 2 - o.px)) + 0.01, c.text + ' ' + d)
			} else assert.ok(d <= 110, c.text + ' ' + d)
		}
	})
	test('the stored data.ch never holds the magnifiers (the server would refuse it)', () => {
		for (const build of [germanHistory, autumn1989]) {
			const l = board(build, 'lens')
			assert.equal('lens' in l.f.data.ch, false)
			assert.equal(checkChrono(l.f.data.ch), true)
			for (const op of l.ops) assert.ok(!JSON.stringify(op).includes('"lens":['), 'no op carries lens')
		}
		assert.deepEqual(storedCh({ start: '1', unit: 'year', scale: 'lens', lens: [] }), { start: '1', unit: 'year', scale: 'lens' })
	})
})

describe('job 549 AK5, AK6: the magnifier as drawn', () => {
	test('one grey area #e0e0dd at 42 % from y 2 to H − 2 and its name per magnifier', () => {
		const b = board(germanHistory, 'lens')
		const { all, v } = built(b)
		const areas = all.filter((n) => n.attrs.name === 'knorke-lens')
		assert.equal(areas.length, 1)
		assert.deepEqual([areas[0].attrs.fill, areas[0].attrs.opacity, areas[0].attrs.y, areas[0].attrs.height], ['#e0e0dd', 0.42, 2, b.f.h - 4])
		assert.deepEqual([areas[0].attrs.x, areas[0].attrs.width], [v.lenses[0].x0, v.lenses[0].x1 - v.lenses[0].x0])
		assert.equal(v.lenses[0].x1 - v.lenses[0].x0, 960, '2 years × 80 × 6')
		const names = all.filter((n) => n instanceof Text && n.attrs.text === 'Magnifier · 6× stretched')
		assert.equal(names.length, 1)
		assert.deepEqual([names[0].attrs.fontSize, names[0].attrs.fontStyle, names[0].attrs.fill], [12, 'bold', '#5c5f63'])
	})
	test('the borders: dashed 4/4, 1 screen px, #6f6f6d at 70 %, never between line − 22 and line + 22 (also on a period)', () => {
		for (const build of [germanHistory, autumn1989]) {
			const b = board(build, 'lens')
			const { all, v } = built(b)
			const border = all.find((n) => n.attrs.name === 'knorke-lens-border')
			assert.deepEqual([border.attrs.dash, border.attrs.strokeWidth, border.attrs.strokeScaleEnabled, border.attrs.stroke, border.attrs.opacity], [[4, 4], 1, false, '#6f6f6d', 0.7])
			const segs = segments(border)
			assert.equal(segs.length, 2 * 2 * v.lenses.length, 'two pieces per border')
			const y = lineYOf(b.f.data, b.f.h)
			for (const [p, q] of segs) {
				const lo = Math.min(p.y, q.y)
				const hi = Math.max(p.y, q.y)
				assert.ok(hi <= y - 22 || lo >= y + 22, `segment ${lo}…${hi} crosses the band at ${y}`)
				assert.ok(lo >= 22 && hi <= b.f.h - 4)
			}
		}
	})
	test('a break sign "//" on a white square of 16 at y 14 at each border', () => {
		const b = board(autumn1989, 'lens')
		const { all } = built(b)
		const breaks = all.filter((n) => n.attrs.name === 'knorke-lens-break')
		assert.equal(breaks.length, 4)
		for (const s of breaks) {
			const segs = segments(s)
			assert.equal(segs.length, 2)
			for (const [p, q] of segs) assert.deepEqual([Math.min(p.y, q.y), Math.max(p.y, q.y)], [14 - 6, 14 + 6])
			assert.equal(s.attrs.strokeWidth, 1.5)
		}
		assert.equal(all.filter((n) => n instanceof Rect && n.attrs.fill === '#ffffff' && n.attrs.width === 16 && n.attrs.y === 14 - 8).length, 4)
	})
	test('the axis inside: quarters in 1989–1990 (k = 6), weeks in the magnifiers of a month line; outside as before', () => {
		const ch = { start: '1945', unit: 'year', scale: 'lens', v: 2, lens: [{ a: '1989', b: '1991', k: 6 }] }
		const tk = ticks(ch, 7000, TODAY)
		const inside = tk.filter((t) => t.x >= xOf(ch, '1989', 7000, TODAY) && t.x < xOf(ch, '1991', 7000, TODAY))
		assert.deepEqual(inside.map((t) => t.date), ['1989-01-01', '1989-04-01', '1989-07-01', '1989-10-01', '1990-01-01', '1990-04-01', '1990-07-01', '1990-10-01'])
		assert.ok(inside.every((t) => t.major), 'a quarter starts a month')
		assert.deepEqual(inside.filter((t) => /^\d{4}$/.test(t.text)).map((t) => t.text), ['1989', '1990'], 'the years bold')
		assert.ok(tk.some((t) => t.date === '1991'), 'the year after it as before')
		assert.equal(lensLevel(80 * 6 / 365.2425), 'q')
		assert.equal(lensLevel(80 * 6 * 12 / 365.2425), 'w')
		const m = { start: '1989-09-01', unit: 'month', lens: [] }
		const w = lensTicks(m, { a: '1989-10-30', b: '1989-11-20', k: 8 }, 'de')
		assert.deepEqual(w.map((t) => t.date), ['1989-10-30', '1989-11-01', '1989-11-06', '1989-11-13'], 'Mondays and the first of the month')
		assert.deepEqual([w[0].text, w[2].text, w[3].text], ['30.', '6.', '13.'])
		assert.match(w[1].text, /^Nov/, 'the month short (its name from Intl)')
		assert.equal(w.find((t) => t.date === '1989-11-01').major, true)
	})
	test('the axis labels come from the ticks (their own short text)', () => {
		const b = board(germanHistory, 'lens')
		const { out } = built(b)
		const texts = nodes(out.labels).filter((n) => n instanceof Text).map((n) => n.attrs.text)
		assert.ok(texts.includes('1990'))
		assert.ok(!texts.some((t) => /^\d{1,2}\.? \w+\.? 1989$/.test(t)), 'no long date in the magnifier')
	})
})

describe('job 549 AK7: computed after a release, never while dragging (F16)', () => {
	test('a dragged event of the magnifier snaps on the stored line; layoutOps with its new date moves the magnifier', () => {
		const b = board(autumn1989, 'lens')
		const ev = b.items.find((i) => i.data?.text === 'Honecker tritt zurück')
		const line0 = chronoLine(b.m, b.id)
		const a = b.m.abs(ev.id)
		const r = snapDrag(b.m, ev, { x: a.x + 300, y: a.y, w: a.w, h: a.h }, TODAY)
		assert.deepEqual(chronoLine(b.m, b.id).lens, line0.lens, 'the magnifiers stay while dragging')
		assert.ok(r.at > '1989-10-18')
		// released: one more event in the second spot, out of the first: the first has only 4 left, still a spot; dates move
		const lay = layoutOps(b.m, b.id, { today: TODAY, dates: new Map([[ev.id, { at: '1989-12-28' }]]) })
		const items = b.items.map((i) => structuredClone(i))
		const m2 = modelOf(items)
		for (const op of lay.ops) applyPatch(m2.get(op.id), op.p)
		assert.notDeepEqual(chronoLine(m2, b.id).lens, line0.lens, 'recomputed from the dates after the release')
		assert.ok(!lay.ops.some((op) => op.p['data.ch'] && 'lens' in op.p['data.ch']))
	})
})

describe('job 549 AK9: the scales', () => {
	test('even, lens, log; "magnifier" is no scale', () => {
		assert.deepEqual([...CH_SCALES], ['even', 'lens', 'log'])
		assert.equal(checkChrono({ start: '2016', unit: 'year', scale: 'lens' }), true)
		assert.equal(checkChrono({ start: '2016', unit: 'year', scale: 'magnifier' }), false)
		assert.equal(checkChrono({ start: '2016', unit: 'year', scale: 'lens', lens: [] }), false, 'the magnifiers are never stored')
	})
})

describe('job 549 round 1: hits and the date field on the line with its magnifiers', () => {
	test('a click near the left edge of each card and on each point of "Herbst 1989" with magnifiers hits its event (SceneModel)', async () => {
		const { SceneModel } = await import('../../../src/model/SceneModel.js')
		const b = board(autumn1989, 'lens')
		const m = new SceneModel()
		m.load(b.items.map((it, i) => ({ group: null, lock: null, ...it, r: 0, z: it.z ?? 'i' + i })))
		for (const c of cardsOf(b)) {
			// world coordinates: the frame moved when its height was laid out
			const ab = m.abs(c.id)
			const v = b.views.items.get(c.id)
			assert.equal(m.hitTest(ab.x + v.card.x + 4, ab.y + v.card.y + v.card.h / 2, 0), c.id, c.text + ': its card')
			// inside its box, on the side of its card (as the job 528 test of the point)
			const py = v.below ? ab.y + v.point.y + 1 : ab.y + v.point.y - 1
			// (points closer than two hit radii share their spot, as on an even line: the upper one wins)
			if (v.gap >= 24) assert.equal(m.hitTest(ab.x + v.point.x, py, 0), c.id, c.text + ': its point')
		}
	})
	test('the picture field of the one selected event lies on its card while a file is dragged (ChronoController; job 645)', async () => {
		const { setupScene } = await import('./sceneHarness.mjs')
		const b = board(autumn1989, 'lens')
		const c = cardsOf(b).find((x) => x.text === 'Regierung tritt zurück')
		const h = setupScene(b.items.map((it, i) => ({ group: null, lock: null, ...it, r: 0, z: it.z ?? 'i' + i })))
		try {
			h.frame()
			h.scene.setSelection([c.id])
			h.frame()
			assert.equal(h.scene.stats().chronoUi?.field ?? null, null, 'no field without a drag')
			h.scene.chronoDragOver({ x: 5000, y: 5000 })
			h.frame()
			const f = h.scene.stats().chronoUi?.field
			assert.ok(f, 'the field shows')
			assert.equal(f.x, c.x, 'at the card\'s left edge')
			assert.equal(f.w, c.w, 'as wide as the card')
		} finally {
			h.restore()
		}
	})
})

describe('job 549 round 2: the ends of a line with magnifiers', () => {
	test('"‹ earlier" pulled in as far as it goes never puts the start after the first event (a stretched span counts once)', () => {
		const b = board(germanHistory, 'lens')
		const items = b.items.filter((i) => i.id === b.id || i.parent !== b.id || (i.data?.kind === 'chEvent' && /^19(89|90)/.test(i.data.at))).map((i) => structuredClone(i))
		const m = modelOf(items)
		const first = items.filter((i) => i.parent === b.id).map((i) => i.data.at).sort()[0]
		assert.ok(chronoLine(m, b.id).lens?.length > 0, 'a magnifier at the start')
		const room = endRoom(m, b.id, TODAY)
		const plan = extendPlan(m, b.id, 'left', room.left.min, TODAY)
		assert.ok(plan.ch.start <= first.slice(0, 4), plan.ch.start + ' after ' + first)
		const lay = layoutOps(m, b.id, { ...plan, today: TODAY })
		for (const op of lay.ops) applyPatch(m.get(op.id), op.p)
		assert.ok(m.get(b.id).data.ch.start <= first.slice(0, 4), 'stored start ' + m.get(b.id).data.ch.start)
		const r2 = endRoom(m, b.id, TODAY)
		assert.ok(r2.left.min === 0, 'no further in')
	})
})

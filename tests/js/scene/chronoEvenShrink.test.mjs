/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Job 617: a chronology "Even" follows its content. At every layout its unit gets the width its densest spot needs,
 * the first that fits of 80 · 1.1^i (never below 80 by itself, never a line longer than EVEN_W_MAX for it): a line
 * widened for a dense spot (job 569) gets narrower again when the spot is deleted or spread out.
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { assertFast } from '../timeLimit.mjs'
import { EVEN_W_MAX, STEM_MAX, chronoLine, evenStemsFit, layoutOps, storedLast, unitWidthFor } from '../../../src/model/chronoFrame.js'
import { lineEnd, padOf } from '../../../src/model/chrono.js'
import { chronoViews } from '../../../src/model/chronoView.js'
import { applyPatch } from '../../../src/model/paths.js'
import { TODAY, autumn1989, germanHistory } from '../../../dev/e2e/fixtures/boards6b.mjs'

function modelOf(items) {
	const map = new Map(items.map((i) => [i.id, i]))
	return { items, has: (id) => map.has(id), get: (id) => map.get(id), childrenOf: (id) => items.filter((i) => i.parent === id).map((i) => i.id), abs: (id) => ({ ...map.get(id), r: 0 }) }
}

function apply(items, ops) {
	const after = structuredClone(items)
	for (const op of ops) applyPatch(after.find((i) => i.id === op.id), op.p)
	return after
}

function cardsOf(items, id) {
	const views = chronoViews(modelOf(items), id, { today: TODAY, lang: 'de' })
	return items.filter((i) => i.parent === id && i.data?.kind === 'chEvent').map((i) => {
		const v = views.items.get(i.id)
		const c = { text: i.data.text, x: i.x + v.card.x, y: i.y + v.card.y, w: v.card.w, h: v.card.h, px: i.x + v.point.x }
		c.aside = v.ek === 'point' ? Math.abs(c.x - (c.px - 9)) : Math.abs(c.x + c.w / 2 - c.px)
		return c
	})
}

const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
const noOverlap = (cards) => { for (const a of cards) for (const c of cards) if (a !== c) assert.ok(!overlap(a, c), a.text + ' / ' + c.text) }
const frame = (w, ch, extra = {}) => ({ id: 'f', t: 'frame', x: 0, y: 0, w, h: 360, r: 0, parent: null, data: { title: 'T', ch: { scale: 'even', v: 2, ...ch }, ...extra }, style: {} })
const event = (id, at, side = 'above') => ({ id, t: 'shape', x: 0, y: 0, w: 184, h: 142, r: 0, parent: 'f', data: { kind: 'chEvent', at, side, text: id }, style: {} })
/** i with w = 80 · 1.1^i (six digits), else -1. */
const step = (w) => { for (let i = 0; i < 80; i++) if (Number((80 * 1.1 ** i).toPrecision(6)) === w) return i; return -1 }

function lineLen(items, id) {
	const f = items.find((i) => i.id === id)
	const line = chronoLine(modelOf(items), id)
	return lineEnd(line, f.w) + padOf(line)
}

function lay(items, id, o = {}) {
	const r = layoutOps(modelOf(items), id, { today: TODAY, ...o })
	assert.equal(r.error, undefined)
	const gone = o.drop ?? new Set()
	return { r, items: apply(items.filter((i) => !gone.has(i.id)), r.ops.filter((op) => !gone.has(op.id))) }
}

const eventsOf = (items, id) => items.filter((i) => i.parent === id && i.data?.kind === 'chEvent')
const evIn = (items, id) => eventsOf(items, id).map((i) => ({ id: i.id, at: i.data.at, data: i.data, side: i.data.side }))
const stable = (items, id) => assert.deepEqual(layoutOps(modelOf(items), id, { today: TODAY }).ops, [])

/** "Herbst 1989" laid today (1269.05 per month) and the ids of all but the first event of each month. */
function autumn() {
	const b = autumn1989({ widen: true })
	const seen = new Set()
	const drop = new Set()
	for (const e of eventsOf(b.items, b.id).sort((x, y) => (x.data.at < y.data.at ? -1 : 1))) {
		const m = e.data.at.slice(0, 7)
		if (seen.has(m)) drop.add(e.id)
		seen.add(m)
	}
	return { ...b, drop }
}

describe('job 617 AK1, AK3, AK4: the dense spot is deleted', () => {
	test('"Herbst 1989" with one event a month left gets narrower units, keeps its units and its left edge', () => {
		const b = autumn()
		const f0 = b.items.find((i) => i.id === b.id)
		assert.deepEqual(f0.data.chUnitW, { u: 'month', w: 1269.05 })
		assert.ok(b.drop.size >= 4)
		const n = (lineLen(b.items, b.id) - 96) / 1269.05
		const { items } = lay(b.items, b.id, { drop: b.drop })
		const f = items.find((i) => i.id === b.id)
		assert.equal(f.data.chUnitW.u, 'month')
		assert.ok(f.data.chUnitW.w < 1269.05 && step(f.data.chUnitW.w) >= 0, JSON.stringify(f.data.chUnitW))
		assert.ok(Math.abs(lineLen(items, b.id) - (96 + n * f.data.chUnitW.w)) <= 0.02, String(lineLen(items, b.id)))
		assert.equal(f.x, f0.x)
		const cards = cardsOf(items, b.id)
		noOverlap(cards)
		for (const c of cards) assert.ok(c.aside <= STEM_MAX + 0.01, `${c.text}: ${c.aside}`)
		stable(items, b.id)
	})

	test('exactly: the width fits, the step before does not; the same from 80, 1269.05 or 5000 per unit', () => {
		const b = autumn()
		const { items } = lay(b.items, b.id, { drop: b.drop })
		const f = items.find((i) => i.id === b.id)
		const w = f.data.chUnitW.w
		const line = { ...f.data.ch }
		delete line.fw
		assert.ok(evenStemsFit({ ...line, uw: w }, evIn(items, b.id)))
		if (step(w) > 0) assert.ok(!evenStemsFit({ ...line, uw: Number((80 * 1.1 ** (step(w) - 1)).toPrecision(6)) }, evIn(items, b.id)))
		const n = (lineLen(b.items, b.id) - 96) / 1269.05
		for (const from of [80, 5000]) {
			const other = structuredClone(b.items)
			const g = other.find((i) => i.id === b.id)
			g.data.chUnitW = { u: 'month', w: from }
			delete g.data.ch.fw
			g.w = 96 + n * from
			const after = lay(other, b.id, { drop: b.drop }).items.find((i) => i.id === b.id)
			assert.equal(after.data.chUnitW.w, w, 'from ' + from)
			assert.ok(Math.abs(after.w - f.w) <= 0.05, `${after.w} / ${f.w}`)
		}
	})

	test('one undo step: the inverse restores the frame and every child that stays', () => {
		const b = autumn()
		const { r, items } = lay(b.items, b.id, { drop: b.drop })
		const fi = r.inverse.find((o) => o.id === b.id).p
		assert.deepEqual(fi['data.chUnitW'], { u: 'month', w: 1269.05 })
		const back = apply(items, r.inverse.filter((op) => !b.drop.has(op.id)))
		for (const i of b.items) if (!b.drop.has(i.id)) assert.deepEqual(back.find((j) => j.id === i.id), i, i.id)
	})
})

describe('job 617 AK2: nothing needs the width any more', () => {
	test('all events gone (periods stay) and five scattered events: 80 per unit', () => {
		const b = autumn1989({ widen: true })
		const n = (lineLen(b.items, b.id) - 96) / 1269.05
		const all = new Set(eventsOf(b.items, b.id).map((i) => i.id))
		assert.ok(b.items.some((i) => i.parent === b.id && i.data?.kind === 'chPeriod'))
		const a = lay(b.items, b.id, { drop: all }).items
		assert.deepEqual(a.find((i) => i.id === b.id).data.chUnitW, { u: 'month', w: 80 })
		assert.ok(Math.abs(lineLen(a, b.id) - (96 + n * 80)) <= 0.02, String(lineLen(a, b.id)))
		stable(a, b.id)

		const items = [frame(96 + 60 * 400, { start: '1950', unit: 'year' }, { chUnitW: { u: 'year', w: 400 } }), ...['1952', '1965', '1978', '1990', '2008'].map((at, i) => event('e' + i, at, i % 2 ? 'below' : 'above'))]
		const c = lay(items, 'f').items
		assert.deepEqual(c[0].data.chUnitW, { u: 'year', w: 80 })
		assert.equal(lineLen(c, 'f'), 96 + 60 * 80)
		stable(c, 'f')
	})
})

describe('job 617 AK5: stable, the limit of job 579 holds', () => {
	test('"Deutsche Geschichte" stays within EVEN_W_MAX on a step of 80, fans, and a second layout changes nothing', () => {
		const b = germanHistory({ widen: true })
		const f = b.items.find((i) => i.id === b.id)
		assert.ok(lineLen(b.items, b.id) <= EVEN_W_MAX + 0.5, String(lineLen(b.items, b.id)))
		assert.ok(step(f.data.chUnitW.w) > 0, JSON.stringify(f.data.chUnitW))
		const cards = cardsOf(b.items, b.id)
		noOverlap(cards)
		assert.ok(cards.some((c) => c.aside > STEM_MAX))
		stable(b.items, b.id)
	})

	test('"Herbst 1989" laid today is as wide as before', () => {
		const b = autumn1989({ widen: true })
		const f = b.items.find((i) => i.id === b.id)
		assert.deepEqual(f.data.chUnitW, { u: 'month', w: 1269.05 })
		assert.ok(Math.abs(f.w - 5172.25) <= 0.02, String(f.w))
		stable(b.items, b.id)
	})

	test('an event appended to and one before the start of "Deutsche Geschichte": stable after the step', () => {
		for (const at of ['2040-05-01', '1930-05-01']) {
			const b = germanHistory({ widen: true })
			const first = layoutOps(modelOf(b.items), b.id, { today: TODAY, add: { kind: 'chEvent', at, side: 'auto', w: 184, h: 142, data: { text: 'neu' } } })
			assert.equal(first.error, undefined)
			const items = [...apply(b.items, first.ops), { id: 'neu', t: 'shape', ...first.added, r: 0, parent: b.id, data: { kind: 'chEvent', at, side: first.added.side, text: 'neu' }, style: {} }]
			assert.ok(lineLen(items, b.id) <= EVEN_W_MAX + 0.5, at + ': ' + lineLen(items, b.id))
			stable(items, b.id)
			noOverlap(cardsOf(items, b.id))
		}
	})
})

describe('job 617 AK6: the dense spot is spread out and laid together again', () => {
	test('narrower when spread, the same width as before when back', () => {
		const dates = ['2005-01-10', '2005-02-01', '2005-03-01', '2005-04-01', '2005-05-01', '2005-06-01']
		// the last date stays: the line's end by its content does not move (job 550)
		const spread = ['2000-03-10', '2001-02-01', '2002-03-01', '2003-04-01', '2004-05-01', '2005-06-01']
		const start = lay([frame(96 + 12 * 80, { start: '2000', unit: 'year' }), ...dates.map((at, i) => event('e' + i, at, i % 2 ? 'below' : 'above'))], 'f').items
		const w0 = start[0].data.chUnitW.w
		assert.ok(w0 > 80, String(w0))
		const move = (items, to) => {
			const r = lay(items, 'f', { dates: new Map(to.map((at, i) => ['e' + i, { at }])) })
			for (const [i, at] of to.entries()) r.items.find((x) => x.id === 'e' + i).data.at = at
			return r.items
		}
		const wide = move(start, spread)
		assert.ok(wide[0].data.chUnitW.w < w0 && wide[0].data.chUnitW.w >= 80, JSON.stringify(wide[0].data.chUnitW))
		for (const c of cardsOf(wide, 'f')) assert.ok(c.aside <= STEM_MAX + 0.01, `${c.text}: ${c.aside}`)
		stable(wide, 'f')
		const back = move(wide, dates)
		assert.equal(back[0].data.chUnitW.w, w0)
		assert.ok(Math.abs(back[0].w - start[0].w) <= 0.05, `${back[0].w} / ${start[0].w}`)
		stable(back, 'f')
	})
})

describe('job 617 AK7: a change of the unit', () => {
	const sparse = () => lay([frame(96 + 96 * 80, { start: '1990-01-01', unit: 'month' }), ...['1990-06-01', '1992-03-01', '1995-01-01', '1997-11-01'].map((at, i) => event('e' + i, at, i % 2 ? 'below' : 'above'))], 'f').items
	const change = (items, unit) => {
		const m = modelOf(items)
		const next = { ...items[0].data.ch, unit }
		const uw = unitWidthFor(chronoLine(m, 'f'), next, items[0].w, storedLast(m, 'f'), TODAY, [])
		return { uw, items: lay(items, 'f', { ch: next, unitW: uw }).items }
	}

	test('to a finer unit (below 80 per unit) the line keeps its length and its unit width', () => {
		const years = lay([frame(96 + 12 * 80, { start: '1990', unit: 'year' }), ...['1991', '1995', '1999'].map((at, i) => event('e' + i, at))], 'f').items
		const { uw, items } = change(years, 'month')
		assert.ok(uw.w < 80, JSON.stringify(uw))
		assert.deepEqual(items[0].data.chUnitW, uw)
		assert.equal(lineLen(items, 'f'), 96 + 12 * 80)
		stable(items, 'f')
	})

	test('to a coarser unit the line gets 80 per unit when its cards fit, not the 960 that kept its length', () => {
		const { uw, items } = change(sparse(), 'year')
		assert.deepEqual(uw, { u: 'year', w: 960 })
		assert.deepEqual(items[0].data.chUnitW, { u: 'year', w: 80 })
		assert.equal(lineLen(items, 'f'), 96 + 8 * 80)
		stable(items, 'f')
	})
})

describe('job 617 AK8: what stays as it was', () => {
	test('widen: false never writes a unit width; a lens and a log line keep theirs', () => {
		const b = autumn()
		const r = layoutOps(modelOf(b.items), b.id, { today: TODAY, drop: b.drop, widen: false })
		assert.ok(!JSON.stringify(r.ops).includes('chUnitW'))
		for (const scale of ['lens', 'log']) {
			const items = [frame(96 + 12 * 400, { start: '2000', unit: 'year', scale }, { chUnitW: { u: 'year', w: 400 } }), event('e0', '2003'), event('e1', '2008')]
			const q = layoutOps(modelOf(items), 'f', { today: TODAY })
			assert.equal(q.error, undefined)
			assert.ok(!JSON.stringify(q.ops).includes('chUnitW'), scale)
		}
	})

	test('300 years at 80 per year stay 24 096 long without a unit width', () => {
		const items = [frame(96 + 300 * 80, { start: '1900', unit: 'year' }), ...['1905', '1960', '2010', '2100', '2199'].map((at, i) => event('e' + i, at, i % 2 ? 'below' : 'above'))]
		const after = lay(items, 'f').items
		assert.equal(after[0].w - (after[0].data.ch.fw ?? 0), 96 + 300 * 80)
		assert.equal(after[0].data.chUnitW, undefined)
	})
})

describe('job 617 risks', () => {
	test('a locked event in the way of the narrower line: the layout is refused as a whole', () => {
		const b = autumn()
		b.items.find((i) => i.parent === b.id && i.data?.kind === 'chEvent' && !b.drop.has(i.id)).lock = { by: 'p1' }
		assert.equal(layoutOps(modelOf(b.items), b.id, { today: TODAY, drop: b.drop }).error, 'locked')
	})

	test('300 events on a widened line are laid in well under a second', () => {
		const evs = Array.from({ length: 300 }, (_, i) => event('e' + String(i).padStart(3, '0'), `${1900 + Math.floor(i / 3)}-${String(1 + (i % 3) * 4).padStart(2, '0')}-01`, i % 2 ? 'below' : 'above'))
		const items = [frame(96 + 100 * 120, { start: '1900', unit: 'year' }, { chUnitW: { u: 'year', w: 120 } }), ...evs]
		const r = assertFast(1000, (m) => layoutOps(m, 'f', { today: TODAY }), { setup: () => modelOf(items), label: 'layout of 300 events' }).result
		assert.equal(r.error, undefined)
	})
})

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Job 579: a chronology "Even" stays viewable. Its line widens for a dense spot (job 569) only while it stays within
 * EVEN_W_MAX (the whole line on a screen at the smallest zoom); the cards that do not fit then fan as before job 569,
 * and a line that is already longer is taken back at its next layout. (Job 617) The width comes from the steps of 80
 * at every layout: a line at the limit lies on the widest step within it, and a unit width nothing needs goes.
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { CH_W_MAX, EVEN_W_MAX, STEM_MAX, chronoLine, evenUnitW, layoutOps, storedLast, unitWidthFor } from '../../../src/model/chronoFrame.js'
import { lineEnd, padOf, xOf } from '../../../src/model/chrono.js'
import { chronoViews } from '../../../src/model/chronoView.js'
import { MIN_SCALE } from '../../../src/model/tokens.js'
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

/** Each event's card as the view draws it (in the frame), with how far it lies aside of where it wants to be. */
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

/** The length of a chronology's line with its margins (without the room right of it). */
function lineLen(items, id) {
	const f = items.find((i) => i.id === id)
	const line = chronoLine(modelOf(items), id)
	return lineEnd(line, f.w) + padOf(line)
}

function lay(items, id, o = {}) {
	const r = layoutOps(modelOf(items), id, { today: TODAY, ...o })
	assert.equal(r.error, undefined)
	return { r, items: apply(items, r.ops) }
}

/** "Deutsche Geschichte" as job 569 left it: 489.272 per year, 37 280.67 wide, its children about where they lay then (the layout places all anew). */
function wideHistory() {
	const b = germanHistory({ widen: true })
	const items = structuredClone(b.items)
	const f = items.find((i) => i.id === b.id)
	const f0w = f.data.chUnitW.w
	f.data.chUnitW = { u: 'year', w: 489.272 }
	delete f.data.ch.fw
	f.w = 37280.67
	for (const c of items) if (c.parent === b.id) c.x = Math.round((48 + (c.x - 48) * 489.272 / f0w) * 100) / 100
	return { id: b.id, items }
}

describe('job 579 AK1, AK2: the test boards laid today', () => {
	test('"Deutsche Geschichte" stays within EVEN_W_MAX, its cards fan without overlapping', () => {
		const b = germanHistory({ widen: true })
		const f = b.items.find((i) => i.id === b.id)
		assert.ok(lineLen(b.items, b.id) <= EVEN_W_MAX + 0.5, String(lineLen(b.items, b.id)))
		const room = f.data.ch.fw ?? 0
		assert.ok(room < 1000 && f.w <= EVEN_W_MAX + 0.5 + room, `${f.w} with room ${room}`)
		// the whole frame on a tablet held upright at the smallest zoom (820 px, 48 px free on each side)
		assert.ok(f.w * MIN_SCALE <= 820 - 2 * 48, String(f.w * MIN_SCALE))
		assert.equal(f.data.chUnitW.u, 'year')
		assert.ok(f.data.chUnitW.w > 80 && f.data.chUnitW.w < 489, String(f.data.chUnitW.w))
		const cards = cardsOf(b.items, b.id)
		noOverlap(cards)
		assert.ok(cards.some((c) => c.aside > STEM_MAX), 'the dense spot fans')
		const line = chronoLine(modelOf(b.items), b.id)
		const last = Math.max(...b.items.filter((i) => i.data?.kind === 'chEvent').map((i) => xOf(line, i.data.at, f.w, TODAY)))
		assert.ok(last <= lineEnd(line, f.w) + 0.5)
	})

	test('"Herbst 1989" keeps its width and its short stems', () => {
		const b = autumn1989({ widen: true })
		const f = b.items.find((i) => i.id === b.id)
		assert.ok(Math.abs(f.w - 5172.25) <= 0.02, String(f.w))
		assert.deepEqual(f.data.chUnitW, { u: 'month', w: 1269.05 })
		for (const c of cardsOf(b.items, b.id)) assert.ok(c.aside <= STEM_MAX + 0.01, `${c.text}: ${c.aside}`)
	})
})

describe('job 579 AK3, AK4: a line wider than the limit', () => {
	test('"Deutsche Geschichte" of job 569 gets the limit at its next layout, in one undo step', () => {
		const old = wideHistory()
		const f0 = old.items.find((i) => i.id === old.id)
		const { r, items } = lay(old.items, old.id)
		const f = items.find((i) => i.id === old.id)
		// (job 617) the widest step of 80 · 1.1^i whose 77 units (one in reserve) stay within the limit
		assert.deepEqual(f.data.chUnitW, { u: 'year', w: Number((80 * 1.1 ** 8).toPrecision(6)) })
		assert.ok(lineLen(items, old.id) <= EVEN_W_MAX + 0.5 && lineLen(items, old.id) > EVEN_W_MAX / 1.1 - 200, String(lineLen(items, old.id)))
		// all 76 units, the left edge where it was
		assert.ok(Math.abs((lineLen(items, old.id) - 96) / f.data.chUnitW.w - 76) < 0.01)
		assert.equal(f.x, f0.x)
		noOverlap(cardsOf(items, old.id))
		// as one laid today
		const today = germanHistory({ widen: true })
		assert.equal(f.w, today.items.find((i) => i.id === today.id).w)
		const back = apply(items, r.inverse)
		for (const i of old.items) assert.deepEqual(back.find((j) => j.id === i.id), i, i.id)
	})

	test('stable: a second layout changes nothing', () => {
		for (const b of [germanHistory({ widen: true }), lay(wideHistory().items, wideHistory().id), autumn1989({ widen: true })]) {
			const id = b.id ?? wideHistory().id
			assert.deepEqual(layoutOps(modelOf(b.items), id, { today: TODAY }).ops, [])
		}
	})

	test('an event past the end of "Deutsche Geschichte": the line holds it, stays at the limit and is stable', () => {
		const b = germanHistory({ widen: true })
		const first = layoutOps(modelOf(b.items), b.id, { today: TODAY, add: { kind: 'chEvent', at: '2040-05-01', side: 'auto', w: 184, h: 142, data: { text: 'spät' } } })
		assert.equal(first.error, undefined)
		const items = [...apply(b.items, first.ops), { id: 'late', t: 'shape', ...first.added, r: 0, parent: b.id, data: { kind: 'chEvent', at: '2040-05-01', side: first.added.side, text: 'spät' }, style: {} }]
		assert.ok(lineLen(items, b.id) <= EVEN_W_MAX + 0.5, String(lineLen(items, b.id)))
		const line = chronoLine(modelOf(items), b.id)
		assert.ok(xOf(line, '2040-05-01', items.find((i) => i.id === b.id).w, TODAY) <= lineEnd(line, items.find((i) => i.id === b.id).w) + 0.5)
		assert.deepEqual(layoutOps(modelOf(items), b.id, { today: TODAY }).ops, [])
	})

	test('an event before the start of a line at the limit: no error, stable after at most one more layout', () => {
		const b = germanHistory({ widen: true })
		const first = layoutOps(modelOf(b.items), b.id, { today: TODAY, add: { kind: 'chEvent', at: '1930-05-01', side: 'auto', w: 184, h: 142, data: { text: 'früh' } } })
		assert.equal(first.error, undefined)
		let items = [...apply(b.items, first.ops), { id: 'early', t: 'shape', ...first.added, r: 0, parent: b.id, data: { kind: 'chEvent', at: '1930-05-01', side: first.added.side, text: 'früh' }, style: {} }]
		items = lay(items, b.id).items
		assert.ok(lineLen(items, b.id) <= EVEN_W_MAX + 0.5, String(lineLen(items, b.id)))
		assert.deepEqual(layoutOps(modelOf(items), b.id, { today: TODAY }).ops, [])
		noOverlap(cardsOf(items, b.id))
	})

	test('a locked event on a line that would be taken back: refused as a whole', () => {
		const old = wideHistory()
		old.items.find((i) => i.data?.kind === 'chEvent').lock = { by: 'p1' }
		assert.equal(layoutOps(modelOf(old.items), old.id, { today: TODAY }).error, 'locked')
	})

	test('a wide line of periods only (no events) goes back to 80 per unit (job 617)', () => {
		const items = [frame(96 + 100 * 400, { start: '1900', unit: 'year' }, { chUnitW: { u: 'year', w: 400 } }),
			{ id: 'p', t: 'shape', x: 0, y: 0, w: 100, h: 28, r: 0, parent: 'f', data: { kind: 'chPeriod', from: '1910', to: '1990', text: 'P' }, style: {} }]
		const after = lay(items, 'f').items
		assert.equal(after[0].data.chUnitW.w, 80)
		assert.equal(after[0].w, 96 + 100 * 80)
	})
})

describe('job 579 AK5, AK6: lines the limit leaves alone', () => {
	const sparse = () => ['1905', '1960', '2010', '2100', '2199'].map((at, i) => event('e' + i, at, i % 2 ? 'below' : 'above'))
	const dense = () => ['2005-01-10', '2005-02-01', '2005-03-01', '2005-04-01', '2005-05-01', '2005-06-01', '2005-07-01', '2005-08-01'].map((at, i) => event('d' + i, at, 'above'))

	test('300 years at 80 per year stay 24 096 wide without a unit width', () => {
		const items = [frame(96 + 300 * 80, { start: '1900', unit: 'year' }), ...sparse()]
		const after = lay(items, 'f').items
		assert.equal(after[0].w - (after[0].data.ch.fw ?? 0), 96 + 300 * 80)
		assert.equal(after[0].data.chUnitW, undefined)
	})

	test('with a dense spot the long line is not widened: its cards fan', () => {
		const items = [frame(96 + 300 * 80, { start: '1900', unit: 'year' }), ...sparse(), ...dense()]
		const after = lay(items, 'f').items
		assert.equal(after[0].w - (after[0].data.ch.fw ?? 0), 96 + 300 * 80)
		assert.equal(after[0].data.chUnitW, undefined)
		const cards = cardsOf(after, 'f')
		noOverlap(cards)
		assert.ok(cards.some((c) => c.aside > STEM_MAX))
	})

	test('(job 617) a change to a coarser unit: the line gets the width its cards need, not the length it had', () => {
		const items = lay([frame(96 + 96 * 80, { start: '1990-01-01', unit: 'month' }), ...['1990-06-01', '1992-03-01', '1995-01-01', '1997-11-01'].map((at, i) => event('e' + i, at))], 'f').items
		const m = modelOf(items)
		const next = { ...items[0].data.ch, unit: 'year' }
		const uw = unitWidthFor(chronoLine(m, 'f'), next, items[0].w, storedLast(m, 'f'), TODAY, [])
		assert.deepEqual(uw, { u: 'year', w: 960 })
		const after = lay(items, 'f', { ch: next, unitW: uw }).items
		const w = after[0].data.chUnitW.w
		assert.equal(after[0].data.chUnitW.u, 'year')
		assert.ok(w >= 80 && w < 960 && Math.abs(Math.log(w / 80) / Math.log(1.1) - Math.round(Math.log(w / 80) / Math.log(1.1))) < 1e-4, String(w))
		assert.ok(Math.abs(lineLen(after, 'f') - (96 + 8 * w)) <= 0.02, String(lineLen(after, 'f')))
		for (const c of cardsOf(after, 'f')) assert.ok(c.aside <= STEM_MAX + 0.01, c.text + ': ' + c.aside)
		assert.deepEqual(layoutOps(modelOf(after), 'f', { today: TODAY }).ops, [])
	})
})

describe('job 579 AK7: evenUnitW', () => {
	const evs = ['2005-01-10', '2005-02-01', '2005-03-01', '2005-04-01', '2005-05-01', '2005-06-01'].map((at, i) => ({ id: 'e' + i, at, data: { kind: 'chEvent', at, text: 'e' + i }, side: 'above' }))
	const line = { start: '2000', unit: 'year', scale: 'even', v: 2 }

	test('without a limit it widens up to CH_W_MAX as before; with one it stops below it, whatever the width now (job 617)', () => {
		const free = evenUnitW(line, evs, 12)
		assert.equal(free, evenUnitW(line, evs, 12, CH_W_MAX))
		assert.ok(free > 200, String(free))
		const capped = evenUnitW(line, evs, 12, 96 + 12 * 200)
		assert.ok(capped <= 200 && capped > 200 / 1.1, String(capped))
		assert.equal(evenUnitW({ ...line, uw: 300 }, evs, 12, 96 + 12 * 200), capped)
	})
})

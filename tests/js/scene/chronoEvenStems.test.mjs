/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Job 569: a chronology "Even" without long stems. When the cards of a dense spot do not fit within STEM_MAX
 * sideways of their points, the whole line gets wider units (data.chUnitW) instead of fanning the cards.
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { assertFast } from '../timeLimit.mjs'
import { CH_W_MAX, STEM_MAX, STEM_STEP, chronoLine, evenStemsFit, layoutOps } from '../../../src/model/chronoFrame.js'
import { lineEnd, xOf } from '../../../src/model/chrono.js'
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

/** Each event's card as the view draws it (in the frame), with how far it lies aside of where it wants to be. */
function cardsOf(items, id) {
	const m = modelOf(items)
	const views = chronoViews(m, id, { today: TODAY, lang: 'de' })
	return items.filter((i) => i.parent === id && i.data?.kind === 'chEvent').map((i) => {
		const v = views.items.get(i.id)
		const c = { text: i.data.text, ek: v.ek, x: i.x + v.card.x, y: i.y + v.card.y, w: v.card.w, h: v.card.h, px: i.x + v.point.x }
		// a point event's text starts right of its point (POINT_DX), any other card is centred on it
		c.aside = v.ek === 'point' ? Math.abs(c.x - (c.px - 9)) : Math.abs(c.x + c.w / 2 - c.px)
		return c
	})
}

const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y

const eventsOf = (items, id) => items.filter((i) => i.parent === id && i.data?.kind === 'chEvent').map((i) => ({ id: i.id, at: i.data.at, data: i.data, side: i.data.side }))

const frame = (w, ch) => ({ id: 'f', t: 'frame', x: 0, y: 0, w, h: 360, r: 0, parent: null, data: { title: 'T', ch: { scale: 'even', v: 2, ...ch } }, style: {} })
const event = (id, at, side = 'above') => ({ id, t: 'shape', x: 0, y: 0, w: 184, h: 142, r: 0, parent: 'f', data: { kind: 'chEvent', at, side, text: id }, style: {} })

/** A chronology laid out once (as the app lays it today). */
function laid(items, o = {}) {
	const r = layoutOps(modelOf(items), 'f', { today: TODAY, ...o })
	assert.equal(r.error, undefined)
	return { r, items: apply(items, r.ops) }
}

describe('job 569 AK1, AK2: the test boards on "Even"', () => {
	for (const [name, build, unit] of [['Herbst 1989', autumn1989, 'month'], ['Deutsche Geschichte', germanHistory, 'year']]) {
		test(`"${name}": every card at most ${STEM_MAX} aside, none overlaps, the unit wider than 80`, () => {
			const b = build({ widen: true })
			const f = b.items.find((i) => i.id === b.id)
			assert.equal(f.data.chUnitW.u, unit)
			assert.ok(f.data.chUnitW.w > 80, String(f.data.chUnitW.w))
			const cards = cardsOf(b.items, b.id)
			// (job 579) "Deutsche Geschichte" would get longer than EVEN_W_MAX: its line stops there and its cards fan
			if (build !== germanHistory) for (const c of cards) assert.ok(c.aside <= STEM_MAX + 0.01, `${c.text}: ${c.aside}`)
			for (const a of cards) for (const c of cards) if (a !== c) assert.ok(!overlap(a, c), a.text + ' / ' + c.text)
			// the line still holds its last event
			const line = chronoLine(modelOf(b.items), b.id)
			const last = cards.length > 0 ? Math.max(...b.items.filter((i) => i.data?.kind === 'chEvent').map((i) => xOf(line, i.data.at, f.w, TODAY))) : 0
			assert.ok(last <= lineEnd(line, f.w) + 0.5, `${last} on the line ending at ${lineEnd(line, f.w)}`)
		})
	}

	test('a board laid before job 569 widens on its next change, and lies as one laid today', () => {
		const old = autumn1989()
		const f0 = old.items.find((i) => i.id === old.id)
		assert.equal(f0.data.chUnitW, undefined, 'laid before: no unit width')
		const r = layoutOps(modelOf(old.items), old.id, { today: TODAY })
		const after = apply(old.items, r.ops)
		const f = after.find((i) => i.id === old.id)
		assert.equal(f.data.chUnitW.u, 'month')
		for (const c of cardsOf(after, old.id)) assert.ok(c.aside <= STEM_MAX + 0.01, `${c.text}: ${c.aside}`)
		// one undo step back to the old look
		const back = apply(after, r.inverse)
		for (const i of old.items) assert.deepEqual(back.find((j) => j.id === i.id), i, i.id)
	})
})

describe('job 569 AK3: the narrowest step that fits', () => {
	// (job 579) "Deutsche Geschichte" ends at EVEN_W_MAX before its cards fit: tests/js/scene/chronoEvenCap.test.mjs
	for (const [name, build] of [['Herbst 1989', autumn1989]]) {
		test(`"${name}": its unit width fits, the step before does not`, () => {
			const b = build({ widen: true })
			const f = b.items.find((i) => i.id === b.id)
			const line = chronoLine(modelOf(b.items), b.id)
			const evs = eventsOf(b.items, b.id)
			const w = f.data.chUnitW.w
			assert.equal(evenStemsFit({ ...line, uw: w }, evs), true)
			// the fixture widens event by event: the width is a step of an earlier width; one step narrower must not fit
			assert.equal(evenStemsFit({ ...line, uw: Number((w / STEM_STEP).toPrecision(6)) }, evs), false)
		})
	}
})

describe('job 569 AK4: a sparse chronology stays as it is', () => {
	test('five events years apart: no unit width, the same width as laid before job 569', () => {
		const items = [frame(96 + 12 * 80, { start: '2000', unit: 'year' }), ...['2001', '2003', '2005', '2007', '2009'].map((at, i) => event('e' + i, at, i % 2 ? 'below' : 'above'))]
		const today = layoutOps(modelOf(items), 'f', { today: TODAY })
		const before = layoutOps(modelOf(items), 'f', { today: TODAY, widen: false })
		assert.deepEqual(today.ops, before.ops)
		assert.ok(!JSON.stringify(today.ops).includes('chUnitW'))
	})
})

describe('job 569 AK5, AK6: one undo step; (job 617) narrower again', () => {
	const dense = () => [frame(96 + 12 * 80, { start: '2000', unit: 'year' }), ...['2005-01-10', '2005-02-01', '2005-03-01', '2005-04-01', '2005-05-01'].map((at, i) => event('e' + i, at, i % 2 ? 'below' : 'above'))]

	test('a sixth event in one year widens in one step; the inverse restores the frame and every child', () => {
		const { items } = laid(dense())
		const r = layoutOps(modelOf(items), 'f', { today: TODAY, add: { kind: 'chEvent', at: '2005-02-15', side: 'auto', w: 184, h: 142, data: { text: 'neu' } } })
		assert.equal(r.error, undefined)
		const fp = r.ops.find((o) => o.id === 'f').p
		assert.ok(fp['data.chUnitW']?.w > 80, JSON.stringify(fp))
		assert.ok(fp.w > items[0].w)
		const fi = r.inverse.find((o) => o.id === 'f').p
		const before = items[0].data.chUnitW ?? null
		assert.deepEqual(fi['data.chUnitW'], before)
		const back = apply(apply(items, r.ops), r.inverse)
		for (const i of items) assert.deepEqual(back.find((j) => j.id === i.id), i, i.id)
	})

	test('(job 617) deleting the dense events makes the unit narrower', () => {
		const b = autumn1989({ widen: true })
		const f = b.items.find((i) => i.id === b.id)
		const drop = new Set(b.items.filter((i) => i.data?.kind === 'chEvent' && i.data.at >= '1989-11-01' && i.data.at < '1989-11-20').map((i) => i.id))
		assert.ok(drop.size >= 4)
		const r = layoutOps(modelOf(b.items), b.id, { today: TODAY, drop })
		assert.equal(r.error, undefined)
		const after = apply(b.items, r.ops)
		const uw = after.find((i) => i.id === b.id).data.chUnitW
		assert.ok(uw.u === 'month' && uw.w >= 80 && uw.w < f.data.chUnitW.w, JSON.stringify(uw))
	})
})

describe('job 569 AK7: "With magnifier" and "Logarithmic" as before', () => {
	test('a lens and a log line never get a unit width from the widening', () => {
		for (const build of [autumn1989, germanHistory]) {
			const b = build({ scale: 'lens', widen: true })
			assert.equal(b.items.find((i) => i.id === b.id).data.chUnitW, undefined)
			const r = layoutOps(modelOf(b.items), b.id, { today: TODAY })
			assert.ok(!JSON.stringify(r.ops).includes('chUnitW'))
		}
		const items = [frame(96 + 8 * 160, { start: '2000', unit: 'year', scale: 'log' }), ...['2020-01-01', '2020-01-02', '2020-01-03', '2020-01-04', '2020-01-05'].map((at, i) => event('e' + i, at))]
		const r = layoutOps(modelOf(items), 'f', { today: TODAY })
		assert.equal(r.error, undefined)
		assert.ok(!JSON.stringify(r.ops).includes('chUnitW'))
	})
})

describe('job 569 AK8: the bounds', () => {
	test('four cards on one day: no error, a finite width within CH_W_MAX', () => {
		const items = [frame(96 + 12 * 80, { start: '2000', unit: 'year' }), ...[0, 1, 2, 3].map((i) => event('e' + i, '2005-06-01'))]
		const { r, items: after } = laid(items)
		assert.ok(r.w <= CH_W_MAX)
		const uw = after[0].data.chUnitW
		assert.ok(uw === undefined || Number.isFinite(uw.w))
	})

	test('a line near CH_W_MAX is never widened beyond it, and its change is not refused', () => {
		const items = [frame(96 + 1200 * 80, { start: '1000', unit: 'year' }), ...['2005-01-01', '2005-02-01', '2005-03-01', '2005-04-01', '2005-05-01', '2005-06-01'].map((at, i) => event('e' + i, at, i % 2 ? 'below' : 'above'))]
		const { r } = laid(items)
		assert.ok(r.w <= CH_W_MAX, String(r.w))
	})

	test('twelve cards on twelve days of a year line: as wide as allowed at most', () => {
		const items = [frame(96 + 12 * 80, { start: '2000', unit: 'year' }), ...Array.from({ length: 12 }, (_, i) => event('e' + i, `2010-03-${String(i + 1).padStart(2, '0')}`, i % 2 ? 'below' : 'above'))]
		const { r, items: after } = laid(items)
		assert.ok(r.w <= CH_W_MAX)
		assert.ok(after[0].data.chUnitW.w > 80)
	})
})

describe('job 569 risks', () => {
	test('no ratchet: the next layout of a widened line changes nothing', () => {
		for (const build of [autumn1989, germanHistory]) {
			const b = build({ widen: true })
			assert.deepEqual(layoutOps(modelOf(b.items), b.id, { today: TODAY }).ops, [])
		}
	})

	test('the same events give the same width on every device (pure)', () => {
		const a = autumn1989({ widen: true })
		const b = autumn1989({ widen: true })
		assert.deepEqual(a.items.find((i) => i.id === a.id).data.chUnitW, b.items.find((i) => i.id === b.id).data.chUnitW)
	})

	test('300 events, a dense spot among them: one layout stays fast', () => {
		const items = [frame(96 + 100 * 80, { start: '1900', unit: 'year' })]
		for (let i = 0; i < 300; i++) {
			const at = i < 40 ? `1950-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + Math.floor(i / 12) * 7).padStart(2, '0')}` : String(1900 + Math.floor(i / 3))
			items.push(event('e' + String(i).padStart(3, '0'), at, i % 2 ? 'below' : 'above'))
		}
		const r = assertFast(2000, (m) => layoutOps(m, 'f', { today: TODAY }), { setup: () => modelOf(items), label: 'layout of 300 events' }).result
		assert.equal(r.error, undefined)
	})
})

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 570 ("Fit to content"):
 * - AK1 fitEnd: a line lengthened by hand ends by its content again; nothing on a line that ends there, a logarithmic
 *   one, one without events or periods; a note right in it keeps the line long enough (whole units)
 * - AK2 layoutOps({fit: true}): the line ends there, the cards stay inside the frame and apart, the note too
 */
import { test, describe, afterEach, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { autumn1989, TODAY } from '../../../dev/e2e/fixtures/boards6b.mjs'
import { dateAt, lineEnd, xOf } from '../../../src/model/chrono.js'
import { chronoLine, fitEnd, layoutOps } from '../../../src/model/chronoFrame.js'
import { chronoViews } from '../../../src/model/chronoView.js'
import { applyPatch } from '../../../src/model/paths.js'
import { dateLanguage, setDateLanguage } from '../../../src/model/timeFormat.js'

function modelOf(items) {
	const get = (id) => items.find((i) => i.id === id)
	return {
		has: (id) => items.some((i) => i.id === id),
		get,
		childrenOf: (id) => items.filter((i) => i.parent === id).map((i) => i.id),
		abs: (id) => {
			const i = get(id)
			const p = i.parent ? get(i.parent) : null
			return { ...i, x: i.x + (p?.x ?? 0), y: i.y + (p?.y ?? 0), r: 0 }
		},
	}
}
const apply = (items, ops) => {
	for (const op of ops) applyPatch(items.find((i) => i.id === op.id), op.p)
}
const endDate = (m, id) => {
	const f = m.get(id)
	const ch = chronoLine(m, id)
	return dateAt(ch, lineEnd(ch, f.w), f.w, TODAY)
}
/** "Herbst 1989" (ends on 1 Jan 1990) lengthened by hand by k months ("later ›"). */
function lengthened(scale, k = 4) {
	const a = autumn1989({ scale })
	const items = structuredClone(a.items)
	const m = modelOf(items)
	const r = layoutOps(m, a.id, { today: TODAY, extend: { left: 0, right: k * 80 } })
	apply(items, r.ops)
	return { id: a.id, items, m }
}

/** Each event's card as the view draws it (in the frame; compact cards in dense spots too), as job 569's tests. */
function cardsOf(m, id) {
	const views = chronoViews(m, id, { today: TODAY, lang: 'de' })
	return m.childrenOf(id).map((cid) => m.get(cid)).filter((i) => i.data?.kind === 'chEvent').map((i) => {
		const v = views.items.get(i.id)
		return { text: i.data.text, x: i.x + v.card.x, y: i.y + v.card.y, w: v.card.w, h: v.card.h }
	})
}
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y

let lang
beforeEach(() => {
	lang = dateLanguage()
	setDateLanguage('en')
})
afterEach(() => setDateLanguage(lang))

describe('job 570 AK1: fitEnd', () => {
	for (const scale of ['even', 'lens']) {
		test(`"Herbst 1989" (${scale}) lengthened by hand fits to 1 Jan 1990; as laid: nothing to fit`, () => {
			const a = autumn1989({ scale })
			assert.equal(fitEnd(modelOf(a.items), a.id, TODAY), null)
			const l = lengthened(scale)
			assert.equal(endDate(l.m, l.id), '1990-05-01')
			assert.equal(fitEnd(l.m, l.id, TODAY)?.at, '1990-01-01')
		})
	}

	test('a logarithmic line, a line without events or periods: null', () => {
		const items = [{ id: 'f', t: 'frame', x: 0, y: 0, w: 960, h: 360, r: 0, parent: null, data: { title: 'T', ch: { start: '2016', unit: 'year', scale: 'even', v: 2 } }, style: {} }]
		assert.equal(fitEnd(modelOf(items), 'f', TODAY), null)
		items[0].data.ch = { start: '1900', unit: 'year', scale: 'log', v: 2 }
		items.push({ id: 'e', t: 'shape', x: 0, y: 0, w: 184, h: 142, r: 0, parent: 'f', data: { kind: 'chEvent', at: '2000', side: 'above', text: 'A' }, style: {} })
		assert.equal(fitEnd(modelOf(items), 'f', TODAY), null)
	})

	test('a period alone counts as content', () => {
		const items = [
			{ id: 'f', t: 'frame', x: 0, y: 0, w: 96 + 12 * 80, h: 360, r: 0, parent: null, data: { title: 'T', ch: { start: '2016', unit: 'year', scale: 'even', v: 2 } }, style: {} },
			{ id: 'p', t: 'shape', x: 0, y: 170, w: 160, h: 28, r: 0, parent: 'f', data: { kind: 'chPeriod', from: '2017', to: '2019' }, style: {} },
		]
		assert.equal(fitEnd(modelOf(items), 'f', TODAY)?.at, '2020')
	})

	for (const scale of ['even', 'lens']) {
		test(`a note right in the line (${scale}): the line shortens only to the unit after it; one up to the end: nothing`, () => {
			const l = lengthened(scale)
			const line = chronoLine(l.m, l.id)
			const W = l.m.get(l.id).w
			const x = xOf(line, '1990-02-05', W, TODAY)
			const note = { id: 'n', t: 'sticky', x, y: 10, w: xOf(line, '1990-02-20', W, TODAY) - x, h: 40, r: 0, parent: l.id, data: { text: 'N' }, style: {} }
			l.items.push(note)
			assert.equal(fitEnd(l.m, l.id, TODAY)?.at, '1990-03-01')
			note.w = lineEnd(line, W) - x
			assert.equal(fitEnd(l.m, l.id, TODAY), null)
		})
	}
})

describe('job 570 AK2: layoutOps with fit', () => {
	for (const scale of ['even', 'lens']) {
		test(`"Herbst 1989" (${scale}): the line ends on 1 Jan 1990, every card inside the frame, none overlapping; the note stays inside`, () => {
			const l = lengthened(scale)
			const line = chronoLine(l.m, l.id)
			const W = l.m.get(l.id).w
			const x = xOf(line, '1990-02-05', W, TODAY)
			l.items.push({ id: 'n', t: 'sticky', x, y: 10, w: xOf(line, '1990-02-20', W, TODAY) - x, h: 40, r: 0, parent: l.id, data: { text: 'N' }, style: {} })
			const before = structuredClone(l.items)
			const r = layoutOps(l.m, l.id, { today: TODAY, fit: true })
			assert.ok(!r.error)
			apply(l.items, r.ops)
			assert.equal(endDate(l.m, l.id), '1990-03-01', 'only as far as the note allows')
			const f = l.m.abs(l.id)
			const n = l.m.abs('n')
			assert.ok(n.x + n.w <= f.x + lineEnd(chronoLine(l.m, l.id), f.w) + 0.5, 'the note inside the line')
			// without the note: to its content
			const k = l.items.findIndex((i) => i.id === 'n')
			const plain = structuredClone(before)
			plain.splice(k, 1)
			const pm = modelOf(plain)
			apply(plain, layoutOps(pm, l.id, { today: TODAY, fit: true }).ops)
			assert.equal(endDate(pm, l.id), '1990-01-01')
			const pf = pm.abs(l.id)
			const cs = pm.childrenOf(l.id).map((c) => pm.abs(c)).filter((c) => c.data.kind === 'chEvent')
			for (const c of cs) assert.ok(c.x >= pf.x - 0.5 && c.x + c.w <= pf.x + pf.w + 0.5, c.data.text)
			// the cards of a side lie in one row: their card parts never overlap (a box runs from its point to its card)
			// no two cards overlap (as the view draws them)
			const drawn = cardsOf(pm, l.id)
			assert.ok(drawn.length > 10)
			for (const p of drawn) for (const q of drawn) if (p !== q) assert.ok(!overlap(p, q), p.text + ' / ' + q.text)
			// (risk) the unit width stays (job 569 never narrows it)
			assert.deepEqual(pm.get(l.id).data.chUnitW, before.find((i) => i.id === l.id).data.chUnitW)
			// the layout after it is stable: laid again it moves nothing (cards apart: placeRows, the tests of steps 6 and 7)
			assert.deepEqual(layoutOps(pm, l.id, { today: TODAY }).ops, [])
			// the inverse restores every item
			const again = structuredClone(before)
			const am = modelOf(again)
			const r2 = layoutOps(am, l.id, { today: TODAY, fit: true })
			apply(again, r2.ops)
			apply(again, r2.inverse)
			assert.deepEqual(again, before)
		})
	}

	test('without fit a line made longer by hand keeps its length', () => {
		const l = lengthened('even')
		const r = layoutOps(l.m, l.id, { today: TODAY })
		apply(l.items, r.ops)
		assert.equal(endDate(l.m, l.id), '1990-05-01')
	})
})

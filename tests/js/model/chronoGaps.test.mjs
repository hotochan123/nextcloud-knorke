/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 620: on a chronology of the scale "With magnifier" a long stretch without an event or period is
 * squeezed to a fixed short width (chronoFrame.js gapsOf). Computed from the dates, never stored; dates ↔ x, the
 * ticks and the line's length follow; a chronology laid before keeps its look until its next change.
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { dateAt, evenUnitsAt, gapUnits, lensUnits, lineEnd, padOf, ticks, xOf } from '../../../src/model/chrono.js'
import { GAP_KEEP, GAP_MIN, GAP_W, chronoLine, gapsOf, layoutOps, lensOf } from '../../../src/model/chronoFrame.js'
import { applyPatch } from '../../../src/model/paths.js'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { dragDates } from '../../../src/model/chronoZone.js'

const TODAY = '2026-12-10'
const ID = 'f0000001'

function modelOf(items) {
	const map = new Map(items.map((i) => [i.id, i]))
	return { items, has: (id) => map.has(id), get: (id) => map.get(id), childrenOf: (id) => items.filter((i) => i.parent === id).map((i) => i.id), abs: (id) => ({ ...map.get(id), r: 0 }) }
}

const event = (id, at, side = 'above') => ({ id, t: 'shape', x: 0, y: 0, w: 160, h: 72, r: 0, z: 'b' + id, parent: ID, data: { kind: 'chEvent', at, side, text: 'E ' + at }, style: {}, group: null, lock: null })
const period = (id, from, to) => ({ id, t: 'shape', x: 0, y: 0, w: 100, h: 28, r: 0, z: 'c' + id, parent: ID, data: { kind: 'chPeriod', from, to, text: 'P' }, style: {}, group: null, lock: null })

/** A chronology of years from 1940, 60 units wide, with these children; laid out unless raw. */
function board(scale, kids, { unit = 'year', start = '1940', units = 60, lay = true } = {}) {
	const items = [{ id: ID, t: 'frame', x: 0, y: 0, w: 2 * 48 + units * 80, h: 420, r: 0, z: 'a0', parent: null, data: { title: 'T', ch: { start, unit, scale, v: 2 } }, style: {}, group: null, lock: null }, ...kids]
	if (lay) apply(items, layoutOps(modelOf(items), ID, { today: TODAY }))
	return items
}

function apply(items, r, inverse = false) {
	assert.equal(r.error, undefined)
	for (const op of inverse ? r.inverse : r.ops) applyPatch(items.find((i) => i.id === op.id), op.p)
	return r
}

const frame = (items) => items.find((i) => i.id === ID)
const line = (items) => chronoLine(modelOf(items), ID)
const gaps = (items) => gapUnits(line(items)).map((g) => [g.a, g.b])
const endDate = (items) => dateAt(line(items), lineEnd(line(items), frame(items).w), frame(items).w, TODAY)
const places = (items) => items.map((i) => [i.id, i.x, i.y, i.w, i.h])

describe('job 620: squeezed gaps on the scale "With magnifier"', () => {
	test('AK1 events 1950 and 1990: one gap [1952, 1988) of width 96; 640 wide is not yet long; none on even and log', () => {
		const ch = { start: '1940', unit: 'year', scale: 'lens', v: 2 }
		const g = gapsOf(ch, [{ at: '1950' }, { at: '1990' }])
		assert.deepEqual(g.map((x) => [x.a, x.b, x.from, x.to]), [['1952', '1988', '1950', '1990']])
		const l = { ...ch, gaps: g }
		assert.ok(Math.abs(xOf(l, '1988', 5000, TODAY) - xOf(l, '1952', 5000, TODAY) - GAP_W) < 1e-6)
		assert.equal([GAP_MIN, GAP_KEEP, GAP_W].join(), '640,160,96')
		assert.deepEqual(gapsOf(ch, [{ at: '1950' }, { at: '1958' }]), [])
		assert.equal(gapsOf(ch, [{ at: '1950' }, { at: '1959' }]).length, 1)
		for (const scale of ['even', 'log']) {
			const c = { ...ch, scale }
			assert.deepEqual(gapsOf(c, [{ at: '1950' }, { at: '1990' }]), [])
			// a gaps list on such a line changes no x
			assert.equal(xOf({ ...c, gaps: g }, '1990', 5000, TODAY), xOf(c, '1990', 5000, TODAY))
			assert.deepEqual(gaps(board(scale, [event('e1', '1950'), event('e2', '1990')])), [])
		}
		assert.equal(xOf({ ...ch, scale: 'even' }, '1990', 5000, TODAY), 48 + 50 * 80)
	})

	test('AK2 a period and a magnifier count as content; never before the first or after the last content', () => {
		const ch = { start: '1940', unit: 'year', scale: 'lens', v: 2 }
		// a period 1960–1985 in the stretch: no gap is left before it (800 wide, 480 left after the margins … one gap), none after
		const g = gapsOf(ch, [{ at: '1950' }, { from: '1962', to: '1985' }, { at: '1990' }])
		assert.deepEqual(g.map((x) => [x.a, x.b]), [['1952', '1960']])
		assert.equal(g[0].to, '1962')
		// a period that fills the stretch: none
		assert.deepEqual(gapsOf(ch, [{ at: '1950' }, { from: '1951', to: '1989' }, { at: '1990' }]), [])
		// a magnifier is content: the gap ends GAP_KEEP before it
		const withLens = { ...ch, lens: [{ a: '1970', b: '1972', k: 4 }] }
		assert.deepEqual(gapsOf(withLens, [{ at: '1950' }, { at: '1971' }, { at: '2000' }]).map((x) => [x.a, x.b]), [['1952', '1968'], ['1974', '1998']])
		// one event on a long line, an empty line: none
		assert.deepEqual(gapsOf(ch, [{ at: '1990' }]), [])
		assert.deepEqual(gapsOf(ch, []), [])
		const items = board('lens', [event('e1', '1990')], { units: 100 })
		assert.deepEqual(gaps(items), [])
	})

	test('AK3 dateAt(xOf(d)) is d before, in and after a gap, beside a magnifier too (year and month line)', () => {
		const ch = { start: '1940', unit: 'year', scale: 'lens', v: 2, lens: [{ a: '1949', b: '1951', k: 3 }] }
		const l = { ...ch, gaps: gapsOf(ch, [{ at: '1950' }, { at: '1990' }]) }
		assert.equal(gapUnits(l).length, 1)
		assert.equal(lensUnits(l).length, 1)
		for (const d of ['1941', '1950', '1952', '1953', '1970', '1987', '1988', '1990', '1995']) {
			assert.equal(dateAt(l, xOf(l, d, 9000, TODAY), 9000, TODAY).slice(0, 4), d, d)
		}
		assert.ok(Math.abs(evenUnitsAt(l, xOf(l, '1970', 9000, TODAY)) - 30) < 1e-6)
		// x grows with the date everywhere
		let prev = -Infinity
		for (let y = 1940; y <= 2000; y++) {
			const x = xOf(l, String(y), 9000, TODAY)
			assert.ok(x > prev, String(y))
			prev = x
		}
		const m = { start: '2020-01-01', unit: 'month', scale: 'lens', v: 2 }
		const lm = { ...m, gaps: gapsOf(m, [{ at: '2020-03-10' }, { at: '2024-06-20' }]) }
		assert.equal(gapUnits(lm).length, 1)
		for (const d of ['2020-02-11', '2020-03-10', '2021-07-04', '2022-12-31', '2024-06-20', '2024-09-01']) {
			assert.equal(dateAt(lm, xOf(lm, d, 9000, TODAY), 9000, TODAY), d, d)
		}
	})

	test('AK4 a "lens" chronology with events 1950 and 1990 is (36 · 80 − 96) narrower than the even one, same end date; nothing computed is stored', () => {
		const even = board('even', [event('e1', '1950'), event('e2', '1990')])
		// the switch "Even" → "With magnifier" as the context bar makes it
		const items = structuredClone(even)
		const r = apply(items, layoutOps(modelOf(items), ID, { today: TODAY, ch: { ...frame(items).data.ch, scale: 'lens' } }))
		assert.equal(frame(items).data.ch.scale, 'lens')
		assert.deepEqual(gaps(items), [['1952', '1988']])
		assert.equal(Math.round((frame(even).w - frame(items).w) * 100) / 100, 36 * 80 - GAP_W)
		assert.equal(endDate(items), endDate(even))
		for (const op of r.ops) {
			const ch = op.p['data.ch']
			if (ch) assert.ok(!('gaps' in ch) && !('lens' in ch) && !('uw' in ch))
		}
		assert.ok(!('gaps' in frame(items).data.ch))
		// the events lie at their squeezed places
		const e2 = items.find((i) => i.id === 'e2')
		const x = xOf(line(items), '1990', frame(items).w, TODAY)
		assert.ok(x >= e2.x - 0.02 && x <= e2.x + e2.w + 0.02)
		assert.equal(Math.round(x), 48 + 12 * 80 + GAP_W + 2 * 80)
	})

	test('AK5 an event put into the gap splits it, the frame grows, the end date stays; deleted again: as before', () => {
		const items = board('lens', [event('e1', '1950'), event('e2', '1990')])
		const before = structuredClone(items)
		const end0 = endDate(items)
		const m = modelOf(items)
		const r = layoutOps(m, ID, { today: TODAY, add: { kind: 'chEvent', at: '1970', side: 'above', w: 160, h: 72 } })
		assert.equal(r.error, undefined)
		items.push({ ...event('e3', '1970'), ...r.added })
		apply(items, r)
		assert.deepEqual(gaps(items), [['1952', '1968'], ['1972', '1988']])
		// 36 squeezed years became 4 true ones and two gaps
		assert.equal(Math.round((frame(items).w - frame(before).w) * 100) / 100, 4 * 80 + 2 * GAP_W - GAP_W)
		assert.equal(endDate(items), end0)
		// deleted again
		const r2 = layoutOps(modelOf(items), ID, { today: TODAY, drop: new Set(['e3']) })
		apply(items, r2)
		const rest = items.filter((i) => i.id !== 'e3')
		assert.deepEqual(places(rest), places(before))
		assert.equal(endDate(rest), end0)
		// and the inverse of the first step restores the places exactly (undo)
		const undo = structuredClone(before)
		const ra = layoutOps(modelOf(undo), ID, { today: TODAY, add: { kind: 'chEvent', at: '1970', side: 'above', w: 160, h: 72 } })
		apply(undo, ra)
		apply(undo, ra, true)
		assert.deepEqual(places(undo), places(before))
	})

	test('AK6 a chronology laid without gaps keeps its look; its next layout squeezes it', () => {
		// laid as before the job: the places of an even line
		const items = board('even', [event('e1', '1950'), event('e2', '1990'), period('p1', '1991', '1993')])
		const w0 = frame(items).w
		frame(items).data.ch = { ...frame(items).data.ch, scale: 'lens' }
		assert.deepEqual(gaps(items), [], 'no gaps while the children lie without them')
		const l = line(items)
		assert.equal(xOf(l, '1990', w0, TODAY), 48 + 50 * 80)
		assert.ok(ticks(l, w0, TODAY).every((t) => !t.gap))
		// an older client lays a squeezed one without gaps again: read as without
		const r = apply(items, layoutOps(modelOf(items), ID, { today: TODAY }))
		assert.ok(r.ops.length > 0)
		assert.deepEqual(gaps(items), [['1952', '1988']])
		assert.equal(Math.round((w0 - frame(items).w) * 100) / 100, 36 * 80 - GAP_W)
		const e2 = items.find((i) => i.id === 'e2')
		const x = xOf(line(items), '1990', frame(items).w, TODAY)
		assert.ok(x >= e2.x - 0.02 && x <= e2.x + e2.w + 0.02)
		assert.equal(items.find((i) => i.id === 'p1').x, Math.round(xOf(line(items), '1991', frame(items).w, TODAY) * 100) / 100)
		// a second layout changes nothing
		assert.equal(layoutOps(modelOf(items), ID, { today: TODAY }).ops.length, 0)
	})

	test('AK7 no tick inside a gap, one at each border with the border\'s date', () => {
		const items = board('lens', [event('e1', '1950'), event('e2', '1990')])
		const l = line(items)
		const W = frame(items).w
		const x0 = xOf(l, '1952', W, TODAY)
		const x1 = xOf(l, '1988', W, TODAY)
		const tk = ticks(l, W, TODAY)
		assert.ok(tk.every((t) => !(t.x > x0 + 1e-6 && t.x < x1 - 1e-6)))
		assert.deepEqual(tk.filter((t) => t.gap).map((t) => [t.date, Math.round(t.x)]), [['1952', Math.round(x0)], ['1988', Math.round(x1)]])
		assert.ok(tk.length > 4)
		for (let i = 1; i < tk.length; i++) assert.ok(tk[i].x > tk[i - 1].x)
	})

	test('risk: a magnifier beside a long empty stretch stays unsqueezed, the gap starts after it', () => {
		const kids = []
		for (let i = 0; i < 8; i++) kids.push(event('d' + i, '1950-0' + (i + 1) + '-01', i % 2 ? 'below' : 'above'))
		kids.push(event('z1', '1990'))
		const items = board('lens', kids)
		const l = line(items)
		assert.equal(lensUnits(l).length, 1)
		const g = gapUnits(l)
		assert.equal(g.length, 1)
		assert.ok(g[0].ua >= lensUnits(l)[0].ub + GAP_KEEP / 80 - 1e-9)
		assert.deepEqual(lensOf(l, kids.map((k) => ({ id: k.id, at: k.data.at, data: k.data }))).lens, l.lens)
		const W = frame(items).w
		assert.ok(xOf(l, '1990', W, TODAY) <= lineEnd(l, W) && xOf(l, '1950', W, TODAY) >= padOf(l))
	})

	test('round 1: a locked event behind a gap does not block a change elsewhere; the line then stays true to scale', () => {
		// laid without gaps (before the job): the places of an even line
		const items = board('even', [event('e1', '1950'), event('e2', '1990')])
		frame(items).data.ch = { ...frame(items).data.ch, scale: 'lens' }
		items.find((i) => i.id === 'e2').lock = { by: 'alice', at: 1 }
		const w0 = frame(items).w
		const x2 = items.find((i) => i.id === 'e2').x
		const r = layoutOps(modelOf(items), ID, { today: TODAY, add: { kind: 'chEvent', at: '1945', side: 'above', w: 160, h: 72 } })
		assert.equal(r.error, undefined)
		assert.ok(r.added)
		items.push({ ...event('e3', '1945'), ...r.added })
		apply(items, r)
		assert.equal(items.find((i) => i.id === 'e2').x, x2, 'the locked event stays')
		assert.equal(frame(items).w, w0)
		assert.deepEqual(gaps(items), [], 'read as laid without gaps')
		// a change that must move the locked event is still refused
		assert.equal(layoutOps(modelOf(items), ID, { today: TODAY, dates: new Map([['e2', { at: '1980' }]]) }).error, 'locked')
		// unlocked: the next layout squeezes it
		items.find((i) => i.id === 'e2').lock = null
		apply(items, layoutOps(modelOf(items), ID, { today: TODAY }))
		assert.deepEqual(gaps(items), [['1952', '1988']])
	})

	test('round 2: a dragged child keeps the gaps: the only event behind the gap, moved locally over its place without gaps', () => {
		const items = board('lens', [event('e1', '1950'), event('e2', '1990')], { lay: false })
		// laid as the scale switch lays it (with the gap), the line then lengthened to 2035
		frame(items).data.ch.scale = 'even'
		apply(items, layoutOps(modelOf(items), ID, { today: TODAY }))
		apply(items, layoutOps(modelOf(items), ID, { today: TODAY, ch: { ...frame(items).data.ch, scale: 'lens' } }))
		apply(items, layoutOps(modelOf(items), ID, { today: TODAY, extend: { left: 0, right: 35 * 80 } }))
		const m = new SceneModel()
		m.load(structuredClone(items))
		assert.deepEqual(gapUnits(chronoLine(m, ID)).map((g) => [g.a, g.b]), [['1952', '1988']])
		const e2 = structuredClone(m.get('e2'))
		const W = m.get(ID).w
		for (const dx of [500, 2000, 2700, 2780, 2850, 2900]) {
			m.moveLocal(['e2'], dx - (m.get('e2').x - e2.x), 0)
			assert.deepEqual(gapUnits(chronoLine(m, ID)).map((g) => [g.a, g.b]), [['1952', '1988']], 'the gap stays at dx ' + dx)
			const d = dragDates(m, m.get('e2'), { x: e2.x }, dx, TODAY)
			assert.equal(Number(d.at.slice(0, 4)), 1990 + Math.round(dx / 80), 'the date at dx ' + dx)
			assert.deepEqual(m.storedBox('e2'), { x: e2.x, y: e2.y, w: e2.w })
		}
		assert.ok(W > 0)
		// taken back (Esc): nothing kept
		m.moveLocal(['e2'], e2.x - m.get('e2').x, 0)
		assert.equal(m.storedBox('e2'), null)
		// dropped: its upsert ends the local state
		m.moveLocal(['e2'], 300, 0)
		m.apply({ upserts: [{ ...structuredClone(m.get('e2')) }] })
		assert.equal(m.storedBox('e2'), null)
	})

	test('round 2: a period whose end is dragged (a local box) keeps the gaps too', () => {
		const items = board('even', [event('e1', '1950'), period('p1', '1990', '1993')])
		apply(items, layoutOps(modelOf(items), ID, { today: TODAY, ch: { ...frame(items).data.ch, scale: 'lens' } }))
		const m = new SceneModel()
		m.load(structuredClone(items))
		const g0 = gapUnits(chronoLine(m, ID)).map((g) => [g.a, g.b])
		assert.equal(g0.length, 1)
		const p = m.get('p1')
		// the transformer moves its left edge far to the right, over where 1990 lies without the gap
		for (const dx of [200, 2600, 2784, 2900]) {
			m.setBoxesLocal(new Map([['p1', { x: p.x + dx - (m.get('p1').x - items.find((i) => i.id === 'p1').x), w: 40 }]]))
			assert.deepEqual(gapUnits(chronoLine(m, ID)).map((g) => [g.a, g.b]), g0, 'at ' + dx)
		}
	})

	test('risk: a day line with three empty months squeezes them and never answers "long"', () => {
		const items = board('lens', [event('e1', '2024-01-05'), event('e2', '2024-04-20')], { unit: 'day', start: '2024-01-01', units: 12, lay: false })
		const r = apply(items, layoutOps(modelOf(items), ID, { today: TODAY }))
		assert.equal(r.error, undefined)
		assert.deepEqual(gaps(items), [['2024-01-07', '2024-04-18']])
		assert.ok(frame(items).w < 2000)
	})
})

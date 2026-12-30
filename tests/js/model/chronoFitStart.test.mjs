/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 631: "shorten" at the left end of a chronology (fitStart) and "Fit to content" at both ends (fitPlan).
 * The line starts with the whole unit of its first date, its right end keeps its date, every date stays.
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { dateAt, decW, lineEnd, padOf, refX, scaleUnits, unitW, unitsOf, unitsSpanned, xOf } from '../../../src/model/chrono.js'
import { EVEN_W_MAX, chronoLine, evenStemsFit, fitEnd, fitPlan, layoutOps } from '../../../src/model/chronoFrame.js'
import { applyPatch } from '../../../src/model/paths.js'

const TODAY = '2026-12-10'
const ID = 'f0000001'

function modelOf(items) {
	const map = new Map(items.map((i) => [i.id, i]))
	return { has: (id) => map.has(id), get: (id) => map.get(id), childrenOf: (id) => items.filter((i) => i.parent === id).map((i) => i.id), abs: (id) => (map.has(id) ? { ...map.get(id), r: 0 } : null) }
}
const item = (id, data, extra = {}) => ({ id, t: 'shape', x: 0, y: 0, w: 160, h: 72, r: 0, z: 'b' + id, parent: ID, data, style: {}, group: null, lock: null, ...extra })
const event = (id, at, side = 'above') => item(id, { kind: 'chEvent', at, side, text: 'E ' + at })
const period = (id, from, to) => item(id, { kind: 'chPeriod', from, to, text: 'P' })
const note = (x, w = 60) => item('n', { text: 'N' }, { t: 'sticky', x, y: 10, w, h: 40 })
const frame = (items) => items.find((i) => i.id === ID)
const lineOf = (items) => chronoLine(modelOf(items), ID)

function lay(items, o = {}) {
	const r = layoutOps(modelOf(items), ID, { today: TODAY, ...o })
	assert.equal(r.error, undefined)
	for (const op of r.ops) applyPatch(items.find((i) => i.id === op.id), op.p)
	return r
}
/** A chronology laid with these children, its line at least n units long. */
function chronology(ch, n, kids, extra = {}) {
	const items = [{ id: ID, t: 'frame', x: 1000, y: 0, w: 96 + n * 80, h: 420, r: 0, z: 'a0', parent: null, data: { title: 'T', ch: { v: 2, ...ch } }, style: {}, group: null, lock: null, ...extra }, ...structuredClone(kids)]
	lay(items)
	return items
}
const plan = (items, side = null) => fitPlan(modelOf(items), ID, side, TODAY)
function endDate(items) {
	const l = lineOf(items)
	return dateAt(l, lineEnd(l, frame(items).w), frame(items).w, TODAY)
}
const units = (items) => unitsSpanned(lineOf(items), frame(items).w)
/** Each event's and period's start in the world, by its date. */
const worldOf = (items) => items.filter((i) => i.data.kind).map((i) => frame(items).x + xOf(lineOf(items), i.data.at ?? i.data.from, frame(items).w, TODAY))
const fits = (items) => evenStemsFit(lineOf(items), items.filter((i) => i.data.kind === 'chEvent').map((i) => ({ id: i.id, at: i.data.at, data: i.data, side: i.data.side })))
const datesOf = (items) => items.map((i) => [i.data.at, i.data.from, i.data.to])
const near = (a, b, what, eps = 0.05) => assert.ok(Math.abs(a - b) <= eps, `${what}: ${a} / ${b}`)

describe('job 631 AK1: the left end comes in to the unit of the first date', () => {
	for (const scale of ['even', 'lens']) {
		for (const [unit, start, first, last, want] of [
			['day', '2024-03-01', '2024-03-07', '2024-04-20', '2024-03-07'],
			['week', '2024-01-01', '2024-02-08', '2024-08-20', '2024-02-05'],
			['month', '1989-01-01', '1989-11-09', '1992-03-01', '1989-11-01'],
			['month', '1989-01-15', '1989-11-01', '1992-03-01', '1989-11-01'],
			['year', '1960', '1982-05-03', '2030', '1982'],
			['year', '-100', '-44', '0012', '-44'],
			['year', '-10', '0003', '0030', '0003'],
		]) {
			test(`${scale}, ${unit} from ${start}: an event and a period first`, () => {
				for (const kids of [[event('a', first), event('b', last)], [period('a', first, last), event('b', last, 'below')]]) {
					const items = chronology({ start, unit, scale }, 10, kids)
					const before = { end: endDate(items), world: worldOf(items), dates: datesOf(items), uw: unitW(lineOf(items)) }
					const r = lay(items, plan(items, 'left'))
					assert.ok(r.ops.length > 0)
					assert.equal(frame(items).data.ch.start, want)
					assert.equal(endDate(items), before.end)
					assert.deepEqual(datesOf(items), before.dates)
					assert.equal(unitW(lineOf(items)), before.uw)
					worldOf(items).forEach((x, i) => near(x, before.world[i], 'in the world'))
					assert.equal(plan(items, 'left'), null, 'nothing left to shorten there')
					assert.deepEqual(lay(items).ops, [], 'the next layout moves nothing')
				}
			})
		}
	}
})

describe('job 631 AK2: its limits', () => {
	test('at least four units; a line that starts with its content, an empty one: nothing', () => {
		const items = chronology({ start: '2016', unit: 'year', scale: 'even' }, 5, [event('a', '2020')])
		assert.equal(endDate(items), '2021')
		lay(items, plan(items, 'left'))
		assert.deepEqual([frame(items).data.ch.start, endDate(items)], ['2017', '2021'])
		assert.equal(plan(items, 'left'), null)
		assert.equal(plan(chronology({ start: '2016', unit: 'year', scale: 'even' }, 9, [event('a', '2016-05-01')]), 'left'), null)
		for (const side of ['left', 'right', null]) {
			assert.equal(plan(chronology({ start: '2016', unit: 'year', scale: 'lens' }, 12, []), side), null)
			assert.equal(plan(chronology({ start: '1900', unit: 'year', scale: 'log' }, 12, []), side), null)
			assert.equal(fitPlan(modelOf([]), ID, side, TODAY), null)
		}
	})

	for (const scale of ['even', 'lens']) {
		test(`${scale}: a note left of the first event stays inside the line; one at the start holds it`, () => {
			const items = chronology({ start: '2000', unit: 'year', scale }, 20, [event('a', '2010'), event('b', '2018'), note(48 + 5.5 * 80)])
			const world = frame(items).x + items.find((i) => i.id === 'n').x
			lay(items, plan(items, 'left'))
			assert.equal(frame(items).data.ch.start, '2005')
			const n = items.find((i) => i.id === 'n')
			near(frame(items).x + n.x, world, 'the note in the world')
			assert.ok(n.x >= padOf(lineOf(items)))
			assert.equal(plan(items, 'left'), null)
			assert.equal(plan(chronology({ start: '2000', unit: 'year', scale }, 20, [event('a', '2010'), note(10)]), 'left'), null)
		})
	}

	test('a magnifier at the first date is never cut: a day line starts with its Monday', () => {
		// 2024-03-10 is a Sunday: its week starts on 2024-03-04
		const kids = ['2024-03-10', '2024-03-10', '2024-03-10', '2024-03-10', '2024-04-20'].map((d, i) => event('e' + i, d, i % 2 ? 'below' : 'above'))
		const items = chronology({ start: '2024-02-01', unit: 'day', scale: 'lens' }, 20, kids)
		const end = endDate(items)
		lay(items, plan(items, 'left'))
		assert.equal(frame(items).data.ch.start, '2024-03-04')
		assert.equal(scaleUnits(lineOf(items))[0].ua, 0)
		assert.equal(endDate(items), end)
		assert.equal(plan(items, 'left'), null)
	})

	test('an even line with a crowd at its first date keeps the room its cards need there, its units and frame never grow', () => {
		const kids = ['2010-01-05', '2011', '2012', '2025'].map((d, i) => event('e' + i, d))
		const items = chronology({ start: '2000', unit: 'year', scale: 'even' }, 27, kids)
		assert.ok(fits(items))
		const w = frame(items).w
		const u = unitW(lineOf(items))
		// right at the crowd the line would need wider units
		const cut = structuredClone(items)
		lay(cut, { ch: { ...frame(items).data.ch, start: '2010' }, extend: { left: -10 * u, right: 0 } })
		assert.ok(frame(cut).w > w + 100)
		lay(items, plan(items, 'left'))
		assert.equal(frame(items).data.ch.start, '2009')
		assert.ok(frame(items).w < w)
		assert.equal(plan(items, 'left'), null)
	})

	test('an even line at its greatest length loses its empty years too, within that length', () => {
		const kids = Array.from({ length: 30 }, (_, i) => event('e' + i, String(1760 + Math.floor(i * i * 40 / 900)), i % 2 ? 'above' : 'below'))
		const items = chronology({ start: '1740', unit: 'year', scale: 'even' }, 60, kids)
		assert.ok(!fits(items))
		const end = endDate(items)
		lay(items, plan(items, 'left'))
		assert.deepEqual([frame(items).data.ch.start, endDate(items)], ['1760', end])
		assert.ok(frame(items).w <= EVEN_W_MAX + 80)
		assert.equal(plan(items, 'left'), null)
	})

	test('logarithmic: to the whole power of ten of the first date, at least four steps, never both ends', () => {
		for (const [first, kids, steps] of [['-5000', [], 4], ['-200000', [], 6], ['2000', [], 4], ['2000', [note(48 + 128 * 2.5)], 8]]) {
			const items = chronology({ start: '1900', unit: 'year', scale: 'log' }, 0, [event('a', first), event('b', '2020'), ...kids], { w: 96 + 10.3 * 128 })
			const right = frame(items).x + refX(lineOf(items), frame(items).w)
			const world = worldOf(items)
			assert.equal(plan(items), null)
			assert.equal(plan(items, 'right'), null)
			lay(items, plan(items, 'left'))
			const l = lineOf(items)
			near((refX(l, frame(items).w) - padOf(l)) / decW(l), steps, first)
			near(frame(items).x + refX(l, frame(items).w), right, 'the reference stays')
			worldOf(items).forEach((x, i) => near(x, world[i], 'in the world'))
			assert.equal(plan(items, 'left'), null)
		}
	})
})

describe('job 631 AK3: both ends', () => {
	test('600 made lines: the right end of fitEnd, never longer, all dates and notes kept, then nothing left; the inverse', () => {
		let seed = 631
		const rnd = (n) => {
			seed = (seed * 1103515245 + 12345) % 2147483648
			return Math.floor(seed / 2147483648 * n)
		}
		const spans = { day: 1, week: 7, month: 30.4, year: 365.2425 }
		const iso = (d) => new Date(d * 86400000).toISOString().slice(0, 10)
		const seen = { left: 0, right: 0, both: 0, widened: 0, gaps: 0, lens: 0 }
		for (let i = 0; i < 600; i++) {
			const unit = ['day', 'week', 'month', 'year'][rnd(4)]
			const scale = ['even', 'lens'][rnd(2)]
			const n = 5 + rnd(i % 10 === 0 ? 300 : 60)
			const s0 = 8000 + rnd(3000)
			const at = () => iso(s0 + Math.floor(rnd(n * 100) / 100 * spans[unit]))
			const kids = []
			const dense = at()
			for (let k = 1 + rnd(9); k > 0; k--) kids.push(event('e' + k, rnd(3) === 0 ? dense : at(), rnd(2) ? 'above' : 'below'))
			if (rnd(3) === 0) kids.push(period('p', ...[at(), at()].sort()))
			const items = chronology({ start: iso(s0), unit, scale }, n + rnd(100) / 100, kids)
			if (rnd(4) === 0) {
				items.push(note(rnd(Math.max(1, Math.floor(frame(items).w) - 60))))
				lay(items)
			}
			const what = JSON.stringify({ i, unit, scale, n })
			const before = structuredClone(items)
			const n0 = units(items)
			const u0 = unitW(lineOf(items))
			const end = fitEnd(modelOf(items), ID, TODAY)
			const oldEnd = endDate(items)
			const sides = { left: plan(items, 'left'), right: plan(items, 'right') }
			const both = plan(items)
			assert.equal(both !== null, sides.right !== null || sides.left !== null, what)
			if (both === null) continue
			if (scale === 'lens') seen.gaps += scaleUnits(lineOf(items)).some((g) => g.gap) ? 1 : 0, seen.lens += scaleUnits(lineOf(items)).some((g) => !g.gap) ? 1 : 0
			for (const side of ['left', 'right', null]) {
				const p = side === null ? both : sides[side]
				if (p === null) continue
				const a = structuredClone(before)
				const r = lay(a, p)
				const w = what + ' ' + side
				assert.ok(units(a) < n0 - 1e-6, w + ' shorter')
				assert.ok(units(a) >= 4 - 1e-3, w + ' at least four')
				// the room of the cards right of the end comes in steps of 80; a line whose cards do not fit (at EVEN_W_MAX)
				// gets wider units up to there
				assert.ok(frame(a).w <= frame(before).w + (side === 'left' ? 1 : 81) || (!fits(before) && frame(a).w <= EVEN_W_MAX + 80), w + ' no wider frame')
				if (side === 'left') assert.equal(endDate(a), oldEnd, w)
				else if (end !== null) assert.equal(endDate(a), end.at, w)
				if (side === 'right') assert.equal(frame(a).data.ch.start, frame(before).data.ch.start, w)
				assert.deepEqual(datesOf(a), datesOf(before), w)
				const l = lineOf(a)
				const f = frame(a)
				for (const c of a) {
					if (!c.data.kind) continue
					assert.ok(unitsOf(l, c.data.at ?? c.data.from) >= -1e-9, w + ' first date on the line')
					assert.ok(c.x >= -0.5 && c.x + c.w <= f.w + 0.5, w + ' inside the frame')
				}
				const nt = a.find((c) => c.id === 'n')
				const nt0 = before.find((c) => c.id === 'n')
				const same = Math.abs(unitW(l) - u0) < 1e-9
				if (!same) seen.widened++
				if (nt && same) {
					near(f.x + nt.x, frame(before).x + nt0.x, w + ' the note in the world')
					if (nt0.x >= 48) assert.ok(nt.x >= 48 - 0.5, w + ' the note inside')
				}
				// (wider units leave a note over fewer of them: the right end may then come in further)
				if (same || !nt) assert.equal(plan(a, side), null, w + ' a second time nothing')
				seen[side ?? 'both']++
				for (const op of [...r.inverse].reverse()) applyPatch(a.find((c) => c.id === op.id), op.p)
				assert.deepEqual(a, before, w + ' the inverse')
			}
		}
		for (const k of ['left', 'right', 'both', 'gaps', 'lens', 'widened']) assert.ok(seen[k] > 20, k + ' ' + seen[k])
	})

	test('the right end first: the left one leaves four units before it', () => {
		const items = chronology({ start: '2016', unit: 'year', scale: 'even' }, 12, [event('a', '2024')])
		lay(items, { extend: { left: 0, right: 240 } })
		lay(items, plan(items))
		assert.deepEqual([frame(items).data.ch.start, endDate(items)], ['2021', '2025'])
		assert.equal(plan(items), null)
	})
})

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 566: a new unit of a chronology keeps the frame's width. The width of a unit (data.chUnitW) follows
 * from the line's length; the axis thins its labels out (calendar ticks); the ends, the zone, the magnifier and the
 * snapping keep working; without the field everything is as before.
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { CH_UNIT_W, dateAt, lensAt, lensLevel, lineEnd, padOf, snapAt, ticks, unitW, xOf } from '../../../src/model/chrono.js'
import { checkChUnitW, chronoLine, layoutOps, lineOfData, storedCh, storedLast, unitWOf, unitWidthFor } from '../../../src/model/chronoFrame.js'
import { endDate, endRoom, extendPlan, stepUnits } from '../../../src/model/chronoEdit.js'
import { zoneDates, zonePossible } from '../../../src/model/chronoZone.js'
import { applyPatch } from '../../../src/model/paths.js'
import { TODAY, autumn1989 } from '../../../dev/e2e/fixtures/boards6b.mjs'

function modelOf(items) {
	const map = new Map(items.map((i) => [i.id, i]))
	return { items, has: (id) => map.has(id), get: (id) => map.get(id), childrenOf: (id) => items.filter((i) => i.parent === id).map((i) => i.id), abs: (id) => ({ ...map.get(id), r: 0 }) }
}

/** The unit change as BoardSession.setChrono does it; the ops applied to a copy. (Job 569) widen false: the unit rule alone. */
function switchUnit(items, id, unit, widen = true) {
	const m = modelOf(items)
	const it = m.get(id)
	const next = { ...it.data.ch, unit }
	const evs = items.filter((c) => c.parent === id && c.data?.kind === 'chEvent').map((c) => ({ id: c.id, at: c.data.at, data: c.data }))
	const uw = unitWidthFor(chronoLine(m, id), next, it.w, storedLast(m, id), TODAY, evs)
	const r = layoutOps(m, id, { ch: next, unitW: uw, today: TODAY, widen })
	assert.equal(r.error, undefined)
	const after = structuredClone(items)
	for (const op of r.ops) applyPatch(after.find((i) => i.id === op.id), op.p)
	return { r, after, m2: modelOf(after) }
}

/** An 80-year chronology of years 1940–2019, one event every four years (v 2), laid out. */
function eighty(scale = 'even') {
	const id = 'f0000001'
	const items = [{ id, t: 'frame', x: 0, y: 0, w: 2 * 48 + 81 * 80, h: 420, r: 0, z: 'a0', parent: null, data: { title: '80', ch: { start: '1940', unit: 'year', scale, v: 2 } }, style: {}, group: null, lock: null }]
	for (let i = 0; i < 80; i += 4) {
		items.push({ id: 'e' + String(i).padStart(7, '0'), t: 'shape', x: 0, y: 0, w: 160, h: 72, r: 0, z: 'b' + i, parent: id, data: { kind: 'chEvent', at: String(1940 + i), side: i % 8 ? 'above' : 'below', text: 'E' + i }, style: {}, group: null, lock: null })
	}
	const r = layoutOps(modelOf(items), id, { today: TODAY })
	for (const op of r.ops) applyPatch(items.find((i) => i.id === op.id), op.p)
	return { id, items }
}

describe('job 566: the unit keeps the width', () => {
	test('AK1 "Herbst 1989" month → day: same width, the events where they were, one undo step back', () => {
		const b = autumn1989()
		const f0 = b.items.find((i) => i.id === b.id)
		const line0 = lineOfData(f0.data)
		const len0 = lineEnd(line0, f0.w) - padOf(line0)
		// (job 569) the unit rule alone: "Herbst 1989" as laid before job 569 would widen for its cards (chronoEvenStems)
		const { r, after, m2 } = switchUnit(b.items, b.id, 'day', false)
		const f1 = after.find((i) => i.id === b.id)
		assert.ok(Math.abs(f1.w - f0.w) <= 2, `width ${f0.w} → ${f1.w}`)
		assert.equal(f1.data.chUnitW.u, 'day')
		assert.ok(!('uw' in f1.data.ch), 'uw is never stored in data.ch')
		const line1 = chronoLine(m2, b.id)
		for (const e of b.items.filter((i) => i.data?.kind === 'chEvent')) {
			const e1 = after.find((i) => i.id === e.id)
			assert.equal(e1.data.at, e.data.at, 'the date stays')
			const x0 = xOf(line0, e.data.at, f0.w, TODAY)
			const x1 = xOf(line1, e.data.at, f1.w, TODAY)
			assert.ok(Math.abs(x1 - x0) <= 0.01 * len0, `${e.data.at}: ${x0} → ${x1}`)
		}
		const back = structuredClone(after)
		for (const op of r.inverse) applyPatch(back.find((i) => i.id === op.id), op.p)
		const fb = back.find((i) => i.id === b.id)
		assert.deepEqual([fb.w, fb.data.ch, fb.data.chUnitW ?? null], [f0.w, f0.data.ch, null])
		for (const e of b.items) {
			const eb = back.find((i) => i.id === e.id)
			assert.deepEqual([eb.x, eb.y, eb.w, eb.h], [e.x, e.y, e.w, e.h], e.id)
		}
	})

	test('AK1 (round 1) on the scale "With magnifier", every new chronology\'s: "Herbst 1989" keeps its width on day, week and year', () => {
		const b = autumn1989({ scale: 'lens' })
		const f0 = b.items.find((i) => i.id === b.id)
		for (const unit of ['day', 'week', 'year']) {
			const { after, m2 } = switchUnit(b.items, b.id, unit)
			const f1 = after.find((i) => i.id === b.id)
			const line = chronoLine(m2, b.id)
			const line0 = chronoLine(modelOf(b.items), b.id)
			const len0 = lineEnd(line0, f0.w) - padOf(line0)
			const len1 = lineEnd(line, f1.w) - padOf(line)
			assert.ok(Math.abs(len1 - len0) <= 2, `${unit}: the line ${len0} → ${len1}`)
			// the room of the cards right of the line's end follows the cards (whole steps of 80, Spec-Änderungen round 1)
			assert.ok(Math.abs(f1.w - f0.w) <= CH_UNIT_W, `${unit}: ${f0.w} → ${f1.w}`)
			assert.equal(line.scale, 'lens')
			for (const e of b.items.filter((i) => i.data?.kind === 'chEvent')) assert.ok(xOf(line, e.data.at, f1.w, TODAY) <= lineEnd(line, f1.w) + 0.5, unit + ': ' + e.data.at + ' on the line')
		}
	})

	test('AK2 80 years on weeks and on days: no "long", same width, the line reaches the last event', () => {
		for (const scale of ['even', 'lens']) {
		const { id, items } = eighty(scale)
		const f0 = items.find((i) => i.id === id)
		for (const unit of ['week', 'day']) {
			const { after, m2 } = switchUnit(items, id, unit)
			const f1 = after.find((i) => i.id === id)
			assert.ok(Math.abs(f1.w - f0.w) <= 2, `${unit}: ${f0.w} → ${f1.w}`)
			const line = chronoLine(m2, id)
			assert.ok(xOf(line, '2016', f1.w, TODAY) <= lineEnd(line, f1.w) + 0.5, unit + ': the last event lies on the line')
		}
		}
	})

	test('AK3 without the field as before; a field of another unit is ignored', () => {
		const ch = { start: '2016', unit: 'year', scale: 'even' }
		assert.equal(unitWOf({ ch }), undefined)
		assert.equal(lineOfData({ ch }), ch)
		assert.equal(unitWOf({ ch, chUnitW: { u: 'month', w: 3 } }), undefined)
		assert.equal(unitW(lineOfData({ ch, chUnitW: { u: 'month', w: 3 } })), CH_UNIT_W)
		assert.equal(unitWOf({ ch, chUnitW: { u: 'year', w: 3 } }), 3)
		assert.deepEqual(ticks(ch, 960, TODAY).map((t) => [t.x, t.date, t.major]), [
			[0, '2016', false], [80, '2017', false], [160, '2018', false], [240, '2019', false], [320, '2020', true], [400, '2021', false],
			[480, '2022', false], [560, '2023', false], [640, '2024', false], [720, '2025', false], [800, '2026', false], [880, '2027', false], [960, '2028', false],
		])
		assert.equal(xOf(ch, '2020', 960, TODAY), 320)
		assert.equal(dateAt(ch, 400, 960, TODAY), '2021')
	})

	test('AK4 the axis thins out: calendar ticks of years on 80 years of days, weeks and months on "Herbst 1989"', () => {
		const { id, items } = eighty()
		const { after, m2 } = switchUnit(items, id, 'day')
		const f = after.find((i) => i.id === id)
		const line = chronoLine(m2, id)
		const tk = ticks(line, f.w, TODAY)
		const len = lineEnd(line, f.w) - padOf(line)
		assert.ok(tk.length > 3 && tk.length <= len / 60, `${tk.length} ticks on ${len}`)
		for (const t of tk) {
			assert.match(t.date, /^\d{4}(-01-01)?$/, 'whole years')
			assert.equal(t.major, true)
			assert.ok(t.x >= padOf(line) - 0.5 && t.x <= lineEnd(line, f.w) + 0.5)
		}
		const b = autumn1989()
		const a = switchUnit(b.items, b.id, 'day')
		const fa = a.after.find((i) => i.id === b.id)
		const ta = ticks(chronoLine(a.m2, b.id), fa.w, TODAY)
		assert.ok(ta.length >= 4 && ta.every((t) => typeof t.text === 'string'), 'calendar ticks with their text')
		assert.ok(ta.some((t) => t.major) && ta.some((t) => /^\d{4}-\d{2}-01$/.test(t.date)), 'the months are major')
	})

	test('AK5 month → day → month: the width stays, the unit comes back to about 80', () => {
		const b = autumn1989()
		const f0 = b.items.find((i) => i.id === b.id)
		const d = switchUnit(b.items, b.id, 'day', false)
		const mo = switchUnit(d.after, b.id, 'month', false)
		const f = mo.after.find((i) => i.id === b.id)
		assert.ok(Math.abs(f.w - f0.w) <= 2, `${f0.w} → ${f.w}`)
		assert.ok(Math.abs(f.data.chUnitW.w - 80) <= 0.8, String(f.data.chUnitW.w))
	})

	test('AK6 the ends, the zone and the snapping on 80 years of days', () => {
		const { id, items } = eighty()
		const { after, m2 } = switchUnit(items, id, 'day')
		const f = after.find((i) => i.id === id)
		const line = chronoLine(m2, id)
		const per = stepUnits(line)
		assert.ok(per > 1)
		const room = endRoom(m2, id, TODAY)
		assert.ok(room.unit >= 40 && room.unit <= 160, String(room.unit))
		const right = extendPlan(m2, id, 'right', 1, TODAY)
		assert.ok(right.extend.right >= 40 && right.extend.right <= 160)
		const left = extendPlan(m2, id, 'left', 1, TODAY)
		assert.ok(left.extend.left >= 40 && left.extend.left <= 160)
		const r = layoutOps(m2, id, { ch: left.ch, extend: left.extend, today: TODAY })
		assert.equal(r.error, undefined)
		assert.ok(Math.abs(r.w - (f.w + left.extend.left)) <= 2, 'earlier: the frame grows by the step')
		assert.ok(Math.abs(xOf({ ...line, start: left.ch.start }, '1940', r.w, TODAY) - left.extend.left - xOf(line, '1940', f.w, TODAY)) <= 1, 'the dates stay in the world')
		assert.match(endDate(m2, id, 'right', 1, TODAY), /^\d{4}-\d{2}-\d{2}$/)
		assert.equal(zonePossible(m2, id), true)
		const ev = after.find((i) => i.data?.kind === 'chEvent')
		const z = zoneDates(m2, ev, TODAY)
		assert.ok(z !== null && /^\d{4}-\d{2}-\d{2}$/.test(z.dates.at))
		assert.ok(Math.abs(xOf(line, z.dates.at, f.w, TODAY) - lineEnd(line, f.w)) <= unitW(line) + 0.01, 'the zone lands at the line\'s end')
		assert.match(snapAt(line, 300, f.w, TODAY), /^\d{4}-\d{2}-\d{2}$/, 'a whole day')
	})

	test('AK7 a "lens" line with its own unit width: date and x agree inside and outside the magnifier', () => {
		const b = autumn1989({ scale: 'lens' })
		const { after, m2 } = switchUnit(b.items, b.id, 'day')
		const f = after.find((i) => i.id === b.id)
		const line = chronoLine(m2, b.id)
		assert.ok(line.lens.length > 0, 'a magnifier')
		let inside = 0
		for (const d of ['1989-09-04', '1989-10-07', '1989-11-04', '1989-11-09', '1989-11-28', '1989-12-03', '1990-01-15']) {
			const x = xOf(line, d, f.w, TODAY)
			if (lensAt(line, x) !== null) inside++
			assert.equal(dateAt(line, x, f.w, TODAY), d)
		}
		assert.ok(inside > 0, 'one date lies in a magnifier')
		assert.deepEqual(storedCh(line), f.data.ch)
	})

	test('risk: a broken field falls back to 80; huge spans keep the axis bounded', () => {
		for (const v of [{ u: 'day', w: 1e-300 }, { u: 'day', w: NaN }, { u: 'day', w: '4' }, { u: 'day', w: 1e9 }, { u: 'day' }]) {
			assert.equal(checkChUnitW(v), false)
			assert.equal(unitWOf({ ch: { start: '2016-01-01', unit: 'day', scale: 'even' }, chUnitW: v }), undefined)
		}
		const ch = { start: '0001-01-01', unit: 'day', scale: 'even', v: 2, uw: 0.0001 }
		const W = 2 * 48 + 3652059 * 0.0001
		const tk = ticks(ch, W, TODAY)
		assert.ok(tk.length > 0 && tk.length < 100, String(tk.length))
		assert.equal(lensLevel(0.0001), 'y1000')
	})
})

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 320 (timeline bars keep their dates), AK1 and AK4 (model):
 * - unitsAt and dayAt are inverses (day, week, month; negative units,
 *   February, the turn of the year); unitsAt is continuous at month borders
 * - a day read off a box snaps to a half day within TL_DAY_EPS (the 0.01
 *   rounding of the stored coordinates)
 * - remapBox keeps the dates; back and forth gives the same boxes
 * - retimeOps: patches of the direct bars and milestones only, a locked
 *   one in the way; job 324: bars out of range clamped to 10 or 20000
 * - timelineCsv reads the exact dates, the same before and after a change
 */
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { TL_UNITS, barDates, dayAt, dayOf, milestoneDate, remapBox, unitStartDay, unitsAt } from '../../../src/model/timeline.js'
import { retimeOps, timelineCsv } from '../../../src/model/timelineFrame.js'
import { PLACEMENT, applyPatch } from '../../../src/model/paths.js'

const F = 'F1aaaaaaaaaaaaaa'
const id = (n) => 'B' + String(n).padStart(15, 'a')
const L1 = 'l00000001'
const L2 = 'l00000002'

function timeline(tl = { start: '2026-11-02', unit: 'week' }, p = {}) {
	return {
		id: F, t: 'frame', x: 1000, y: 500, w: 48 + 12 * 80, h: 256, r: 0, z: 'a0', parent: null,
		data: { title: 'Plan', lanes: { [L1]: { o: 'i0', h: 100, t: 'Design' }, [L2]: { o: 'i1', h: 100, t: 'Build' } }, tl },
		style: {}, group: null, lock: null, ...p,
	}
}

function shape(n, kind, x, w, text = '', p = {}) {
	return { id: id(n), t: 'shape', x, y: 86, w, h: kind === 'tlBar' ? 40 : 32, r: 0, z: 'i' + n, parent: F, data: { kind, text }, style: {}, group: null, lock: null, ...p }
}

function model(items) {
	const m = new SceneModel()
	m.load(items)
	return m
}

/** Applies retimeOps and the data.tl change to a copy of the items. */
function retime(items, next) {
	const m = model(items)
	const r = retimeOps(m, F, next)
	assert.equal(r.error, undefined)
	const out = items.map((it) => structuredClone(it))
	for (const op of r.ops) applyPatch(out.find((it) => it.id === op.id), op.p)
	out.find((it) => it.id === F).data.tl = next
	return out
}

describe('job 320 AK1: days and units', () => {
	test('unitsAt and dayAt are inverses', () => {
		const starts = ['2026-11-02', '2026-01-31', '2027-12-15', '2028-02-29']
		for (const start of starts) {
			for (const unit of TL_UNITS) {
				const tl = { start, unit }
				for (const u of [-14, -1.25, 0, 0.5, 1, 3.3, 12, 25.75]) {
					assert.ok(Math.abs(unitsAt(tl, dayAt(tl, u)) - u) < 1e-9, `${start} ${unit} ${u}`)
				}
				const s = dayOf(start)
				for (const d of [s - 40, s - 1, s, s + 0.5, s + 29, s + 400]) {
					assert.ok(Math.abs(dayAt(tl, unitsAt(tl, d)) - d) < 1e-9, `${start} ${unit} day ${d}`)
				}
			}
		}
	})

	test('a unit starts where unitStartDay says; continuous at month borders', () => {
		for (const unit of TL_UNITS) {
			const tl = { start: '2026-01-31', unit }
			for (const i of [-3, 0, 1, 2, 13]) assert.equal(unitsAt(tl, unitStartDay(tl, i)), i, unit + ' ' + i)
		}
		const month = { start: '2026-02-10', unit: 'month' }
		const mar1 = dayOf('2026-03-01')
		assert.ok(Math.abs(unitsAt(month, mar1 - 1e-9) - unitsAt(month, mar1)) < 1e-6)
		assert.equal(unitsAt(month, dayOf('2026-02-15')), 14 / 28)
		assert.equal(unitsAt(month, dayOf('2027-01-01')), 11, 'across the turn of the year')
	})

	test('a read-off day snaps to a half day within TL_DAY_EPS', () => {
		const week = { start: '2026-11-02', unit: 'week' }
		const s = dayOf('2026-11-02')
		// day 3 of a week axis lies at 34.2857…, stored as 34.29
		assert.equal(dayAt(week, 34.29 / 80), s + 3)
		assert.equal(dayAt(week, 34.28 / 80), s + 3)
		assert.equal(dayAt(week, 0.5), s + 3.5)
		assert.ok(Math.abs(dayAt(week, 0.3) - (s + 2.1)) < 1e-9, 'far from a half day: kept')
	})
})

describe('job 320 AK1: boxes keep their dates', () => {
	const week = { start: '2026-11-02', unit: 'week' }
	const day = { start: '2026-11-02', unit: 'day' }
	const month = { start: '2026-11-02', unit: 'month' }

	test('week → day: a two-week bar becomes 14 days; a milestone stays on its day', () => {
		assert.deepEqual(remapBox('tlBar', { x: 48 + 80, w: 160 }, 48, week, day), { x: 48 + 560, w: 1120 })
		// a milestone in the middle of week 3 (day 24.5) lies in the middle of day 24
		assert.deepEqual(remapBox('tlMilestone', { x: 48 + 3 * 80 + 24, w: 32 }, 48, week, day), { x: 48 + 24.5 * 80 - 16, w: 32 })
	})

	test('a later start shifts the bars left by its days', () => {
		assert.deepEqual(remapBox('tlBar', { x: 48 + 80, w: 160 }, 48, week, { start: '2026-11-09', unit: 'week' }), { x: 48, w: 160 })
		assert.deepEqual(remapBox('tlBar', { x: 48 + 80, w: 160 }, 48, day, { start: '2026-10-30', unit: 'day' }), { x: 48 + 4 * 80, w: 160 })
	})

	test('back and forth gives the same boxes', () => {
		const boxes = [
			['tlBar', { x: 48 + 80, w: 160 }, week], ['tlBar', { x: 48 + 3 * 80, w: 10 * 80 }, day], ['tlBar', { x: 48 - 160, w: 80 }, week],
			['tlMilestone', { x: 48 + 3 * 80 + 24, w: 32 }, week], ['tlMilestone', { x: 48 + 17 * 80 + 24, w: 32 }, day],
			['tlBar', { x: 48 + 80, w: 240 }, month], ['tlMilestone', { x: 48 + 80 + 24, w: 32 }, month],
		]
		const axes = [day, week, month, { start: '2026-01-31', unit: 'month' }, { start: '2025-12-29', unit: 'day' }]
		for (const [kind, box, tl] of boxes) {
			for (const other of axes) {
				let b = box
				for (let k = 0; k < 3; k++) b = remapBox(kind, remapBox(kind, b, 48, tl, other), 48, other, tl)
				assert.deepEqual(b, box, `${kind} ${tl.unit} ↔ ${other.start} ${other.unit}`)
			}
		}
	})

	test('a 10-day bar on a month axis: a fraction of a month, exact dates', () => {
		const b = remapBox('tlBar', { x: 48 + 3 * 80, w: 10 * 80 }, 48, day, month)
		// 2026-11-05 … 2026-11-14 in November (30 days)
		assert.deepEqual(b, { x: Math.round((48 + (4 / 30) * 80) * 100) / 100, w: Math.round((10 / 30) * 80 * 100) / 100 })
		assert.deepEqual(barDates(month, b, 48), { from: dayOf('2026-11-05'), start: '2026-11-05', end: '2026-11-14' })
		assert.deepEqual(milestoneDate(week, { x: 48 + 3 * 80 + 24, w: 32 }, 48), { from: dayOf('2026-11-26'), date: '2026-11-26' })
	})
})

describe('job 320: retimeOps and the CSV', () => {
	const items = () => [
		timeline(),
		shape(1, 'tlBar', 48 + 80, 160, 'Build'),
		shape(2, 'tlMilestone', 48 + 3 * 80 + 24, 32, 'Go'),
		shape(3, 'rect', 48 + 80, 160, 'a shape'),
		{ id: id(4), t: 'sticky', x: 300, y: 70, w: 100, h: 100, r: 0, z: 'i4', parent: F, data: { text: 'a note' }, style: {} },
	]

	test('patches of the direct bars and milestones only, with their inverse', () => {
		const m = model(items())
		const r = retimeOps(m, F, { start: '2026-11-02', unit: 'day' })
		assert.deepEqual(r.ops, [
			{ o: 'patch', id: id(1), p: { x: 48 + 560, y: 86, parent: F, w: 1120 } },
			{ o: 'patch', id: id(2), p: { x: 48 + 24.5 * 80 - 16, y: 86, parent: F } },
		])
		for (const op of [...r.ops, ...r.inverse]) {
			assert.equal(PLACEMENT.filter((k) => k in op.p).length, PLACEMENT.length, 'the whole placement (OpValidator PLACEMENT)')
		}
		assert.deepEqual(r.inverse, [
			{ o: 'patch', id: id(1), p: { x: 48 + 80, y: 86, parent: F, w: 160 } },
			{ o: 'patch', id: id(2), p: { x: 48 + 3 * 80 + 24, y: 86, parent: F } },
		])
		assert.deepEqual(retimeOps(m, F, { start: '2026-11-02', unit: 'week' }), { ops: [], inverse: [], adjusted: 0 }, 'nothing moves')
	})

	test('a locked bar that would move', () => {
		const locked = model([timeline(), shape(1, 'tlBar', 48 + 80, 160, '', { lock: { by: 'p', name: 'Bob' } })])
		assert.deepEqual(retimeOps(locked, F, { start: '2026-11-02', unit: 'day' }), { error: 'locked' })
		assert.deepEqual(retimeOps(locked, F, { start: '2026-11-02', unit: 'week' }), { ops: [], inverse: [], adjusted: 0 }, 'a locked bar that stays is no obstacle')
	})

	test('job 324 AK1: bars out of range get width 10 or 20000, their start stays; in range they do not count', () => {
		const day = { start: '2026-11-02', unit: 'day' }
		const month = { start: '2026-11-02', unit: 'month' }
		const week = { start: '2026-11-02', unit: 'week' }
		const short = model([timeline(day), shape(1, 'tlBar', 48 + 80, 80), shape(2, 'tlBar', 48 + 800, 800)])
		const s = retimeOps(short, F, month)
		assert.equal(s.adjusted, 1, 'the one-day bar, not the ten-day one')
		assert.deepEqual(s.ops[0], { o: 'patch', id: id(1), p: { x: remapBox('tlBar', { x: 48 + 80, w: 80 }, 48, day, month).x, y: 86, parent: F, w: 10 } })
		assert.equal(s.ops[1].p.w, 26.67, 'ten days of November, unclamped')
		assert.deepEqual(s.inverse[0], { o: 'patch', id: id(1), p: { x: 48 + 80, y: 86, parent: F, w: 80 } })
		const long = model([timeline(), shape(1, 'tlBar', 48, 43 * 80)])
		const l = retimeOps(long, F, day)
		assert.equal(l.adjusted, 1, '301 days on a day axis')
		assert.deepEqual(l.ops, [{ o: 'patch', id: id(1), p: { x: 48, y: 86, parent: F, w: 20000 } }])
		assert.deepEqual(l.inverse, [{ o: 'patch', id: id(1), p: { x: 48, y: 86, parent: F, w: 43 * 80 } }])
		const year = model([timeline(month), shape(1, 'tlBar', 48, 12 * 80)])
		const there = retimeOps(year, F, day)
		assert.equal(there.ops[0].p.w, 20000)
		let cur = [timeline(month), shape(1, 'tlBar', 48, 12 * 80)]
		cur = retime(retime(cur, day), month)
		const back = cur.find((it) => it.id === id(1))
		assert.ok(Number.isFinite(back.x) && back.w >= 10 && back.w < 12 * 80, 'month → day → month: shorter, never negative or NaN')
		assert.deepEqual(retimeOps(model([timeline(), shape(1, 'tlBar', 48 + 80, 160)]), F, day).adjusted, 0)
	})

	test('job 324 AK2: a locked bar that would be clamped still blocks; a milestone never changes its width', () => {
		const day = { start: '2026-11-02', unit: 'day' }
		const locked = model([timeline(day), shape(1, 'tlBar', 48 + 80, 80, '', { lock: { by: 'p', name: 'Bob' } })])
		assert.deepEqual(retimeOps(locked, F, { start: '2026-11-02', unit: 'month' }), { error: 'locked' })
		const ms = model([timeline(day), shape(1, 'tlMilestone', 48 + 80 + 24, 32)])
		const r = retimeOps(ms, F, { start: '2026-11-02', unit: 'month' })
		assert.equal(r.adjusted, 0)
		assert.ok(r.ops.every((o) => !('w' in o.p)))
		const far = model([timeline(), shape(1, 'tlBar', 9.9e6, 160)])
		const f = retimeOps(far, F, day)
		assert.equal(f.adjusted, 1, 'x beyond 1e7 clamped')
		assert.equal(f.ops[0].p.x, 1e7)
	})

	test('the CSV names the same dates before and after a change of the unit or the start (job 593: a week axis the Friday shown)', () => {
		const before = timelineCsv(model(items()), F)
		assert.equal(before, '﻿Row,Text,Start,End,Progress\r\nDesign,Build,2026-11-09,2026-11-20,\r\nDesign,Go,2026-11-26,2026-11-26,\r\n')
		let cur = items()
		for (const next of [{ start: '2026-11-02', unit: 'day' }, { start: '2026-11-02', unit: 'month' }, { start: '2026-08-17', unit: 'month' }, { start: '2026-10-05', unit: 'week' }, { start: '2026-11-02', unit: 'week' }]) {
			cur = retime(cur, next)
			assert.equal(timelineCsv(model(cur), F), next.unit === 'week' ? before : before.replace('2026-11-20', '2026-11-22'), next.start + ' ' + next.unit)
		}
		assert.deepEqual(cur.map((it) => [it.x, it.w]), items().map((it) => [it.x, it.w]), 'the same boxes again')
	})
})

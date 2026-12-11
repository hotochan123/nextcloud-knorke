/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 556 (typed dates grow the project plan), the pure part (model/planZones.js typedGrowOps):
 * - AK4 days on the axis: null (nothing grows); a month plan with a cut last unit grows to whole units
 * - AK1/AK2/AK3 the ops: the end only the width and the item; the start tl.start whole units earlier, every other
 *   bar and milestone keeping its dates (also a month plan); the inverse restores everything
 * - AK5 refused: a locked child that would move, a frame beyond FRAME_MAX, a bar beyond BAR_W_MAX
 *
 * Factory job 565 (a typed duration grows the plan, durationGrowOps):
 * - AK2 a duration up to the plan's end: null
 * - AK1 beyond it: the plan grows at the end by whole units, the bar keeps its start, nothing else moves; the inverse
 * - AK3 a month plan with a cut last unit grows to whole units (and stays when the bar fits)
 * - AK4 refused: a bar beyond BAR_W_MAX, a frame beyond FRAME_MAX, a locked plan
 */
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { barDays, milestoneDay, planGeo } from '../../../src/model/planEdit.js'
import { durationGrowOps, typedGrowOps } from '../../../src/model/planZones.js'
import { dayOf, isoOf } from '../../../src/model/timeline.js'
import { FRAME_MAX } from '../../../src/model/lanes.js'
import { applyPatch } from '../../../src/model/paths.js'

const F = '01JA00000000000000000000F1'
const B1 = '01JA00000000000000000000B1'
const B2 = '01JA00000000000000000000B2'
const M1 = '01JA00000000000000000000M1'
const L = ['l00000001', 'l00000002']

/** A Z1 plan at (100, 100): head 176 (x0 276), eight units from start. */
const plan = (tl = { start: '2027-01-04', unit: 'week', v: 2 }, o = {}, units = 8) => ({
	id: F, t: 'frame', x: 100, y: 100, w: 176 + units * 80, h: 64 + 2 * 80, r: 0, z: 'a0', parent: null,
	data: { title: 'Plan', lanes: Object.fromEntries(L.map((k, i) => [k, { o: 'i' + i, h: 80, t: 'Row ' + (i + 1) }])), tl },
	style: { fill: '#ffffff' }, ...o,
})
const bar = (id = B1, x = 176 + 2 * 80, o = {}) => ({ id, t: 'shape', x, y: 64 + 16, w: 160, h: 48, r: 0, z: 'b' + id.at(-1), parent: F, data: { kind: 'tlBar', text: 'T' }, style: {}, ...o })
const ms = () => ({ id: M1, t: 'shape', x: 176 + 3 * 80 + 29, y: 64 + 80 + 29, w: 22, h: 22, r: 0, z: 'm1', parent: F, data: { kind: 'tlMilestone', text: 'Go' }, style: {} })

function load(items) {
	const m = new SceneModel()
	m.load(items)
	return m
}
function applyOps(m, ops) {
	const items = new Map([...m.ids()].map((id) => [id, structuredClone(m.get(id))]))
	for (const op of ops) applyPatch(items.get(op.id), op.p)
	return load([...items.values()])
}
const pcOf = (m, id) => ({ c: m.get(id), g: planGeo(m, F), a: m.abs(id) })
const D = (iso) => dayOf(iso)
const dates = (m, id) => {
	const g = planGeo(m, F)
	const a = m.abs(id)
	if (m.get(id).data.kind === 'tlMilestone') return isoOf(milestoneDay(g, a))
	const d = barDays(g, a)
	return d.start + '…' + isoOf(d.to)
}

describe('job 556: typed dates grow the plan (model/planZones.js typedGrowOps)', () => {
	test('AK4 both days on the axis: null', () => {
		const m = load([plan(), bar()])
		assert.equal(typedGrowOps(m, planGeo(m, F), pcOf(m, B1), D('2027-01-04'), D('2027-02-28')), null)
	})

	test('AK1 an end after the plan end: whole units more, only the width and the bar; the inverse restores', () => {
		const m = load([plan(), bar(), bar(B2, 176, { z: 'b2' })])
		const r = typedGrowOps(m, planGeo(m, F), pcOf(m, B1), D('2027-01-18'), D('2027-03-10'))
		assert.equal(r.side, 'end')
		assert.equal(r.date, '2027-03-14', 'the last day of unit 9 (Mar 8–14)')
		assert.deepEqual(r.ops.map((o) => o.id), [F, B1])
		const n = applyOps(m, r.ops)
		assert.equal(n.get(F).w, 176 + 10 * 80)
		assert.equal(n.get(F).data.tl.start, '2027-01-04')
		assert.equal(dates(n, B1), '2027-01-18…2027-03-10')
		assert.equal(dates(n, B2), dates(m, B2))
		const back = applyOps(n, r.inverse)
		assert.deepEqual(back.get(F), m.get(F))
		assert.deepEqual(back.get(B1), m.get(B1))
	})

	test('AK2 a start before the plan start: tl.start whole units earlier, the others keep their dates; the inverse restores', () => {
		const m = load([plan(), bar(), bar(B2, 176 + 80, { z: 'b2' }), ms()])
		const before = { B2: dates(m, B2), M1: dates(m, M1) }
		const r = typedGrowOps(m, planGeo(m, F), pcOf(m, B1), D('2026-12-16'), D('2027-01-31'))
		assert.equal(r.side, 'start')
		assert.equal(r.date, '2026-12-14', 'three weeks earlier')
		const n = applyOps(m, r.ops)
		assert.equal(n.get(F).data.tl.start, '2026-12-14')
		assert.equal(n.get(F).w, 176 + 11 * 80)
		assert.equal(n.get(F).x, 100, 'the frame stays')
		assert.equal(dates(n, B1), '2026-12-16…2027-01-31')
		assert.deepEqual({ B2: dates(n, B2), M1: dates(n, M1) }, before)
		const back = applyOps(n, r.inverse)
		for (const id of [F, B1, B2, M1]) assert.deepEqual(back.get(id), m.get(id), id)
	})

	test('AK3 a milestone after the end and before the start', () => {
		const m = load([plan(), bar(), ms()])
		let r = typedGrowOps(m, planGeo(m, F), pcOf(m, M1), D('2027-03-03'), D('2027-03-03'))
		let n = applyOps(m, r.ops)
		assert.equal(r.side, 'end')
		assert.equal(n.get(F).w, 176 + 9 * 80)
		assert.equal(dates(n, M1), '2027-03-03')
		r = typedGrowOps(m, planGeo(m, F), pcOf(m, M1), D('2027-01-01'), D('2027-01-01'))
		n = applyOps(m, r.ops)
		assert.equal(r.side, 'start')
		assert.equal(n.get(F).data.tl.start, '2026-12-28')
		assert.equal(dates(n, M1), '2027-01-01')
		assert.equal(dates(n, B1), dates(m, B1))
	})

	test('AK4 a month plan with a cut last unit fills it first; earlier by months, the others keep their dates', () => {
		const tl = { start: '2027-01-01', unit: 'month', v: 2 }
		const m = load([plan(tl, { w: 176 + 3.5 * 80 }), bar(B1, 176, { w: 80 }), bar(B2, 176 + 80, { z: 'b2', w: 80 })])
		let r = typedGrowOps(m, planGeo(m, F), pcOf(m, B1), D('2027-01-01'), D('2027-04-20'))
		assert.equal(r.date, '2027-04-30')
		assert.equal(applyOps(m, r.ops).get(F).w, 176 + 4 * 80, 'the cut April filled, nothing more')
		const before = dates(m, B2)
		r = typedGrowOps(m, planGeo(m, F), pcOf(m, B1), D('2026-10-15'), D('2027-01-31'))
		const n = applyOps(m, r.ops)
		assert.equal(n.get(F).data.tl.start, '2026-10-01')
		assert.equal(n.get(F).w, 176 + 6.5 * 80)
		assert.equal(dates(n, B1), '2026-10-15…2027-01-31')
		assert.equal(dates(n, B2), before)
	})

	test('AK5 refused: a locked child that would move, a frame beyond FRAME_MAX, a bar beyond BAR_W_MAX', () => {
		const m = load([plan(), bar(), bar(B2, 176 + 80, { z: 'b2', lock: { by: 'x', at: 1 } })])
		assert.deepEqual(typedGrowOps(m, planGeo(m, F), pcOf(m, B1), D('2026-12-20'), D('2027-01-31')), { error: 'locked' })
		const r = typedGrowOps(m, planGeo(m, F), pcOf(m, B1), D('2027-01-18'), D('2027-04-01'))
		assert.equal(r.side, 'end', 'the end grows beside a locked child')
		const d = load([plan({ start: '2027-01-04', unit: 'day', v: 2 }), ms()])
		assert.deepEqual(typedGrowOps(d, planGeo(d, F), pcOf(d, M1), D('2031-01-01'), D('2031-01-01')), { error: 'refused' },
			'a milestone: more than ' + FRAME_MAX + ' wide')
		const ok = typedGrowOps(d, planGeo(d, F), pcOf(d, M1), D('2027-05-01'), D('2027-05-01'))
		assert.equal(ok.side, 'end', 'within FRAME_MAX it grows')
		const w = load([plan({ start: '2027-01-04', unit: 'day', v: 2 }), bar()])
		assert.deepEqual(typedGrowOps(w, planGeo(w, F), pcOf(w, B1), D('2027-01-06'), D('2027-12-31')), { error: 'refused' },
			'a bar wider than BAR_W_MAX')
	})
})

describe('job 565: a typed duration grows the plan (model/planZones.js durationGrowOps)', () => {
	test('AK2 a duration up to the plan end: null', () => {
		const m = load([plan(), bar()])
		assert.equal(durationGrowOps(planGeo(m, F), pcOf(m, B1), 6 * 80), null)
	})

	test('AK1 beyond the end: whole units more, the bar keeps its start, the others their dates; the inverse', () => {
		const m = load([plan(), bar(), bar(B2, 176), ms()])
		const before = { B2: dates(m, B2), M1: dates(m, M1) }
		const r = durationGrowOps(planGeo(m, F), pcOf(m, B1), 7 * 80)
		assert.equal(r.side, 'end')
		assert.equal(r.date, '2027-03-07')
		assert.deepEqual(r.ops.map((o) => o.id), [F, B1])
		const m2 = applyOps(m, r.ops)
		assert.equal(m2.get(F).w, 176 + 9 * 80)
		assert.equal(m2.get(F).data.tl.start, '2027-01-04')
		assert.deepEqual([m2.get(B1).x, m2.get(B1).w], [176 + 2 * 80, 7 * 80])
		assert.equal(dates(m2, B1), '2027-01-18…2027-03-07')
		assert.deepEqual({ B2: dates(m2, B2), M1: dates(m2, M1) }, before)
		const m3 = applyOps(m2, r.inverse)
		assert.deepEqual([m3.get(F).w, m3.get(B1).x, m3.get(B1).w], [176 + 8 * 80, 176 + 2 * 80, 160])
	})

	test('AK3 a month plan with a cut last unit: grows to whole units, a bar that fits leaves it alone', () => {
		const m = load([plan({ start: '2027-01-01', unit: 'month', v: 2 }, {}, 11.5), bar()])
		assert.equal(durationGrowOps(planGeo(m, F), pcOf(m, B1), 9 * 80), null)
		const r = durationGrowOps(planGeo(m, F), pcOf(m, B1), 10 * 80)
		assert.equal(applyOps(m, r.ops).get(F).w, 176 + 12 * 80)
		assert.equal(r.date, '2027-12-31')
	})

	test('AK4 refused: a bar beyond BAR_W_MAX, a frame beyond FRAME_MAX, a locked plan', () => {
		const m = load([plan(), bar()])
		assert.deepEqual(durationGrowOps(planGeo(m, F), pcOf(m, B1), 251 * 80), { error: 'refused' })
		const big = load([plan(undefined, {}, 1200), bar(B1, 176 + 1190 * 80)])
		assert.ok(176 + 1200 * 80 <= FRAME_MAX)
		assert.deepEqual(durationGrowOps(planGeo(big, F), pcOf(big, B1), 200 * 80), { error: 'refused' })
		const locked = load([plan(undefined, { lock: { by: 'x', at: 1 } }), bar()])
		assert.deepEqual(durationGrowOps(planGeo(locked, F), pcOf(locked, B1), 7 * 80), { error: 'refused' })
	})
})

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 532, AK4 (pure part): model/startSetup.js – the start of a
 * unit, what the card shows first, and what "Finish" changes: a plan's
 * start, unit and width (a bar another person drew meanwhile keeps its dates
 * and is never cut off; a locked one in the way refuses), a chronology's
 * start, unit and width (To before From swapped, before Christ → year, too
 * long refused, logarithmic not offered).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { CH_START_UNITS, chronoSetup, chronoStart, planSetup, planStart, snapPlanStart } from '../../../src/model/startSetup.js'
import { barDates } from '../../../src/model/timeline.js'

const F = '01JST00000000000000000000F'
const B = '01JST00000000000000000000B'
const plan = (o = {}) => ({
	id: F, t: 'frame', x: 0, y: 0, w: 176 + 12 * 80, h: 64 + 240, r: 0, z: 'a0', parent: null,
	data: { title: 'Project plan', lanes: { l00000001: { o: 'i0', h: 80 }, l00000002: { o: 'i1', h: 80 }, l00000003: { o: 'i2', h: 80 } }, tl: { start: '2026-12-07', unit: 'week', v: 2 } },
	style: { fill: '#ffffff' }, ...o,
})
// a bar of weeks 10–11 (another person's)
const bar = (o = {}) => ({ id: B, t: 'shape', x: 176 + 10 * 80, y: 80, w: 160, h: 48, r: 0, z: 'b0', parent: F, data: { kind: 'tlBar', text: 'Late' }, style: {}, ...o })

function modelOf(items) {
	const m = new SceneModel()
	m.load(items)
	return m
}

test('job 532 AK4: the start of a unit – week its ISO Monday, month its 1st, quarter its first month, day itself', () => {
	assert.equal(snapPlanStart('2026-12-09', 'week'), '2026-12-07')
	assert.equal(snapPlanStart('2026-12-07', 'week'), '2026-12-07')
	assert.equal(snapPlanStart('2026-12-13', 'week'), '2026-12-07', 'a Sunday belongs to the week before')
	assert.equal(snapPlanStart('2027-01-01', 'week'), '2026-12-28')
	assert.equal(snapPlanStart('2026-12-09', 'month'), '2026-12-01')
	assert.equal(snapPlanStart('2026-11-09', 'quarter'), '2026-10-01')
	assert.equal(snapPlanStart('2026-12-09', 'day'), '2026-12-09')
})

test('job 532 AK4: what the cards show first', () => {
	const m = modelOf([plan()])
	assert.deepEqual(planStart(m, F), { start: '2026-12-07', unit: 'week', length: 12 })
	assert.deepEqual(chronoStart({ start: '2016', unit: 'year', scale: 'even', v: 2 }, '2028'), { from: '2016', to: '2028', unit: 'year' })
	assert.deepEqual([...CH_START_UNITS], ['day', 'week', 'month', 'year'])
})

test('job 532 AK4: plan – start, unit and width in one set of patches with their inverse; the same values: nothing', () => {
	const m = modelOf([plan()])
	const r = planSetup(m, F, { start: '2026-12-09', unit: 'week', length: 20 })
	assert.deepEqual(r.ops, [{ o: 'patch', id: F, p: { w: 176 + 1600 } }])
	assert.deepEqual(r.inverse, [{ o: 'patch', id: F, p: { w: 176 + 960 } }])
	assert.deepEqual(planSetup(m, F, { start: '2026-12-07', unit: 'week', length: 12 }).ops, [])
	const u = planSetup(m, F, { start: '2026-12-07', unit: 'month', length: 6 })
	assert.deepEqual(u.ops[0], { o: 'patch', id: F, p: { 'data.tl.start': '2026-12-01', 'data.tl.unit': 'month' } })
	assert.deepEqual(u.ops.at(-1), { o: 'patch', id: F, p: { w: 176 + 480 } })
	assert.deepEqual(planSetup(m, F, { start: 'x', unit: 'week', length: 12 }), { error: 'start' })
	assert.deepEqual(planSetup(m, F, { start: '2026-12-07', unit: 'week', length: 4.5 }), { error: 'length' })
	assert.deepEqual(planSetup(m, F, { start: '2026-12-07', unit: 'year', length: 12 }), { error: 'unit' })
})

test('job 532 AK4 / Risiko: a bar another person drew meanwhile keeps its dates and is never cut off; locked in the way: refused', () => {
	const m = modelOf([plan(), bar()])
	const tl0 = m.get(F).data.tl
	const before = barDates(tl0, { x: m.get(B).x, w: m.get(B).w }, 176)
	// a shorter plan than the bar reaches: the width keeps it (weeks 0–11 → 12 units)
	const r = planSetup(m, F, { start: '2026-12-07', unit: 'week', length: 4 })
	assert.deepEqual(r.ops, [], 'the plan is already as long as its bar needs')
	// a later start: the bar keeps its dates (it moves left), the width is the asked one or what it needs
	const r2 = planSetup(m, F, { start: '2026-12-21', unit: 'week', length: 4 })
	const p = r2.ops.find((o) => o.id === B).p
	const after = barDates({ start: '2026-12-21', unit: 'week', v: 2 }, { x: p.x, w: p.w ?? m.get(B).w }, 176)
	assert.deepEqual(after, before)
	const w = r2.ops.find((o) => o.id === F && o.p.w !== undefined).p.w
	assert.ok(w >= p.x + (p.w ?? m.get(B).w), 'never narrower than the bar\'s right end')
	const locked = modelOf([plan(), bar({ lock: { by: 'u', at: 1 } })])
	assert.deepEqual(planSetup(locked, F, { start: '2026-12-21', unit: 'week', length: 12 }), { error: 'locked' })
})

test('job 532 AK4: chronology – From/To swapped, the width to reach To in whole units, BC → year, too long, logarithmic not offered', () => {
	const ch = { start: '2016', unit: 'year', scale: 'even', v: 2 }
	const W = 96 + 12 * 80
	assert.deepEqual(chronoSetup(ch, W, { from: '1990', to: '1945', unit: 'year' }), { ch: { ...ch, start: '1945' }, extend: { left: 0, right: 96 + 45 * 80 - W } })
	assert.deepEqual(chronoSetup(ch, W, { from: '2020', to: '2021', unit: 'year' }).extend.right, 96 + 4 * 80 - W, 'at least CH_UNITS_MIN')
	assert.equal(chronoSetup(ch, W, { from: '44 BC', to: '14', unit: 'month' }).ch.unit, 'year')
	assert.deepEqual(chronoSetup(ch, W, { from: '1945-01-01', to: '2025-01-01', unit: 'day' }), { error: 'long' })
	assert.deepEqual(chronoSetup(ch, W, { from: '', to: '2025', unit: 'year' }), { error: 'from' })
	assert.deepEqual(chronoSetup(ch, W, { from: '2016', to: 'later', unit: 'year' }), { error: 'to' })
	assert.deepEqual(chronoSetup(ch, W, { from: '2016', to: '2020', unit: 'decade' }), { error: 'unit' })
	assert.deepEqual(chronoSetup({ ...ch, scale: 'log' }, W, { from: '2016', to: '2020', unit: 'year' }), { error: 'scale' })
})

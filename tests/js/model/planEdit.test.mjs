/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 526 (project plan, step 2: using it), the pure part (model/planEdit.js):
 * - AK2 the box of a bar drawn in a row: whole units either way round, with Alt whole days, on the axis
 * - AK3 the snap of a dragged bar or milestone with Alt: on days (snapBox days)
 * - AK4 the edges of a side handle with Alt on days; the duration in words
 * - AK5 typed days: swapped, off the axis refused; a milestone on its day
 * - AK7 a milestone on the middle of a day
 * - AK9 the spot of the keys B and M, the arrow steps with their limits, the order of Tab
 * - Risiken: Alt on days in February on a month axis, a duration from 31 January
 * - (job 539) clampToPlan, snapInPlan and planEdgeText: a dragged bar or milestone stays in its plan
 * - (job 563) planRoom: how far one of several dragged bars or milestones may move and stay in its plan
 */
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { SceneModel } from '../../../src/model/SceneModel.js'
import {
	arrowStep, barDays, clampToPlan, barFromDays, dayAtX, dayX, drawnBar, durationText, keyBar, keyMilestone, keySpot, milestoneDay, milestoneOn,
	milestoneX, planChildren, planEdgeText, planGeo, planRoom, rowSpotAt, setPlanEditTexts, snapDayEdges, snapDayX, snapInPlan, unitCount,
} from '../../../src/model/planEdit.js'
import { snapBox } from '../../../src/model/timelineFrame.js'
import { barDates, dayOf, isoOf, milestoneDate } from '../../../src/model/timeline.js'

const F = '01JA00000000000000000000F1'
const B1 = '01JA00000000000000000000B1'
const B2 = '01JA00000000000000000000B2'
const M1 = '01JA00000000000000000000M1'
const L = ['l00000001', 'l00000002', 'l00000003']

/** A Z1 plan at (100, 100): head 176 (x0 = 276), axis 64, three rows of 80, twelve units of 80. */
const plan = (tl = { start: '2027-01-04', unit: 'week', v: 2 }, o = {}) => ({
	id: F, t: 'frame', x: 100, y: 100, w: 176 + 12 * 80, h: 64 + 3 * 80, r: 0, z: 'a0', parent: null,
	data: { title: 'Plan', lanes: Object.fromEntries(L.map((k, i) => [k, { o: 'i' + i, h: 80, t: 'Row ' + (i + 1) }])), tl },
	style: { fill: '#ffffff' }, ...o,
})
const bar = (id, x, y, w = 160, o = {}) => ({ id, t: 'shape', x, y, w, h: 48, r: 0, z: 'b' + id.at(-1), parent: F, data: { kind: 'tlBar', text: id }, style: {}, ...o })
const ms = (id, x, y) => ({ id, t: 'shape', x, y, w: 22, h: 22, r: 0, z: 'm' + id.at(-1), parent: F, data: { kind: 'tlMilestone', text: 'Go' }, style: {} })

function load(items) {
	const m = new SceneModel()
	m.load(items)
	return m
}

describe('job 526: using a project plan (model/planEdit.js)', () => {
	test('planGeo and rowSpotAt: x0, the rows, the unit and the day under a point; none on the axis, the head or beyond the frame', () => {
		const m = load([plan()])
		const g = planGeo(m, F)
		assert.equal(g.x0, 276)
		assert.equal(g.units, 12)
		assert.equal(g.last, 11)
		assert.equal(g.bands.length, 3)
		const s = rowSpotAt(m, { x: 276 + 3 * 80 + 5, y: 100 + 64 + 80 + 10 })
		assert.equal(s.id, F)
		assert.equal(s.row, 1)
		assert.equal(s.unit, 3)
		assert.equal(isoOf(s.day), '2027-01-25', 'the Monday of unit 3 (+5 px is still its first day)')
		assert.equal(rowSpotAt(m, { x: 300, y: 130 }), null, 'the axis')
		assert.equal(rowSpotAt(m, { x: 200, y: 200 }), null, 'the head column')
		assert.equal(rowSpotAt(m, { x: 276 + 12 * 80 + 2, y: 200 }), null, 'beyond the frame')
		assert.equal(planGeo(m, 'nope'), null)
	})

	test('AK2 drawnBar: one unit at a click, the units between press and pointer either way round, clamped to the axis; with Alt whole days', () => {
		const m = load([plan()])
		const g = planGeo(m, F)
		const band = g.bands[1]
		assert.deepEqual(drawnBar(g, band, 276 + 3 * 80 + 10, 276 + 3 * 80 + 10), { x: 276 + 240, y: 100 + 144 + 40 - 24, w: 80, h: 48 })
		assert.deepEqual(drawnBar(g, band, 276 + 5 * 80 + 1, 276 + 2 * 80 + 79), { x: 276 + 160, y: 260, w: 320, h: 48 }, 'from unit 5 back to 2: 4 units')
		assert.equal(drawnBar(g, band, 276 + 10 * 80, 5000).w, 160, 'clamped at the last unit')
		// with Alt: a week is 80/7 wide per day; from Wednesday of unit 0 to Friday of unit 1
		const d = drawnBar(g, band, 276 + 2.5 * 80 / 7, 276 + 80 + 4.5 * 80 / 7, true)
		const dd = barDates(g.tl, d, g.x0)
		assert.deepEqual([dd.start, dd.end], ['2027-01-06', '2027-01-15'])
	})

	test('AK3 snapBox with days: a bar\'s left edge on the beginning of a day, a milestone\'s centre in the middle of one; without days on the units', () => {
		const m = load([plan(), bar(B1, 176 + 80, 64 + 16), ms(M1, 176 + 29, 64 + 29)])
		const b = m.get(B1)
		const x = 276 + 80 + 3.4 * 80 / 7
		assert.equal(Math.round(snapBox(m, b, { x, y: 180, w: 160, h: 48 }, new Set([B1]), true) * 100) / 100, Math.round((276 + 80 + 3 * 80 / 7) * 100) / 100)
		assert.equal(snapBox(m, b, { x, y: 180, w: 160, h: 48 }, new Set([B1])), 276 + 80, 'units')
		const c = 276 + 2 * 80 + 5.7 * 80 / 7
		const sx = snapBox(m, m.get(M1), { x: c - 11, y: 180, w: 22, h: 22 }, new Set([M1]), true)
		assert.ok(Math.abs(sx + 11 - (276 + 2 * 80 + 5.5 * 80 / 7)) < 1e-9, 'the middle of the sixth day')
		assert.equal(milestoneDate(m.get(F).data.tl, { x: sx, w: 22 }, 276).date, '2027-01-23')
		assert.equal(snapDayX(m.get(F).data.tl, 'tlBar', x, 160, 276), dayX(m.get(F).data.tl, dayOf('2027-01-14'), 276))
	})

	test('AK4 snapDayEdges: on day lines, at least one day; durationText in units of the plan or in days', () => {
		const tl = { start: '2027-01-04', unit: 'week' }
		const e = snapDayEdges(tl, { x: 276 + 80, w: 80 + 2.4 * 80 / 7 }, { left: false, right: true }, 276)
		assert.equal(Math.round(e.w * 7 / 80), 9)
		const one = snapDayEdges(tl, { x: 276 + 80, w: 3 }, { left: false, right: true }, 276)
		assert.ok(Math.abs(one.w - 80 / 7) < 1e-9, 'at least one day')
		const left = snapDayEdges(tl, { x: 276 + 159, w: 1 }, { left: true, right: false }, 276)
		assert.ok(Math.abs(left.x + left.w - 276 - 160) < 1e-9 && Math.abs(left.w - 80 / 7) < 1e-9, 'the left edge stops a day before the right')
		assert.equal(durationText(tl, { x: 276 + 80, w: 240 }, 276), '3 weeks')
		assert.equal(durationText(tl, { x: 276 + 80, w: 80 }, 276), '1 week')
		assert.equal(durationText(tl, { x: 276 + 80, w: 80 + 2 * 80 / 7 }, 276), '9 days')
		assert.equal(durationText({ start: '2027-01-01', unit: 'quarter' }, { x: 276, w: 160 }, 276), '2 quarters')
		assert.equal(unitCount('month', 1), '1 month')
		// the session's translated forms
		setPlanEditTexts({ count: (unit, k) => k + '·' + unit })
		assert.equal(durationText(tl, { x: 276, w: 160 }, 276), '2·week')
		setPlanEditTexts({ count: (unit, k) => k + ' ' + unit + (k === 1 ? '' : 's') })
	})

	test('AK5 barFromDays: swapped when it runs backwards; off the axis or out of range none; a milestone on its day', () => {
		const m = load([plan()])
		const g = planGeo(m, F)
		const b = barFromDays(g, dayOf('2027-01-20'), dayOf('2027-01-12'))
		assert.deepEqual(barDays(g, { x: b.x, w: b.w }).start, '2027-01-12')
		assert.deepEqual(barDays(g, { x: b.x, w: b.w }).end, '2027-01-20')
		assert.equal(barFromDays(g, dayOf('2027-01-03'), dayOf('2027-01-10')), null, 'before the axis')
		assert.equal(barFromDays(g, dayOf('2027-01-10'), dayOf('2027-03-29')), null, 'after its last day (2027-03-28)')
		assert.notEqual(barFromDays(g, dayOf('2027-01-10'), dayOf('2027-03-28')), null)
		const x = milestoneX(g, dayOf('2027-02-03'))
		assert.equal(isoOf(milestoneDay(g, { x, w: 22 })), '2027-02-03')
		assert.equal(milestoneX(g, dayOf('2028-01-01')), null)
	})

	test('AK7 milestoneOn: centred on the middle of the day, in the middle of the row', () => {
		const m = load([plan()])
		const g = planGeo(m, F)
		const r = milestoneOn(g, g.bands[2], dayOf('2027-01-06'))
		assert.equal(r.w, 22)
		assert.ok(Math.abs(r.x + 11 - (276 + 2.5 * 80 / 7)) < 0.01)
		assert.equal(r.y + 11, 100 + 224 + 40)
		assert.equal(dayAtX(g.tl, r.x + 11, 276), dayOf('2027-01-06'))
	})

	test('AK9 keySpot: after the hinted bar in its row; at the end of the axis its own unit; else the first row at today or unit 0', () => {
		const m = load([plan(), bar(B1, 176 + 80, 144 + 16), bar(B2, 176 + 10 * 80, 64 + 16, 160), ms(M1, 176 + 3 * 80 + 29, 224 + 29)])
		const g = planGeo(m, F)
		assert.deepEqual(keySpot(m, g, B1, '2027-01-20'), { band: g.bands[1], unit: 3 })
		assert.deepEqual(keySpot(m, g, B2), { band: g.bands[0], unit: 10 }, 'it ends at the end of the axis')
		assert.deepEqual(keySpot(m, g, M1), { band: g.bands[2], unit: 4 })
		assert.deepEqual(keySpot(m, g, null, '2027-01-20'), { band: g.bands[0], unit: 2 }, 'today')
		assert.deepEqual(keySpot(m, g, null, '2026-06-01'), { band: g.bands[0], unit: 0 }, 'today off the axis')
		assert.deepEqual(keyBar(g, { band: g.bands[1], unit: 3 }), { x: 276 + 240, y: 260, w: 80, h: 48 })
		const k = keyMilestone(g, { band: g.bands[0], unit: 2 })
		assert.equal(isoOf(milestoneDay(g, k)), '2027-01-18', 'the first day of that unit')
	})

	test('AK9 arrowStep: one unit, with Shift a bar\'s end (never below min(80, width)) or a milestone a day; never beyond the axis', () => {
		const m = load([plan(), bar(B1, 176, 80, 160), bar(B2, 176 + 10 * 80, 160, 160), ms(M1, 176 + 29, 224 + 29)])
		const g = planGeo(m, F)
		const a1 = m.abs(B1)
		assert.deepEqual(arrowStep(g, m.get(B1), a1, 1, false), { x: 276 + 80, w: 160 })
		assert.equal(arrowStep(g, m.get(B1), a1, -1, false), null, 'before the axis')
		assert.deepEqual(arrowStep(g, m.get(B1), a1, 1, true), { x: 276, w: 240 })
		assert.deepEqual(arrowStep(g, m.get(B1), a1, -1, true), { x: 276, w: 80 })
		assert.equal(arrowStep(g, m.get(B1), { ...a1, w: 80 }, -1, true), null, 'one unit stays')
		const short = arrowStep(g, m.get(B1), { ...a1, w: 30 }, -1, true)
		assert.equal(short, null, 'a bar narrower than a unit keeps its width')
		const a2 = m.abs(B2)
		assert.equal(arrowStep(g, m.get(B2), a2, 1, false), null, 'beyond the end')
		assert.equal(arrowStep(g, m.get(B2), a2, 1, true), null)
		const am = m.abs(M1)
		const st = arrowStep(g, m.get(M1), am, 1, true)
		assert.equal(isoOf(milestoneDay(g, { x: st.x, w: 22 })), isoOf(milestoneDay(g, am) + 1))
		assert.equal(arrowStep(g, m.get(M1), am, 1, false).x, am.x + 80)
	})

	test('AK9 planChildren: by row, then by x', () => {
		const m = load([plan(), bar(B1, 176 + 400, 64 + 16), bar(B2, 176, 144 + 16), ms(M1, 176 + 29, 64 + 29)])
		assert.deepEqual(planChildren(m, planGeo(m, F)), [M1, B1, B2])
	})

	test('Risiken: a month axis – Alt on days in February, the duration field "3" from 31 January', () => {
		const m = load([plan({ start: '2027-01-01', unit: 'month', v: 2 })])
		const g = planGeo(m, F)
		// February 2027 has 28 days: unit 1 is 80 wide, a day 80/28
		const d = drawnBar(g, g.bands[0], 276 + 80 + 9.5 * 80 / 28, 276 + 80 + 20.2 * 80 / 28, true)
		const dd = barDates(g.tl, d, g.x0)
		assert.deepEqual([dd.start, dd.end], ['2027-02-10', '2027-02-21'])
		// one day of January is 80/31 wide: below the least width of a shape
		assert.equal(barFromDays(g, dayOf('2027-01-31'), dayOf('2027-01-31')), null)
		// three units from that start (the duration field): up to the same fraction of April
		const end = barDates(g.tl, { x: dayX(g.tl, dayOf('2027-01-31'), g.x0), w: 3 * 80 }, g.x0)
		assert.equal(end.start, '2027-01-31')
		assert.equal(end.end, '2027-04-29')
	})
})

describe('job 539: a dragged bar or milestone stays in its plan (clampToPlan, snapInPlan, planEdgeText)', () => {
	// the plan: x0 276, end 1236, the rows from y 164 to 404
	const g = planGeo(load([plan()]), F)
	const box = (x, y, w = 160, h = 48) => ({ x, y, w, h })

	test('AK1 a bar: right, left, below the last row, above the axis, right and below, wider than the axis', () => {
		assert.deepEqual(clampToPlan(g, 'tlBar', box(1200, 180)), { x: 1236 - 160, y: 180, edge: 'end' })
		assert.deepEqual(clampToPlan(g, 'tlBar', box(100, 180)), { x: 276, y: 180, edge: 'start' })
		assert.deepEqual(clampToPlan(g, 'tlBar', box(500, 900)), { x: 500, y: 404 - 48, edge: 'lastRow' })
		assert.deepEqual(clampToPlan(g, 'tlBar', box(500, 20)), { x: 500, y: 164, edge: null }, 'the top stops without an edge')
		assert.deepEqual(clampToPlan(g, 'tlBar', box(1200, 900)), { x: 1076, y: 356, edge: 'end' }, 'right before the bottom')
		assert.deepEqual(clampToPlan(g, 'tlBar', box(400, 180, 2000)), { x: 276, y: 180, edge: 'end' }, 'wider than the axis: at x0')
		assert.deepEqual(clampToPlan(g, 'tlBar', box(500, 180)), { x: 500, y: 180, edge: null }, 'inside: untouched')
		assert.deepEqual(clampToPlan(g, 'tlBar', box(500, 100, 160, 400)), { x: 500, y: 164, edge: null }, 'taller than the rows: at their top')
	})

	test('AK1 a milestone: its centre between x0 and the end', () => {
		assert.deepEqual(clampToPlan(g, 'tlMilestone', box(1300, 180, 22, 22)), { x: 1236 - 11, y: 180, edge: 'end' })
		assert.deepEqual(clampToPlan(g, 'tlMilestone', box(200, 180, 22, 22)), { x: 276 - 11, y: 180, edge: 'start' })
		assert.deepEqual(clampToPlan(g, 'tlMilestone', box(1220, 180, 22, 22)), { x: 1220, y: 180, edge: null }, 'its box may stick out, its centre not')
	})

	test('AK1 snapInPlan: on units, back to the last line; with days on a day; a milestone in the last unit', () => {
		assert.equal(snapInPlan(g, 'tlBar', 1076, 160, false), 1076, 'already on a line')
		assert.equal(snapInPlan(g, 'tlBar', 1040, 160, false), 1076, 'the nearest line, its end on the end')
		assert.equal(snapInPlan(g, 'tlBar', 1070, 170, false), 996, 'a bar of 2⅛ units: back to the last line from which it still ends before the end')
		assert.equal(snapInPlan(g, 'tlBar', 276, 2000, false), 276)
		const d = snapInPlan(g, 'tlBar', 1070, 170, true)
		assert.ok(d + 170 <= 1236 + 0.01)
		assert.equal(dayAtX(g.tl, d + 0.01, g.x0), dayAtX(g.tl, d + 5, g.x0), 'on the beginning of a day')
		assert.equal(snapInPlan(g, 'tlMilestone', 1225, 22, false) + 11, 276 + 11.5 * 80)
		assert.equal(snapInPlan(g, 'tlMilestone', 265, 22, false) + 11, 276 + 40)
		const c = snapInPlan(g, 'tlMilestone', 1225, 22, true) + 11
		assert.ok(c < 1236 && c > 1236 - 80 / 7, 'the middle of the last day')
	})

	test('AK1 planEdgeText: the end, the start, the last row (its title, else "Row")', () => {
		assert.equal(planEdgeText(g, 'end', 'Mar 8–26'), 'End of plan · Mar 8–26')
		assert.equal(planEdgeText(g, 'start', 'Jan 4–15'), 'Start of plan · Jan 4–15')
		assert.equal(planEdgeText(g, 'lastRow', 'x'), 'Last row · Row 3')
		const p = plan()
		delete p.data.lanes[L[2]].t
		assert.equal(planEdgeText(planGeo(load([p]), F), 'lastRow', 'x'), 'Last row · Row')
	})
})

describe('job 563: planRoom, the shift that keeps one of several dragged items in its plan', () => {
	// the plan: x0 276, end 1236, the rows from y 164 to 404
	const g = planGeo(load([plan()]), F)
	const cut = planGeo(load([plan(undefined, { w: 176 + 12 * 80 + 30 })]), F)
	const box = (x, y, w = 160, h = 48) => ({ x, y, w, h })

	test('AK6 a bar: to the start, the end (on the last unit line, Ctrl the end itself) and the rows', () => {
		assert.deepEqual(planRoom(g, 'tlBar', box(356, 180), false, false), { dxMin: 276 - 356, dxMax: 1236 - 516, dyMin: 164 - 180, dyMax: 356 - 180 })
		assert.equal(cut.end, 1266)
		assert.equal(planRoom(cut, 'tlBar', box(356, 180), false, false).dxMax, 1236 - 516, 'a cut last unit: its last line')
		assert.equal(planRoom(cut, 'tlBar', box(356, 180), true, false).dxMax, 1266 - 516, 'Ctrl: the end itself')
		const days = planRoom(cut, 'tlBar', box(356, 180), false, true).dxMax + 516
		assert.ok(days <= 1266 && days > 1266 - 80 / 7, 'Alt: the last day line before the end')
	})

	test('AK6 a milestone: its centre between x0 and the middle of the last day; Ctrl up to the end', () => {
		const r = planRoom(g, 'tlMilestone', box(385, 193, 22, 22), false, false)
		assert.equal(r.dxMin, 276 - 396)
		assert.equal(milestoneDate(g.tl, { x: 385 + r.dxMax, w: 22 }, g.x0).date, isoOf(dayAtX(g.tl, 1236, g.x0) - 1), 'the last day of the plan')
		assert.equal(planRoom(g, 'tlMilestone', box(385, 193, 22, 22), true, false).dxMax, 1236 - 396)
	})

	test('AK6 an item already outside: the bound on that side is 0, the others stay', () => {
		const r = planRoom(g, 'tlBar', box(1200, 500), false, false)
		assert.equal(r.dxMax, 0)
		assert.equal(r.dyMax, 0)
		assert.equal(r.dxMin, 276 - 1200)
		assert.equal(r.dyMin, 164 - 500)
	})
})

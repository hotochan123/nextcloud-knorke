/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 291 (timeline), AK1 and the date risks:
 * - the verdict on data.tl and on a timeline frame equals the server's
 *   (tests/fixtures/timeline-golden.json, PHPUnit TimelineTest)
 * - the date of unit i (day, week, month; negative i; a month axis from
 *   the 31st), the last day of a unit, where today lies, the Monday
 * - the snap of a bar, a milestone and a bar's edges (least width)
 * - the axis of a timeline (lanes.js colTop, timelineFrame.js axisOf,
 *   timelineAt), the labels
 * - the CSV of an example byte for byte, with the formula guard
 */
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { LANE_HEAD_W, LANE_NEW_H, addLane, checkTimelineFrame, colTop, isTimeline, laneBands } from '../../../src/model/lanes.js'
import {
	TL_AXIS_H, TL_ROW_H, TL_UNIT_W, axisLabels, barUnits, checkTimeline, dayOf, dayUnits, isTlShape, localMonday, localToday, milestoneUnit,
	snapEdges, snapX, typedEnd, unitDate, unitLastDate,
} from '../../../src/model/timeline.js'
import { axisOf, snapBox, timelineAt, timelineCsv } from '../../../src/model/timelineFrame.js'

const golden = JSON.parse(readFileSync(new URL('../../fixtures/timeline-golden.json', import.meta.url), 'utf8'))

const F = '01JTL0000000000000000000F1'
const id = (n) => '01JTL00000000000000000000' + String.fromCharCode(64 + n)

/** A timeline at (1000, 500): head 48, 12 weeks from 2026-11-02, rows Design / Build / (no name). */
function timeline(p = {}) {
	return {
		id: F, t: 'frame', x: 1000, y: 500, w: LANE_HEAD_W + 12 * TL_UNIT_W, h: TL_AXIS_H + 300, r: 0, z: 'a0', parent: null,
		data: {
			title: 'Plan',
			lanes: { l00000001: { o: 'i0', h: 100, t: 'Design' }, l00000002: { o: 'i1', h: 100, t: 'Build' }, l00000003: { o: 'i2', h: 100 } },
			tl: { start: '2026-11-02', unit: 'week' },
		},
		style: {},
		...p,
	}
}

function shape(n, kind, x, y, w, h, text, p = {}) {
	return { id: id(n), t: 'shape', x, y, w, h, r: 0, z: 'i' + n, parent: F, data: { kind, text }, style: {}, ...p }
}

function model(items) {
	const m = new SceneModel()
	m.load(items)
	return m
}

describe('round 6 fixes: a new row of a timeline', () => {
	test('is as high as the rows of a new timeline (not a swimlane lane), at the end and beside a row', () => {
		for (const o of [{}, { at: 'l00000001', where: 'below' }]) {
			const m = model([timeline()])
			const r = addLane(m, F, o, () => 0.5)
			const p = r.ops.find((op) => op.id === F).p
			assert.equal(TL_ROW_H, 100)
			assert.equal(p['data.lanes.' + r.key].h, TL_ROW_H)
			assert.equal(p.h, TL_AXIS_H + 300 + TL_ROW_H)
		}
		// a swimlane keeps its taller lanes
		const lanes = timeline({ data: { lanes: { l00000001: { o: 'i0', h: 200 } } } })
		const r = addLane(model([lanes]), F, {}, () => 0.5)
		assert.equal(r.ops.find((op) => op.id === F).p['data.lanes.' + r.key].h, LANE_NEW_H)
	})
})

describe('job 291 AK1: data.tl like the server', () => {
	test('golden checks and frames', () => {
		assert.ok(golden.checks.length >= 20)
		for (const c of golden.checks) assert.equal(checkTimeline(c.tl), c.ok, c.name)
		for (const c of golden.frames) assert.equal(checkTimelineFrame(c.data), c.ok, c.name)
	})

	test('isTimeline: a frame with lanes and a valid data.tl; colTop is the axis', () => {
		const it = timeline()
		assert.equal(isTimeline(it), true)
		assert.equal(colTop(it), TL_AXIS_H)
		assert.equal(colTop(it, 80), 40, 'at most half the frame')
		assert.deepEqual(laneBands(it).map((b) => [b.y, b.h]), [[56, 100], [156, 100], [256, 100]])
		assert.equal(isTimeline({ ...it, data: { ...it.data, tl: { start: '2026-02-30', unit: 'week' } } }), false)
		assert.equal(isTimeline({ ...it, t: 'shape' }), false)
		const plain = { ...it, data: { ...it.data } }
		delete plain.data.tl
		assert.equal(isTimeline(plain), false)
		assert.equal(colTop(plain), 0)
	})
})

describe('job 291 AK1: dates of the units', () => {
	test('day, week, month; negative units; the last day', () => {
		const day = { start: '2026-11-02', unit: 'day' }
		assert.equal(unitDate(day, 0), '2026-11-02')
		assert.equal(unitDate(day, 29), '2026-12-01')
		assert.equal(unitDate(day, -2), '2026-10-31')
		assert.equal(unitLastDate(day, 0), '2026-11-02')
		const week = { start: '2026-11-02', unit: 'week' }
		assert.equal(unitDate(week, 1), '2026-11-09')
		assert.equal(unitDate(week, -1), '2026-10-26')
		assert.equal(unitLastDate(week, 0), '2026-11-08')
		const month = { start: '2026-01-31', unit: 'month' }
		assert.equal(unitDate(month, 0), '2026-01-01', 'a month axis begins on the 1st')
		assert.equal(unitDate(month, 1), '2026-02-01')
		assert.equal(unitLastDate(month, 1), '2026-02-28')
		assert.equal(unitDate(month, -1), '2025-12-01')
		assert.equal(unitDate(month, 12), '2027-01-01')
		// across a change to summer time nothing shifts (UTC calendar dates)
		assert.equal(unitDate({ start: '2026-03-28', unit: 'day' }, 2), '2026-03-30')
	})

	test('dayOf and where a day lies (the middle of the day)', () => {
		assert.equal(dayOf('1970-01-01'), 0)
		assert.equal(dayOf('2026-02-29'), null)
		assert.equal(dayUnits({ start: '2026-11-02', unit: 'day' }, '2026-11-04'), 2.5)
		assert.equal(dayUnits({ start: '2026-11-02', unit: 'week' }, '2026-11-02'), 0.5 / 7)
		assert.equal(dayUnits({ start: '2026-11-15', unit: 'month' }, '2026-12-16'), 1 + 15.5 / 31)
		assert.equal(dayUnits({ start: '2026-11-02', unit: 'week' }, 'x'), null)
	})

	test('local today and its Monday', () => {
		const wed = new Date(2026, 10, 4, 23, 30)
		assert.equal(localToday(wed), '2026-11-04')
		assert.equal(localMonday(wed), '2026-11-02')
		assert.equal(localMonday(new Date(2026, 10, 8, 1, 0)), '2026-11-02', 'a Sunday')
		assert.equal(localMonday(new Date(2026, 10, 9, 0, 1)), '2026-11-09', 'a Monday')
	})

	test('labels: the unit below, the month (year) where it changes', () => {
		const l = axisLabels({ start: '2026-11-23', unit: 'week' }, 3, 'en')
		assert.deepEqual(l.map((x) => x.high), ['Nov 2026', null, 'Dec 2026'])
		assert.deepEqual(l.map((x) => x.low), ['Nov 23', 'Nov 30', 'Dec 7'])
		const d = axisLabels({ start: '2026-11-02', unit: 'day' }, 1.5, 'de')
		assert.equal(d.length, 2, 'a cut unit counts')
		assert.match(d[0].low, /^Mo\.?,? 2\.?$/)
		const m = axisLabels({ start: '2026-11-02', unit: 'month' }, 3, 'en')
		assert.deepEqual(m.map((x) => [x.low, x.high]), [['Nov', '2026'], ['Dec', null], ['Jan', '2027']])
	})
})

describe('job 291 AK1: snapping', () => {
	test('a bar on a unit line, a milestone in the middle of a unit', () => {
		assert.equal(snapX('tlBar', 1048 + 1.4 * 80, 160, 1048), 1048 + 80)
		assert.equal(snapX('tlBar', 1048 + 1.6 * 80, 160, 1048), 1048 + 160)
		assert.equal(snapX('tlBar', 1048 - 30, 160, 1048), 1048, 'before the axis too')
		assert.equal(snapX('tlMilestone', 1048 + 100, 32, 1048), 1048 + 120 - 16)
		assert.equal(snapX('tlMilestone', 1048 + 2, 32, 1048), 1048 + 40 - 16)
	})

	test('a bar\'s edges: only the moving ones, at least one unit', () => {
		assert.deepEqual(snapEdges({ x: 1048, w: 190 }, { left: false, right: true }, 1048), { x: 1048, w: 160 })
		assert.deepEqual(snapEdges({ x: 1060, w: 148 }, { left: true, right: false }, 1048), { x: 1048, w: 160 })
		assert.deepEqual(snapEdges({ x: 1048, w: 20 }, { left: false, right: true }, 1048), { x: 1048, w: 80 })
		assert.deepEqual(snapEdges({ x: 1200, w: 8 }, { left: true, right: false }, 1048), { x: 1128, w: 80 })
	})

	test('barUnits and milestoneUnit', () => {
		assert.deepEqual(barUnits({ x: 1128, w: 160 }, 1048), { from: 1, to: 3 })
		assert.deepEqual(barUnits({ x: 1128, w: 10 }, 1048), { from: 1, to: 2 })
		assert.equal(milestoneUnit({ x: 1048 + 24, w: 32 }, 1048), 0)
	})

	test('snapBox only for a bar or milestone over the rows of a timeline', () => {
		const m = model([timeline(), shape(1, 'tlBar', 100, 70, 160, 40, 'A'), shape(2, 'rect', 100, 170, 160, 40, 'B')])
		const box = { x: 1000 + 160, y: 570, w: 160, h: 40 }
		assert.equal(snapBox(m, m.get(id(1)), box, new Set([id(1)])), 1048 + 80)
		assert.equal(snapBox(m, m.get(id(2)), box, new Set([id(2)])), null, 'a rect')
		assert.equal(snapBox(m, m.get(id(1)), { ...box, y: 505 }, new Set([id(1)])), null, 'centre over the axis')
		assert.equal(snapBox(m, m.get(id(1)), { ...box, x: 3000 }, new Set([id(1)])), null, 'off the timeline')
		assert.equal(isTlShape(m.get(id(1))), true)
		assert.equal(timelineAt(m, 1100, 600), F)
		assert.equal(timelineAt(m, 1010, 600), null, 'the head column')
	})
})

describe('job 291: the axis of a timeline and its CSV', () => {
	test('axisOf: x0, units, the line of today', () => {
		const it = timeline()
		const a = { x: 1000, y: 500, w: it.w, h: it.h }
		const ax = axisOf(it, a, '2026-11-04')
		assert.equal(ax.x0, 1048)
		assert.equal(ax.units, 12)
		assert.equal(ax.today, 48 + (2.5 / 7) * 80)
		assert.equal(axisOf(it, a, '2026-10-01').today, null, 'before the axis')
		assert.equal(axisOf(it, a, '2027-06-01').today, null, 'after it')
		assert.equal(axisOf({ ...it, w: it.w - 40 }, { ...a, w: a.w - 40 }, '2026-11-04').units, 11.5, 'a cut last unit')
	})

	test('timelineCsv: one line per bar and milestone, by row, then start, then y; dates off the axis; formulas defused', () => {
		const m = model([
			timeline(),
			shape(1, 'tlBar', 48 + 80, 86, 160, 40, 'Build **v1**'),
			shape(2, 'tlBar', 48, 66, 80, 40, 'Design'),
			shape(3, 'tlMilestone', 48 + 3 * 80 + 24, 190, 32, 32, '=HYPERLINK("x")'),
			shape(4, 'rect', 48, 290, 80, 40, 'not a bar'),
			{ id: id(5), t: 'sticky', x: 300, y: 70, w: 100, h: 100, r: 0, z: 'i5', parent: F, data: { text: 'a note' }, style: {} },
		])
		const csv = timelineCsv(m, F, ';', { row: 'Zeile', text: 'Text', start: 'Startdatum', end: 'Enddatum', progress: 'Fortschritt' })
		assert.equal(csv, '﻿Zeile;Text;Startdatum;Enddatum;Fortschritt\r\n'
			+ 'Design;Design;2026-11-02;2026-11-06;\r\n'
			+ 'Design;Build v1;2026-11-09;2026-11-20;\r\n'
			+ 'Build;"\'=HYPERLINK(""x"")";2026-11-26;2026-11-26;\r\n', 'job 320: a milestone names the day under its centre (the Thursday of its week)')
		assert.equal(timelineCsv(m, id(1)), null, 'no timeline')
		const day = model([timeline({ data: { ...timeline().data, tl: { start: '2026-01-30', unit: 'month' } } }), shape(1, 'tlBar', 48 + 80, 86, 160, 40, 'Q')])
		assert.equal(timelineCsv(day, F).split('\r\n')[1], 'Design,Q,2026-02-01,2026-03-31,')
	})

	test('job 593 AK1 typedEnd: on a week axis a typed Friday or Saturday fills its week, anything else stays', () => {
		const week = { start: '2030-01-07', unit: 'week' }
		const d = (iso) => dayOf(iso)
		const mon = d('2030-01-14')
		assert.equal(typedEnd(week, mon, d('2030-02-08')), d('2030-02-10'), 'a Friday: the Sunday of its week')
		assert.equal(typedEnd(week, mon, d('2030-02-09')), d('2030-02-10'), 'a Saturday too')
		for (const iso of ['2030-02-04', '2030-02-05', '2030-02-06', '2030-02-07', '2030-02-10']) {
			assert.equal(typedEnd(week, mon, d(iso)), d(iso), iso + ' stays')
		}
		assert.equal(typedEnd(week, d('2030-01-16'), d('2030-01-18')), d('2030-01-20'), 'a start on Wednesday, the Friday of that week')
		assert.equal(typedEnd(week, d('2030-01-18'), d('2030-01-18')), d('2030-01-20'), 'a start on that Friday')
		assert.equal(typedEnd(week, d('2030-01-19'), d('2030-01-19')), d('2030-01-19'), 'a start on that Saturday: it would show the Sunday, so it stays')
		for (const unit of ['day', 'month', 'quarter']) {
			assert.equal(typedEnd({ start: '2030-01-07', unit }, mon, d('2030-02-08')), d('2030-02-08'), unit)
		}
		assert.equal(typedEnd(week, mon, null), null, 'no day: as given')
	})

	test('job 593 AK6 timelineCsv: the end of a week bar as it is shown (the Friday), a real Friday or a day axis as it is', () => {
		const m = model([
			timeline(),
			shape(1, 'tlBar', 48 + 80, 86, 160, 40, 'whole weeks'),
			shape(2, 'tlBar', 48, 66, 80 * 5 / 7, 40, 'to Friday'),
		])
		const lines = timelineCsv(m, F).split('\r\n')
		assert.equal(lines[1], 'Design,to Friday,2026-11-02,2026-11-06,')
		assert.equal(lines[2], 'Design,whole weeks,2026-11-09,2026-11-20,', 'stored to Sunday 2026-11-22')
		const day = model([timeline({ data: { ...timeline().data, tl: { start: '2026-11-02', unit: 'day' } } }), shape(1, 'tlBar', 48, 86, 7 * 80, 40, 'D')])
		assert.equal(timelineCsv(day, F).split('\r\n')[1], 'Design,D,2026-11-02,2026-11-08,', 'a day axis names the Sunday')
	})
})

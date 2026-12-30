/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 524 (project plan, step 1: the drawing Z1), the model:
 * - AK1 the data: data.tl.v 2 and the unit quarter (checkTimeline and the
 *   golden fixture the server's TimelineTest reads too), data.progress and
 *   data.allRows of a shape (registry)
 * - AK2 quarter: the units, unitsAt/dayAt inverse, week → quarter → week keeps
 *   every bar's dates (retimeOps)
 * - AK3 the Z1 grid: head 176, axis 64, a new row 80; a plan without v keeps 48/56
 * - AK5 rows and bars: the colours, progress, the room rule, a work week ends on Friday
 * - AK6 the example "Website-Relaunch" (design round 6 §7): no text covers another
 * - AK7 a milestone's texts right or left, its line across all rows
 * - AK8 dependencies: no conflict, a conflict; touchedPlans and planDependents
 * - AK11 the CSV column Progress
 * Factory job 589: a text inside a bar ends before a milestone's diamond on the bar (view.inner)
 */
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { addLane, colTop, laneHeadW } from '../../../src/model/lanes.js'
import {
	BAR_PAD, BESIDE_GAP, INNER_MIN, MS_CLEAR, MS_GAP, SHORT_PAD, UNDER_GAP, UNDER_H, planDependents, planOf, planViews, rowColor, rowColored, touchedPlans,
} from '../../../src/model/planView.js'
import { checkField } from '../../../src/model/registry.js'
import {
	TL_UNIT_W, barDates, checkTimeline, dayAt, dayOf, isoOf, isZ1, shownEnd, unitDate, unitsAt,
} from '../../../src/model/timeline.js'
import { retimeOps, timelineCsv } from '../../../src/model/timelineFrame.js'

const golden = JSON.parse(readFileSync(new URL('../../fixtures/timeline-golden.json', import.meta.url), 'utf8'))

const F = '01JPV0000000000000000000F1'
const id = (n) => '01JPV00000000000000000' + String(n).padStart(4, '0')
const D = (iso) => dayOf(iso)
const L = (i) => 'l0000000' + i

/** A Z1 plan at (1000, 500): head 176, `units` weeks from 2027-01-04, the axis 64, `rows` rows of 80. */
function plan(rows = ['Konzept', 'Design', 'Entwicklung', 'Inhalte', 'Test', 'Launch'], units = 16, p = {}) {
	const lanes = {}
	rows.forEach((t, i) => { lanes[L(i + 1)] = { o: 'i' + i, h: 80, t } })
	return {
		id: F, t: 'frame', x: 1000, y: 500, w: 176 + units * TL_UNIT_W, h: 64 + 80 * rows.length, r: 0, z: 'a0', parent: null,
		data: { title: 'Website-Relaunch', lanes, tl: { start: '2027-01-04', unit: 'week', v: 2 } },
		style: { fill: '#ffffff' },
		...p,
	}
}

const tl = { start: '2027-01-04', unit: 'week', v: 2 }
/** x (relative to the plan) of the beginning of a day */
const xOf = (iso) => 176 + TL_UNIT_W * unitsAt(tl, D(iso))

let n = 0
/** A bar from start to end (a Friday ends on the next Monday, F4) in row i (0-based). */
function bar(text, start, end, row, p = {}) {
	const e = D(end)
	const ex = (((e + 3) % 7) + 7) % 7 === 4 ? e + 3 : e + 1
	const x = xOf(start)
	return { id: id(++n), t: 'shape', x, y: 64 + 80 * row + 16, w: 176 + TL_UNIT_W * unitsAt(tl, ex) - x, h: 48, r: 0, z: 'i' + String(n).padStart(3, '0'), parent: F, data: { kind: 'tlBar', text, ...p.data }, style: p.style ?? { fill: '#a2d9fe', stroke: '#0275a9', strokeWidth: 1 } }
}

/** A milestone on a day in row i. */
function ms(text, day, row, data = {}) {
	const c = 176 + TL_UNIT_W * unitsAt(tl, D(day) + 0.5)
	return { id: id(++n), t: 'shape', x: c - 11, y: 64 + 80 * row + 40 - 11, w: 22, h: 22, r: 0, z: 'i' + String(n).padStart(3, '0'), parent: F, data: { kind: 'tlMilestone', text, ...data }, style: {} }
}

function conn(a, b, start = { item: a }, end = { item: b }) {
	return { id: id(++n), t: 'connector', x: 0, y: 0, w: 0, h: 0, r: 0, z: 'k' + String(n).padStart(3, '0'), parent: null, data: { start, end, route: 'elbow' }, style: {} }
}

function model(items) {
	const m = new SceneModel()
	m.load(items)
	return m
}

const O = { lang: 'de', thisYear: 2027 }

/** The example of design round 6 §7 "Website-Relaunch". */
function example() {
	n = 0
	const bars = [
		bar('Anforderungen sammeln', '2027-01-04', '2027-01-15', 0, { data: { progress: 100 } }),
		bar('Zielgruppen-Workshop', '2027-01-18', '2027-01-22', 0, { data: { progress: 100 } }),
		bar('Wireframes', '2027-01-18', '2027-02-05', 1, { data: { progress: 60 } }),
		bar('Visuelles Design', '2027-02-08', '2027-02-26', 1),
		bar('Frontend-Umsetzung', '2027-03-08', '2027-04-09', 2),
		bar('Texte und Bilder', '2027-02-15', '2027-03-19', 3),
		bar('Schulung Redaktion', '2027-03-29', '2027-04-16', 3),
		bar('Nutzertests', '2027-04-12', '2027-04-23', 4),
	]
	const mss = [ms('Design-Abnahme', '2027-03-05', 1), ms('Go-live', '2027-04-23', 5, { allRows: 'on' })]
	const deps = [conn(bars[3].id, bars[4].id), conn(bars[4].id, bars[7].id)]
	return { items: [plan(), ...bars, ...mss, ...deps], bars, mss, deps }
}

describe('job 524 AK1: the data', () => {
	test('checkTimeline as the golden fixture (the server reads it too): quarter, v 2 only', () => {
		for (const c of golden.checks) assert.equal(checkTimeline(c.tl), c.ok, c.name)
		assert.equal(checkTimeline({ start: '2026-11-30', unit: 'quarter' }), true)
		assert.equal(checkTimeline({ start: '2026-11-30', unit: 'week', v: 2 }), true)
		for (const v of [1, '2', 3, null, 2.5]) assert.equal(checkTimeline({ start: '2026-11-30', unit: 'week', v }), false, String(v))
		assert.equal(isZ1({ start: '2026-11-30', unit: 'week', v: 2 }), true)
		assert.equal(isZ1({ start: '2026-11-30', unit: 'week' }), false)
	})

	test('a shape\'s data.progress (0–100, whole) and data.allRows (on/off)', () => {
		for (const [v, ok] of [[0, true], [100, true], [60, true], [-1, false], [101, false], [1.5, false], ['50', false]]) {
			assert.equal(checkField('shape', 'data.progress', v).ok, ok, String(v))
		}
		for (const [v, ok] of [['on', true], ['off', true], ['all', false], [true, false]]) assert.equal(checkField('shape', 'data.allRows', v).ok, ok, String(v))
	})
})

describe('job 524 AK2: quarter', () => {
	const q = { start: '2026-11-30', unit: 'quarter' }
	test('the units begin on the first day of each quarter from the start\'s', () => {
		assert.deepEqual([0, 1, 2, 3, 4, -1].map((i) => unitDate(q, i)), ['2026-10-01', '2027-01-01', '2027-04-01', '2027-07-01', '2027-10-01', '2026-07-01'])
		assert.equal(unitsAt(q, D('2027-01-01')), 1)
		assert.equal(unitsAt(q, D('2026-11-15')), (D('2026-11-15') - D('2026-10-01')) / 92)
	})

	test('unitsAt and dayAt are inverse', () => {
		for (const iso of ['2026-10-01', '2026-11-30', '2027-02-28', '2027-03-31', '2028-02-29', '2025-12-31']) {
			const d = D(iso)
			assert.equal(dayAt(q, unitsAt(q, d)), d, iso)
			assert.equal(dayAt(q, unitsAt(q, d + 0.5)), d + 0.5, iso + ' noon')
		}
	})

	test('week → quarter → week keeps the dates of every bar of two weeks or more (retimeOps); a shorter one is clamped and counted', () => {
		// a bar of one week is 6.2 wide on a quarter axis: job 324 widens it to the least shape width 10 and counts it
		const short = example().items
		assert.equal(retimeOps(model(short), F, { start: '2027-01-04', unit: 'quarter', v: 2 }).adjusted, 1, 'Zielgruppen-Workshop')
		let items = example().items.filter((i) => !(i.data?.kind === 'tlBar' && i.w < 2 * TL_UNIT_W))
		const x0 = 1000 + 176
		const dates = (list, t) => list.filter((i) => i.data?.kind === 'tlBar').map((b) => barDates(t, { x: 1000 + b.x, w: b.w }, x0)).map((d) => [d.start, d.end])
		const before = dates(items, tl)
		// one switch: the patches of retimeOps and the new axis
		const step = (next) => {
			const r = retimeOps(model(items), F, next)
			const p = new Map(r.ops.map((o) => [o.id, o.p]))
			items = items.map((i) => (i.id === F ? { ...i, data: { ...i.data, tl: next } } : p.has(i.id) ? { ...i, ...p.get(i.id) } : i))
		}
		const toQ = { start: '2027-01-04', unit: 'quarter', v: 2 }
		step(toQ)
		assert.deepEqual(dates(items, toQ), before, 'the same dates on the quarter axis')
		step(tl)
		assert.deepEqual(dates(items, tl), before)
	})
})

describe('job 524 AK3: the Z1 grid', () => {
	test('head column 176, axis 64, a new row 80; a plan without v keeps 48 and 56', () => {
		const m = model([plan()])
		assert.equal(laneHeadW(m.get(F)), 176)
		assert.equal(colTop(m.get(F)), 64)
		const r = addLane(m, F, {}, () => 0.5)
		const lane = Object.values(r.ops[0].p).find((v) => v && typeof v === 'object' && v.o)
		assert.equal(lane.h, 80)
		const old = plan()
		old.data = { ...old.data, tl: { start: '2027-01-04', unit: 'week' } }
		assert.equal(laneHeadW(old), 48)
		assert.equal(colTop(old), 56)
		// a plan of the old grid keeps the dates of its bars
		const b = { x: 48 + 80, w: 160 }
		assert.deepEqual(barDates(old.data.tl, b, 48), { from: D('2027-01-11'), start: '2027-01-11', end: '2027-01-24' })
	})
})

describe('job 524 AK5: rows and bars', () => {
	test('row colours in palette order, a bar without an own colour in its row\'s', () => {
		assert.deepEqual([0, 1, 9, 10].map((i) => rowColor(i).strong), ['#0275a9', '#087c77', '#816b46', '#0275a9'])
		assert.equal(rowColored({ style: {} }), true)
		assert.equal(rowColored({ style: { fill: '#A2D9FE', stroke: '#0275A9' } }), true, 'the pair of job 291')
		assert.equal(rowColored({ style: { fill: '#a2d9fe', stroke: '#087c77' } }), false)
		assert.equal(rowColored({ style: { fill: '#f9b7d6' } }), false)
		const ex = example()
		const pink = bar('Pink', '2027-01-04', '2027-01-08', 1, { style: { fill: '#f9b7d6', stroke: '#b94082' } })
		const v = planViews(model([...ex.items, pink]), F, O).items
		assert.deepEqual([v.get(ex.bars[0].id).light, v.get(ex.bars[0].id).strong], ['#a2d9fe', '#0275a9'], 'row 1 light blue')
		assert.deepEqual([v.get(ex.bars[2].id).light, v.get(ex.bars[2].id).strong], ['#8fe7e1', '#087c77'], 'row 2 turquoise')
		assert.deepEqual([v.get(pink.id).light, v.get(pink.id).strong], ['#f9b7d6', '#b94082'], 'an own colour')
	})

	test('dates and progress; a work week ends on its Friday (F4)', () => {
		const ex = example()
		const v = planViews(model(ex.items), F, O).items
		assert.equal(v.get(ex.bars[2].id).dates, '18. Jan. – 5. Feb. · 60 %')
		assert.equal(v.get(ex.bars[2].id).progress, 60)
		assert.equal(v.get(ex.bars[3].id).dates, '8.–26. Feb.')
		assert.equal(planViews(model(ex.items), F, { lang: 'en', thisYear: 2026 }).items.get(ex.bars[3].id).dates, 'Feb 8–26, 2027')
		assert.equal(shownEnd(tl, '2027-01-18', '2027-01-31'), '2027-01-29')
		assert.equal(shownEnd(tl, '2027-01-30', '2027-01-31'), '2027-01-31', 'never before the start')
		assert.equal(shownEnd({ ...tl, unit: 'day' }, '2027-01-18', '2027-01-31'), '2027-01-31')
	})

	test('the room rule: inside, beside up to the next object, the short name from 44, none', () => {
		n = 100
		const p = plan(['A'], 16)
		const wide = bar('Wide', '2027-01-04', '2027-01-15', 0)
		const narrow = bar('A long name that does not fit', '2027-01-18', '2027-01-22', 0)
		const next = bar('Next', '2027-02-01', '2027-02-05', 0)
		const v = planViews(model([p, wide, narrow, next]), F, O).items
		assert.equal(v.get(wide.id).mode, 'inside')
		const nv = v.get(narrow.id)
		assert.equal(nv.mode, 'beside')
		assert.equal(nv.room, next.x - (narrow.x + narrow.w + BESIDE_GAP) - 6, 'cut 6 before the next bar')
		// right before the next bar: the short name (80 ≥ 44)
		const tight = bar('A long name that does not fit', '2027-01-25', '2027-01-29', 0)
		const v2 = planViews(model([p, tight, next]), F, O).items
		assert.equal(v2.get(tight.id).mode, 'short')
		// a bar of half a unit (40 < 44) right before the next: none
		const tiny = { ...tight, id: id(199), x: tight.x + 40, w: 40 }
		assert.equal(planViews(model([p, tiny, next]), F, O).items.get(tiny.id).mode, 'none')
	})
})

/**
 * @param {object} m SceneModel
 * @return {Array<{id: string, x0: number, x1: number, y0: number, y1: number}>} every text box the plan's
 *   bars and milestones draw (absolute)
 */
function textBoxes(m) {
	const out = []
	for (const [cid, v] of planViews(m, F, O).items) {
		const a = m.abs(cid)
		const cy = a.y + a.h / 2
		const y = [cy - 17, cy + 17]
		if (v.kind === 'tlBar') {
			if (v.mode === 'inside' || v.mode === 'short') {
				// (job 589) with a diamond on the bar: view.inner
				const x0 = a.x + (v.inner ? v.inner.x : BAR_PAD)
				out.push({ id: cid, x0, x1: v.inner ? x0 + v.inner.w : a.x + a.w - BAR_PAD, y0: y[0], y1: y[1] })
			}
			if (v.mode === 'beside') out.push({ id: cid, x0: a.x + a.w + BESIDE_GAP, x1: a.x + a.w + BESIDE_GAP + v.room, y0: y[0], y1: y[1] })
		} else if (v.flag) {
			// (job 542) the flag of a milestone across all rows
			out.push({ id: cid, x0: v.flag.x, x1: v.flag.x + v.flag.w, y0: v.flag.y, y1: v.flag.y + v.flag.h })
		} else if (v.under) {
			// (job 586) the line under a milestone without room beside it
			out.push({ id: cid, x0: v.under.x, x1: v.under.x + v.under.w, y0: v.under.y, y1: v.under.y + v.under.h })
		} else if (v.room > 0) {
			const x0 = v.side === 'left' ? a.x - MS_GAP - v.room : a.x + a.w + MS_GAP
			out.push({ id: cid, x0, x1: x0 + v.room, y0: y[0], y1: y[1] })
		}
	}
	return out
}

const cross = (p, q) => p.x0 < q.x1 && q.x0 < p.x1 && p.y0 < q.y1 && q.y0 < p.y1

describe('job 524 AK6: no text covers another', () => {
	test('round 1: a milestone that a bar covers shows no text beside it (none over the bar\'s; job 586: a line under the bar)', () => {
		n = 400
		const p = plan(['A'], 16)
		const long = bar('Wireframes', '2027-01-04', '2027-01-29', 0)
		const on = ms('Design fertig', '2027-01-20', 0)
		const v = planViews(model([p, long, on]), F, O).items.get(on.id)
		assert.equal(v.room, 0)
		// a bar ending just left of it, one starting just right: room on the other side as before
		const before = bar('Before', '2027-01-04', '2027-01-15', 0)
		const after = bar('After', '2027-01-25', '2027-02-05', 0)
		const free = planViews(model([p, before, on]), F, O).items.get(on.id)
		assert.deepEqual([free.side, free.room > 0], ['right', true])
		const left = planViews(model([p, on, { ...after, x: on.x + on.w + 4 }]), F, O).items.get(on.id)
		assert.deepEqual([left.side, left.room > 0], ['left', true])
	})

	test('the example "Website-Relaunch"', () => {
		const m = model(example().items)
		const boxes = textBoxes(m)
		assert.ok(boxes.length >= 10)
		for (let i = 0; i < boxes.length; i++) {
			for (let j = i + 1; j < boxes.length; j++) assert.ok(!cross(boxes[i], boxes[j]), `${boxes[i].id} × ${boxes[j].id}`)
		}
		// and no text leaves the plan's right edge
		const a = m.abs(F)
		for (const b of boxes) assert.ok(b.x1 <= a.x + a.w, b.id)
	})

	test('crowded rows: one-unit bars next to milestones, a long name with emoji', () => {
		n = 300
		const p = plan(['Row'], 10)
		const name = '🚀 ' + 'Sehr langer Name '.repeat(17)
		const items = [p]
		for (let k = 0; k < 5; k++) {
			const s = isoOf(D('2027-01-04') + 14 * k)
			items.push(bar(name, s, isoOf(D(s) + 4), 0))
			items.push(ms(name, isoOf(D(s) + 9), 0))
		}
		const m = model(items)
		const boxes = textBoxes(m)
		for (let i = 0; i < boxes.length; i++) {
			for (let j = i + 1; j < boxes.length; j++) assert.ok(!cross(boxes[i], boxes[j]), `${i} × ${j}`)
		}
	})
})

describe('job 586: a milestone without room beside its diamond', () => {
	const none = (boxes) => {
		for (let i = 0; i < boxes.length; i++) {
			for (let j = i + 1; j < boxes.length; j++) assert.ok(!cross(boxes[i], boxes[j]), `${boxes[i].id} × ${boxes[j].id}`)
		}
	}

	test('AK1: on a bar with its text beside it, and on a long bar with its text inside: "name · date" under the bar, the bar\'s text as before', () => {
		n = 600
		const p = plan(['A'], 16)
		// one week: too short for its name, which goes beside it
		const short = bar('Visuelles Design', '2027-02-08', '2027-02-12', 0)
		const on = ms('Abnahme', '2027-02-12', 0)
		const m = model([p, short, on])
		const v = planViews(m, F, O).items
		assert.equal(v.get(short.id).mode, 'beside')
		assert.equal(planViews(model([p, short]), F, O).items.get(short.id).room, v.get(short.id).room, 'the bar\'s room as without the milestone')
		const u = v.get(on.id).under
		assert.equal(u.text, 'Abnahme · 12. Feb.')
		const b = m.abs(short.id)
		const a = m.abs(on.id)
		assert.equal(u.y, b.y + b.h + UNDER_GAP)
		assert.equal(u.h, UNDER_H)
		assert.ok(Math.abs(u.x + u.w / 2 - (a.x + a.w / 2)) < 0.01, 'centred on the diamond')
		assert.equal(v.get(on.id).room, 0)
		none(textBoxes(m))
		// a long bar with its text inside
		const long = bar('Wireframes', '2027-01-04', '2027-01-29', 0)
		const mid = ms('Design fertig', '2027-01-20', 0)
		const m2 = model([p, long, mid])
		const v2 = planViews(m2, F, O).items
		assert.equal(v2.get(long.id).mode, 'inside')
		assert.equal(v2.get(mid.id).under.text, 'Design fertig · 20. Jan.')
		assert.equal(v2.get(mid.id).under.y, m2.abs(long.id).y + 48 + 1)
		none(textBoxes(m2))
		// without a name: the date alone
		assert.equal(planViews(model([p, long, ms('', '2027-01-20', 0)]), F, O).items.get(id(n)).under.text, '20. Jan.')
	})

	test('AK2: squeezed between two bars: the line under it instead of a cut text; with room beside it as before', () => {
		n = 620
		const p = plan(['A'], 16)
		const before = bar('Before', '2027-01-04', '2027-01-15', 0)
		const on = ms('Design fertig', '2027-01-20', 0)
		const after = { ...bar('After', '2027-01-25', '2027-02-05', 0), x: on.x + on.w + 30 }
		const m = model([p, before, on, after])
		const v = planViews(m, F, O).items.get(on.id)
		const a = m.abs(on.id)
		assert.equal(v.room, 0)
		assert.equal(v.under.y, a.y + a.h / 2 + 24 + 1)
		none(textBoxes(m))
		const free = planViews(model([p, before, on]), F, O).items.get(on.id)
		assert.deepEqual([free.side, free.room > 0, free.under], ['right', true, undefined])
	})

	test('AK3: no text covers another, no line leaves the plan: the example with a milestone at a bar\'s end, two on one day, at the right edge', () => {
		const ex = example()
		n = 640
		const end = ms('Design fertig', '2027-02-26', 1)
		const m = model([...ex.items, end])
		assert.ok(planViews(m, F, O).items.get(end.id).under)
		none(textBoxes(m))
		// two on the same day on one bar: side by side
		const p = plan(['A'], 16)
		const long = bar('Wireframes', '2027-01-04', '2027-01-29', 0)
		const one = ms('Erster', '2027-01-20', 0)
		const two = ms('Zweiter', '2027-01-20', 0)
		const m2 = model([p, long, one, two])
		const v2 = planViews(m2, F, O).items
		const u = [v2.get(one.id).under, v2.get(two.id).under].sort((s, t) => s.x - t.x)
		assert.ok(u[1].x >= u[0].x + u[0].w + 6, 'the second after the first')
		none(textBoxes(m2))
		// a bar over the whole plan, two milestones on its last day and one on its first: inside the plan
		const full = bar('Alles', '2027-01-04', '2027-04-23', 0)
		const names = ['Langer Name am rechten Rand des Plans', 'Noch ein langer Name am rechten Rand']
		const edge = [ms(names[0], '2027-04-25', 0), ms(names[1], '2027-04-25', 0), ms('Start des Projekts mit langem Namen', '2027-01-04', 0)]
		const m3 = model([p, full, ...edge])
		const a = m3.abs(F)
		const x0 = a.x + laneHeadW(m3.get(F), a.w)
		for (const e of edge) {
			const un = planViews(m3, F, O).items.get(e.id).under
			if (!un) continue
			assert.ok(un.x >= x0 && un.x + un.w <= a.x + a.w + 0.001, 'inside the plan: ' + e.data.text)
			assert.ok(un.w >= 1)
		}
		assert.ok(planViews(m3, F, O).items.get(edge[0].id).under, 'the first at the edge has its line')
		none(textBoxes(m3))
	})

	test('AK4: two lanes: on the upper bar with a bar of the second lane below it the line stands above; without one below, under', () => {
		n = 660
		const p = plan(['A'], 16, { h: 64 + 136 })
		p.data.lanes[L(1)].h = 136
		const up = { ...bar('Oben', '2027-01-04', '2027-01-29', 0), y: 64 + 12 }
		const low = { ...bar('Unten', '2027-01-11', '2027-02-05', 0), y: 64 + 12 + 56 }
		const on = { ...ms('Design fertig', '2027-01-20', 0), y: 64 + 12 + 24 - 11 }
		const m = model([p, up, low, on])
		const u = planViews(m, F, O).items.get(on.id).under
		assert.equal(u.y, m.abs(up.id).y - UNDER_GAP - UNDER_H)
		const alone = model([p, up, on])
		assert.equal(planViews(alone, F, O).items.get(on.id).under.y, alone.abs(up.id).y + 48 + UNDER_GAP)
		// three lanes, on the middle bar: neither is free, under
		const p3 = plan(['A'], 16, { h: 64 + 192 })
		p3.data.lanes[L(1)].h = 192
		const third = { ...bar('Ganz unten', '2027-01-11', '2027-02-05', 0), y: 64 + 12 + 112 }
		const mid = { ...on, y: 64 + 12 + 56 + 24 - 11 }
		const m3 = model([p3, up, low, third, mid])
		assert.equal(planViews(m3, F, O).items.get(mid.id).under.y, m3.abs(low.id).y + 48 + UNDER_GAP)
	})

	test('AK6 and the old grid: across all rows keeps its flag and has no line under it; a plan without v gives the same line', () => {
		n = 680
		const p = plan(['A'], 16)
		const long = bar('Wireframes', '2027-01-04', '2027-01-29', 0)
		const all = ms('Go-live', '2027-01-20', 0, { allRows: 'on' })
		const v = planViews(model([p, long, all]), F, O).items.get(all.id)
		assert.ok(v.flag)
		assert.equal(v.under, undefined)
		// the old grid: head 48, axis 56, a row of 100
		const old = { ...plan(['A'], 16), w: 48 + 16 * TL_UNIT_W, h: 56 + 100, data: { title: 'Alt', lanes: { [L(1)]: { o: 'i0', h: 100, t: 'A' } }, tl: { start: '2027-01-04', unit: 'week' } } }
		const ob = { ...long, x: 48 + 80, y: 56 + 26 }
		const om = { ...ms('Design fertig', '2027-01-20', 0), x: 48 + 200, y: 56 + 50 - 11 }
		const m = model([old, ob, om])
		const u = planViews(m, F, O).items.get(om.id).under
		assert.equal(u.text.startsWith('Design fertig · '), true)
		assert.equal(u.y, m.abs(ob.id).y + 48 + UNDER_GAP)
	})
})

describe('job 589: a text inside a bar ends before a diamond on the bar', () => {
	/** @return {{x0: number, x1: number}} where the text inside a bar lies (absolute) */
	const span = (m, b, v) => {
		const a = m.abs(b.id)
		const pad = v.mode === 'short' ? SHORT_PAD : BAR_PAD
		const x0 = a.x + (v.inner ? v.inner.x : pad)
		return { x0, x1: x0 + (v.inner ? v.inner.w : a.w - 2 * pad) }
	}
	const near = (x, y, msg) => assert.ok(Math.abs(x - y) < 0.01, `${msg}: ${x} ≠ ${y}`)

	test('AK1: a short name with a milestone across all rows on the bar\'s end stops before the diamond', () => {
		n = 700
		const p = plan(['A', 'B'], 16)
		const b = bar('Schulung Redaktion', '2027-04-05', '2027-04-09', 0)
		// no room beside it
		const after = bar('Nutzertests', '2027-04-12', '2027-04-23', 0)
		const on = ms('Go-live', '2027-04-09', 0, { allRows: 'on' })
		const m = model([p, b, after, on])
		const v = planViews(m, F, O).items.get(b.id)
		assert.equal(v.mode, 'short')
		assert.equal(planViews(model([p, b, after]), F, O).items.get(b.id).mode, 'short', 'short without the milestone too')
		assert.equal(v.inner.x, SHORT_PAD)
		near(v.inner.x + v.inner.w, on.x - b.x - MS_CLEAR, 'ends before the diamond')
		assert.ok(v.inner.w >= INNER_MIN)
	})

	test('AK2: inside: the name and dates end before a diamond in the middle, start behind one at the bar\'s start, lie between two', () => {
		n = 710
		const p = plan(['A'], 16)
		const long = bar('Wireframes', '2027-01-04', '2027-01-29', 0)
		const mid = ms('Design fertig', '2027-01-20', 0)
		const v = planViews(model([p, long, mid]), F, O).items.get(long.id)
		assert.equal(v.mode, 'inside')
		assert.equal(v.inner.x, BAR_PAD)
		near(v.inner.w, mid.x - long.x - MS_CLEAR - BAR_PAD, 'up to the diamond')
		const first = ms('Start', '2027-01-04', 0)
		const v2 = planViews(model([p, long, first]), F, O).items.get(long.id)
		assert.equal(v2.mode, 'inside')
		near(v2.inner.x, first.x + first.w + MS_CLEAR - long.x, 'behind the diamond')
		near(v2.inner.x + v2.inner.w, long.w - BAR_PAD, 'to the bar\'s padding')
		// one at the start and one at the end: between both
		const last = ms('Ende', '2027-01-29', 0)
		const v3 = planViews(model([p, long, first, last]), F, O).items.get(long.id)
		near(v3.inner.x, first.x + first.w + MS_CLEAR - long.x, 'behind the first')
		near(v3.inner.x + v3.inner.w, last.x - MS_CLEAR - long.x, 'before the second')
	})

	test('AK3: no diamond on the bar: no inner (none, one right of it, one of a second lane below it)', () => {
		n = 720
		const p = plan(['A', 'B'], 16)
		const long = bar('Wireframes', '2027-01-04', '2027-01-29', 0)
		const right = ms('Abnahme', '2027-02-10', 0)
		const lane = { ...ms('Unten', '2027-01-20', 0), y: long.y + long.h + 2 }
		for (const items of [[p, long], [p, long, right], [p, long, lane]]) {
			const v = planViews(model(items), F, O).items.get(long.id)
			assert.equal(v.mode, 'inside')
			assert.ok(!('inner' in v))
		}
		// a diamond that only touches the bar's padding leaves the text as it is
		const edge = { ...ms('Rand', '2027-01-29', 0), x: long.x + long.w - BAR_PAD + MS_CLEAR }
		assert.ok(!('inner' in planViews(model([p, long, edge]), F, O).items.get(long.id)))
	})

	test('job 615 (was 589 round 1): a diamond older than the bar draws above it too, so the text keeps clear of it', () => {
		n = 725
		const p = plan(['A'], 16)
		// the milestone is older than the bars (a lower z): since job 615 it still lies above them
		const under = ms('Darunter', '2027-01-20', 0)
		const long = bar('Wireframes', '2027-01-04', '2027-01-29', 0)
		const v = planViews(model([p, under, long]), F, O).items.get(long.id)
		const top = planViews(model([p, { ...under, z: 'z9' }, long]), F, O).items.get(long.id)
		assert.equal(top.inner.x, BAR_PAD)
		assert.deepEqual(v, top, 'the same view as with the diamond brought to the front')
		// a milestone of no plan (loose on the board) below the bar covers nothing
		const loose = planViews(model([p, { ...under, parent: null, x: under.x + 1000, y: under.y + 500 }, long]), F, O).items.get(long.id)
		assert.equal(loose.mode, 'inside')
		assert.ok(!('inner' in loose))
	})

	test('AK4: less than INNER_MIN beside the diamonds: the text is not inside (beside with room, else none)', () => {
		n = 730
		const p = plan(['A'], 16)
		const b = { ...bar('Schulung Redaktion', '2027-04-05', '2027-04-09', 0), w: 60 }
		const on = ms('Go-live', '2027-04-07', 0)
		const after = { ...bar('Nutzertests', '2027-04-12', '2027-04-23', 0), x: b.x + 64 }
		assert.equal(planViews(model([p, b, after]), F, O).items.get(b.id).mode, 'short', 'short without the milestone')
		const none = planViews(model([p, b, after, on]), F, O).items.get(b.id)
		assert.equal(none.mode, 'none')
		assert.ok(!('inner' in none))
		const beside = planViews(model([p, b, on]), F, O).items.get(b.id)
		assert.equal(beside.mode, 'beside')
		assert.ok(!('inner' in beside))
		// a bar wide enough for its texts, but full of diamonds
		const wide = bar('Ab', '2027-02-01', '2027-02-12', 0)
		assert.equal(planViews(model([p, wide]), F, O).items.get(wide.id).mode, 'inside')
		const many = ['2027-02-02', '2027-02-05', '2027-02-08', '2027-02-11'].map((d) => ms('', d, 0))
		const full = planViews(model([p, wide, ...many]), F, O).items.get(wide.id)
		assert.equal(full.mode, 'beside')
		assert.ok(!('inner' in full))
	})

	test('AK5: the example with a milestone on a bar and one across all rows on another: no text inside a bar under a diamond', () => {
		const ex = example()
		n = 740
		const extra = [ms('Beta', '2027-03-24', 2), ms('Redaktionsschluss', '2027-03-10', 3, { allRows: 'on' }), ms('Go-live 2', '2027-04-16', 3, { allRows: 'on' })]
		const m = model([...ex.items, ...extra])
		const views = planViews(m, F, O).items
		const diamonds = [...ex.mss, ...extra].map((d) => m.abs(d.id))
		let cut = 0
		for (const b of ex.bars) {
			const v = views.get(b.id)
			if (v.mode !== 'inside' && v.mode !== 'short') continue
			if (v.inner) cut++
			const s = span(m, b, v)
			const a = m.abs(b.id)
			assert.ok(s.x1 - s.x0 >= INNER_MIN, b.data.text)
			for (const d of diamonds) {
				if (!(d.y < a.y + a.h && d.y + d.h > a.y)) continue
				assert.ok(d.x >= s.x1 || d.x + d.w <= s.x0, `${b.data.text} under a diamond`)
			}
		}
		assert.equal(cut, 3, 'Frontend-Umsetzung, Texte und Bilder, Schulung Redaktion')
	})
})

describe('job 524 AK7: a milestone', () => {
	test('name and date right of it; left at the right edge; its line across all rows', () => {
		const ex = example()
		const m = model(ex.items)
		const v = planViews(m, F, O).items
		const da = v.get(ex.mss[0].id)
		assert.deepEqual([da.side, da.name, da.date], ['right', 'Design-Abnahme', '5. März'])
		assert.equal(da.line, undefined)
		const go = v.get(ex.mss[1].id)
		// (job 542) the line starts below its flag at the top of the axis
		assert.deepEqual([go.line.top, go.line.bottom], [500 + 26, 500 + 64 + 480])
		// (job 781) it starts under the number of its week and leaves every other text free
		assert.ok(go.line.gaps.length > 0)
		// at the plan's right edge: left
		n = 400
		const late = ms('Spät', '2027-04-25', 0)
		const v2 = planViews(model([plan(), late]), F, O).items.get(late.id)
		assert.equal(v2.side, 'left')
		assert.equal(planViews(model([plan(), late]), F, { lang: 'de', thisYear: 2026 }).items.get(late.id).date, '25. Apr. 2027', 'with the year outside the current one')
	})
})

describe('job 781 AK7: the line of a milestone across all rows leaves every text free', () => {
	const line = (items, m, o = O) => planViews(model([plan(), ...items]), F, o).items.get(m.id).line
	const near = (g, y) => g.filter((x) => x.y0 <= y && x.y1 >= y)
	test('the number of a week and the day at the left of a unit; free between them', () => {
		const at = (x) => { n = 700; const m = ms('Go-live', '2027-03-03', 0, { allRows: 'on' }); const off = x - (m.x + m.w / 2); return line([{ ...m, x: m.x + off }], m) }
		const unit = (i) => 176 + i * TL_UNIT_W
		assert.equal(near(at(unit(3) + TL_UNIT_W - 14).gaps, 500 + 46).length, 1, 'through "W…" at the right of the unit')
		assert.equal(near(at(unit(3) + 13).gaps, 500 + 46).length, 1, 'through the day at its left')
		assert.equal(at(unit(3) + 1).gaps.length, 0, 'at the border of a unit')
	})
	test('the name beside a bar, inside a bar and of another milestone; a text left or right of it leaves no gap', () => {
		n = 720
		const go = ms('Go-live', '2027-03-10', 0, { allRows: 'on' })
		const c = go.x + go.w / 2
		const row = (r) => 500 + 64 + r * 80 + 40
		const small = { ...bar('Bestandsaufnahme im Erdgeschoss', '2027-03-08', '2027-03-09', 1), x: c - 60, w: 20 }
		const wide = { ...bar('Umbau der Bibliothek und des Saals', '2027-03-08', '2027-04-30', 2), x: c - 40, w: 500 }
		const other = ms('Abnahme durch das Bauamt', '2027-03-08', 3)
		const far = bar('Nacharbeiten', '2027-04-19', '2027-04-30', 4)
		const g = line([go, small, wide, other, far], go).gaps
		for (const r of [1, 2, 3]) assert.equal(near(g, row(r)).length, 1, 'row ' + r + ' ' + JSON.stringify(g))
		assert.equal(near(g, row(4)).length, 0, 'the bar far right')
		assert.ok(g.every((x, i) => i === 0 || x.y0 >= g[i - 1].y0), 'from top to bottom')
		assert.ok(near(line([go, small, wide, other, far], go, { ...O, uncut: true }).gaps, row(1)).length === 1, 'also with uncut texts')
	})
	test('two milestones across all rows close together: each line leaves the other flag free, not its own', () => {
		n = 740
		const p = ms('Freigabe', '2027-03-10', 0, { allRows: 'on' })
		const q = ms('Umzug', '2027-03-11', 1, { allRows: 'on' })
		const v = planViews(model([plan(), p, q]), F, O).items
		for (const m of [p, q]) {
			const w = v.get(m.id)
			// the flags end at the line's start: at most LABEL_CLEAR of it goes, and nothing in the rows
			assert.ok(w.line.gaps.every((g) => g.y1 <= w.line.top + 3 || near([g], 500 + 46).length === 1), JSON.stringify(w.line))
		}
	})
})

describe('job 524 AK8: dependencies', () => {
	test('a successor after its predecessor: none; one that starts on its last day: a conflict with the sign', () => {
		const ex = example()
		assert.equal(planViews(model(ex.items), F, O).connectors.size, 0)
		// Nutzertests from 9 Apr (Frontend ends 9 Apr)
		const late = { ...ex.bars[7], x: xOf('2027-04-09'), w: ex.bars[7].x + ex.bars[7].w - xOf('2027-04-09') }
		const items = ex.items.map((i) => (i.id === late.id ? late : i))
		const c = planViews(model(items), F, O).connectors.get(ex.deps[1].id)
		assert.deepEqual(c, { plan: F, conflict: true, warn: { x: 1000 + late.x - 24, y: 500 + late.y - 16 }, title: 'Frontend-Umsetzung' })
	})

	test('(job 774) the sign stands clear of the name of a milestone, of the bars and of the diamonds', () => {
		n = 700
		const a = bar('Gestaltungsentwurf', '2027-01-18', '2027-02-05', 1)
		const next = bar('Barrierefreiheit prüfen', '2027-02-08', '2027-02-12', 1)
		const b = bar('Programmierung der Bestellübermittlung', '2027-01-25', '2027-02-19', 2)
		const free = ms('Freigabe durch die Geschäftsführung', '2027-02-05', 1)
		const dep = conn(a.id, b.id)
		const m = model([plan(), a, next, b, free, dep])
		const v = planViews(m, F, { lang: 'de', thisYear: 2026 })
		const { x, y } = v.connectors.get(dep.id).warn
		const meets = (r) => x - 9.9 < r[2] && x + 9.9 > r[0] && y - 9.9 < r[3] && y + 9.9 > r[1]
		assert.ok(v.items.get(free.id).under, 'its name lies under the bar, over the usual place of the sign')
		for (const l of v.labels) assert.ok(!meets(l.rect), l.id)
		for (const q of [a, next, b, free]) {
			const r = m.abs(q.id)
			assert.ok(!meets([r.x, r.y, r.x + r.w, r.y + r.h]), q.data.text)
		}
		assert.ok(Math.hypot(x - (1000 + b.x), y - (500 + b.y)) < 60, 'still at the start of the successor')
	})

	test('only from a bar\'s end to a bar\'s start of the same plan', () => {
		const ex = example()
		const [a, b] = [ex.bars[4], ex.bars[3]] // Frontend → Visuelles Design: B ends before A starts, a conflict
		// (job 782) a connector without a conflict has a view too when its line runs through a text
		const ok = (s, e) => [...planViews(model([...ex.items, conn(a.id, b.id, s, e)]), F, O).connectors.values()].filter((v) => v.conflict).length === 1
		assert.equal(ok({ item: a.id }, { item: b.id }), true, 'auto ends')
		assert.equal(ok({ item: a.id, ax: 1, ay: 0.5 }, { item: b.id, ax: 0, ay: 0.5 }), true, 'right to left')
		assert.equal(ok({ item: a.id, ax: 0, ay: 0.5 }, { item: b.id, ax: 0, ay: 0.5 }), false, 'from the start')
		assert.equal(ok({ item: a.id, ax: 1, ay: 0.5 }, { item: b.id, ax: 1, ay: 0.5 }), false, 'to the end')
		assert.equal(ok({ x: 0, y: 0 }, { item: b.id }), false, 'a free end')
	})

	test('planOf, touchedPlans and planDependents', () => {
		const ex = example()
		const m = model(ex.items)
		assert.equal(planOf(m, ex.bars[0].id), F)
		assert.equal(planOf(m, ex.deps[0].id), F)
		assert.equal(planOf(m, F), null)
		assert.deepEqual([...touchedPlans(m, [ex.bars[1].id])], [F])
		assert.deepEqual([...touchedPlans(m, ['gone'], () => F)], [F], 'a removed bar: the plan its node drew')
		const deps = planDependents(m, [F])
		for (const i of [...ex.bars, ...ex.mss, ...ex.deps]) assert.ok(deps.has(i.id), i.data.text ?? 'connector')
		assert.ok(deps.has(F), '(job 637) the plan itself: its month names follow the flags')
	})
})

describe('job 524 AK11: the CSV', () => {
	test('the column Progress: a bar\'s number, else empty', () => {
		const ex = example()
		const csv = timelineCsv(model(ex.items), F).split('\r\n')
		assert.equal(csv[0], '﻿Row,Text,Start,End,Progress')
		assert.ok(csv.includes('Design,Wireframes,2027-01-18,2027-02-05,60'))
		assert.ok(csv.includes('Design,Visuelles Design,2027-02-08,2027-02-26,'))
		assert.ok(csv.includes('Design,Design-Abnahme,2027-03-05,2027-03-05,'))
	})
})

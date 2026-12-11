/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 534 (views of a project plan and a chronology, A8), the model:
 * - AK1 planTableRows: groups by row, the CSV order, end as shown (F4), units
 * - AK3 lanesLayout: one lane per category, "No category" only when needed,
 *   x as on the board (also logarithmic), a text that runs into the one
 *   before goes under the line
 * - AK4 verticalLayout: order, room min(70, 4 · years), a label over 8 years,
 *   periods along their events, a period without events as a line, BC dates
 * - AK5 the tap below 600 px (narrowTapOpens, timeOfTap)
 * - Risk: texts and sources stay plain, a source link only http/https
 */
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { xOf } from '../../../src/model/chrono.js'
import { NARROW_PX, timeOfTap, narrowTapOpens } from '../../../src/model/chronoEdit.js'
import { timelineCsv } from '../../../src/model/timelineFrame.js'
import { TL_UNIT_W, dayOf, unitsAt } from '../../../src/model/timeline.js'
import {
	GAP_MAX, LANE_HEAD, chronoRead, lanesLayout, planTableRows, verticalLayout, yearLabel,
} from '../../../src/model/timeViews.js'

const TODAY = '2026-12-07'

function model(items) {
	const m = new SceneModel()
	m.load(items)
	return m
}

describe('AK1: the plan as a table', () => {
	const F = 'plan'
	const tl = { start: '2027-01-04', unit: 'week', v: 2 }
	const x = (iso) => 176 + TL_UNIT_W * unitsAt(tl, dayOf(iso))
	const plan = {
		id: F, t: 'frame', x: 0, y: 0, w: 176 + 16 * TL_UNIT_W, h: 64 + 3 * 80, r: 0, z: 'a0', parent: null,
		data: { title: 'Relaunch', lanes: { l00000001: { o: 'i0', h: 80, t: 'Konzept' }, l00000002: { o: 'i1', h: 80, t: 'Design' }, l00000003: { o: 'i2', h: 80, t: 'Leer' } }, tl },
		style: { fill: '#ffffff' },
	}
	// a bar of two weeks from Monday 2027-01-18 (shown end: Friday 2027-01-29), one of three weeks earlier in the same row
	const b1 = { id: 'b1', t: 'shape', x: x('2027-01-18'), y: 80, w: 2 * TL_UNIT_W, h: 48, r: 0, z: 'b1', parent: F, data: { kind: 'tlBar', text: 'Second\nline' }, style: {} }
	const b2 = { id: 'b2', t: 'shape', x: x('2027-01-04'), y: 80, w: 3 * TL_UNIT_W, h: 48, r: 0, z: 'b2', parent: F, data: { kind: 'tlBar', text: '**First**' }, style: {} }
	const m1 = { id: 'm1', t: 'shape', x: x('2027-02-03') + TL_UNIT_W / 14 - 11, y: 64 + 80 + 29, w: 22, h: 22, r: 0, z: 'm1', parent: F, data: { kind: 'tlMilestone', text: 'Go' }, style: {} }
	const m = model([plan, b1, b2, m1])

	test('one group per row with its colour, the CSV order, start, end as shown, units', () => {
		const r = planTableRows(m, F)
		assert.equal(r.unit, 'week')
		assert.deepEqual(r.groups.map((g) => g.title), ['Konzept', 'Design', 'Leer'])
		assert.deepEqual(r.groups[0].entries.map((e) => e.id), ['b2', 'b1'], 'by start')
		assert.deepEqual(r.groups[0].entries[0], { id: 'b2', kind: 'bar', name: 'First', start: '2027-01-04', end: '2027-01-22', units: 3, locked: false })
		assert.equal(r.groups[0].entries[1].name, 'Second line', 'one line, marks gone')
		assert.equal(r.groups[0].entries[1].end, '2027-01-29', 'a whole week ends on its Friday (F4)')
		assert.deepEqual(r.groups[1].entries[0], { id: 'm1', kind: 'ms', name: 'Go', start: '2027-02-03', end: null, units: null, locked: false })
		assert.deepEqual(r.groups[2].entries, [], 'an empty row stays')
		assert.match(r.groups[0].strong, /^#[0-9a-f]{6}$/)
		// the same order and dates as the CSV
		const csv = timelineCsv(m, F).split('\r\n').slice(1, 4).map((l) => l.split(','))
		assert.deepEqual(csv.map((l) => l[2]), ['2027-01-04', '2027-01-18', '2027-02-03'])
		assert.deepEqual(csv.slice(0, 2).map((l) => l[3]), r.groups[0].entries.map((e) => e.end), '(job 593) the CSV writes the end the table shows')
	})
	test('locks: the plan locks every line, an item itself', () => {
		const lockedItem = model([plan, { ...b1, lock: { by: 'u', at: 1 } }])
		const e = planTableRows(lockedItem, F).groups[0].entries[0]
		assert.equal(e.locked, true)
		const lockedPlan = model([{ ...plan, lock: { by: 'u', at: 1 } }, b1])
		assert.equal(planTableRows(lockedPlan, F).locked, true)
		assert.equal(planTableRows(lockedPlan, F).groups[0].entries[0].locked, true)
	})
	test('no plan: null', () => {
		assert.equal(planTableRows(m, 'b1'), null)
		assert.equal(planTableRows(m, 'nope'), null)
	})
})

const cats = [{ id: 'pol', name: 'Politik', color: 'koralle' }, { id: 'ges', name: 'Gesellschaft', color: 'salbei' }]
const frame = (ch, o = {}) => ({ id: 'f', t: 'frame', x: 0, y: 0, w: 48 * 2 + 81 * 80, h: 420, r: 0, z: 'a0', parent: null, data: { title: 'Deutschland', ch }, style: {}, ...o })
const ev = (id, at, data = {}, o = {}) => ({ id, t: 'shape', x: 0, y: 60, w: 184, h: 130, r: 0, z: 'b' + id, parent: 'f', data: { kind: 'chEvent', at, side: 'above', text: id, ...data }, style: {}, ...o })
const per = (id, from, to, text = '', o = {}) => ({ id, t: 'shape', x: 0, y: 200, w: 160, h: 28, r: 0, z: 'c' + id, parent: 'f', data: { kind: 'chPeriod', from, to, text }, style: { fill: '#ffaaa7' }, ...o })
const ch = { start: '1945', unit: 'year', scale: 'even', v: 2, cats }

describe('chronoRead: events by date, their texts, category, source', () => {
	test('order, texts of the sheet, tones, link only http/https', () => {
		const m = model([
			frame(ch),
			ev('wall', '1989-11-09', { text: 'Mauerfall\nDie Grenzen öffnen sich.\nAuch am Checkpoint', cat: 'pol', src: 'https://commons.wikimedia.org/x', evKind: 'big' }),
			ev('gg', '1949-05-23', { text: '<script>x</script>', cat: 'ges', src: 'javascript:alert(1)' }),
			ev('none', '1961', { text: 'Bau', cat: 'gone' }),
		])
		const r = chronoRead(m, 'f', { today: TODAY, lang: 'de' })
		assert.deepEqual(r.events.map((e) => e.id), ['gg', 'none', 'wall'])
		const wall = r.events[2]
		assert.equal(wall.head, 'Mauerfall')
		assert.equal(wall.text, 'Die Grenzen öffnen sich.\nAuch am Checkpoint')
		assert.equal(wall.label, '9. Nov. 1989')
		assert.equal(wall.year, '1989')
		assert.deepEqual(wall.cat, { id: 'pol', name: 'Politik' })
		assert.equal(wall.strong, '#c43e45')
		assert.equal(wall.link, 'https://commons.wikimedia.org/x')
		assert.equal(r.events[0].title, '<script>x</script>', 'plain text, the view never renders HTML')
		assert.equal(r.events[0].link, null, 'javascript: is no link')
		assert.equal(r.events[0].src, 'javascript:alert(1)', 'shown as text')
		assert.equal(r.events[1].cat, null, 'an unknown category: none')
		assert.equal(chronoRead(m, 'wall', { today: TODAY }), null)
	})
	test('before Christ: sorted before AD, its year label', () => {
		const m = model([frame({ start: '-100', unit: 'year', scale: 'even', v: 2 }), ev('a', '0010'), ev('c', '-44')])
		const r = chronoRead(m, 'f', { today: TODAY, lang: 'en' })
		assert.deepEqual(r.events.map((e) => e.id), ['c', 'a'])
		assert.equal(yearLabel('-44', 'en'), '44 BC')
		assert.equal(yearLabel('2026-03-01'), '2026')
	})
})

describe('AK3: lanes', () => {
	test('one lane per category in its order, "No category" only when an event has none', () => {
		const m = model([frame(ch), ev('a', '1950', { cat: 'ges' }), ev('b', '1960', { cat: 'pol' })])
		const L = lanesLayout(chronoRead(m, 'f', { today: TODAY }), { today: TODAY, noCat: 'No category' })
		assert.deepEqual(L.lanes.map((l) => l.name), ['Politik', 'Gesellschaft'])
		const m2 = model([frame(ch), ev('a', '1950', { cat: 'ges' }), ev('x', '1955')])
		const L2 = lanesLayout(chronoRead(m2, 'f', { today: TODAY }), { today: TODAY, noCat: 'No category' })
		assert.deepEqual(L2.lanes.map((l) => l.name), ['Politik', 'Gesellschaft', 'No category'])
		const ex = L2.events.find((e) => e.id === 'x')
		assert.equal(ex.y, L2.lanes[2].y)
	})
	test('x as on the board right of the head, also logarithmic', () => {
		const m = model([frame(ch), ev('a', '1989-11-09', { cat: 'pol' })])
		const read = chronoRead(m, 'f', { today: TODAY })
		const L = lanesLayout(read, { today: TODAY, noCat: '-' })
		assert.equal(L.events[0].x, LANE_HEAD + xOf(ch, '1989-11-09', read.W, TODAY))
		const log = { scale: 'log', start: '1945', unit: 'year', v: 2, cats }
		const ml = model([frame(log, { w: 1200 }), ev('d', '-65000000', { cat: 'pol' }), ev('k', '1492', { cat: 'pol' })])
		const rl = chronoRead(ml, 'f', { today: TODAY })
		const Ll = lanesLayout(rl, { today: TODAY, noCat: '-' })
		assert.equal(Ll.events.find((e) => e.id === 'd').x, LANE_HEAD + xOf(log, '-65000000', 1200, TODAY))
		assert.ok(Ll.events.find((e) => e.id === 'd').x < Ll.events.find((e) => e.id === 'k').x)
		assert.ok(Ll.ticks.length > 0 && Ll.ticks.every((t) => t.label !== ''))
	})
	test('a text that would run into the one before goes under the line; far apart both stay above', () => {
		const m = model([frame(ch), ev('a', '1960', { cat: 'pol', text: 'Ein langer Titel' }), ev('b', '1961', { cat: 'pol' }), ev('c', '1990', { cat: 'pol' })])
		const L = lanesLayout(chronoRead(m, 'f', { today: TODAY }), { today: TODAY, noCat: '-' })
		const by = Object.fromEntries(L.events.map((e) => [e.id, e]))
		assert.equal(by.a.below, false)
		assert.equal(by.b.below, true)
		assert.equal(by.c.below, false)
	})
	test('periods: on the line a band, overlapping a bracket', () => {
		const m = model([frame(ch), per('p', '1949', '1990', 'Teilung'), per('q', '1947', '1991', 'Kalter Krieg', { data: { kind: 'chPeriod', from: '1947', to: '1991', text: 'Kalter Krieg', display: 'bracket' } })])
		const L = lanesLayout(chronoRead(m, 'f', { today: TODAY }), { today: TODAY, noCat: '-' })
		assert.deepEqual(L.bands.map((b) => b.name), ['Teilung'])
		assert.equal(L.brackets.length, 1)
		assert.match(L.brackets[0].text, /^Kalter Krieg · /)
	})
})

describe('AK4: vertical', () => {
	test('order, room min(70, 4 · years), a label only over 8 years with the rounded years', () => {
		const m = model([frame(ch), ev('a', '1945'), ev('b', '1949'), ev('c', '1961'), ev('d', '1989'), ev('e', '1990')])
		const rows = verticalLayout(chronoRead(m, 'f', { today: TODAY }))
		assert.deepEqual(rows.map((r) => r.t === 'gap' ? 'gap' + r.n : r.ev.id), ['a', 'b', 'gap12', 'c', 'gap28', 'd', 'e'])
		assert.equal(rows[0].space, 0)
		assert.equal(rows[1].space, 16, '4 years: 16')
		assert.equal(rows[2].space, 48, '12 years: 48, shown as the gap')
		assert.equal(rows[3].space, 0, 'the room went to the gap')
		assert.equal(rows[4].space, GAP_MAX, '28 years: at most 70')
		assert.equal(rows[6].space, 4)
	})
	test('exactly 8 years: no label', () => {
		const rows = verticalLayout(chronoRead(model([frame(ch), ev('a', '1950'), ev('b', '1958')]), 'f', { today: TODAY }))
		assert.deepEqual(rows.map((r) => r.t), ['event', 'event'])
		assert.equal(rows[1].space, 32)
	})
	test('a period colours its first to its last event; one without events is a line where it starts', () => {
		const m = model([frame(ch), ev('a', '1945'), ev('b', '1950'), ev('c', '1970'), ev('d', '1995'), per('p', '1949', '1980', 'Bonn'), per('q', '1982', '1984', 'Leer')])
		const rows = verticalLayout(chronoRead(m, 'f', { today: TODAY }))
		const kinds = rows.map((r) => r.t === 'event' ? r.ev.id + (r.band ? ':' + r.band.name : '') + (r.first ? '!' : '') : r.t === 'gap' ? 'gap' + (r.band ? ':' + r.band.name : '') : 'period:' + r.p.name)
		assert.deepEqual(kinds, ['a', 'b:Bonn!', 'gap:Bonn', 'c:Bonn', 'period:Leer', 'gap', 'd'])
	})
	test('BC dates: in order, the gap over thousands of years stays at most 70', () => {
		const m = model([frame({ start: '-3000', unit: 'year', scale: 'even', v: 2 }), ev('x', '2000'), ev('y', '-2500')])
		const rows = verticalLayout(chronoRead(m, 'f', { today: TODAY }))
		assert.deepEqual(rows.map((r) => r.t === 'event' ? r.ev.id : r.t), ['y', 'gap', 'x'])
		assert.equal(rows[1].n, 4499)
		assert.equal(rows[1].space, GAP_MAX)
	})
})

describe('AK5: a tap below 600 px', () => {
	test('a finger always, any pointer only when the board is not editable here', () => {
		assert.equal(NARROW_PX, 600)
		assert.equal(narrowTapOpens({ width: 390, type: 'touch', editable: true }), true)
		assert.equal(narrowTapOpens({ width: 390, type: 'mouse', editable: false }), true)
		assert.equal(narrowTapOpens({ width: 390, type: 'pen', editable: true }), false)
		assert.equal(narrowTapOpens({ width: 390, type: 'mouse', editable: true }), false)
		assert.equal(narrowTapOpens({ width: 599, type: 'touch', editable: true }), true)
		assert.equal(narrowTapOpens({ width: 600, type: 'touch', editable: false }), false, 'from 600 px: never')
		assert.equal(narrowTapOpens({ width: 844, type: 'touch', editable: false }), false, 'a phone across')
	})
	test('the chronology of a tap: itself, an event, a period, inside its box; else none', () => {
		const m = model([frame(ch), ev('a', '1950'), per('p', '1960', '1970'), { id: 'n', t: 'sticky', x: 9000, y: 0, w: 100, h: 100, r: 0, z: 'z', parent: null, data: { text: '' }, style: {} }])
		assert.equal(timeOfTap(m, 'f', null), 'f')
		assert.equal(timeOfTap(m, 'a', null), 'f')
		assert.equal(timeOfTap(m, 'p', null), 'f')
		assert.equal(timeOfTap(m, null, { x: 200, y: 300 }), 'f')
		assert.equal(timeOfTap(m, 'n', { x: 9050, y: 50 }), null)
		assert.equal(timeOfTap(m, null, { x: -50, y: 50 }), null)
	})
	test('job 588 AK6: the project plan of a tap: itself, a bar, a milestone, inside its box; a shape of that kind outside a plan: none', () => {
		const pl = { id: 'pl', t: 'frame', x: 3000, y: 0, w: 800, h: 300, r: 0, z: 'b', parent: null, data: { title: 'P', lanes: { l00000001: { o: 'i0', h: 100 } }, tl: { start: '2030-01-07', unit: 'week', v: 2 } }, style: {} }
		const sh = (id, kind, parent) => ({ id, t: 'shape', x: 200, y: 100, w: 160, h: 40, r: 0, z: 'c' + id, parent, data: { kind, text: '' }, style: {} })
		const m = model([frame(ch), ev('a', '1950'), pl, sh('b', 'tlBar', 'pl'), sh('ms', 'tlMilestone', 'pl'), sh('lost', 'tlBar', null)])
		assert.equal(timeOfTap(m, 'pl', null), 'pl')
		assert.equal(timeOfTap(m, 'b', null), 'pl')
		assert.equal(timeOfTap(m, 'ms', null), 'pl')
		assert.equal(timeOfTap(m, null, { x: 3010, y: 10 }), 'pl', 'its head and axis belong to its box')
		assert.equal(timeOfTap(m, null, { x: 3400, y: 200 }), 'pl')
		assert.equal(timeOfTap(m, 'lost', null), null)
		assert.equal(timeOfTap(m, null, { x: 200, y: 300 }), 'f', 'the chronology stays')
		assert.equal(timeOfTap(m, 'nope', null), null)
	})
})

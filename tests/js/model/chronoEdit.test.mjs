/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 530 (chronology, step 4: use), the pure model:
 * - AK1: the create zone (ZONE_PX screen px around the line, not on an
 *   event's point, not on a period's name, not in the margins), the snapped
 *   date (a week or month line to its unit, Alt to the day)
 * - AK3: the date of the keys E and R
 * - AK4: the room of the ends ("earlier", "later"), never in past a child,
 *   never below CH_UNITS_MIN units; the start moved by whole units
 * - AK5: a date one unit later or earlier (day, week, month, year)
 * - AK6: categories (next colour, next id), a source as a link (http(s) only)
 * - AK2: layoutOps grows an even line to the left for an earlier date and
 *   refuses only a change that the line can not reach
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { durationText, shiftStart, snapAt, stepDate } from '../../../src/model/chrono.js'
import { CARD_W, EV_ABOVE, eventSize, layoutOps } from '../../../src/model/chronoFrame.js'
import {
	CH_ICONS, ICON_KINDS, ZONE_PX, endDate, endPills, endRoom, extendPlan, keyDate, kidsByDate, lineSpot, nextCatColor, nextCatId, oneUnitAfter, snapSpot, sourceLink,
} from '../../../src/model/chronoEdit.js'
import { iconCommands } from '../../../src/model/shapes.js'

const TODAY = '2026-12-07'
const ch0 = { start: '2016', unit: 'year', scale: 'even' }
const frame = (ch = ch0, o = {}) => ({ id: 'f', t: 'frame', x: 0, y: 0, w: 960, h: 360, r: 0, z: 'a0', parent: null, data: { title: 'T', ch }, style: {}, ...o })
const ev = (id, at, o = {}) => ({ id, t: 'shape', x: 0, y: 60, w: 160, h: 120, r: 0, z: 'b' + id, parent: 'f', data: { kind: 'chEvent', at, side: 'above', text: '' }, style: {}, ...o })
const per = (id, from, to, text = '', o = {}) => ({ id, t: 'shape', x: 0, y: 170, w: 160, h: 20, r: 0, z: 'c' + id, parent: 'f', data: { kind: 'chPeriod', from, to, text }, style: {}, ...o })

function model(items) {
	const m = new SceneModel()
	m.load(items)
	return m
}

describe('AK1: the create zone on the line', () => {
	const m = model([frame(), ev('e', '2020', { x: 240 }), per('p', '2023', '2026', 'Long name here', { x: 560, w: 240 })])
	test('ZONE_PX screen px around the line, at any zoom', () => {
		assert.equal(ZONE_PX, 12)
		assert.deepEqual(lineSpot(m, { x: 100, y: 180 + 12 }, 1, TODAY), { id: 'f', x: 100, lineY: 180 })
		assert.equal(lineSpot(m, { x: 100, y: 180 + 13 }, 1, TODAY), null)
		assert.ok(lineSpot(m, { x: 100, y: 180 + 24 }, 0.5, TODAY), 'zoomed out: 12 screen px are 24 world units')
		assert.equal(lineSpot(m, { x: 100, y: 180 + 7 }, 2, TODAY), null)
	})
	test('not on an event\'s point, (job 626) free over a period, not outside the frame', () => {
		assert.equal(lineSpot(m, { x: 320, y: 180 }, 1, TODAY), null, 'the point of 2020')
		assert.equal(lineSpot(m, { x: 320 + 13, y: 180 }, 1, TODAY)?.id, 'f')
		assert.equal(lineSpot(m, { x: 580, y: 180 }, 1, TODAY)?.id, 'f', 'the line stays free over a period')
		assert.equal(lineSpot(m, { x: 1000, y: 180 }, 1, TODAY), null)
		assert.equal(lineSpot(m, { x: 580, y: 100 }, 1, TODAY, { tall: true })?.id, 'f', 'a picture dragged over it: anywhere inside')
	})
	test('the snapped date: a year line to the year; Alt to the day; a month line to its 1st, a week line to its weeks from the start', () => {
		assert.deepEqual(snapSpot(m, 'f', 333, TODAY), { date: '2020', x: 320 })
		assert.match(snapSpot(m, 'f', 360, TODAY, true).date, /^2020-07-0[12]$/)
		assert.equal(snapAt({ start: '2026-01-15', unit: 'month', scale: 'even' }, 80 * 2.4, 960, TODAY), '2026-03-01')
		assert.equal(snapAt({ start: '2026-01-05', unit: 'week', scale: 'even' }, 80 * 1.6, 960, TODAY), '2026-01-19')
		assert.equal(snapAt({ start: '2026-01-05', unit: 'day', scale: 'even' }, 80 * 3.2, 960, TODAY), '2026-01-08')
	})
})

describe('AK3, AK5: the keys', () => {
	const m = model([frame(), ev('e', '2018'), per('p', '2019', '2021'), ev('e0', '2017')])
	test('E: after the selected event; at the end of the selected period; else today on the line; else the middle', () => {
		assert.equal(keyDate(m, 'f', 'e', TODAY), '2019')
		assert.equal(keyDate(m, 'f', 'p', TODAY), '2021')
		assert.equal(keyDate(m, 'f', null, TODAY), '2026')
		assert.equal(keyDate(model([frame({ start: '1900', unit: 'year', scale: 'even' })]), 'f', null, TODAY), '1906')
		assert.equal(oneUnitAfter(ch0, '2021', 960, TODAY), '2022')
	})
	test('Tab: the children by date', () => {
		assert.deepEqual(kidsByDate(m, 'f'), ['e0', 'e', 'p'])
	})
	test('← →: one unit of the line (day, week, month: the day kept, at most the month\'s last; year)', () => {
		assert.equal(stepDate({ unit: 'year' }, '2020', 1), '2021')
		assert.equal(stepDate({ unit: 'year' }, '2020-02-29', 1), '2021-02-28')
		assert.equal(stepDate({ unit: 'month' }, '2026-01-31', 1), '2026-02-28')
		assert.equal(stepDate({ unit: 'week' }, '2026-12-07', -1), '2026-11-30')
		assert.equal(stepDate({ unit: 'day' }, '2026-12-31', 1), '2027-01-01')
		assert.equal(stepDate({ unit: 'day' }, '9999-12-31', 1), null)
		assert.equal(stepDate({ unit: 'year' }, '-500', -1), '-501')
	})
	test('the badge of a period: whole years, else months, else days', () => {
		assert.equal(durationText('1980', '2021'), '41 years')
		assert.equal(durationText('2020', '2021'), '1 year')
		assert.equal(durationText('2026-01-01', '2026-03-15'), '2 months')
		assert.equal(durationText('2026-01-01', '2026-01-02'), '1 day')
	})
})

describe('AK4: the ends', () => {
	test('room: in at most to the first and last child, never below 4 units; a logarithmic line has no right end', () => {
		const m = model([frame(), ev('e', '2018'), per('p', '2020', '2024')])
		// (job 550) the right end comes in no further than the end by its content: 2025 (the period ends 2024)
		assert.deepEqual(endRoom(m, 'f', TODAY), { unit: 80, per: 1, left: { min: -2 }, right: { min: -3 } })
		assert.deepEqual(endRoom(model([frame()]), 'f', TODAY).left, { min: -8 }, 'empty: down to 4 units')
		assert.equal(endRoom(model([frame({ ...ch0, scale: 'log' })]), 'f', TODAY).right, null)
		assert.deepEqual(extendPlan(m, 'f', 'left', -9, TODAY), { ch: { ...ch0, start: '2018' }, extend: { left: -160, right: 0 }, k: -2 })
		assert.deepEqual(extendPlan(m, 'f', 'right', 3, TODAY), { ch: null, extend: { left: 0, right: 240 }, k: 3 })
		assert.equal(extendPlan(m, 'f', 'right', 0, TODAY), null)
		assert.equal(endDate(m, 'f', 'left', 1, TODAY), '2015')
		assert.equal(endDate(m, 'f', 'right', 2, TODAY), '2030')
	})
	test('the start moves by whole units (a month line keeps the 1st, years before Christ)', () => {
		assert.equal(shiftStart(ch0, 3), '2013')
		assert.equal(shiftStart({ start: '2026-03-01', unit: 'month' }, 4), '2025-11-01')
		assert.equal(shiftStart({ start: '2026-03-04', unit: 'week' }, 1), '2026-02-25')
		assert.equal(shiftStart({ start: '0001', unit: 'year' }, 2), '-2')
		assert.equal(shiftStart({ start: '0001-01-02', unit: 'day' }, 5), null)
		assert.equal(shiftStart({ start: '2026-03-01', unit: 'month' }, 1e12), null)
	})
	test('the pills sit outside the frame at the line, screen size', () => {
		const p = endPills(model([frame()]), 'f', 2, { earlier: 'earlier', later: 'later' })
		assert.equal(p.left.label, '‹ earlier')
		assert.equal(p.right.label, 'later ›')
		assert.ok(p.left.x + p.left.w < 0 && p.right.x > 960)
		assert.equal(p.left.h, 14, '28 screen px at zoom 2')
		assert.equal(endPills(model([frame({ ...ch0, scale: 'log' })]), 'f', 1, { earlier: 'e', later: 'l' }).right, null)
	})
})

describe('AK2: the line grows instead of piling at its ends', () => {
	test('an event before the start: the start moves back by whole units, the frame by the same width to the left', () => {
		const m = model([frame(), ev('e', '2020')])
		const r = layoutOps(m, 'f', { today: TODAY, add: { kind: 'chEvent', at: '2013', side: 'auto', w: 160, h: 120 } })
		assert.equal(r.error, undefined)
		assert.ok(r.shift >= 3 * 80, 'shift ' + r.shift)
		const fp = r.ops.find((o) => o.id === 'f').p
		assert.equal(Number(fp['data.ch'].start) <= 2013, true)
		assert.equal(fp.x, -r.shift)
	})
	test('a date the line can not reach (over 100000 wide): error long; an old child far off does not block other changes', () => {
		const day = model([frame({ start: '2016', unit: 'day', scale: 'even' })])
		assert.equal(layoutOps(day, 'f', { today: TODAY, add: { kind: 'chEvent', at: '1500', side: 'auto', w: 160, h: 120 } }).error, 'long')
		const old = model([frame({ start: '2016', unit: 'day', scale: 'even' }), ev('x', '-65000000')])
		assert.equal(layoutOps(old, 'f', { today: TODAY, add: { kind: 'chEvent', at: '2016-01-03', side: 'auto', w: 160, h: 120 } }).error, undefined)
	})
})

describe('AK6: categories, symbols, sources', () => {
	test('the next colour no category takes, the next free id; none when the list is full', () => {
		assert.equal(nextCatColor([]), 'hellblau')
		assert.equal(nextCatColor([{ color: 'hellblau' }, { color: 'salbei' }]), 'tuerkis')
		assert.equal(nextCatColor(Array.from({ length: 12 }, (_, i) => ({ color: 'x' + i }))), null)
		assert.equal(nextCatId([{ id: 'c1' }, { id: 'c3' }]), 'c2')
	})
	test('a source is a link only for http and https', () => {
		assert.equal(sourceLink('https://example.org/a b'), null)
		assert.equal(sourceLink(' https://example.org/x?y=1 '), 'https://example.org/x?y=1')
		assert.equal(sourceLink('HTTP://EXAMPLE.ORG'), 'http://example.org/')
		for (const s of ['javascript:alert(1)', 'data:text/html,x', 'ftp://a', '//example.org', 'Wikipedia', null]) assert.equal(sourceLink(s), null, String(s))
	})
	test('every symbol but the circle has a drawing', () => {
		assert.equal(CH_ICONS.length, 12)
		for (const k of CH_ICONS.filter((i) => i !== 'circle')) assert.ok(iconCommands(ICON_KINDS[k]).length > 0, k)
	})
})

describe('job 530 round 0: more of AK2, AK5, AK6', () => {
	test('a band without a name on the line is part of the zone, 11 px is inside', () => {
		const m = model([frame(), per('p', '2018', '2022', '', { x: 160, y: 166, w: 320, h: 28 })])
		assert.equal(lineSpot(m, { x: 250, y: 180 }, 1, TODAY)?.id, 'f')
		assert.equal(lineSpot(m, { x: 250, y: 191 }, 1, TODAY)?.id, 'f')
	})
	test('a logarithmic line: "earlier" adds one step of decW, the reference stays', () => {
		const ch = { start: '2016', unit: 'year', scale: 'log', ref: '2026' }
		const p = extendPlan(model([frame(ch)]), 'f', 'left', 1, TODAY)
		assert.equal(p.ch, null, 'start and reference stay')
		const r = layoutOps(model([frame(ch)]), 'f', { today: TODAY, extend: p.extend })
		const fp = r.ops.find((o) => o.id === 'f').p
		assert.equal(fp.w - 960, p.extend.left)
		assert.ok(p.extend.left === 128 || p.extend.left === 160, 'one step: ' + p.extend.left)
	})
	test('a stored chronology with events piled at its start: after the layout the line reaches them, no two on one x', () => {
		const m = model([frame(), ev('a', '2010', { x: -80 }), ev('b', '2012', { x: -80 }), ev('c', '2020')])
		const r = layoutOps(m, 'f', { today: TODAY })
		const fp = r.ops.find((o) => o.id === 'f').p
		assert.equal(fp['data.ch'].start <= '2010', true, fp['data.ch'].start)
		const mid = (id) => { const p = r.ops.find((o) => o.id === id).p; return p.x + p.w / 2 }
		assert.ok(mid('a') < mid('b') && mid('b') < mid('c'))
	})
})

describe('job 633 AK3: a new child brings its fields in add.data', () => {
	test('a new picture event: added has the size of a picture card and lies above the line', () => {
		const img = ['data:image/png;base64,iVBORw0KGgo=']
		const data = { evKind: 'image', img, imgR: 750 }
		const s = eventSize({ kind: 'chEvent', ...data })
		assert.equal(s.kind, 'image')
		const r = layoutOps(model([frame(), ev('e', '2020', { x: 240 })]), 'f', { today: TODAY, add: { kind: 'chEvent', at: '2023', side: 'auto', w: s.w, h: s.h + EV_ABOVE, data } })
		assert.equal(r.error, undefined)
		assert.equal(r.added.w, s.w)
		assert.notEqual(r.added.w, CARD_W)
		assert.equal(r.added.side, 'above')
	})
})

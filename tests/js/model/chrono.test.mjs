/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 509 (AK1), job 513 (the future side): the chronology's pure model (src/model/chrono.js,
 * src/model/chronoFrame.js) against tests/fixtures/chrono-golden.json (which
 * tests/php/unit/ChronoTest.php reads as well), and the CSV of an example.
 */
import { readFileSync } from 'node:fs'
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import {
	CH_N_MAX, checkChrono, checkDate, chInput, chLabel, dateAt, parseChDate, refX, stackLevels, ticks, unitsOf, xOf, yearValue,
} from '../../../src/model/chrono.js'
import { BOTTOM_PAD, CARD_H, CARD_W, EDGE, EV_ABOVE, EV_BELOW, checkChronoFrame, chronoCsv, layoutOps, snapDrag } from '../../../src/model/chronoFrame.js'

const golden = JSON.parse(readFileSync(new URL('../../fixtures/chrono-golden.json', import.meta.url), 'utf8'))

describe('design round 6: dates in the date fields as written in German', () => {
	test('parseChDate reads D.M.YYYY; chInput (job 523) shows a full date as formatDay in German and English, as stored otherwise', () => {
		for (const [text, date] of [['9.11.1989', '1989-11-09'], ['09.11.1989', '1989-11-09'], ['9. 11. 1989', '1989-11-09'], ['1.1.800', '0800-01-01'],
			['31.2.2020', null], ['9.13.1989', null], ['1.1.0', null], ['1.000.000', null], ['9.11.', null], ['1.000.000 v. Chr.', '-1000000']]) {
			assert.equal(parseChDate(text), date, text)
		}
		assert.equal(chInput('1989-11-09', 'de'), '9. Nov. 1989')
		assert.equal(chInput('0800-01-01', 'de_DE'), '1. Jan. 800')
		assert.equal(chInput('1989-11-09', 'en'), 'Nov 9, 1989')
		assert.equal(chInput('1989-11-09', 'dee'), '1989-11-09')
		assert.equal(chInput('1989-11-09', 'fr'), '1989-11-09', 'other languages: as stored')
		assert.equal(chInput('1492', 'de'), '1492')
		assert.equal(chInput('-44', 'en'), chLabel('-44', 'en'))
		assert.equal(chInput(undefined), '')
		for (const d of ['1989-11-09', '0800-01-01', '2026-02-28']) {
			for (const l of ['de', 'en', 'fr']) assert.equal(parseChDate(chInput(d, l)), d, 'round trip ' + d + ' ' + l)
		}
	})
})

describe('job 509 AK1: chronology model', () => {
	test('dates: the golden verdicts', () => {
		assert.ok(golden.dates.length >= 25)
		for (const d of golden.dates) assert.equal(checkDate(d.value), d.ok, d.name)
	})

	test('data.ch: the golden verdicts', () => {
		for (const c of golden.chronos) assert.equal(checkChrono(c.ch), c.ok, c.name)
	})

	test('frames: data.ch only without lanes, columns and data.tl', () => {
		for (const f of golden.frames) assert.equal(checkChronoFrame(f.data), f.ok, f.name)
	})

	test('positions: x of each date on each line', () => {
		for (const p of golden.positions) assert.equal(Math.round(xOf(p.ch, p.date, p.W, p.today) * 1000) / 1000, p.x, `${JSON.stringify(p.ch)} ${p.date}`)
	})

	test('positions by hand: year, month from the 31st, 1 BC right before 0001, log at 0, 9, 99 years back and after the reference', () => {
		const year = { start: '2016', unit: 'year', scale: 'even' }
		assert.equal(xOf(year, '2016', 960, ''), 0)
		assert.equal(xOf(year, '2026', 960, ''), 800)
		const one = { start: '0001', unit: 'year', scale: 'even' }
		assert.equal(xOf(one, '-1', 960, ''), -80)
		assert.equal(yearValue('-1'), 0)
		const month = { start: '2026-01-31', unit: 'month', scale: 'even' }
		assert.equal(unitsOf(month, '2026-02-01'), 1)
		assert.equal(dateAt(month, 80, 960, ''), '2026-02-01')
		const log = { start: '2016', unit: 'year', scale: 'log', ref: '2026' }
		assert.equal(xOf(log, '2026', 1280, ''), 1280)
		assert.equal(xOf(log, '2017', 1280, ''), 1280 - 160)
		assert.equal(xOf(log, '1927', 1280, ''), 1280 - 320)
		// job 513: 4 years after the reference, right of it (no future area: beyond W, the layout makes room)
		assert.equal(xOf(log, '2030', 1280, ''), 1280 + 160 * Math.log10(5))
		// 99 years back: a step of 0.1 years, so a whole day
		assert.match(dateAt(log, 1280 - 320, 1280, ''), /^1927-01-0[12]$/)
		// 999 years back: whole years
		assert.equal(dateAt(log, 1280 - 480, 1280, ''), '1027')
	})

	test('drag rounding: the golden dates', () => {
		for (const d of golden.drags) assert.equal(dateAt(d.ch, d.x, d.W, d.today), d.date, `${JSON.stringify(d.ch)} ${d.x}`)
	})

	test('typed dates (German and English) and the shown form', () => {
		for (const p of golden.parse) assert.equal(parseChDate(p.text), p.date, p.text)
		for (const l of golden.labels) assert.equal(chLabel(l.date, l.lang, l.bc), l.text, l.date)
	})

	test('stack levels of overlapping periods', () => {
		assert.deepEqual(Object.fromEntries(stackLevels(golden.stack.periods)), golden.stack.levels)
	})

	test('risk: no NaN or Infinity at the ends of the range', () => {
		const day = { start: '0001-01-01', unit: 'day', scale: 'even' }
		const log = { start: '2016', unit: 'year', scale: 'log' }
		for (const ch of [day, log, { start: '-100000000000', unit: 'year', scale: 'even' }]) {
			for (const d of ['9999-12-31', '0001-01-01', '-' + CH_N_MAX]) assert.ok(Number.isFinite(xOf(ch, d, 1280, '2026-11-23')), d)
			for (const x of [-1e9, 1e9, NaN, Infinity]) assert.ok(checkDate(dateAt(ch, x, 1280, '2026-11-23')), String(x))
		}
	})
})

/** A model with a chronology f (even years from 2016, 960 wide) and its children. */
function modelOf(items) {
	const map = new Map(items.map((i) => [i.id, i]))
	return {
		has: (id) => map.has(id),
		get: (id) => map.get(id),
		childrenOf: (id) => items.filter((i) => i.parent === id).map((i) => i.id),
		abs: (id) => ({ ...map.get(id) }),
	}
}

const frame = { id: 'f', t: 'frame', x: 0, y: 0, w: 960, h: 360, parent: null, data: { ch: { start: '2016', unit: 'year', scale: 'even' } } }
const ev = (id, at, side, text) => ({ id, t: 'shape', x: 0, y: 60, w: 160, h: 120, parent: 'f', data: { kind: 'chEvent', at, side, text } })
const per = (id, from, to, text) => ({ id, t: 'shape', x: 0, y: 170, w: 160, h: 20, parent: 'f', data: { kind: 'chPeriod', from, to, text } })

describe('job 509 AK1: chronology layout and CSV', () => {
	test('CSV: one line per event and period, by date, byte for byte', () => {
		const m = modelOf([frame, ev('e1', '2020-03-11', 'above', 'Pandemie'), per('p1', '2018', '2019', '=HYPERLINK("x")'), ev('e2', '-44', 'below', 'Caesar; Rom')])
		// job 528: Look and Category
		assert.equal(chronoCsv(m, 'f', ';'), '﻿Kind;Text;Start date;End date;Look;Category\r\nEvent;Caesar; Rom;-44;;Card;\r\n'.replace('Caesar; Rom', '"Caesar; Rom"')
			+ 'Period;\'=HYPERLINK(""x"");2018;2019;On the line;\r\n'.replace('\'=HYPERLINK(""x"")', '"\'=HYPERLINK(""x"")"') + 'Event;Pandemie;2020-03-11;;Card;\r\n')
		assert.equal(chronoCsv(m, 'e1'), null)
	})

	test('layout: dates stay, x follows; an event past the right end grows the line to whole units (job 547: its card too)', () => {
		const m = modelOf([frame, ev('e1', '2020', 'above', ''), ev('e2', '2040', 'below', '')])
		const r = layoutOps(m, 'f', { today: '2026-11-23' })
		const byId = new Map(r.ops.map((o) => [o.id, o.p]))
		// job 528: cards of CARD_W; (job 545) the card below at 60 fits the 360 of the frame, it does not grow
		assert.equal(byId.get('e1').x, 320 - CARD_W / 2)
		assert.ok(2 * (EV_BELOW + CARD_H + BOTTOM_PAD) <= 360)
		assert.equal(byId.get('f').h, undefined)
		assert.equal(byId.get('e1').y, 180 - EV_ABOVE - CARD_H)
		assert.equal(byId.get('e2').y, 180)
		// (job 547) the line reaches 2040 (2000), and the card centred on its point needs one unit more
		assert.equal(byId.get('f').w, Math.ceil((24 * 80 + CARD_W / 2 + 12) / 80) * 80)
		assert.equal(r.w, 2080)
		for (const o of r.ops) assert.ok(!('data.at' in o.p))
	})

	test('layout: logarithmic grows to the left, the right edge stays, other children keep their world place', () => {
		const note = { id: 'n', t: 'sticky', x: 100, y: 10, w: 100, h: 100, parent: 'f', data: {} }
		const m = modelOf([frame, ev('e1', '-65000000', 'above', ''), note])
		const r = layoutOps(m, 'f', { ch: { start: '2016', unit: 'year', scale: 'log' }, today: '2026-11-23' })
		const fp = r.ops.find((o) => o.id === 'f').p
		assert.equal(fp.x + fp.w, 960)
		const shift = fp.w - 960
		assert.ok(shift > 0)
		assert.equal(r.ops.find((o) => o.id === 'n').p.x, 100 + shift)
		assert.deepEqual(fp['data.ch'], { start: '2016', unit: 'year', scale: 'log' })
		assert.deepEqual(r.inverse.find((o) => o.id === 'f').p['data.ch'], frame.data.ch)
	})

	test('layout: never wider than 100000; a locked child in the way refuses', () => {
		const m = modelOf([frame, ev('e1', '9999', 'above', '')])
		const r = layoutOps(m, 'f', { today: '2026-11-23' })
		assert.equal(r.w, 100000)
		// job 528: the card stays inside the frame
		assert.equal(r.ops.find((o) => o.id === 'e1').p.x, 100000 - EDGE - CARD_W)
		const locked = modelOf([frame, { ...ev('e1', '2020', 'above', ''), lock: { pid: 'x' } }])
		assert.deepEqual(layoutOps(locked, 'f', { today: '2026-11-23' }), { error: 'locked' })
	})
})

describe('job 513: the future side of a logarithmic line', () => {
	const T = '2026-11-23'
	const ch = { start: '2016', unit: 'year', scale: 'log', fw: 300 }

	test('AK1: x after the reference mirrors x before it; dateAt gives the dates back; never after 9999', () => {
		assert.equal(xOf(ch, T, 1600, T), 1300)
		assert.ok(Math.abs(xOf(ch, '2027-11-23', 1600, T) - (1300 + 160 * Math.log10(2))) < 1e-9)
		assert.ok(Math.abs(xOf(ch, '2126-11-23', 1600, T) - (1300 + 160 * Math.log10(101))) < 0.01)
		assert.equal(xOf(ch, '1989-11-09', 1600, T), xOf({ ...ch, fw: undefined }, '1989-11-09', 1600, T) - 300, 'the past moves with the reference')
		assert.equal(dateAt(ch, 1300, 1600, T), T)
		assert.equal(dateAt(ch, 1300 + 160 * Math.log10(2), 1600, T), '2027-11-23')
		assert.match(dateAt({ ...ch, fw: 500 }, 1300 + 160 * Math.log10(101), 1800, T), /^2126-11-2[23]$/)
		assert.equal(dateAt(ch, 1600, 1600, T), dateAt(ch, 1e9, 1600, T), 'right of the end: its end')
		assert.equal(dateAt({ ...ch, fw: 100000 }, 1e9, 100000, T), '9999')
		assert.equal(dateAt({ ...ch, fw: undefined }, 1700, 1600, T), T, 'no area: at most the reference')
	})

	test('AK6: ticks of the years ahead only with an area, up to W', () => {
		const ahead = ticks(ch, 1600, T).filter((k) => k.future)
		assert.deepEqual(ahead.map((k) => k.k), [0, 1])
		assert.ok(ahead.every((k) => k.x > 1300 && k.x <= 1600))
		assert.equal(ticks({ ...ch, fw: undefined }, 1600, T).filter((k) => k.future).length, 0)
		assert.equal(ticks({ ...ch, scale: 'even' }, 1600, T).filter((k) => k.future).length, 0)
		assert.equal(refX(ch, 1600), 1300)
		assert.equal(refX({ ...ch, scale: 'even' }, 1600), 1600)
	})

	test('AK5: a live drag in the area snaps to a future date (snapDrag)', () => {
		const frame = { id: 'f', t: 'frame', x: 0, y: 0, w: 1600, h: 360, parent: null, data: { ch } }
		const ev = { id: 'e', t: 'shape', x: 0, y: 60, w: 160, h: 120, parent: 'f', data: { kind: 'chEvent', at: '2000', side: 'above' } }
		const items = new Map([['f', frame], ['e', ev]])
		const model = { get: (id) => items.get(id), has: (id) => items.has(id), abs: (id) => items.get(id) }
		const s = snapDrag(model, ev, { x: 1300 + 160 * Math.log10(2) - 80, y: 60, w: 160, h: 120 }, T)
		assert.equal(s.at, '2027-11-23')
		assert.ok(Math.abs(s.x - (1300 + 160 * Math.log10(2) - 80)) < 1e-6)
	})
})

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 587 (the list and vertical views of a chronology stay fast): chronoRead prepares the magnifiers of a
 * line once and each event finds its magnifier by a binary search; the month formats are made once per language.
 * - AK1 chronoRead of 5000 events in 1250 dense spots takes less time than the search one by one alone took
 * - AK2 lensFinder over 20 000 magnifiers answers 200 000 dates in at most five times the time it takes over 20
 * - AK3 every event gets the magnifier the search one by one finds (year line, month line, the edges, before Christ)
 * - AK4 overlapping or unsorted ranges, a range without a date, no range: as the search one by one
 * - AK5 monthLabel as before, in "de", "en" and a language Intl does not take
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { checkDate, yearValue } from '../../../src/model/chrono.js'
import { chronoLine } from '../../../src/model/chronoFrame.js'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { chronoRead, lensFinder, monthLabel } from '../../../src/model/timeViews.js'

const TODAY = '2026-12-09'
const wire = (it, i) => ({ r: 0, z: 'i' + String(i).padStart(6, '0'), group: null, lock: null, style: {}, ...it })
const chrono = (start, unit, w) => ({ id: 'f', t: 'frame', x: 0, y: 0, w, h: 600, parent: null, data: { title: 'C', ch: { start, unit, scale: 'lens', v: 2 } } })
const ev = (id, at) => ({ id, t: 'shape', x: 300, y: 100, w: 184, h: 200, parent: 'f', data: { kind: 'chEvent', at, side: 'above', text: id } })
const pad = (n, w = 4) => String(n).padStart(w, '0')

function load(items) {
	const m = new SceneModel()
	m.load(items.map(wire))
	return m
}

/** The search as it was before job 587: one by one, the first range [a, b) that holds the date. */
function oneByOne(lenses, at) {
	if (!checkDate(at)) return null
	const y = yearValue(at)
	const i = lenses.findIndex((l) => checkDate(l?.a) && checkDate(l?.b) && y >= yearValue(l.a) && y < yearValue(l.b))
	return i < 0 ? null : i
}

/** @param {function(): void} fn @return {number} the ms of the fastest of three runs */
function best(fn) {
	let ms = Infinity
	for (let i = 0; i < 3; i++) {
		const t0 = performance.now()
		fn()
		ms = Math.min(ms, performance.now() - t0)
	}
	return ms
}

/** n events in `spots` dense spots of a year line, four years apart. */
function manySpots(n, spots) {
	const items = [chrono('0001', 'year', 200000)]
	for (let i = 0; i < n; i++) items.push(ev('e' + i, `${pad(1 + (i % spots) * 4)}-0${1 + Math.floor(i / spots) % 9}-11`))
	return load(items)
}

describe('AK1/AK3: 5000 events in 1250 dense spots', () => {
	const m = manySpots(5000, 1250)

	test('chronoRead takes less time than the search one by one alone took', () => {
		const r = chronoRead(m, 'f', { today: TODAY, lang: 'en' })
		assert.equal(r.events.length, 5000)
		const lenses = chronoLine(m, 'f').lens
		// both measured here, so a busy machine slows both: before job 587 the search one by one was a part of chronoRead
		const read = best(() => chronoRead(m, 'f', { today: TODAY, lang: 'en' }))
		const scan = best(() => {
			// as lensIndex was before job 587
			for (const e of r.events) {
				const y = yearValue(e.at)
				lenses.findIndex((l) => y >= yearValue(l.a) && y < yearValue(l.b))
			}
		})
		assert.ok(read < scan, `chronoRead ${Math.round(read)} ms, the search one by one ${Math.round(scan)} ms`)
	})

	test('every event lies in the magnifier the search one by one finds', () => {
		const r = chronoRead(m, 'f', { today: TODAY, lang: 'en' })
		const lenses = chronoLine(m, 'f').lens
		assert.equal(lenses.length, 1250)
		assert.equal(new Set(r.events.map((e) => e.lens)).size, 1250)
		for (const e of r.events) assert.equal(e.lens, oneByOne(lenses, e.at), e.at)
	})
})

describe('AK2: the search does not grow with events × magnifiers', () => {
	test('200 000 dates over 20 000 magnifiers take at most five times as long as over 20', () => {
		// one month in every second month, over 3334 years
		const month = (n) => pad(1 + Math.floor(n / 12)) + '-' + pad(1 + n % 12, 2)
		const lenses = []
		for (let i = 0; i < 20000; i++) lenses.push({ a: month(2 * i) + '-01', b: month(2 * i + 1) + '-01', k: 2 })
		assert.ok(lenses.every((l) => checkDate(l.a) && checkDate(l.b)))
		const dates = []
		for (let i = 0; i < 200000; i++) dates.push(month((i * 7) % 40000) + '-15')
		const run = (L) => {
			const find = lensFinder(L)
			let hits = 0
			for (const at of dates) if (find(at) !== null) hits++
			return hits
		}
		assert.equal(run(lenses), 100000)
		assert.equal(run(lenses.slice(0, 20)), 100)
		// a search one by one would take a thousand times as long; both measured here, so a busy machine slows both
		const many = best(() => run(lenses))
		const few = best(() => run(lenses.slice(0, 20)))
		assert.ok(many < 5 * few, `20 000 magnifiers ${Math.round(many)} ms, 20 magnifiers ${Math.round(few)} ms`)
	})
})

describe('AK3: a month line, magnifiers from Monday to Monday, one over the new year', () => {
	const items = [chrono('1989-01-01', 'month', 6000)]
	const days = ['1989-11-07', '1989-11-08', '1989-11-09', '1989-11-10', '1989-12-29', '1989-12-30', '1989-12-31', '1990-01-01', '1990-01-02',
		'1989-03-01', '1990-10-03', '1989', '1991']
	days.forEach((at, i) => items.push(ev('e' + i, at)))
	const m = load(items)
	const lenses = chronoLine(m, 'f').lens
	const r = chronoRead(m, 'f', { today: TODAY, lang: 'en' })

	test('two magnifiers, the second over the new year; each event as the search one by one', () => {
		assert.equal(lenses.length, 2)
		assert.ok(lenses[1].a < '1990' && lenses[1].b > '1990', JSON.stringify(lenses[1]))
		assert.equal(r.events.length, days.length)
		for (const e of r.events) assert.equal(e.lens, oneByOne(lenses, e.at), e.at)
		assert.deepEqual(new Set(r.events.map((e) => e.lens)), new Set([0, 1, null]))
	})

	test('the edges: on a it is inside, on b outside, before the first and after the last none', () => {
		const find = lensFinder(lenses)
		assert.equal(find(lenses[0].a), 0)
		assert.equal(find(lenses[0].b), null)
		assert.equal(find(lenses[1].a), 1)
		assert.equal(find(lenses[1].b), null)
		assert.equal(find('1989-01-01'), null)
		assert.equal(find('2000'), null)
		assert.equal(find('-44'), null)
		assert.equal(find('no date'), null)
	})

	test('before Christ: a magnifier over years before Christ holds its dates', () => {
		const bc = [{ a: '-50', b: '-40', k: 2 }, { a: '-10', b: '0005', k: 2 }]
		const find = lensFinder(bc)
		for (const at of ['-51', '-50', '-44', '-41', '-40', '-10', '-1', '0001', '0004-12-31', '0005', '1990']) {
			assert.equal(find(at), oneByOne(bc, at), at)
		}
		assert.equal(find('-44'), 0)
		assert.equal(find('-40'), null)
		assert.equal(find('-1'), 1)
		assert.equal(find('0001'), 1)
	})
})

describe('AK4: ranges lensOf never makes', () => {
	const dates = ['1899', '1900', '1904-06-01', '1905', '1907', '1909-12-31', '1910', '1915', '1920', '1925-03-03', '1930', '2000']
	const same = (lenses) => {
		const find = lensFinder(lenses)
		for (const at of dates) assert.equal(find(at), oneByOne(lenses, at), at)
	}

	test('two ranges that touch: the date on the border lies in the second', () => {
		const L = [{ a: '1900', b: '1910' }, { a: '1910', b: '1920' }]
		same(L)
		assert.equal(lensFinder(L)('1910'), 1)
	})

	test('overlapping ranges: the first of the list wins', () => {
		const L = [{ a: '1905', b: '1920' }, { a: '1900', b: '1910' }, { a: '1915', b: '1930' }]
		same(L)
		assert.equal(lensFinder(L)('1907'), 0)
		assert.equal(lensFinder(L)('1904-06-01'), 1)
	})

	test('unsorted ranges keep their index of the list', () => {
		const L = [{ a: '1920', b: '1930' }, { a: '1900', b: '1905' }, { a: '1910', b: '1915' }]
		same(L)
		assert.equal(lensFinder(L)('1925-03-03'), 0)
		assert.equal(lensFinder(L)('1904-06-01'), 1)
	})

	test('a range without a date, an empty range and a turned one are skipped, their index still counts', () => {
		const L = [{ a: 'x', b: '1910' }, null, { a: '1905', b: '1905' }, { a: '1920', b: '1910' }, { a: '1900', b: '1910' }]
		same(L)
		assert.equal(lensFinder(L)('1907'), 4)
	})

	test('no range: none', () => {
		assert.equal(lensFinder([])('1990'), null)
		assert.equal(lensFinder(undefined)('1990'), null)
	})
})

describe('AK5: monthLabel as before', () => {
	test('"en" and "de", again and in turn', () => {
		for (let i = 0; i < 2; i++) {
			assert.deepEqual(monthLabel('1990-11-09', 'en'), { key: 1990 * 12 + 10, year: 1990, short: 'Nov', long: 'Nov 1990' })
			assert.deepEqual(monthLabel('2026-01-05', 'en'), { key: 2026 * 12, year: 2026, short: 'Jan', long: 'Jan 2026' })
			const de = monthLabel('2026-03-05', 'de')
			assert.equal(de.short, new Intl.DateTimeFormat('de', { month: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 2, 5))))
			assert.equal(de.long, new Intl.DateTimeFormat('de', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 2, 5))))
			assert.notEqual(de.short, monthLabel('2026-03-05', 'en').short)
		}
	})

	test('a language Intl does not take: English', () => {
		assert.deepEqual(monthLabel('1990-11-09', 'x-'), monthLabel('1990-11-09', 'en'))
		assert.deepEqual(monthLabel('1990-11-09', 'x-'), monthLabel('1990-11-09', 'en'))
	})

	test('no month for a year alone', () => {
		assert.equal(monthLabel('1990', 'en'), null)
	})
})

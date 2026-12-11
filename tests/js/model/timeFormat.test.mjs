/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 523 (project plan and chronology, step 0: building blocks), the pure parts:
 * - AK1 only palette tones (plus the canvas text tones and the ink of lines) in the code of
 *   timelines and chronologies, their tokens and the styles new bars, milestones, events and
 *   periods are made with
 * - AK2 the special colours of before are drawn as palette tones (shownColor)
 * - AK3 one date format per language: a day, a range
 * - AK4 typed dates with month names (German and English) read back; round trip
 * - AK5 the start field of a timeline: what it shows, what it reads (parseTlStart)
 * - AK8 the zoom rule: readable, shownAt, zoomLevel
 */
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as tokens from '../../../src/model/tokens.js'
import { SHAPES } from '../../../src/model/shapes.js'
import { chInput, chLabel, chRange, parseChDate } from '../../../src/model/chrono.js'
import { parseTlStart } from '../../../src/model/timeline.js'
import {
	TEXT_MIN_SCREEN_PX, TITLE_MIN_SCREEN_PX, dateLanguage, formatDay, formatRange, inputDay, parseNamedDay, readable, setDateLanguage,
	shownAt, zoomLevel,
} from '../../../src/model/timeFormat.js'

const HEX = /#[0-9a-fA-F]{6}\b/g
const ALLOWED = new Set([...tokens.LIGHT, ...tokens.STRONG, '#191b1d', '#5c5f63', '#3d4044'])

describe('job 523 AK1, AK2: palette tones only', () => {
	test('no other #rrggbb in the code of timelines and chronologies, their tokens and the new items\' styles', () => {
		const found = []
		for (const f of ['timeline.js', 'timelineFrame.js', 'chrono.js', 'chronoFrame.js', 'timeBadge.js', 'timeFormat.js']) {
			const src = readFileSync(new URL('../../../src/model/' + f, import.meta.url), 'utf8')
			for (const m of src.match(HEX) ?? []) found.push([f, m.toLowerCase()])
		}
		for (const [k, v] of Object.entries(tokens)) {
			if (/^(TL|CH)_/.test(k) && typeof v === 'string' && /^#/.test(v)) found.push([k, v.toLowerCase()])
		}
		for (const kind of ['tlBar', 'tlMilestone', 'chEvent', 'chPeriod']) {
			for (const k of ['fill', 'stroke', 'textColor']) {
				const v = SHAPES[kind].create.style[k]
				if (typeof v === 'string') found.push([kind + '.' + k, v.toLowerCase()])
			}
		}
		assert.ok(found.length >= 10, 'the tokens and styles were read')
		assert.deepEqual(found.filter(([, v]) => !ALLOWED.has(v)), [])
	})

	test('the new looks: milestone black with a white edge of 2, event white with gray, period sage, today coral', () => {
		assert.deepEqual(SHAPES.tlMilestone.create.style, { fill: '#191b1d', stroke: '#ffffff', strokeWidth: 2 })
		assert.deepEqual([SHAPES.chEvent.create.style.fill, SHAPES.chEvent.create.style.stroke], ['#ffffff', '#6f6f6d'])
		assert.deepEqual([SHAPES.chPeriod.create.style.fill, SHAPES.chPeriod.create.style.stroke], ['#b3e8b3', '#307d37'])
		assert.equal(tokens.CH_TODAY, '#c43e45')
		assert.equal(tokens.TL_TODAY, '#c43e45')
	})

	test('the special colours of before are drawn as palette tones; others stay', () => {
		assert.deepEqual(['#fff3bf', '#B35C00', '#b2f2bb', '#2b8a3e'].map(tokens.shownColor), ['#ffffff', '#6f6f6d', '#b3e8b3', '#307d37'])
		assert.equal(tokens.shownColor('#5165d3'), '#5165d3', 'indigo (a stored milestone) is a palette tone')
		assert.equal(tokens.shownColor('#123456'), '#123456', 'a custom colour unchanged')
	})
})

describe('job 523 AK3: one date format per language', () => {
	test('a day: "9. Nov. 1989" / "Nov 9, 1989"; without a year on request; none for no date', () => {
		assert.equal(formatDay('1989-11-09', 'de'), '9. Nov. 1989')
		assert.equal(formatDay('1989-11-09', 'en'), 'Nov 9, 1989')
		assert.equal(formatDay('2027-05-03', 'de', false), '3. Mai')
		assert.equal(formatDay('2027-02-30', 'de'), '')
		assert.equal(formatDay('1989', 'de'), '')
		assert.equal(formatDay('1989-11-09', 'de_DE'.replace('_', '-')), '9. Nov. 1989')
		assert.equal(formatDay('1989-11-09', 'xx-invalid-!!'), 'Nov 9, 1989', 'an unknown language: English')
	})

	test('a range: within a month, across months, across years, this year without the year, backwards swapped', () => {
		const cases = [
			['2027-02-08', '2027-02-26', 2027, '8.–26. Feb.', 'Feb 8–26'],
			['2027-02-08', '2027-02-26', 2026, '8.–26. Feb. 2027', 'Feb 8–26, 2027'],
			['2027-01-18', '2027-02-05', 2027, '18. Jan. – 5. Feb.', 'Jan 18 – Feb 5'],
			['2027-01-18', '2027-02-05', 2026, '18. Jan. – 5. Feb. 2027', 'Jan 18 – Feb 5, 2027'],
			['2026-12-28', '2027-01-05', 2027, '28. Dez. 2026 – 5. Jan. 2027', 'Dec 28, 2026 – Jan 5, 2027'],
			['2027-02-26', '2027-02-08', 2027, '8.–26. Feb.', 'Feb 8–26'],
			['2027-02-08', '2027-02-08', 2027, '8. Feb.', 'Feb 8'],
		]
		for (const [a, b, y, de, en] of cases) {
			assert.equal(formatRange(a, b, 'de', y), de, `${a} ${b} de`)
			assert.equal(formatRange(a, b, 'en', y), en, `${a} ${b} en`)
		}
		assert.equal(formatRange('2027-02-08', 'x', 'de'), '')
	})

	test('the chronology: chLabel a day in that format, a year as its number; chRange of a period', () => {
		assert.equal(chLabel('1989-11-09', 'de'), '9. Nov. 1989')
		assert.equal(chLabel('1492', 'de'), '1492')
		assert.equal(chRange('1989-11-09', '1990-10-03', 'de', 2026), '9. Nov. 1989 – 3. Okt. 1990')
		assert.equal(chRange('1945', '1949', 'en'), '1945 – 1949')
		assert.equal(chRange('1945', '1945', 'en'), '1945')
	})

	test('setDateLanguage: the UI language for every default (Nextcloud "de_DE" too)', () => {
		const before = dateLanguage()
		try {
			setDateLanguage('de_DE')
			assert.equal(dateLanguage(), 'de-DE')
			assert.equal(formatDay('1989-11-09'), '9. Nov. 1989')
			assert.equal(chLabel('1989-11-09'), '9. Nov. 1989')
			assert.equal(inputDay('2026-11-30'), '30. Nov. 2026')
			setDateLanguage('en')
			assert.equal(formatRange('2027-02-08', '2027-02-26', undefined, 2027), 'Feb 8–26')
		} finally {
			setDateLanguage(before)
		}
	})
})

describe('job 523 AK4: typed dates with month names', () => {
	test('German and English forms, any case, the spaces Intl writes', () => {
		for (const t of ['9. Nov. 1989', '9. November 1989', '9 Nov 1989', 'Nov 9, 1989', 'November 9 1989', 'nov 9, 1989', '9. NOV. 1989', 'Nov 9, 1989', '1989-11-09', '9.11.1989']) {
			assert.equal(parseChDate(t), '1989-11-09', t)
		}
		for (const [t, d] of [['3. Mai 2027', '2027-05-03'], ['3. März 2027', '2027-03-03'], ['3. Maerz 2027', '2027-03-03'], ['Sept. 3, 2027', '2027-09-03'], ['3. Okt. 1990', '1990-10-03'], ['Dec 24, 800', '0800-12-24']]) {
			assert.equal(parseChDate(t), d, t)
		}
		for (const t of ['31.2.2027', '31. Feb. 2027', 'Foo 3, 2020', '3 Foo 2020', 'Nov 2020', '44 v. Chr.']) {
			assert.equal(parseNamedDay(t), null, t)
		}
		assert.equal(parseChDate('31. Feb. 2027'), null)
		assert.equal(parseChDate('44 v. Chr.'), '-44', 'what it read before still reads')
		assert.equal(parseChDate('65 Mio. v. Chr.'), '-65000000')
	})

	test('round trip: what a field shows reads back, every month, German and English', () => {
		for (let m = 1; m <= 12; m++) {
			const d = '2027-' + String(m).padStart(2, '0') + '-15'
			for (const l of ['de', 'en']) {
				assert.equal(parseChDate(formatDay(d, l)), d, d + ' ' + l)
				assert.equal(parseChDate(chInput(d, l)), d, 'chInput ' + d + ' ' + l)
			}
		}
	})
})

describe('job 523 AK5: the start field of a timeline', () => {
	test('it shows the day in the language\'s format (ISO elsewhere) and reads full dates of 1900–2199', () => {
		assert.equal(inputDay('2026-11-30', 'de'), '30. Nov. 2026')
		assert.equal(inputDay('2026-11-30', 'en'), 'Nov 30, 2026')
		assert.equal(inputDay('2026-11-30', 'fr'), '2026-11-30')
		assert.equal(inputDay('2026-11-30', 'de_DE'), '30. Nov. 2026', 'Nextcloud\'s "de_DE"')
		assert.equal(inputDay('2026-11-30', 'en_GB'), '30 Nov 2026')
		assert.equal(inputDay('', 'de'), '')
		for (const t of ['30. Nov. 2026', 'Nov 30, 2026', '30.11.2026', '2026-11-30']) assert.equal(parseTlStart(t), '2026-11-30', t)
		for (const t of ['1899-12-31', '1. Jan. 2200', '2026', '44 v. Chr.', '31.2.2026', '', 'morgen', null]) assert.equal(parseTlStart(t), null, String(t))
		assert.equal(parseTlStart('1. Jan. 1900'), '1900-01-01')
		assert.equal(parseTlStart('Dec 31, 2199'), '2199-12-31')
	})
})

describe('job 523 AK8: the zoom rule', () => {
	test('readable: text from 7 screen px, a title from 5', () => {
		assert.equal(TEXT_MIN_SCREEN_PX, 7)
		assert.equal(TITLE_MIN_SCREEN_PX, 5)
		assert.equal(readable(13, 0.53), false)
		assert.equal(readable(13, 0.54), true)
		assert.equal(readable(22, 0.23, TITLE_MIN_SCREEN_PX), true)
		assert.equal(readable(22, 0.22, TITLE_MIN_SCREEN_PX), false)
		assert.equal(readable(7, 1), true)
	})

	test('zoomLevel and shownAt: 0 shows everything, 1 (LOD 1) nothing, a zoom level by size', () => {
		assert.equal(shownAt(0, 1), true)
		assert.equal(shownAt(1, 100), false)
		const l = zoomLevel(0.54)
		assert.ok(l >= 1000)
		assert.equal(shownAt(l, 13), true)
		assert.equal(shownAt(l, 12), false)
		assert.equal(shownAt(zoomLevel(0.25), 22, TITLE_MIN_SCREEN_PX), true)
	})
})

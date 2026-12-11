/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 583 (arrow keys in a chronology), the model: the date one key
 * later or earlier (keyStep), the dates of an event or period (keyDates).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { keyDates, keyStep, logStep, stepDate, yearValue } from '../../../src/model/chrono.js'

const LOG = { start: '2016', unit: 'year', scale: 'log', ref: '2026-06-01' }
const T = '2030-01-01'
const step = (s, dir) => keyStep(LOG, s, dir, T)

test('AK1: a logarithmic line steps by the power of ten of the years from its reference; a year stays a year, a day keeps its day', () => {
	assert.deepEqual([step('2019', 1), step('2019', -1)], ['2020', '2018'])
	assert.deepEqual([step('2016', -1), step('2016', 1)], ['2006', '2017'], '10 years back: 10 away, 1 towards')
	assert.deepEqual([step('1926', -1), step('1926', 1)], ['1826', '1936'])
	assert.equal(step('-3000', -1), '-4000')
	assert.equal(step('2019-05-03', 1), '2020-05-03')
	assert.equal(step('2020-02-29', 1), '2021-02-28')
	assert.equal(step('2030', 1), '2031', 'ahead of the reference')
	assert.deepEqual([step('2026', 1), step('2026', -1)], ['2027', '2025'], 'the year of the reference goes both ways')
	assert.equal(step('9999', 1), null)
	assert.equal(step('0005-03-01', -1), '-996', 'a full date before the year 1 becomes a year')
	assert.equal(step('nope', 1), null)
})

test('AK1: an even or "lens" line steps as stepDate', () => {
	for (const ch of [{ start: '2016', unit: 'year', scale: 'even' }, { start: '2024-01-01', unit: 'month', scale: 'even' }, { start: '2024-01-01', unit: 'week', scale: 'lens' }, { start: '2024-01-01', unit: 'day', scale: 'even' }]) {
		for (const s of ['2024-01-31', '2019']) for (const dir of [1, -1]) assert.equal(keyStep(ch, s, dir, T), stepDate(ch, s, dir))
	}
})

test('risk: a step back undoes a step forth from every distance; no step jumps over the reference', () => {
	for (let y = 2026; y > -30000; y -= y > 1000 ? 1 : 37) {
		const s = y >= 1 ? String(y).padStart(4, '0') : '-' + (1 - y)
		const away = step(s, -1)
		assert.equal(step(away, 1), s, 'back from ' + away)
		const to = step(s, 1)
		if (y < 2026) assert.ok(yearValue(to) <= 2026 && yearValue(to) > yearValue(s), s + ' → ' + to)
	}
	assert.equal(logStep(LOG, '1876', 1, T), 10, '150 back: 10 towards (140), not 100')
})

test('keyDates: an event; a period both ends by the smaller step, with endOnly its end, never before its start', () => {
	assert.deepEqual(keyDates(LOG, { kind: 'chEvent', at: '2019' }, 1, false, T), { at: '2020' })
	const p = { kind: 'chPeriod', from: '1900', to: '2020' }
	const back = keyDates(LOG, p, -1, false, T)
	assert.deepEqual(back, { from: '1899', to: '2019' })
	assert.deepEqual(keyDates(LOG, { kind: 'chPeriod', ...back }, 1, false, T), { from: '1900', to: '2020' }, 'and back')
	assert.deepEqual(keyDates(LOG, p, 1, true, T), { to: '2021' })
	assert.equal(keyDates(LOG, { kind: 'chPeriod', from: '2020', to: '2020' }, -1, true, T), null)
	assert.deepEqual(keyDates({ start: '2024-01-01', unit: 'month', scale: 'even' }, { kind: 'chPeriod', from: '2024-01-15', to: '2024-03-15' }, 1, false, T), { from: '2024-02-15', to: '2024-04-15' })
	assert.equal(keyDates(LOG, { kind: 'chEvent', at: '9999' }, 1, false, T), null)
	assert.equal(keyDates(LOG, { kind: 'chEvent', at: '2019' }, 0, false, T), null)
	assert.equal(keyDates(LOG, { kind: 'chPeriod', from: '9990', to: '9999' }, 1, false, T), null)
})

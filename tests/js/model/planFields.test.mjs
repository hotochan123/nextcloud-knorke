/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/**
 * Factory job 602 (one check for typed plan fields, model/planFields.js):
 * - AK2: checkPlanField per field, the names, the plural of the unit, the notices
 * - AK3: the session (setPlanField) refuses what the check refuses, without an op
 * - AK4: the context bar, the table view and the session hold no check and no
 *   text of their own any more
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { planFieldLabel, planFieldNotice, planUnitPlural } from '../../../src/components/labels.js'
import { checkPlanField, isPlanDateField } from '../../../src/model/planFields.js'

const TYPED = Object.freeze(['0', '1', '10000', '', '101', '30.11.2026', '2026-13-01'])
const read = (p) => readFileSync(new URL('../../../' + p, import.meta.url), 'utf8')

test('job 602 AK2: checkPlanField, a date field takes a full date and gives its day', () => {
	for (const f of ['start', 'end', 'date']) {
		assert.equal(isPlanDateField(f), true)
		for (const text of TYPED) {
			const r = checkPlanField(f, text)
			if (text === '30.11.2026') assert.deepEqual(r, { ok: true, value: text, iso: '2026-11-30' }, f)
			else assert.deepEqual(r, { ok: false, value: text }, f + ' ' + text)
		}
		assert.deepEqual(checkPlanField(f, '  2026-11-30 '), { ok: true, value: '2026-11-30', iso: '2026-11-30' })
		assert.equal(checkPlanField(f, '1899-12-31').ok, false, 'before 1900')
		assert.equal(checkPlanField(f, '2200-01-01').ok, false, 'after 2199')
		assert.equal(checkPlanField(f, '2026-02-30').ok, false)
	}
})

test('job 602 AK2: checkPlanField, the duration is a whole number from 1 with at most four digits', () => {
	assert.equal(isPlanDateField('duration'), false)
	const taken = { 1: 1, 101: 101 }
	for (const text of TYPED) {
		const r = checkPlanField('duration', text)
		if (text in taken) assert.deepEqual(r, { ok: true, value: text, number: taken[text] })
		else assert.deepEqual(r, { ok: false, value: text }, text)
	}
	assert.deepEqual(checkPlanField('duration', ' 5 '), { ok: true, value: '5', number: 5 })
	assert.deepEqual(checkPlanField('duration', '9999'), { ok: true, value: '9999', number: 9999 })
	assert.deepEqual(checkPlanField('duration', '05'), { ok: true, value: '05', number: 5 })
	for (const text of ['1e2', '١٢', '-1', '1.5', '1,5', '+1', '0x10', '1 0']) assert.equal(checkPlanField('duration', text).ok, false, text)
})

test('job 602 AK2: checkPlanField, the progress is 0 to 100 or nothing', () => {
	const taken = { 0: 0, 1: 1, '': null }
	for (const text of TYPED) {
		const r = checkPlanField('progress', text)
		if (text in taken) assert.deepEqual(r, { ok: true, value: text, number: taken[text] })
		else assert.deepEqual(r, { ok: false, value: text }, text)
	}
	assert.deepEqual(checkPlanField('progress', '100'), { ok: true, value: '100', number: 100 })
	assert.deepEqual(checkPlanField('progress', '   '), { ok: true, value: '', number: null })
	for (const text of ['1e2', '١٢', '-1', '99.5', '1000']) assert.equal(checkPlanField('progress', text).ok, false, text)
})

test('job 602 AK2: checkPlanField, an unknown field or no string is never valid', () => {
	for (const f of ['name', '', 'unit', undefined, null]) assert.deepEqual(checkPlanField(f, '1'), { ok: false, value: '1' }, String(f))
	for (const text of [undefined, null, 5, {}, ['1']]) {
		for (const f of ['start', 'duration', 'progress']) assert.deepEqual(checkPlanField(f, text), { ok: false, value: '' }, f)
	}
})

test('job 602 AK2: the names, the plural of the unit and the notices (components/labels.js)', () => {
	assert.deepEqual(['start', 'end', 'duration', 'progress', 'date'].map(planFieldLabel), ['Start date', 'End date', 'Duration', 'Progress', 'Date'])
	assert.deepEqual(['day', 'week', 'month', 'quarter', undefined].map(planUnitPlural), ['days', 'weeks', 'months', 'quarters', 'weeks'])
	for (const f of ['start', 'end', 'date']) assert.equal(planFieldNotice(f), 'Not a date. Type e.g. Nov 30, 2026, 30.11.2026.')
	assert.equal(planFieldNotice('duration'), 'Type a whole number from 1.')
	assert.equal(planFieldNotice('progress'), 'Type a whole number from 0 to 100.')
	const de = JSON.parse(read('l10n/de.json')).translations
	for (const text of ['Start date', 'End date', 'Duration', 'Progress', 'Date', 'days', 'weeks', 'months', 'quarters', 'Not a date. Type e.g. {example}.',
		'Type a whole number from 1.', 'Type a whole number from 0 to 100.']) assert.equal(typeof de[text], 'string', text)
})

test('job 602 AK4: one place, the context bar, the table view and the session use model/planFields.js and keep no check or text of their own', () => {
	const files = ['src/components/ContextBar.vue', 'src/components/TimeView.vue', 'src/board/sessionPlan.js']
	for (const p of files) {
		const src = read(p)
		assert.match(src, /import \{ checkPlanField \} from '\.\.\/model\/planFields\.js'/, p)
		for (const gone of ['\\d{1,4}', '\\d{1,3}', 'Type a whole number from 1.', 'Type a whole number from 0 to 100.', '\'days\'', '\'quarters\'', 'Not a date. Type e.g. {example}.']) {
			assert.ok(!src.includes(gone), p + ': ' + gone)
		}
	}
	for (const p of files.slice(0, 2)) {
		const src = read(p)
		assert.match(src, /import \{[^}]*planFieldLabel, planFieldNotice, planUnitPlural[^}]*\} from '\.\/labels\.js'/, p)
		assert.match(src, /planFieldNotice\(f\)/, p)
		// the session keeps the heads of its CSV, which are no field of a form
		for (const gone of ['\'Start date\'', '\'End date\'', '\'Duration\'', '\'Progress\'']) assert.ok(!src.includes(gone), p + ': ' + gone)
	}
	const own = read('src/model/planFields.js')
	assert.deepEqual([...own.matchAll(/^import .* from '(.*)'$/gm)].map((m) => m[1]), ['./timeline.js'], 'pure: the day check of the timeline, no translation')
	assert.doesNotMatch(own, /(?<![\w$])t\(/)
})

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 636, read cut texts without editing (AK1): what the hint of
 * an item's whole text shows (model/wholeText.js), per kind of item.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { wholeText } from '../../../src/model/wholeText.js'

const LONG = 'Böhmisch-Pfälzischer Krieg mit sehr vielen Wörtern, die nicht auf die Karte passen'

test('AK1: a note and a shape show their stored text (Markdown as typed), no head', () => {
	assert.deepEqual(wholeText({ t: 'sticky', data: { text: '**Ziel:** ' + LONG } }), { head: '', text: '**Ziel:** ' + LONG })
	assert.deepEqual(wholeText({ t: 'shape', data: { kind: 'rect', text: '- eins\n- zwei' } }), { head: '', text: '- eins\n- zwei' })
})

test('AK1: a covered note (private writing) shows nothing', () => {
	assert.equal(wholeText({ t: 'sticky', data: { text: 'geheim', covered: true } }), null)
})

test('AK1: a pad and a frame show their titles', () => {
	assert.deepEqual(wholeText({ t: 'pad', data: { title: LONG } }), { head: '', text: LONG })
	assert.deepEqual(wholeText({ t: 'frame', data: { title: LONG } }), { head: '', text: LONG })
})

test('AK1: an event shows its date as head, its title and its second line after an empty line', () => {
	const item = { t: 'shape', data: { kind: 'chEvent' } }
	assert.deepEqual(wholeText(item, { kind: 'chEvent', date: '23. Mai 1618', title: 'Prager Fenstersturz', rest: LONG }),
		{ head: '23. Mai 1618', text: 'Prager Fenstersturz\n\n' + LONG })
	assert.deepEqual(wholeText(item, { kind: 'chEvent', date: '1618', title: LONG, rest: '' }), { head: '1618', text: LONG })
	for (const ek of ['point', 'card', 'image', 'big']) {
		assert.equal(wholeText(item, { kind: 'chEvent', ek, compact: true, date: '1620', title: 'Schlacht', rest: '' }).head, '1620', ek)
	}
})

test('AK1: a period shows "name · dates" as head, no text', () => {
	const item = { t: 'shape', data: { kind: 'chPeriod' } }
	assert.deepEqual(wholeText(item, { kind: 'chPeriod', name: 'Böhmisch-Pfälzischer Krieg', range: '1618–1623' }), { head: 'Böhmisch-Pfälzischer Krieg · 1618–1623', text: '' })
	assert.deepEqual(wholeText(item, { kind: 'chPeriod', name: '', range: '1618–1623' }), { head: '1618–1623', text: '' })
})

test('AK1: a bar shows its dates as head and its name, a milestone its date and its name', () => {
	const item = { t: 'shape', data: { kind: 'tlBar' } }
	assert.deepEqual(wholeText(item, { kind: 'tlBar', name: LONG, dates: '18. Jan. – 5. Feb. · 60 %' }), { head: '18. Jan. – 5. Feb. · 60 %', text: LONG })
	assert.deepEqual(wholeText({ t: 'shape', data: { kind: 'tlMilestone' } }, { kind: 'tlMilestone', name: 'Abnahme', date: '5. Feb.' }), { head: '5. Feb.', text: 'Abnahme' })
})

test('AK1: nothing to show gives null; other items give null', () => {
	assert.equal(wholeText({ t: 'sticky', data: { text: '  ' } }), null)
	assert.equal(wholeText({ t: 'text', data: { text: 'x' } }), null)
	assert.equal(wholeText(null), null)
})

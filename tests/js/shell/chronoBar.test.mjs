/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 509 (chronology), AK5 (shell):
 * - menuEntries of a chronology: ch-event, ch-period, ch-even, ch-log,
 *   ch-csv; locked only ch-csv; its event ch-flip
 * - the bar's section chrono only for one unlocked chronology, ch-dates for
 *   its one event (at) or period (from, to); no kind section for them
 * - ContextBar.vue: the text fields and unit buttons emit chrono and
 *   ch-date; the board view wires them
 * - the frame tool's option and its icon
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { barGroups, contextSections, kindChoices, menuEntries, menuLabel, menuShortcut } from '../../../src/components/contextbar.js'
import { frameKindLabel, tlUnitLabel } from '../../../src/components/labels.js'
import { OPTION_ICONS, icons } from '../../../src/components/icons.js'
import { toolIcon } from '../../../src/components/toolbar.js'

const fr = { ids: ['id0'], count: 1, types: new Set(['frame']), fields: ['data.title', 'style.fill'], mixed: [], canConnect: false, box: null, unlocked: 1 }
const sh = { ids: ['id1'], count: 1, types: new Set(['shape']), fields: ['data.text', 'style.fill'], mixed: [], canConnect: true, box: null, unlocked: 1, kind: 'chEvent' }
const point = (list) => list.filter((x) => x.startsWith('ch-'))

test('menuEntries of a chronology and its event; locked only the CSV', () => {
	assert.deepEqual(point(menuEntries(fr, 'id0', { chrono: { locked: false, scale: 'even' } })), ['ch-event', 'ch-period', 'ch-even', 'ch-log', 'ch-csv'])
	assert.deepEqual(point(menuEntries(fr, 'id0', { chrono: { locked: true, scale: 'even' } })), ['ch-csv'])
	assert.deepEqual(point(menuEntries(fr, 'id0', {})), [])
	assert.deepEqual(point(menuEntries(sh, 'id1', { chEvent: { locked: false } })), ['ch-flip'])
	assert.deepEqual(point(menuEntries(sh, 'id1', { chEvent: { locked: true } })), [])
	assert.deepEqual(['ch-event', 'ch-period', 'ch-even', 'ch-log', 'ch-csv', 'ch-flip'].map((x) => menuLabel(x)),
		['Add event', 'Add period', 'Even spacing', 'Logarithmic spacing', 'Export as CSV', 'Move card to other side'])
	for (const x of ['ch-event', 'ch-period', 'ch-even', 'ch-log', 'ch-csv', 'ch-flip']) assert.equal(menuShortcut(x, false), null, x)
	const de = JSON.parse(readFileSync(new URL('../../../l10n/de.json', import.meta.url), 'utf8')).translations
	assert.deepEqual([de.Chronology, de['Add event'], de['{n} BC'], de.Year], ['Zeitstrahl', 'Ereignis hinzufügen', '{n} v. Chr.', 'Jahr'])
})

test('the sections chrono and ch-dates; no kind section for an event or period', () => {
	const one = { ...fr, chrono: { id: 'id0', start: '2016', unit: 'year', scale: 'even', locked: false } }
	assert.deepEqual(contextSections(one).chrono, { units: ['day', 'week', 'month', 'year'] })
	assert.ok(barGroups(one).flat().includes('chrono'))
	assert.equal(contextSections({ ...one, chrono: { ...one.chrono, locked: true } }).chrono, null)
	assert.equal(contextSections(fr).chrono, null)
	const ev = { ...sh, chItem: { id: 'id1', kind: 'chEvent', at: '2018', from: null, to: null, locked: false } }
	assert.deepEqual(contextSections(ev).chDates, { fields: ['at'] })
	assert.ok(barGroups(ev).flat().includes('ch-dates'))
	assert.deepEqual(contextSections({ ...ev, chItem: { ...ev.chItem, kind: 'chPeriod' } }).chDates, { fields: ['from', 'to'] })
	assert.equal(contextSections({ ...ev, chItem: { ...ev.chItem, locked: true } }).chDates, null)
	assert.equal(kindChoices({ kind: 'chEvent' }), null)
	assert.equal(kindChoices({ kind: 'chPeriod' }), null)
	assert.equal(tlUnitLabel('year'), 'Year')
})

test('ContextBar.vue: text fields and unit buttons emit chrono and ch-date; the board view wires them', () => {
	const src = readFileSync(new URL('../../../src/components/ContextBar.vue', import.meta.url), 'utf8')
	assert.match(src, /data-knorke-ch-start[\s\S]*?@change="\(e\) => chEnter\('start', e\)">/)
	assert.match(src, /data-knorke-ch-ref[\s\S]*?@change="\(e\) => chEnter\('ref', e\)">/)
	assert.match(src, /data-knorke-action="ch-unit"[\s\S]*?@click="\(e\) => \$emit\('chrono', 'unit', u, e\)"/)
	assert.match(src, /'data-knorke-ch-' \+ f/)
	assert.match(src, /el\.setAttribute\('aria-invalid', ok \? 'false' : 'true'\)/)
	// round 1: an invalid date shows a red edge and the forms, the field keeps the focus; typing again clears it
	assert.match(src, /el\.setAttribute\('title', t\('knorke', 'Not a date\. Type e\.g\. 1989-11-09, 1492 or 44 BC\.'\)\)\n\t\tel\.focus\(\)/)
	assert.equal((src.match(/@input="chClear"/g) || []).length, 3)
	const css = readFileSync(new URL('../../../src/styles/knorke.css', import.meta.url), 'utf8')
	assert.match(css, /input\.knorke-contextbar__date\[aria-invalid='true'\] \{\n\tborder-color: var\(--knorke-error-text\) !important;/)
	const view = readFileSync(new URL('../../../src/views/BoardView.vue', import.meta.url), 'utf8')
	assert.match(view, /@chrono="\(f, v, e\) => f === 'unit' \? act\(e, \(s\) => s\.setChrono\(s\.selection\[0\], f, v\)\) : session\?\.setChrono\(session\.selection\[0\], f, v\)"/)
	assert.match(view, /@ch-date="\(f, v\) => session\?\.setChronoDate\(session\.selection\[0\], f, v\)"/)
	// round 2: the card flips from the context bar too (a finger reaches no item menu)
	assert.match(src, /v-if="selection\.chItem\?\.kind === 'chEvent'"[\s\S]*?data-knorke-action="ch-flip"[\s\S]*?@click="\(e\) => \$emit\('ch-flip', e\)"/)
	assert.match(view, /@ch-flip="\(e\) => act\(e, \(s\) => s\.chronoFlip\(s\.selection\[0\]\)\)"/)
})

test('the frame tool: the option chrono "Chronology" and its icon', () => {
	assert.equal(frameKindLabel('chrono'), 'Chronology')
	assert.equal(toolIcon('frame', { frame: { frameKind: 'chrono' } }), OPTION_ICONS.frameKind.chrono)
	assert.equal(OPTION_ICONS.frameKind.chrono, icons.chrono)
	assert.notEqual(icons.chrono, icons.timeline)
})

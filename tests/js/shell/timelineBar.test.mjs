/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 291 (timeline), AK5 (shell):
 * - menuEntries of a timeline: the row entries (lane-* with the texts of a
 *   row), no column or group entries, then tl-bar, tl-milestone, tl-csv;
 *   locked only tl-csv; a plain frame with lanes as before
 * - the bar's section timeline only for one unlocked timeline; no kind
 *   section for a bar or milestone
 * - ContextBar.vue: the date field and the unit buttons emit timeline;
 *   the board view wires @timeline
 * - the frame tool's option and its icon
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { barGroups, contextSections, kindChoices, menuEntries, menuLabel, menuShortcut } from '../../../src/components/contextbar.js'
import { tlUnitLabel } from '../../../src/components/labels.js'
import { OPTION_ICONS, icons } from '../../../src/components/icons.js'
import { toolIcon } from '../../../src/components/toolbar.js'

const fr = { ids: ['id0'], count: 1, types: new Set(['frame']), fields: ['data.title', 'style.fill'], mixed: [], canConnect: false, box: null, unlocked: 1 }
const lanes = (o = {}) => ({ index: 1, count: 3, locked: false, group: false, cols: null, ...o })

test('menuEntries of a timeline: rows, no columns or groups, then bar, milestone, CSV; locked only the CSV', () => {
	const point = (list) => list.filter((x) => x.startsWith('lane-') || x.startsWith('column-') || x.startsWith('tl-'))
	const on = menuEntries(fr, 'id0', { lanes: lanes(), timeline: { locked: false } })
	assert.deepEqual(point(on), ['lane-rename', 'lane-above', 'lane-below', 'lane-up', 'lane-down', 'lane-delete', 'tl-bar', 'tl-milestone', 'tl-csv'])
	const locked = menuEntries(fr, 'id0', { lanes: lanes({ locked: true }), timeline: { locked: true } })
	assert.deepEqual(point(locked), ['tl-csv'])
	const plain = menuEntries(fr, 'id0', { lanes: lanes() })
	assert.ok(point(plain).includes('column-add') && point(plain).includes('lane-group') && !point(plain).some((x) => x.startsWith('tl-')), 'swimlanes as before')
	const env = { timeline: { locked: false } }
	assert.deepEqual(['lane-rename', 'lane-above', 'lane-below', 'lane-up', 'lane-down', 'lane-delete', 'tl-bar', 'tl-milestone', 'tl-csv'].map((x) => menuLabel(x, null, env)),
		['Rename row', 'Add row above', 'Add row below', 'Move row up', 'Move row down', 'Delete row', 'Add bar', 'Add milestone', 'Export as CSV'])
	assert.equal(menuLabel('lane-rename'), 'Rename lane')
	for (const x of ['tl-bar', 'tl-milestone', 'tl-csv']) assert.equal(menuShortcut(x, false), null, x)
	const de = JSON.parse(readFileSync(new URL('../../../l10n/de.json', import.meta.url), 'utf8')).translations
	assert.deepEqual([de['Add bar'], de['Add milestone'], de.Timeline, de['Row {n}'], de.Week], ['Balken hinzufügen', 'Meilenstein hinzufügen', 'Zeitplan', 'Zeile {n}', 'Woche'])
})

test('the section timeline only for one unlocked timeline; no kind section for a bar or milestone', () => {
	const one = { ...fr, timeline: { id: 'id0', start: '2026-11-02', unit: 'week', locked: false } }
	assert.deepEqual(contextSections(one).timeline, { units: ['day', 'week', 'month'] })
	assert.ok(barGroups(one).flat().includes('timeline'))
	assert.equal(contextSections({ ...one, timeline: { ...one.timeline, locked: true } }).timeline, null)
	assert.equal(contextSections(fr).timeline, null)
	assert.ok(!barGroups(fr).flat().includes('timeline'))
	assert.equal(kindChoices({ kind: 'tlBar' }), null)
	assert.equal(kindChoices({ kind: 'tlMilestone' }), null)
	assert.deepEqual(['day', 'week', 'month'].map(tlUnitLabel), ['Day', 'Week', 'Month'])
})

test('ContextBar.vue: a date field and the unit buttons emit timeline; the board view wires it', () => {
	const src = readFileSync(new URL('../../../src/components/ContextBar.vue', import.meta.url), 'utf8')
	assert.match(src, /<input type="date"[\s\S]*?data-knorke-tl-start[\s\S]*?@change="\(e\) => \$emit\('timeline', 'start', e\.target\.value, e\)">/)
	assert.match(src, /data-knorke-action="tl-unit"[\s\S]*?@click="\(e\) => \$emit\('timeline', 'unit', u, e\)"/)
	assert.match(src, /:aria-label="t\('knorke', 'Start date'\)"/)
	const view = readFileSync(new URL('../../../src/views/BoardView.vue', import.meta.url), 'utf8')
	// round 2: the date field keeps the focus (no refocus while typing), the unit buttons give it back to the canvas
	assert.match(view, /@timeline="\(f, v, e\) => f === 'start' \? session\?\.setTimeline\(session\.selection\[0\], f, v\) : act\(e, \(s\) => s\.setTimeline\(s\.selection\[0\], f, v\)\)"/)
})

test('the frame tool: its icon for the option timeline', () => {
	assert.equal(toolIcon('frame', { frame: { frameKind: 'timeline' } }), OPTION_ICONS.frameKind.timeline)
	assert.equal(OPTION_ICONS.frameKind.timeline, icons.timeline)
	assert.notEqual(icons.timeline, icons.lanes)
})

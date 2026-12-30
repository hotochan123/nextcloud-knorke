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
import { barGroups, contextSections, kindChoices, menuEntries, menuGroups, menuLabel, menuShortcut } from '../../../src/components/contextbar.js'
import { tlUnitLabel } from '../../../src/components/labels.js'
import { OPTION_ICONS, icons } from '../../../src/components/icons.js'
import { toolIcon } from '../../../src/components/toolbar.js'

const fr = { ids: ['id0'], count: 1, types: new Set(['frame']), fields: ['data.title', 'style.fill'], mixed: [], canConnect: false, box: null, unlocked: 1 }
const lanes = (o = {}) => ({ index: 1, count: 3, locked: false, group: false, cols: null, ...o })

test('menuEntries of a timeline: rows, no columns or groups, then bar, milestone, CSV; locked only the CSV', () => {
	const point = (list) => list.filter((x) => x.startsWith('lane-') || x.startsWith('column-') || x.startsWith('tl-'))
	const on = menuEntries(fr, 'id0', { lanes: lanes(), timeline: { locked: false } })
	assert.deepEqual(point(on), ['lane-rename', 'lane-above', 'lane-below', 'lane-up', 'lane-down', 'lane-delete', 'tl-bar', 'tl-milestone', 'tl-table'], 'job 639: the CSV under "Export ▸"')
	const locked = menuEntries(fr, 'id0', { lanes: lanes({ locked: true }), timeline: { locked: true } })
	assert.deepEqual(point(locked), ['tl-table'], 'job 588: its table too')
	const plain = menuEntries(fr, 'id0', { lanes: lanes() })
	assert.ok(point(plain).includes('column-add') && point(plain).includes('lane-group') && !point(plain).some((x) => x.startsWith('tl-')), 'swimlanes as before')
	const env = { timeline: { locked: false } }
	assert.deepEqual(['lane-rename', 'lane-above', 'lane-below', 'lane-up', 'lane-down', 'lane-delete', 'tl-bar', 'tl-milestone', 'tl-csv'].map((x) => menuLabel(x, null, env)),
		['Rename row', 'Add row above', 'Add row below', 'Move row up', 'Move row down', 'Delete row', 'Add bar', 'Add milestone', 'As CSV'])
	assert.equal(menuLabel('lane-rename'), 'Rename lane')
	for (const x of ['tl-bar', 'tl-milestone', 'tl-csv']) assert.equal(menuShortcut(x, false), null, x)
	const de = JSON.parse(readFileSync(new URL('../../../l10n/de.json', import.meta.url), 'utf8')).translations
	assert.deepEqual([de['Add bar'], de['Add milestone'], de['Project plan'], de['Row {n}'], de.Week], ['Balken hinzufügen', 'Meilenstein hinzufügen', 'Projektplan', 'Zeile {n}', 'Woche'], 'job 532: "Projektplan"')
	assert.equal(de.Timeline, undefined, 'job 532: no "Zeitplan" any more')
})

test('the section timeline only for one unlocked timeline; no kind section for a bar or milestone', () => {
	const one = { ...fr, timeline: { id: 'id0', start: '2026-11-02', unit: 'week', locked: false } }
	// job 524: quarter
	assert.deepEqual(contextSections(one).timeline, { units: ['day', 'week', 'month', 'quarter'] })
	assert.ok(barGroups(one).flat().includes('timeline'))
	assert.equal(contextSections({ ...one, timeline: { ...one.timeline, locked: true } }).timeline, null)
	assert.equal(contextSections(fr).timeline, null)
	assert.ok(!barGroups(fr).flat().includes('timeline'))
	assert.equal(kindChoices({ kind: 'tlBar' }), null)
	assert.equal(kindChoices({ kind: 'tlMilestone' }), null)
	assert.deepEqual(['day', 'week', 'month', 'quarter'].map(tlUnitLabel), ['Day', 'Week', 'Month', 'Quarter'])
})

test('job 524 AK7: the section tl-ms only for one unlocked milestone of a plan, its switch pressed with allRows', () => {
	const ms = { ...fr, tlMs: { id: 'id1', allRows: false, locked: false } }
	assert.deepEqual(contextSections(ms).tlMs, { allRows: false })
	assert.deepEqual(contextSections({ ...ms, tlMs: { ...ms.tlMs, allRows: true } }).tlMs, { allRows: true })
	assert.ok(barGroups(ms).flat().includes('tl-ms'))
	assert.equal(contextSections({ ...ms, tlMs: { ...ms.tlMs, locked: true } }).tlMs, null)
	assert.equal(contextSections(fr).tlMs, null)
	const src = readFileSync(new URL('../../../src/components/ContextBar.vue', import.meta.url), 'utf8')
	assert.match(src, /:pressed="sections\.tlMs\.allRows"[\s\S]*?data-knorke-action="tl-all-rows"\s+@click="\(e\) => \$emit\('tl-all-rows', e\)"/)
	const view = readFileSync(new URL('../../../src/views/BoardView.vue', import.meta.url), 'utf8')
	assert.match(view, /@tl-all-rows="\(e\) => act\(e, \(s\) => s\.milestoneAllRows\(s\.selection\[0\]\)\)"/)
})

test('ContextBar.vue: a date field and the unit buttons emit timeline; the board view wires it', () => {
	const src = readFileSync(new URL('../../../src/components/ContextBar.vue', import.meta.url), 'utf8')
	// job 523: a text field in the language's format (no type="date": it showed 11/30/2026), read back by parseTlStart (job 602: through planFields.js checkPlanField)
	assert.match(src, /<input :key="'t' \+ tlStart"\s+type="text"[\s\S]*?data-knorke-tl-start\s+:value="tlShow\(tlStart\)"[\s\S]*?@change="tlEnter">/)
	assert.doesNotMatch(src, /type="date"/)
	assert.match(src, /const \{ ok, iso: v \} = checkPlanField\('start', el\.value\)\n\tel\.setAttribute\('aria-invalid', ok \? 'false' : 'true'\)\n\tif \(!ok\) \{[\s\S]*?el\.focus\(\)\n\t\treturn\n\t\}\n\temit\('timeline', 'start', v, e\)/)
	assert.match(src, /data-knorke-action="tl-unit"[\s\S]*?@click="\(e\) => \$emit\('timeline', 'unit', u, e\)"/)
	// job 592: the plan's start has the name of its start card
	assert.match(src, /data-knorke-tl-start\s+:value="tlShow\(tlStart\)"\s+:aria-label="t\('knorke', 'Starting'\)"\s+:title="t\('knorke', 'Starting'\)"/)
	const view = readFileSync(new URL('../../../src/views/BoardView.vue', import.meta.url), 'utf8')
	// round 2: the date field keeps the focus (no refocus while typing), the unit buttons give it back to the canvas
	// (job 526) through onTimeline, which also takes "Bar", "Milestone" and "Export"
	assert.match(view, /@timeline="onTimeline"/)
	assert.match(view, /if \(f === 'start'\) \{\n\t\ts\.setTimeline\(id, f, v\)\n\t\} else if \(f === 'unit'\) \{\n\t\tact\(e, \(x\) => x\.setTimeline\(id, f, v\)\)/)
})

test('the frame tool: its icon for the option timeline', () => {
	assert.equal(toolIcon('frame', { frame: { frameKind: 'timeline' } }), OPTION_ICONS.frameKind.timeline)
	assert.equal(OPTION_ICONS.frameKind.timeline, icons.timeline)
	assert.notEqual(icons.timeline, icons.lanes)
})

test('job 526 round 2: a refused date gives way to the shown value (the field is reset after the emit)', () => {
	const src = readFileSync(new URL('../../../src/components/ContextBar.vue', import.meta.url), 'utf8')
	const fn = src.slice(src.indexOf('function tlFieldEnter('), src.indexOf('}\n', src.indexOf("emit('tl-field'")) + 2)
	assert.match(fn, /emit\('tl-field', f, v, e\)\n[\s\S]*el\.value = f === 'date' \? tlShow\(props\.selection\.tlMs\?\.date \?\? ''\) : tlBarValue\(f\)/)
	assert.match(src, /<label v-for="f in sections\.tlBar\.fields" :key="f \+ tlBarValue\(f\)" class="knorke-contextbar__field">/, 'an accepted value renders the field anew')
	assert.match(src, /class="knorke-contextbar__field">[\s\S]*?<input type="text"[\s\S]*?class="knorke-contextbar__unit">[^<]*<\/span>\n\t*<\/label>/, '(round 3) the unit stays with its field')
	const css = readFileSync(new URL('../../../src/styles/knorke.css', import.meta.url), 'utf8')
	assert.match(css, /\.knorke-contextbar__field \{[^}]*white-space: nowrap;/)
})

test('job 526 AK5/AK6: the section tl-bar only for one unlocked bar of a plan; the lists of the unit button and of "Export"', () => {
	const bar = { ...fr, tlBar: { id: 'id1', start: '2030-01-14', end: '2030-01-25', units: 2, unit: 'week', progress: null } }
	assert.deepEqual(contextSections(bar).tlBar, { fields: ['start', 'end', 'duration', 'progress'] })
	assert.ok(barGroups(bar).flat().includes('tl-bar'))
	assert.equal(contextSections({ ...fr, tlBar: null }).tlBar, null, 'locked or no bar of a plan: the session sends null')
	assert.ok(!barGroups(fr).flat().includes('tl-bar'))
	assert.deepEqual(menuGroups(fr, 'id0', { spot: 'tl-unit' }), [['tl-unit-day', 'tl-unit-week', 'tl-unit-month', 'tl-unit-quarter']])
	assert.deepEqual(menuGroups(fr, 'id0', { spot: 'tl-export' }), [['export-png', 'export-svg', 'export-pdf', 'tl-csv']])
	assert.deepEqual(['tl-unit-day', 'tl-unit-week', 'tl-unit-month', 'tl-unit-quarter'].map((x) => menuLabel(x)), ['Day', 'Week', 'Month', 'Quarter'])
	const de = JSON.parse(readFileSync(new URL('../../../l10n/de.json', import.meta.url), 'utf8')).translations
	assert.deepEqual([de.Bar, de.Dates, de['Outside the plan’s dates.'], de['to {date}']], ['Balken', 'Daten', 'Außerhalb der Daten des Plans.', 'bis {date}'])
})

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 509 (chronology), AK5 (shell):
 * - menuEntries of a chronology: ch-event, ch-period, ch-even, ch-lens (job 549), ch-log,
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
import { barGroups, contextSections, kindChoices, menuEntries, menuGroups, menuLabel, menuShortcut, renameLabel } from '../../../src/components/contextbar.js'
import { chFieldLabel, frameKindLabel, planFieldLabel, tlUnitLabel } from '../../../src/components/labels.js'
import { OPTION_ICONS, icons } from '../../../src/components/icons.js'
import { toolIcon } from '../../../src/components/toolbar.js'

const fr = { ids: ['id0'], count: 1, types: new Set(['frame']), fields: ['data.title', 'style.fill'], mixed: [], canConnect: false, box: null, unlocked: 1 }
const sh = { ids: ['id1'], count: 1, types: new Set(['shape']), fields: ['data.text', 'style.fill'], mixed: [], canConnect: true, box: null, unlocked: 1, kind: 'chEvent' }
const point = (list) => list.filter((x) => x.startsWith('ch-'))

test('menuEntries of a chronology and its event; locked only the CSV', () => {
	assert.deepEqual(point(menuEntries(fr, 'id0', { chrono: { locked: false, scale: 'even' } })), ['ch-event', 'ch-period', 'ch-even', 'ch-lens', 'ch-log', 'ch-lanes', 'ch-vertical'], 'job 639: the CSV under "Export ▸"')
	assert.deepEqual(point(menuEntries(fr, 'id0', { chrono: { locked: true, scale: 'even' } })), ['ch-lanes', 'ch-vertical'], 'job 588: its views too')
	assert.deepEqual(point(menuEntries(fr, 'id0', {})), [])
	assert.deepEqual(point(menuEntries(sh, 'id1', { chEvent: { locked: false } })), ['ch-flip'])
	assert.deepEqual(point(menuEntries(sh, 'id1', { chEvent: { locked: true } })), [])
	assert.deepEqual(['ch-event', 'ch-period', 'ch-even', 'ch-lens', 'ch-log', 'ch-csv', 'ch-flip'].map((x) => menuLabel(x)),
		['Add event', 'Add period', 'Even spacing', 'Spacing with magnifier', 'Logarithmic spacing', 'As CSV', 'Move card to other side'])
	for (const x of ['ch-event', 'ch-period', 'ch-even', 'ch-lens', 'ch-log', 'ch-csv', 'ch-flip']) assert.equal(menuShortcut(x, false), null, x)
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
	// job 523: and the start field of a timeline
	// (job 526) and the fields of a bar's "Dates" and a milestone's date
	assert.equal((src.match(/@input="chClear"/g) || []).length, 7)
	const css = readFileSync(new URL('../../../src/styles/knorke.css', import.meta.url), 'utf8')
	assert.match(css, /input\.knorke-contextbar__date\[aria-invalid='true'\] \{\n\tborder-color: var\(--knorke-error-text\) !important;/)
	const view = readFileSync(new URL('../../../src/views/BoardView.vue', import.meta.url), 'utf8')
	// job 534: "Lanes" and "Vertical" open the view of the chronology
	assert.match(view, /@chrono="\(f, v, e\) => f === 'export' \? openExportList\('ch-export', e\) : f === 'view' \? openTimeView\(v, session\?\.selection\?\.\[0\] \?\? null\) : f === 'unit' \? act\(e, \(s\) => s\.setChrono\(s\.selection\[0\], f, v\)\) : session\?\.setChrono\(session\.selection\[0\], f, v\)"/)
	assert.match(view, /@ch-date="\(f, v\) => session\?\.setChronoDate\(session\.selection\[0\], f, v\)"/)
	// round 2: the card flips from the context bar too (a finger reaches no item menu)
	assert.match(src, /v-if="selection\.chItem\?\.kind === 'chEvent'[^"]*"[\s\S]*?data-knorke-action="ch-flip"[\s\S]*?@click="\(e\) => \$emit\('ch-flip', e\)"/)
	assert.match(view, /@ch-flip="\(e\) => act\(e, \(s\) => s\.chronoFlip\(s\.selection\[0\]\)\)"/)
})

test('the frame tool: the option chrono "Chronology" and its icon', () => {
	assert.equal(frameKindLabel('chrono'), 'Chronology')
	assert.equal(toolIcon('frame', { frame: { frameKind: 'chrono' } }), OPTION_ICONS.frameKind.chrono)
	assert.equal(OPTION_ICONS.frameKind.chrono, icons.chrono)
	assert.notEqual(icons.chrono, icons.timeline)
})

test('job 530 AK7, AK8: the sections ch-event and ch-cats; the panel\'s fields emit ch-edit, "Open link" only for a link, "From Files" only when offered', () => {
	const one = { ...fr, chrono: { id: 'id0', start: '2016', unit: 'year', scale: 'even', locked: false, cats: [{ id: 'c1', name: 'A', color: 'gelb' }] } }
	assert.equal(contextSections(one).chCats.cats.length, 1)
	assert.equal(contextSections(one).chCats.colors.length, 12)
	assert.ok(barGroups(one).flat().includes('ch-cats'))
	assert.equal(contextSections({ ...one, chrono: { ...one.chrono, locked: true } }).chCats, null)
	const ev = { ...sh, chItem: { id: 'id1', kind: 'chEvent', at: '2018', locked: false, cats: [], files: false } }
	const s = contextSections(ev).chEvent
	assert.deepEqual([s.kinds, s.icons.length, s.files], [['point', 'card', 'image', 'big'], 12, false])
	assert.ok(barGroups(ev).flat().includes('ch-event'))
	assert.equal(contextSections({ ...ev, chItem: { ...ev.chItem, kind: 'chPeriod' } }).chEvent, null)
	assert.equal(contextSections({ ...ev, chItem: { ...ev.chItem, locked: true } }).chEvent, null)
	const src = readFileSync(new URL('../../../src/components/ContextBar.vue', import.meta.url), 'utf8')
	assert.match(src, /v-if="selection\.chItem\?\.link"[\s\S]*?data-knorke-action="ch-open-link"[\s\S]*?\$emit\('open-link', selection\.chItem\.link, e\)/)
	assert.match(src, /v-if="sections\.chEvent\.files"[\s\S]*?data-knorke-action="ch-files"/)
	assert.match(src, /accept="image\/png,image\/jpeg"[\s\S]*?data-knorke-ch-upload/)
	assert.match(src, /maxlength="300"[\s\S]*?data-knorke-ch-src[\s\S]*?\$emit\('ch-edit', 'src', e\.target\.value/)
	// round 0: a period's end ('to') goes to its date (ch-date), the chronology's end ('end') to "To"
	assert.match(src, /if \(field === 'start' \|\| field === 'ref'\) emit\('chrono', field, v, e\)\n\telse if \(field === 'end'\) \{\n\t\temit\('ch-edit', 'to', v, null, null\)/)
	assert.match(src, /\} else emit\('ch-date', field, v, e\)/)
	// round 1: a refused end gives way to the shown one
	assert.match(src, /emit\('ch-edit', 'to', v, null, null\)\n(\t\t\/\/[^\n]*\n)*\t\tel\.value = chShow\(props\.selection\.chrono\?\.end \?\? ''\)/)
	assert.match(src, /data-knorke-ch-end[\s\S]*?chEnter\('end'/, 'the chronology\'s "To" (not the hook of a period\'s end)')
	const view = readFileSync(new URL('../../../src/views/BoardView.vue', import.meta.url), 'utf8')
	assert.match(view, /@ch-edit="\(op, a, b, e\) => e \? act\(e, \(s\) => s\.chronoEdit\(s\.selection\[0\], op, a, b\)\) : session\?\.chronoEdit\(session\.selection\[0\], op, a, b\)"/)
})

test('job 570 AK4: "Fit to content" right after the chronology\'s end date, only when offered, emits ch-edit fit; the board view passes it on', () => {
	const src = readFileSync(new URL('../../../src/components/ContextBar.vue', import.meta.url), 'utf8')
	assert.match(src, /data-knorke-ch-end[\s\S]*?chEnter\('end', e\)">\s*<\/label>\s*(<!--[^\n]*-->\s*)?<NcButton v-if="selection\.chrono\?\.fit"[\s\S]*?data-knorke-action="ch-fit"\s*@click="\(e\) => \$emit\('ch-edit', 'fit', null, null, e\)">\s*\{\{ t\('knorke', 'Fit to content'\) \}\}/)
	const view = readFileSync(new URL('../../../src/views/BoardView.vue', import.meta.url), 'utf8')
	assert.match(view, /@ch-edit="\(op, a, b, e\) => e \? act\(e, \(s\) => s\.chronoEdit\(s\.selection\[0\], op, a, b\)\)/)
})

// ---- job 590 ----------------------------------------------------------------

test('job 590 AK1: the list of the chronology\'s "Export" has its CSV, PNG, SVG and PDF; the plan\'s keeps its own', () => {
	assert.deepEqual(menuGroups(fr, 'id0', { spot: 'ch-export' }), [['export-png', 'export-svg', 'export-pdf', 'ch-csv']])
	assert.deepEqual(menuGroups(fr, 'id0', { spot: 'ch-export', chrono: { locked: false, scale: 'even' } }), [['export-png', 'export-svg', 'export-pdf', 'ch-csv']], 'only these, not the point\'s entries')
	assert.deepEqual(menuGroups(fr, 'id0', { spot: 'tl-export' }), [['export-png', 'export-svg', 'export-pdf', 'tl-csv']])
	assert.ok(!menuEntries(fr, null, { spot: 'ch-export' }).includes('ch-csv'), 'no item: the board\'s menu')
})

test('job 590 AK4: the section chrono has "Export" (a menu button) that emits chrono/export; the board view opens the list at it', () => {
	const src = readFileSync(new URL('../../../src/components/ContextBar.vue', import.meta.url), 'utf8')
	const panel = src.slice(src.indexOf('v-else-if="panel === \'chrono\'"'), src.indexOf('v-else-if="panel === \'ch-cats\'"'))
	assert.match(panel, /data-knorke-action="'ch-' \+ v"[\s\S]*<NcButton variant="tertiary"\n\t*:aria-label="t\('knorke', 'Export'\)"\n\t*:title="t\('knorke', 'Export'\)"\n\t*aria-haspopup="menu"\n\t*data-knorke-action="ch-export"\n\t*@click="\(e\) => \$emit\('chrono', 'export', null, e\)">/, 'after Lanes and Vertical')
	assert.equal(panel.split('data-knorke-action="ch-export"').length, 2, 'once, outside the branches of the scale')
	const view = readFileSync(new URL('../../../src/views/BoardView.vue', import.meta.url), 'utf8')
	assert.match(view, /@chrono="\(f, v, e\) => f === 'export' \? openExportList\('ch-export', e\) : /)
	assert.match(view, /function openExportList\(kind, e\) \{[\s\S]*?s\.openSpotMenu\(\{ id, kind, key: id, at: \[r\.left - b\.left, r\.bottom - b\.top\] \}\)/)
	assert.match(view, /f === 'export'\) \{\n\t*openExportList\('tl-export', e\)/, 'the plan\'s button uses the same way')
})

test('job 592: one name per date field – the line is From/To as on its start card (logarithmic "To (right end)"), a period Start/End, the plan\'s start "Starting"', () => {
	const src = readFileSync(new URL('../../../src/components/ContextBar.vue', import.meta.url), 'utf8')
	const card = readFileSync(new URL('../../../src/components/StartCard.vue', import.meta.url), 'utf8')
	const name = (hook) => {
		const m = new RegExp(hook + '\\n[\\s\\S]*?:aria-label="t\\(\'knorke\', \'([^\']*)\'\\)"\\n\\t*:title="t\\(\'knorke\', \'([^\']*)\'\\)"').exec(src)
		assert.ok(m, hook)
		assert.equal(m[1], m[2], hook + ': label and tooltip agree')
		return m[1]
	}
	// AK1, AK2, AK4: the fields of the line and of the plan
	assert.deepEqual(['data-knorke-ch-start', 'data-knorke-ch-end', 'data-knorke-ch-ref', 'data-knorke-tl-start'].map(name), ['From', 'To', 'To (right end)', 'Starting'])
	for (const w of ['From', 'To', 'Starting']) assert.ok(card.includes('{{ t(\'knorke\', \'' + w + '\') }}'), 'the start card says ' + w)
	assert.doesNotMatch(src, /'Right end'/)
	// (job 774) every one of these fields shows its name before it, the one it has for a screen reader
	const fields = [...src.matchAll(/<input\b[^]*?class="knorke-contextbar__date"[^]*?@change="[^]*?">/g)].map((m) => ({ at: m.index, tag: m[0] })).filter(({ tag }) => /@input="chClear"/.test(tag))
	assert.ok(fields.length >= 6)
	for (const { at, tag } of fields) {
		const said = /:aria-label="([^"]*)"/.exec(tag)[1]
		const shown = /<label[^]*<span class="knorke-contextbar__label">\{\{ ([^}]*) \}\}<\/span>\s*$/.exec(src.slice(Math.max(0, at - 400), at))?.[1]
		assert.equal(shown, said)
	}
	// AK3: a period's fields, without the note in brackets; an event's stays
	assert.deepEqual(['at', 'from', 'to'].map(chFieldLabel), ['Date', 'Start', 'End'])
	assert.match(src, /:aria-label="chFieldLabel\(f\)"\n\t*:title="chFieldLabel\(f\)"/)
	const de = JSON.parse(readFileSync(new URL('../../../l10n/de.json', import.meta.url), 'utf8')).translations
	assert.deepEqual([de.From, de.To, de['To (right end)'], de['Start (of a period)'], de['End (of a period)'], de.Starting], ['Von', 'Bis', 'Bis (rechtes Ende)', 'Start', 'Ende', 'Ab'])
	assert.deepEqual([de.Start, de.End], ['Starten', 'Beenden'], 'the buttons keep their verbs')
	assert.equal(de['Right end'], undefined)
	// AK5: a bar's fields stay
	// (job 602: their names moved to labels.js planFieldLabel)
	assert.deepEqual(['start', 'end'].map(planFieldLabel), ['Start date', 'End date'])
	assert.match(src, /:aria-label="planFieldLabel\(f\)"\n\t*:title="planFieldLabel\(f\)"/)
})

// ---- job 638 ----------------------------------------------------------------

const CATS638 = [{ id: 'c1', name: 'Politik', color: 'gelb' }, { id: 'c2', name: 'Kunst', color: 'lila' }]

test('job 638 AK1: one event: the button "Category" (ch-cat) before ch-event with its category; the panel "Event" has no category any more', () => {
	const ev = { ...sh, chItem: { id: 'id1', kind: 'chEvent', at: '2018', locked: false, cat: 'c2', cats: CATS638, files: false } }
	assert.deepEqual(contextSections(ev).chCat, { ids: ['id1'], cat: 'c2', cats: CATS638 })
	const type = barGroups(ev).find((g) => g.includes('ch-event'))
	assert.equal(type.indexOf('ch-cat'), type.indexOf('ch-event') - 1)
	assert.equal(contextSections({ ...ev, chItem: { ...ev.chItem, cat: null } }).chCat.cat, '', 'none')
	assert.equal(contextSections({ ...ev, chItem: { ...ev.chItem, locked: true } }).chCat, null)
	assert.equal(contextSections({ ...ev, chItem: { ...ev.chItem, kind: 'chPeriod' } }).chCat, null, 'a period has none')
	const src = readFileSync(new URL('../../../src/components/ContextBar.vue', import.meta.url), 'utf8')
	const evPanel = src.slice(src.indexOf('v-else-if="panel === \'ch-event\'"'), src.indexOf('v-else-if="panel === \'ch-dates\'"'))
	assert.ok(evPanel.length > 100)
	assert.doesNotMatch(evPanel, /data-knorke-ch-cat|'cat'/, 'the category left the panel "Event"')
	// the button: dot and name of the category, else "Category"; a chevron
	assert.match(src, /v-else-if="item === 'ch-cat'"[\s\S]*?data-knorke-section="ch-cat"[\s\S]*?@click="toggle\('ch-cat'\)">[\s\S]*?v-if="chCatNow"[\s\S]*?knorke-contextbar__catdot[\s\S]*?\{\{ chCatNow \? chCatNow\.name : t\('knorke', 'Category'\) \}\}[\s\S]*?icons\.chevronDown/)
	// the list: none, each category, "New category …" (below 12), the field for its name
	const panel = src.slice(src.indexOf('v-else-if="panel === \'ch-cat\'"'), src.indexOf('v-else-if="panel === \'ch-event\'"'))
	assert.match(panel, /@click="\(e\) => chCatPick\('', e\)">\s*\{\{ t\('knorke', 'No category'\) \}\}/)
	assert.match(panel, /v-for="c in sections\.chCat\.cats"[\s\S]*?:data-knorke-value="c\.id"[\s\S]*?chCatPick\(c\.id, e\)/)
	assert.match(panel, /v-if="sections\.chCat\.cats\.length < 12 && !chNewCat"[\s\S]*?chCatPick\('\+', e\)">\s*\{\{ t\('knorke', 'New category …'\) \}\}/)
	assert.match(panel, /maxlength="60"\s*data-knorke-ch-cat-new/)
	assert.match(src, /emit\('ch-cat', sections\.value\.chCat\?\.ids \?\? \[\], v, '', e\)/)
	assert.match(src, /emit\('ch-cat', sections\.value\.chCat\?\.ids \?\? \[\], '\+', v, null\)/)
	const view = readFileSync(new URL('../../../src/views/BoardView.vue', import.meta.url), 'utf8')
	assert.match(view, /@ch-cat="\(ids, v, name, e\) => e \? act\(e, \(s\) => s\.chronoCatSet\(ids, v, name\)\) : session\?\.chronoCatSet\(ids, v, name\)"/)
})

test('job 638 AK2: two or more unlocked events of one chronology get the button (cat null when they differ); locked: none', () => {
	const two = { ...sh, ids: ['id1', 'id2'], count: 2, chItem: null, chEvents: { ids: ['id1', 'id2'], cat: null, cats: CATS638, locked: false } }
	assert.deepEqual(contextSections(two).chCat, { ids: ['id1', 'id2'], cat: null, cats: CATS638 })
	assert.ok(barGroups(two).flat().includes('ch-cat'))
	assert.equal(contextSections({ ...two, chEvents: { ...two.chEvents, locked: true } }).chCat, null)
	assert.equal(contextSections({ ...two, chEvents: null }).chCat, null)
	assert.ok(!barGroups({ ...two, chEvents: null }).flat().includes('ch-cat'))
})

test('job 638 AK5: "Lanes" is "By category" in the view\'s switch, the context bar and the menu', () => {
	assert.equal(menuLabel('ch-lanes'), 'By category')
	const bar = readFileSync(new URL('../../../src/components/ContextBar.vue', import.meta.url), 'utf8')
	const view = readFileSync(new URL('../../../src/components/TimeView.vue', import.meta.url), 'utf8')
	assert.doesNotMatch(bar + view, /'Lanes'/)
	assert.match(view, /case 'lanes': return t\('knorke', 'By category'\)/)
	const de = JSON.parse(readFileSync(new URL('../../../l10n/de.json', import.meta.url), 'utf8')).translations
	assert.equal(de['By category'], 'Nach Kategorie')
})

test('job 638 AK6: "By category" offers its tools only when editable (source().editable, the chronology not locked); the board view hands chronoEdit and chronoCatSet over', () => {
	const view = readFileSync(new URL('../../../src/components/TimeView.vue', import.meta.url), 'utf8')
	assert.match(view, /const canEdit = computed\(\(\) => shown\.value === 'lanes' && src\.value\?\.editable === true && read\.value !== null && read\.value\.locked !== true &&/)
	// every tool sits inside a v-if on canEdit
	const lanes = view.slice(view.indexOf('<!-- C2: one lane per category'), view.indexOf('<!-- C3: top to bottom -->'))
	assert.match(lanes, /<p v-if="canEdit && read\.cats\.length === 0"[^>]*data-knorke-timeview-nocats>[\s\S]*?'No categories yet\. Categories sort the events into rows\.'[\s\S]*?data-knorke-timeview-cat-first[\s\S]*?'Add first category'/)
	// (job 642) a head is read-only (dot and name) unless canEdit and a category's; its tools sit in the v-else
	const ro = lanes.indexOf('<template v-if="!canEdit || l.key === \'\'">')
	const ed = lanes.indexOf('<template v-else>', ro)
	assert.ok(ro > 0 && ed > ro, 'read-only head, then the editable one')
	const tools = lanes.slice(ed)
	for (const hook of ['data-knorke-timeview-lanegrip', 'data-knorke-timeview-lanecolor', 'data-knorke-timeview-lanename', 'data-knorke-timeview-lanedelete']) {
		assert.ok(tools.includes(hook), hook)
		assert.ok(!lanes.slice(0, ed).includes(hook), hook + ' only in the editable part')
	}
	assert.match(lanes, /<div v-if="canEdit && lanes\.addY !== null[^"]*"[\s\S]*?data-knorke-timeview-cat-add/)
	assert.match(lanes, /@pointerdown="\(ev\) => canEdit && !evOf\(p\.id\)\.locked && dragStart\(ev, \{ id: p\.id \}\)"/, 'a locked event is not dragged')
	assert.match(view, /function eventKey\(ev, id\) \{\n\tif \(!canEdit\.value \|\| !ev\.altKey/)
	assert.match(view, /function rowKey\(ev, key\) \{\n\tif \(!canEdit\.value \|\| !ev\.altKey/)
	assert.match(view, /function dragStart\(ev, what\) \{\n\tif \(!canEdit\.value/)
	const board = readFileSync(new URL('../../../src/views/BoardView.vue', import.meta.url), 'utf8')
	assert.match(board, /:ch-edit="\(id, op, a, b\) => session\?\.chronoEdit\?\.\(id, op, a, b\) === true"\n\t*:cat-set="\(ids, v\) => session\?\.chronoCatSet\?\.\(ids, v\) === true"/)
	// opened read-only (the menu of views, outside mode edit): not editable (job 588)
	assert.match(board, /return x && timeView\.value\?\.readOnly === true \? \{ \.\.\.x, editable: false \} : x/)
	// names only as text, never HTML
	assert.doesNotMatch(lanes, /v-html/)
})

// ---- job 644 ----------------------------------------------------------------

test('job 644 AK1: the pencil (rename) right before "Date" for one unlocked event or period; none when locked, for two, a note, a shape or a bar', () => {
	const ev = { ...sh, chItem: { id: 'id1', kind: 'chEvent', at: '2018', locked: false, cat: null, cats: [], files: false } }
	const per = { ...sh, kind: 'chPeriod', chItem: { id: 'id1', kind: 'chPeriod', from: '1919', to: '1933', locked: false, cats: [] } }
	for (const s of [ev, per]) {
		const type = barGroups(s).find((g) => g.includes('ch-dates'))
		assert.equal(type.indexOf('rename'), type.indexOf('ch-dates') - 1, s.chItem.kind)
		assert.equal(contextSections(s).rename, true)
	}
	assert.ok(!barGroups({ ...ev, chItem: { ...ev.chItem, locked: true } }).flat().includes('rename'), 'locked (it or its chronology)')
	assert.ok(!barGroups({ ...ev, ids: ['id1', 'id2'], count: 2, chItem: null, chEvents: { ids: ['id1', 'id2'], cat: '', cats: [], locked: false } }).flat().includes('rename'), 'two events')
	assert.ok(!barGroups({ ...sh, kind: 'rect', chItem: null }).flat().includes('rename'), 'a shape')
	assert.ok(!barGroups({ ...sh, types: new Set(['sticky']), kind: undefined, chItem: null }).flat().includes('rename'), 'a note')
	assert.ok(!barGroups({ ...sh, kind: 'tlBar', chItem: null, tlBar: { id: 'id1' } }).flat().includes('rename'), 'a bar of a plan')
	const fr = { ids: ['f'], count: 1, types: new Set(['frame']), fields: ['data.title', 'style.fill'], mixed: [], box: null, unlocked: 1 }
	assert.ok(barGroups(fr).flat().includes('rename'), 'a frame as before')
})

test('job 644 AK2: renameLabel: "Edit text" for an event, "Rename" for a period and a frame', () => {
	assert.equal(renameLabel({ ...sh, chItem: { id: 'id1', kind: 'chEvent', locked: false } }), 'Edit text')
	assert.equal(renameLabel({ ...sh, chItem: { id: 'id1', kind: 'chPeriod', locked: false } }), 'Rename')
	assert.equal(renameLabel({ ids: ['f'], count: 1, types: new Set(['frame']), fields: ['data.title'] }), 'Rename')
})

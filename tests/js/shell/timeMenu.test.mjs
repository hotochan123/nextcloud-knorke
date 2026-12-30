/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 588 (views and export of plans and chronologies for everyone
 * who sees them), the menu's entries (contextbar.js):
 * - AK1 on the one selected plan tl-table stands right before tl-csv, on a
 *   chronology ch-lanes and ch-vertical right before ch-csv, locked too
 * - AK2 the menu of views (spot tl-read, ch-read): its views, then its
 *   exports, nothing else, whatever the selection allows; every name is a
 *   MENU_ITEMS entry with a label
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MENU_ITEMS, READ_SPOTS, menuEntries, menuExports, menuGroups, menuLabel } from '../../../src/components/contextbar.js'

const fr = { ids: ['id0'], count: 1, types: new Set(['frame']), fields: ['data.title', 'style.fill'], mixed: [], canConnect: false, box: null, unlocked: 1 }

test('AK1: the views stand right before "Export ▸" (job 639: the CSV in it), on a locked plan or chronology too', () => {
	for (const locked of [false, true]) {
		const tl = menuEntries(fr, 'id0', { timeline: { locked } })
		assert.equal(tl.indexOf('tl-table'), tl.indexOf('export') - 1, 'plan, locked ' + locked)
		assert.deepEqual(menuExports(fr, 'id0', { timeline: { locked } }), ['export-png', 'export-svg', 'export-pdf', 'tl-csv'])
		const ch = menuEntries(fr, 'id0', { chrono: { locked, scale: 'even' } })
		assert.deepEqual(ch.slice(ch.indexOf('ch-lanes'), ch.indexOf('export') + 1), ['ch-lanes', 'ch-vertical', 'export'], 'chronology, locked ' + locked)
		assert.deepEqual(menuExports(fr, 'id0', { chrono: { locked, scale: 'even' } }), ['export-png', 'export-svg', 'export-pdf', 'ch-csv'])
	}
	assert.ok(!menuEntries(fr, 'id0', {}).some((x) => x === 'tl-table' || x === 'ch-lanes' || x === 'ch-vertical'), 'a plain frame has none')
})

test('AK2: the menu of views holds its views and exports only', () => {
	assert.deepEqual(READ_SPOTS, ['tl-read', 'ch-read'])
	// job 639: the exports under "Export ▸"
	const plan = [['tl-table'], ['export']]
	const chrono = [['ch-lanes', 'ch-vertical'], ['export']]
	// whatever the selection and the menu's state would add elsewhere
	const env = { timeline: { locked: false }, chrono: { locked: false }, lanes: { index: 0, count: 2, locked: false }, templateRight: 'save', unlockFrame: 3, unlockBy: 2, unlockByName: 'Bob' }
	for (const sel of [fr, null, { ...fr, count: 0, ids: [] }]) {
		assert.deepEqual(menuGroups(sel, 'id0', { ...env, spot: 'tl-read' }), plan)
		assert.deepEqual(menuGroups(sel, 'id0', { ...env, spot: 'ch-read' }), chrono)
		assert.deepEqual(menuExports(sel, 'id0', { ...env, spot: 'tl-read' }), ['export-png', 'export-svg', 'export-pdf', 'tl-csv'])
		assert.deepEqual(menuExports(sel, 'id0', { ...env, spot: 'ch-read' }), ['export-png', 'export-svg', 'export-pdf', 'ch-csv'])
	}
	for (const x of [...plan.flat(), ...chrono.flat()]) {
		assert.ok(MENU_ITEMS.includes(x), x)
		assert.notEqual(menuLabel(x), x, x + ' has a label')
	}
	assert.deepEqual(['tl-table', 'ch-lanes', 'ch-vertical'].map((x) => menuLabel(x)), ['Table', 'By category', 'Vertical'], 'the words of the context bar')
})

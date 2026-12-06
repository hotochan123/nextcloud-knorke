/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Self-test of E102 (board history, factory job 287), no browser, no stack:
 * registered once after E101 and before E09 with its flake gate; one board
 * of its own (plus the restored copy, which the world deletes), alice alone;
 * real clicks and keys, no synthetic events; the hooks it reads exist in the
 * app.
 * Run: node --test 'dev/e2e/*.test.mjs'
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const DIR = path.dirname(fileURLToPath(import.meta.url))
const read = (p) => fs.readFileSync(path.join(DIR, p), 'utf8')
const src = read('scenarios/history.mjs')

test('index: E102 once, after E101, before E09; flake gate named', () => {
	const idx = read('scenarios/index.mjs')
	const list = idx.match(/SCENARIOS = \[([^\]]+)\]/)[1].split(',').map((s) => s.trim())
	assert.equal(list.filter((x) => x === 'E102').length, 1)
	assert.ok(list.indexOf('E102') > list.indexOf('E101'), 'after E101')
	assert.ok(list.indexOf('E102') < list.indexOf('E09'), 'before E09 (own board)')
	assert.match(idx, /^import \{ E102 \} from '\.\/history\.mjs'$/m)
	assert.ok(idx.includes('--only E102 --repeat 3.'), 'flake gate named')
	assert.match(src, /export const E102 = \{\n\tid: 'E102',/)
	assert.equal((src.match(/\bworld\.board\(/g) || []).length, 1, 'one board')
	assert.equal((src.match(/\bworld\.actor\(/g) || []).length, 1, 'alice alone')
	assert.ok(src.includes('world.boards.add(url)'), 'the restored copy is cleaned up')
})

test('E102: real clicks and keys, no synthetic events; the app has the hooks it reads', () => {
	for (const k of ["'Control+a'", "'Control+c'", "'Control+v'", "'Escape'"]) assert.ok(src.includes(k), k)
	assert.ok(src.includes('.click('), 'clicks')
	assert.doesNotMatch(src, /dispatchEvent|dispatch\(/, 'no synthetic events')
	const app = ['../../src/components/HistoryDialog.vue', '../../src/views/BoardView.vue', '../../src/components/boardMenu.js'].map(read).join('\n')
	for (const hook of ['data-knorke-dialog="history"', 'data-knorke-hint="history-empty"', 'data-knorke-field="history-name"', 'data-knorke-action="history-save"', 'data-knorke-list="history"', ':data-knorke-state', 'data-knorke-action="history-open"', 'data-knorke-action="history-restore"', 'data-knorke-banner="history"', 'data-knorke-action="history-back"', "'history'"]) {
		assert.ok(app.includes(hook), hook)
	}
	for (const m of src.match(/'\[[SUDB]\][^']*'/g) ?? []) assert.match(m, /^'\[[SUDB]\] /, 'one owner per label')
})

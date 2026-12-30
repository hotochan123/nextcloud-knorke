/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Self-test of E116 (views of a project plan and a chronology, factory job
 * 534), no browser, no stack: registered once directly after E115 and before
 * E09 with its flake gate; one board; alice on a desktop and on a phone
 * 390 × 844; the finger through CDP, never a held press; every check label
 * names exactly one owner.
 * Run: node --test 'dev/e2e/*.test.mjs'
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const DIR = path.dirname(fileURLToPath(import.meta.url))
const read = (p) => fs.readFileSync(path.join(DIR, p), 'utf8')
const src = read('scenarios/timeviews.mjs')

test('index: E116 once, directly after E115, before E09; flake gate named', () => {
	const idx = read('scenarios/index.mjs')
	const list = idx.match(/SCENARIOS = \[([^\]]+)\]/)[1].split(',').map((s) => s.trim())
	assert.equal(list.filter((x) => x === 'E116').length, 1)
	assert.equal(list.indexOf('E116'), list.indexOf('E115') + 1, 'directly after E115')
	assert.ok(list.indexOf('E116') < list.indexOf('E09'), 'before E09 (own board)')
	assert.match(idx, /^import \{ E116 \} from '\.\/timeviews\.mjs'$/m)
	assert.ok(idx.includes('--only E116 --repeat 3.') && src.includes('--only E116 --repeat 3.'), 'flake gate named')
	assert.match(src, /export const E116 = \{\n\tid: 'E116',/)
	assert.equal((src.match(/\bworld\.board\(/g) || []).length, 1, 'one board')
})

test('E116: a desktop and a phone 390 × 844 with a finger, no hold, one owner per check label', () => {
	assert.match(src, /viewport: DESKTOP/)
	assert.match(src, /touch: true, viewport: PHONE/)
	assert.match(src, /Input\.dispatchTouchEvent/)
	assert.ok(!/button: 'right'/.test(src), 'no right click')
	assert.ok(!/sleep\(\s*(?:[5-9]\d\d|\d{4,})/.test(src), 'no press held 500 ms or longer')
	// (job 638) steps like (4b) and (10) too
	const labels = [...src.matchAll(/'\[([A-Z]+)\] \(\d+[a-z]?\)/g)].map((m) => m[1])
	assert.equal(labels.length, (src.match(/\bt\.(?:check|must)\(/g) || []).length, 'one label per check')
	for (const o of labels) assert.match(o, /^[SCBD]$/, o)
})

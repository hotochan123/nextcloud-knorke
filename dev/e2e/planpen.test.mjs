/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Self-test of E115 (project plan and chronology with the pen, factory job
 * 533), no browser, no stack: registered once directly after E114 and before
 * E09 with its flake gate; one board, alice alone on a tablet; the pen and
 * the finger through CDP, never the right button and never a held press;
 * every check label names exactly one owner.
 * Run: node --test 'dev/e2e/*.test.mjs'
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const DIR = path.dirname(fileURLToPath(import.meta.url))
const read = (p) => fs.readFileSync(path.join(DIR, p), 'utf8')
const src = read('scenarios/planpen.mjs')

test('index: E115 once, directly after E114, before E09; flake gate named', () => {
	const idx = read('scenarios/index.mjs')
	const list = idx.match(/SCENARIOS = \[([^\]]+)\]/)[1].split(',').map((s) => s.trim())
	assert.equal(list.filter((x) => x === 'E115').length, 1)
	assert.equal(list.indexOf('E115'), list.indexOf('E114') + 1, 'directly after E114')
	assert.ok(list.indexOf('E115') < list.indexOf('E09'), 'before E09 (own board)')
	assert.match(idx, /^import \{ E115 \} from '\.\/planpen\.mjs'$/m)
	assert.ok(idx.includes('--only E115 --repeat 3.') && src.includes('--only E115 --repeat 3.'), 'flake gate named')
	assert.match(src, /export const E115 = \{\n\tid: 'E115',/)
	assert.equal((src.match(/\bworld\.board\(/g) || []).length, 1, 'one board')
	assert.equal((src.match(/\bworld\.actor\(/g) || []).length, 1, 'alice alone')
})

test('E115: a pen and a finger on a tablet, no right button, no hold, one owner per check label', () => {
	assert.match(src, /viewport: TABLET/)
	assert.match(src, /pointerType: 'pen'/)
	assert.match(src, /Input\.dispatchTouchEvent/)
	assert.ok(!/button: 'right'/.test(src) && !/mouse\.click\(/.test(src), 'no right click, no mouse')
	assert.ok(!/sleep\(\s*(?:[5-9]\d\d|\d{4,})/.test(src), 'no press held 500 ms or longer')
	const labels = [...src.matchAll(/'\[([A-Z]+)\] \(\d\)/g)].map((m) => m[1])
	assert.equal(labels.length, (src.match(/\bt\.(?:check|must)\(/g) || []).length, 'one label per check')
	for (const o of labels) assert.match(o, /^[SCBD]$/, o)
})

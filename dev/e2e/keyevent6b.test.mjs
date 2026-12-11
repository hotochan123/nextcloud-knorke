/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Self-test of E119 (the key event in the vertical view in both themes,
 * factory job 555), no browser, no stack: registered once directly after
 * E118 and before E09 with its flake gate; a phone in the dark theme and a
 * desktop in the light one; every check label names exactly one owner.
 * Run: node --test 'dev/e2e/*.test.mjs'
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const DIR = path.dirname(fileURLToPath(import.meta.url))
const read = (p) => fs.readFileSync(path.join(DIR, p), 'utf8')
const src = read('scenarios/keyevent6b.mjs')

test('index: E119 once, directly after E118, before E09; flake gate named', () => {
	const idx = read('scenarios/index.mjs')
	const list = idx.match(/SCENARIOS = \[([^\]]+)\]/)[1].split(',').map((s) => s.trim())
	assert.equal(list.filter((x) => x === 'E119').length, 1)
	assert.equal(list.indexOf('E119'), list.indexOf('E118') + 1, 'directly after E118')
	assert.ok(list.indexOf('E119') < list.indexOf('E09'), 'before E09 (own boards)')
	assert.match(idx, /^import \{ E119 \} from '\.\/keyevent6b\.mjs'$/m)
	assert.ok(idx.includes('--only E119 --repeat 3.') && src.includes('--only E119 --repeat 3.'), 'flake gate named')
	assert.match(src, /export const E119 = \{\n\tid: 'E119',/)
})

test('E119: "Deutsche Geschichte" with fresh ids, a dark phone with a finger and a light desktop, one owner per check label', () => {
	assert.match(src, /'fixtures', 'boards6b\.json'/)
	assert.match(src, /const built = freshIds\(spec\)/)
	assert.match(src, /touch: true, viewport: PHONE, colorScheme: 'dark'/)
	assert.match(src, /viewport: DESKTOP, colorScheme: 'light'/)
	assert.doesNotMatch(src, /dispatchEvent|dispatch\(/, 'no synthetic events')
	const calls = (src.match(/\bt\.(?:check|must)\(/g) || []).length
	const labels = [...src.matchAll(/\bt\.(?:check|must)\([\s\S]*?['`]\[([A-Z]+)\]/g)].map((m) => m[1])
	assert.equal(labels.length, calls, 'one label per check')
	for (const o of labels) assert.match(o, /^[SCBD]$/, o)
})

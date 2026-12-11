/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Self-test of E118 (design round 6b step 11, the phone, factory job 554),
 * no browser, no stack: registered once directly after E117 and before E09
 * with its flake gate; the board of the fixture with fresh ids and scale
 * "lens"; one actor on the phone; every check label names exactly one owner.
 * Run: node --test 'dev/e2e/*.test.mjs'
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const DIR = path.dirname(fileURLToPath(import.meta.url))
const read = (p) => fs.readFileSync(path.join(DIR, p), 'utf8')
const src = read('scenarios/phone6b.mjs')

test('index: E118 once, directly after E117, before E09; flake gate named', () => {
	const idx = read('scenarios/index.mjs')
	const list = idx.match(/SCENARIOS = \[([^\]]+)\]/)[1].split(',').map((s) => s.trim())
	assert.equal(list.filter((x) => x === 'E118').length, 1)
	assert.equal(list.indexOf('E118'), list.indexOf('E117') + 1, 'directly after E117')
	assert.ok(list.indexOf('E118') < list.indexOf('E09'), 'before E09 (own boards)')
	assert.match(idx, /^import \{ E118 \} from '\.\/phone6b\.mjs'$/m)
	assert.ok(idx.includes('--only E118 --repeat 3.') && src.includes('--only E118 --repeat 3.'), 'flake gate named')
	assert.match(src, /export const E118 = \{\n\tid: 'E118',/)
})

test('E118: the fixture with fresh ids and "lens", one actor on the phone, a finger, one owner per check label', () => {
	assert.match(src, /'fixtures', 'boards6b\.json'/)
	assert.match(src, /const built = freshIds\(spec\)/)
	assert.match(src, /frame\.p\.data\.ch\.scale = 'lens'/)
	assert.equal((src.match(/\bworld\.actor\(/g) || []).length, 1)
	assert.match(src, /touch: true, viewport: PHONE/)
	assert.doesNotMatch(src, /dispatchEvent|dispatch\(/, 'no synthetic events')
	const calls = (src.match(/\bt\.(?:check|must)\(/g) || []).length
	const labels = [...src.matchAll(/\bt\.(?:check|must)\([\s\S]*?['`]\[([A-Z]+)\]/g)].map((m) => m[1])
	assert.equal(labels.length, calls, 'one label per check')
	for (const o of labels) assert.match(o, /^[SCBD]$/, o)
})

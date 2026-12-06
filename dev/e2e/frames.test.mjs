/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Self-test of E103 (frames in frames, factory job 290), no browser, no
 * stack: registered once after E101 and before E09 with its flake gate; one
 * board, alice alone; real mouse drags, no synthetic events; the hooks it
 * reads exist in the app.
 * Run: node --test 'dev/e2e/*.test.mjs'
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const DIR = path.dirname(fileURLToPath(import.meta.url))
const read = (p) => fs.readFileSync(path.join(DIR, p), 'utf8')
const src = read('scenarios/frames.mjs')

test('index: E103 once, after E101, before E09; flake gate named', () => {
	const idx = read('scenarios/index.mjs')
	const list = idx.match(/SCENARIOS = \[([^\]]+)\]/)[1].split(',').map((s) => s.trim())
	assert.equal(list.filter((x) => x === 'E103').length, 1)
	assert.ok(list.indexOf('E103') > list.indexOf('E101'), 'after E101')
	assert.ok(list.indexOf('E103') < list.indexOf('E09'), 'before E09 (own board)')
	assert.match(idx, /^import \{ E103 \} from '\.\/frames\.mjs'$/m)
	assert.ok(src.includes('--only E103 --repeat 3.'), 'flake gate named')
	assert.match(src, /export const E103 = \{\n\tid: 'E103',/)
	assert.equal((src.match(/\bworld\.board\(/g) || []).length, 1, 'one board')
	assert.equal((src.match(/\bworld\.actor\(/g) || []).length, 1, 'alice alone')
})

test('E103: real drags, no synthetic events; the app has the hooks it reads', () => {
	assert.ok(src.includes('dragPath(pa,'), 'mouse drags')
	assert.doesNotMatch(src, /dispatchEvent|dispatch\(/, 'no synthetic events')
	const app = read('../../src/board/debug.js')
	for (const hook of ['staticOrder()', 'serverItems()']) assert.ok(app.includes(hook), hook)
	for (const m of src.match(/'\[[SUDB]\][^']*'/g) ?? []) assert.match(m, /^'\[[SUDB]\] /, 'one owner per label')
})

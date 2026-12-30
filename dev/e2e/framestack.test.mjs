/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Self-test of E133 (a frame lies above an older frame with its content, factory job 658), no browser, no
 * stack: registered once directly after E132 and before E09 with its flake gate; every check label names exactly
 * one owner; the tap is a real finger through CDP; the app has the hook it reads.
 * Run: node --test 'dev/e2e/*.test.mjs'
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const DIR = path.dirname(fileURLToPath(import.meta.url))
const read = (p) => fs.readFileSync(path.join(DIR, p), 'utf8')
const src = read('scenarios/framestack.mjs')

test('index: E133 once, directly after E132, before E09; flake gate named', () => {
	const idx = read('scenarios/index.mjs')
	const list = idx.match(/SCENARIOS = \[([^\]]+)\]/)[1].split(',').map((s) => s.trim())
	assert.equal(list.filter((x) => x === 'E133').length, 1)
	assert.equal(list.indexOf('E133'), list.indexOf('E132') + 1, 'directly after E132')
	assert.ok(list.indexOf('E133') < list.indexOf('E09'), 'before E09 (own board)')
	assert.match(idx, /^import \{ E133 \} from '\.\/framestack\.mjs'$/m)
	assert.ok(idx.includes('--only E133 --repeat 3.') && src.includes('--only E133 --repeat 3.'), 'flake gate named')
	assert.match(src, /export const E133 = \{\n\tid: 'E133',/)
})

test('every check label names exactly one owner', () => {
	const calls = src.match(/\bt\.(?:check|must)\(/g).length
	const labels = [...src.matchAll(/[`'](\[[A-Z]\] [^`']*)[`']/g)].map((m) => m[1])
	assert.ok(calls >= 8)
	assert.equal(labels.length, calls, 'one label per check')
	for (const l of labels) assert.match(l, /^\[[SCBD]\] /, l)
})

test('a real finger through CDP, no synthetic pointer events; the app has the hooks it reads', () => {
	assert.match(src, /Input\.dispatchTouchEvent/)
	assert.doesNotMatch(src, /dispatchEvent\(/)
	const app = fs.readFileSync(path.join(DIR, '../../src/board/debug.js'), 'utf8')
	for (const hook of ['staticOrder()', 'selection()']) assert.ok(app.includes(hook), hook)
})

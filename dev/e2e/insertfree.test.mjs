/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Self-test of E134 (new items from "Insert" avoid existing content, factory job 660), no browser, no
 * stack: registered once directly after E133 and before E09 with its flake gate; every check label names
 * exactly one owner; the tablet's taps are a real finger through CDP.
 * Run: node --test 'dev/e2e/*.test.mjs'
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const DIR = path.dirname(fileURLToPath(import.meta.url))
const read = (p) => fs.readFileSync(path.join(DIR, p), 'utf8')
const src = read('scenarios/insertfree.mjs')

test('index: E134 once, directly after E133, before E09; flake gate named', () => {
	const idx = read('scenarios/index.mjs')
	const list = idx.match(/SCENARIOS = \[([^\]]+)\]/)[1].split(',').map((s) => s.trim())
	assert.equal(list.filter((x) => x === 'E134').length, 1)
	assert.equal(list.indexOf('E134'), list.indexOf('E133') + 1, 'directly after E133')
	assert.ok(list.indexOf('E134') < list.indexOf('E09'), 'before E09 (own board)')
	assert.match(idx, /^import \{ E134 \} from '\.\/insertfree\.mjs'$/m)
	assert.ok(idx.includes('--only E134 --repeat 3.') && src.includes('--only E134 --repeat 3.'), 'flake gate named')
	assert.match(src, /export const E134 = \{\n\tid: 'E134',/)
})

test('every check label names exactly one owner', () => {
	const calls = src.match(/\bt\.(?:check|must)\(/g).length
	const labels = [...src.matchAll(/[`'](\[[A-Z]\] [^`']*)[`']/g)].map((m) => m[1])
	assert.ok(calls >= 10)
	assert.equal(labels.length, calls, 'one label per check')
	for (const l of labels) assert.match(l, /^\[[SCBD]\] /, l)
})

test('a real finger through CDP, no synthetic pointer events', () => {
	assert.match(src, /Input\.dispatchTouchEvent/)
	assert.doesNotMatch(src, /dispatchEvent\(/)
})

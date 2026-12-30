/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Self-test of E131 (event names of a chronology readable when zoomed out, factory job 651), no browser, no
 * stack: registered once directly after E130 and before E09 with its flake gate; every check label names exactly
 * one owner.
 * Run: node --test 'dev/e2e/*.test.mjs'
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const DIR = path.dirname(fileURLToPath(import.meta.url))
const read = (p) => fs.readFileSync(path.join(DIR, p), 'utf8')
const src = read('scenarios/chronozoomnames.mjs')

test('index: E131 once, directly after E130, before E09; flake gate named', () => {
	const idx = read('scenarios/index.mjs')
	const list = idx.match(/SCENARIOS = \[([^\]]+)\]/)[1].split(',').map((s) => s.trim())
	assert.equal(list.filter((x) => x === 'E131').length, 1)
	assert.equal(list.indexOf('E131'), list.indexOf('E130') + 1, 'directly after E130')
	assert.ok(list.indexOf('E131') < list.indexOf('E09'), 'before E09 (own board)')
	assert.match(idx, /^import \{ E131 \} from '\.\/chronozoomnames\.mjs'$/m)
	assert.ok(idx.includes('--only E131 --repeat 3.') && src.includes('--only E131 --repeat 3.'), 'flake gate named')
})

test('every check label names exactly one owner', () => {
	const labels = [...src.matchAll(/t\.(?:check|must)\([^,]+,\s*'([^']+)'/g)].map((m) => m[1])
	assert.ok(labels.length >= 8)
	for (const l of labels) assert.match(l, /^\[[SCBD]\] /, l)
})

test('the laptop fit, the tablet in dark theme, the overview below 25 %, nothing sent', () => {
	assert.match(src, /zoom-fit/)
	assert.match(src, /viewport: TABLET, colorScheme: 'dark'/)
	assert.match(src, /far\.scale < 0\.25 && far\.list\.length === 0/)
	assert.match(src, /serverMap\('alice', board\)\)\.size === n0/)
})

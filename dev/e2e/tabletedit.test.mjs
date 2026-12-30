/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Self-test of E132 (tablets edit with the finger, phones view and vote, factory job 653), no browser, no
 * stack: registered once directly after E131 and before E09 with its flake gate; every check label names exactly
 * one owner; the tablet passes have no fine pointer, the device text is the banner's.
 * Run: node --test 'dev/e2e/*.test.mjs'
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const DIR = path.dirname(fileURLToPath(import.meta.url))
const read = (p) => fs.readFileSync(path.join(DIR, p), 'utf8')
const src = read('scenarios/tabletedit.mjs')

test('index: E132 once, directly after E131, before E09; flake gate named', () => {
	const idx = read('scenarios/index.mjs')
	const list = idx.match(/SCENARIOS = \[([^\]]+)\]/)[1].split(',').map((s) => s.trim())
	assert.equal(list.filter((x) => x === 'E132').length, 1)
	assert.equal(list.indexOf('E132'), list.indexOf('E131') + 1, 'directly after E131')
	assert.ok(list.indexOf('E132') < list.indexOf('E09'), 'before E09 (own board)')
	assert.match(idx, /^import \{ E132 \} from '\.\/tabletedit\.mjs'$/m)
	assert.ok(idx.includes('--only E132 --repeat 3.') && src.includes('--only E132 --repeat 3.'), 'flake gate named')
})

test('every check label names exactly one owner', () => {
	const calls = src.match(/\bt\.(?:check|must)\(/g).length
	const labels = [...src.matchAll(/[`'](\[[A-Z]\] [^`']*)[`']/g)].map((m) => m[1])
	assert.ok(calls >= 12)
	assert.equal(labels.length, calls, 'one label per check')
	for (const l of labels) assert.match(l, /^\[[SCBD]\] /, l)
})

test('no actor of E132 reports a fine pointer; the device text is the banner text', () => {
	assert.doesNotMatch(src, /fine: true/)
	const banner = fs.readFileSync(path.join(DIR, '../../src/components/banner.js'), 'utf8')
	const text = src.match(/E132_DEVICE_TEXT = '([^']+)'/)[1]
	assert.ok(banner.includes(`'${text}'`))
})

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Self-test of E104 (timeline, factory job 291), no browser, no stack:
 * registered once directly after E103 and before E09 with its flake gate;
 * one board, alice and bob; real input for every step of AK7 (the options
 * menu of the frame tool, a click, right clicks and menu entries, typing,
 * drags, the unit button of the context bar, Shift+click); the 3 s of AK7
 * (1); every check label names exactly one owner; the hooks it reads exist.
 * Run: node --test 'dev/e2e/*.test.mjs'
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const DIR = path.dirname(fileURLToPath(import.meta.url))
const read = (p) => fs.readFileSync(path.join(DIR, p), 'utf8')
const src = read('scenarios/timeline.mjs')

test('index: E104 once, directly after E103, before E09; flake gate named', () => {
	const idx = read('scenarios/index.mjs')
	const list = idx.match(/SCENARIOS = \[([^\]]+)\]/)[1].split(',').map((s) => s.trim())
	assert.equal(list.filter((x) => x === 'E104').length, 1)
	assert.equal(list.indexOf('E104'), list.indexOf('E103') + 1, 'directly after E103')
	assert.ok(list.indexOf('E104') < list.indexOf('E09'), 'before E09 (own board)')
	assert.match(idx, /^import \{ E104 \} from '\.\/timeline\.mjs'$/m)
	assert.ok(idx.includes('--only E104 --repeat 3.') && src.includes('--only E104 --repeat 3.'), 'flake gate named')
	assert.match(src, /export const E104 = \{\n\tid: 'E104',/)
	assert.equal((src.match(/\bworld\.board\(/g) || []).length, 1, 'one board')
	assert.equal((src.match(/\bworld\.actor\(/g) || []).length, 2, 'alice and bob')
})

test('E104: real input for every step, the 3 s, the hooks of the app', () => {
	assert.match(src, /\[data-knorke-tool=frame\]'\)\.first\(\)\.click\(\{ button: 'right'/)
	assert.match(src, /\[data-knorke-tool-option=timeline\]/)
	assert.match(src, /const SEEN_MS = 3000/)
	for (const name of ['tl-bar', 'tl-milestone', 'tl-csv', 'connect', 'lane-down']) assert.match(src, new RegExp(`menuItem\\(pa, '${name}'\\)`), name)
	assert.match(src, /keyboard\.type\('Design'\)/)
	assert.match(src, /dragPath\(pa, c3,/)
	assert.match(src, /data-knorke-action=tl-unit\]\[data-knorke-value=day\]/)
	assert.match(src, /keyboard\.down\('Shift'\)/)
	assert.match(src, /waitForEvent\('download'/)
	assert.match(src, /serverMap\('alice', board\)/)
	assert.doesNotMatch(src, /dispatchEvent|dispatch\(/, 'no synthetic events')
	const bar = read('../../src/components/ContextBar.vue')
	for (const hook of ['data-knorke-tl-start', 'data-knorke-action="tl-unit"']) assert.ok(bar.includes(hook), hook)
	assert.ok(read('../../src/scene/SceneManager.js').includes('timelines:'), 'scene().timelines')
})

test('E104: every check label starts with exactly one owner; waits only from Node', () => {
	const labels = [...src.matchAll(/t\.(?:check|must)\([^\n]*?'(\[[A-Z]\][^']*)'/g)].map((m) => m[1])
	assert.ok(labels.length >= 20, 'labels found: ' + labels.length)
	for (const l of labels) assert.match(l, /^\[[SCBD]\] /, l)
	assert.doesNotMatch(src, /waitForFunction/)
})

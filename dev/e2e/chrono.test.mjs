/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Self-test of E112 (chronology, factory job 509), no browser, no stack:
 * registered once directly after E111 and before E09 with its flake gate;
 * one board, alice and bob; real input for every step of AK7 (the options
 * menu of the frame tool, a click, right clicks and menu entries, typing,
 * a drag, the date fields of the context bar, Ctrl+Z); the 3 s of AK7 (1);
 * every check label names exactly one owner; the hooks it reads exist.
 * Run: node --test 'dev/e2e/*.test.mjs'
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const DIR = path.dirname(fileURLToPath(import.meta.url))
const read = (p) => fs.readFileSync(path.join(DIR, p), 'utf8')
const src = read('scenarios/chrono.mjs')

test('index: E112 once, directly after E111, before E09; flake gate named', () => {
	const idx = read('scenarios/index.mjs')
	const list = idx.match(/SCENARIOS = \[([^\]]+)\]/)[1].split(',').map((s) => s.trim())
	assert.equal(list.filter((x) => x === 'E112').length, 1)
	assert.equal(list.indexOf('E112'), list.indexOf('E111') + 1, 'directly after E111')
	assert.ok(list.indexOf('E112') < list.indexOf('E09'), 'before E09 (own board)')
	assert.match(idx, /^import \{ E112 \} from '\.\/chrono\.mjs'$/m)
	assert.ok(idx.includes('--only E112 --repeat 3.') && src.includes('--only E112 --repeat 3.'), 'flake gate named')
	assert.match(src, /export const E112 = \{\n\tid: 'E112',/)
	assert.equal((src.match(/\bworld\.board\(/g) || []).length, 1, 'one board')
	assert.equal((src.match(/\bworld\.actor\(/g) || []).length, 3, 'alice and bob; (job 639) carol on a phone')
})

test('E112: real input for every step, the 3 s, the hooks of the app', () => {
	assert.match(src, /\[data-knorke-tool=frame\]'\)\.first\(\)\.click\(\{ button: 'right'/)
	assert.match(src, /\[data-knorke-tool-option=chrono\]/)
	assert.match(src, /const SEEN_MS = 3000/)
	for (const name of ['ch-event', 'ch-period', 'ch-log']) assert.match(src, new RegExp(`menuItem\\(pa, '${name}'\\)`), name)
	assert.match(src, /keyboard\.type\('Mauerfall'\)/)
	// (job 530) a typed full date on the line (one before its start makes the line grow there)
	assert.match(src, /const D1 = `\$\{Y0 \+ 1\}-11-09`/)
	assert.match(src, /typeDate\(pa, F, E1, 'at', D1\)/)
	assert.match(src, /typeDate\(pa, F, E3, 'at', '65 Mio\. v\. Chr\.'\)/)
	assert.match(src, /typeDate\(pa, F, E1, 'at', '2030'\)/, 'job 513: a date after the reference')
	assert.match(src, /keyboard\.press\('Delete'\)/)
	assert.match(src, /dragPath\(pa, c3,/)
	assert.match(src, /keyboard\.press\('Control\+z'\)/)
	assert.match(src, /waitForEvent\('download'/)
	assert.match(src, /serverMap\('alice', board\)/)
	assert.doesNotMatch(src, /dispatchEvent|dispatch\(/, 'no synthetic events')
	const bar = read('../../src/components/ContextBar.vue')
	for (const hook of ["'data-knorke-ch-' + f", 'data-knorke-ch-start', 'data-knorke-ch-ref']) assert.ok(bar.includes(hook), hook)
	assert.ok(read('../../src/scene/SceneManager.js').includes('chronos:'), 'scene().chronos')
})

test('E112: every check label starts with exactly one owner; waits only from Node', () => {
	const labels = [...src.matchAll(/t\.(?:check|must)\([^\n]*?'(\[[A-Z]\][^']*)'/g)].map((m) => m[1])
	assert.ok(labels.length >= 20, 'labels found: ' + labels.length)
	for (const l of labels) assert.match(l, /^\[[SCBD]\] /, l)
	assert.doesNotMatch(src, /waitForFunction/)
})

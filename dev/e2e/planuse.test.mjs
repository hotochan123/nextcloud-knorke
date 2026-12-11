/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Self-test of E113 (using a project plan, factory job 526), no browser, no
 * stack: registered once directly after E112 and before E09 with its flake
 * gate; one board, alice alone; real input (a drag, typing, a handle drag,
 * the progress field, keys), no right click; every check label names
 * exactly one owner.
 * Run: node --test 'dev/e2e/*.test.mjs'
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const DIR = path.dirname(fileURLToPath(import.meta.url))
const read = (p) => fs.readFileSync(path.join(DIR, p), 'utf8')
const src = read('scenarios/planuse.mjs')

test('index: E113 once, directly after E112, before E09; flake gate named', () => {
	const idx = read('scenarios/index.mjs')
	const list = idx.match(/SCENARIOS = \[([^\]]+)\]/)[1].split(',').map((s) => s.trim())
	assert.equal(list.filter((x) => x === 'E113').length, 1)
	assert.equal(list.indexOf('E113'), list.indexOf('E112') + 1, 'directly after E112')
	assert.ok(list.indexOf('E113') < list.indexOf('E09'), 'before E09 (own board)')
	assert.match(idx, /^import \{ E113 \} from '\.\/planuse\.mjs'$/m)
	assert.ok(idx.includes('--only E113 --repeat 3.') && src.includes('--only E113 --repeat 3.'), 'flake gate named')
	assert.match(src, /export const E113 = \{\n\tid: 'E113',/)
	assert.equal((src.match(/\bworld\.board\(/g) || []).length, 1, 'one board')
	assert.equal((src.match(/\bworld\.actor\(/g) || []).length, 1, 'alice alone')
})

test('E113: real input, no right click, one owner per check label', () => {
	assert.match(src, /dragPath\(pa, from, to/)
	assert.match(src, /keyboard\.press\('b'\)/)
	assert.match(src, /keyboard\.press\('m'\)/)
	assert.match(src, /input\[data-knorke-tl-progress\]/)
	assert.ok(!/button: 'right'/.test(src) && !/mouse\.click\([^)]*right/.test(src), 'no right click at all (AK10)')
	const labels = [...src.matchAll(/'\[([A-Z]+)\] \(\d\)/g)].map((m) => m[1])
	assert.equal(labels.length, (src.match(/\bt\.(?:check|must)\(/g) || []).length, 'one label per check')
	for (const o of labels) assert.match(o, /^[SCBD]$/, o)
})

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Self-test of E114 (using a chronology, factory job 530), no browser, no
 * stack: registered once directly after E113 and before E09 with its flake
 * gate; one board, alice alone; real input (clicks and a drag on the line,
 * an end's button, an upload, keys), no right click; every check label
 * names exactly one owner.
 * Run: node --test 'dev/e2e/*.test.mjs'
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const DIR = path.dirname(fileURLToPath(import.meta.url))
const read = (p) => fs.readFileSync(path.join(DIR, p), 'utf8')
const src = read('scenarios/chronouse.mjs')

test('index: E114 once, directly after E113, before E09; flake gate named', () => {
	const idx = read('scenarios/index.mjs')
	const list = idx.match(/SCENARIOS = \[([^\]]+)\]/)[1].split(',').map((s) => s.trim())
	assert.equal(list.filter((x) => x === 'E114').length, 1)
	assert.equal(list.indexOf('E114'), list.indexOf('E113') + 1, 'directly after E113')
	assert.ok(list.indexOf('E114') < list.indexOf('E09'), 'before E09 (own board)')
	assert.match(idx, /^import \{ E114 \} from '\.\/chronouse\.mjs'$/m)
	assert.ok(idx.includes('--only E114 --repeat 3.') && src.includes('--only E114 --repeat 3.'), 'flake gate named')
	assert.match(src, /export const E114 = \{\n\tid: 'E114',/)
	assert.equal((src.match(/\bworld\.board\(/g) || []).length, 1, 'one board')
	assert.equal((src.match(/\bworld\.actor\(/g) || []).length, 1, 'alice alone')
})

test('E114: real input, no right click, one owner per check label', () => {
	assert.match(src, /dragPath\(pa, from, to/)
	assert.match(src, /keyboard\.press\('e'\)/)
	assert.match(src, /keyboard\.press\('r'\)/)
	assert.match(src, /input\[data-knorke-ch-upload\]/)
	assert.match(src, /chronoUi\?\.ends/)
	assert.ok(!/button: 'right'/.test(src) && !/mouse\.click\([^)]*right/.test(src), 'no right click at all (AK10)')
	const labels = [...src.matchAll(/'\[([A-Z]+)\] \(\d\)/g)].map((m) => m[1])
	assert.equal(labels.length, (src.match(/\bt\.(?:check|must)\(/g) || []).length, 'one label per check')
	for (const o of labels) assert.match(o, /^[SCBD]$/, o)
})

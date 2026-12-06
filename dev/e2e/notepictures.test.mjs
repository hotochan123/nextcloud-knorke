/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Self-test of E105 (notes as pictures, factory job 292), no browser, no
 * stack: registered once after E104 and before E09 with its flake gate; one
 * board of its own, alice (a second page at DPR 1.5); real clicks and keys, no synthetic events;
 * the hooks it reads exist in the app.
 * Run: node --test 'dev/e2e/*.test.mjs'
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const DIR = path.dirname(fileURLToPath(import.meta.url))
const read = (p) => fs.readFileSync(path.join(DIR, p), 'utf8')
const src = read('scenarios/notepictures.mjs')

test('index: E105 once, after E104, before E09; flake gate named', () => {
	const idx = read('scenarios/index.mjs')
	const list = idx.match(/SCENARIOS = \[([^\]]+)\]/)[1].split(',').map((s) => s.trim())
	assert.equal(list.filter((x) => x === 'E105').length, 1)
	assert.equal(list.indexOf('E105'), list.indexOf('E104') + 1, 'directly after E104')
	assert.ok(list.indexOf('E105') < list.indexOf('E09'), 'before E09 (own board)')
	assert.match(idx, /^import \{ E105 \} from '\.\/notepictures\.mjs'$/m)
	assert.ok(idx.includes('--only E105 --repeat 3.'), 'flake gate named')
	assert.match(src, /export const E105 = \{\n\tid: 'E105',/)
	assert.equal((src.match(/\bworld\.board\(/g) || []).length, 1, 'one board')
	assert.equal((src.match(/\bworld\.actor\(/g) || []).length, 2, 'alice, on a second page at DPR 1.5')
})

test('E105: real clicks and keys, no synthetic events; the app has the hooks it reads', () => {
	for (const k of ["'ControlOrMeta+a'", "'Escape'", '.dblclick(']) assert.ok(src.includes(k), k)
	assert.doesNotMatch(src, /dispatchEvent|dispatch\(/, 'no synthetic events')
	const debug = read('../../src/board/debug.js')
	assert.match(debug, /\t\tnotePicture\(id, on\) \{/)
	assert.match(debug, /r\.setNotePictures\(on === true\)\s+r\.flushDraws\(\)/)
	assert.match(src, /k\.notePicture\(i, false\)[\s\S]*k\.notePicture\(i, true\)/, 'pictures back on after the comparison')
	assert.match(read('../../src/scene/KonvaRenderer.js'), /\thasNotePicture\(id\) \{/)
	for (const m of src.match(/'\[[SUDB]\][^']*'/g) ?? []) assert.match(m, /^'\[[SUDB]\] /, 'one owner per label')
})

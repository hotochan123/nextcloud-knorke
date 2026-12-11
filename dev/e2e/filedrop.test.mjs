/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Self-test of E121 (a dropped picture file never opens a new tab, factory
 * job 623), no browser, no stack: registered once directly after E120 and
 * before E09 with its flake gate; one board, alice alone; the drag is a
 * DragEvent with a File; every check label names exactly one owner.
 * Run: node --test 'dev/e2e/*.test.mjs'
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const DIR = path.dirname(fileURLToPath(import.meta.url))
const read = (p) => fs.readFileSync(path.join(DIR, p), 'utf8')
const src = read('scenarios/filedrop.mjs')

test('index: E121 once, directly after E120, before E09; flake gate named', () => {
	const idx = read('scenarios/index.mjs')
	const list = idx.match(/SCENARIOS = \[([^\]]+)\]/)[1].split(',').map((s) => s.trim())
	assert.equal(list.filter((x) => x === 'E121').length, 1)
	assert.equal(list.indexOf('E121'), list.indexOf('E120') + 1, 'directly after E120')
	assert.ok(list.indexOf('E121') < list.indexOf('E09'), 'before E09 (own board)')
	assert.match(idx, /^import \{ E121 \} from '\.\/filedrop\.mjs'$/m)
	assert.ok(idx.includes('--only E121 --repeat 3.') && src.includes('--only E121 --repeat 3.'), 'flake gate named')
	assert.match(src, /export const E121 = \{\n\tid: 'E121',/)
	assert.equal((src.match(/\bworld\.board\(/g) || []).length, 1, 'one board')
	assert.equal((src.match(/\bworld\.actor\(/g) || []).length, 1, 'alice alone')
})

test('E121: a DragEvent with a File on the element at the point; the notice by its hook; one owner per check label', () => {
	assert.match(src, /new DragEvent\(ty, \{ bubbles: true, cancelable: true/)
	assert.match(src, /dt\.items\.add\(new File\(/)
	assert.match(src, /document\.elementFromPoint\(cx, cy\)/)
	assert.match(src, /\[data-knorke-toast=file-drop-nowhere\]/)
	assert.match(src, /chronoUi\?\.field/)
	const labels = [...src.matchAll(/'\[([A-Z]+)\] (?:\(\d\) )?/g)].map((m) => m[1])
	assert.equal(labels.length, (src.match(/\bt\.(?:check|must)\(/g) || []).length, 'one label per check')
	for (const o of labels) assert.match(o, /^[SCBD]$/, o)
})

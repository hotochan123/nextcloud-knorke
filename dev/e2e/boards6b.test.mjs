/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Self-test of E117 (the test boards of design round 6b, factory job 545),
 * no browser, no stack: registered once directly after E116 and before E09
 * with its flake gate; three boards seeded from the fixture with fresh ids;
 * one actor; every check label names exactly one owner.
 * Run: node --test 'dev/e2e/*.test.mjs'
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const DIR = path.dirname(fileURLToPath(import.meta.url))
const read = (p) => fs.readFileSync(path.join(DIR, p), 'utf8')
const src = read('scenarios/boards6b.mjs')

test('index: E117 once, directly after E116, before E09; flake gate named', () => {
	const idx = read('scenarios/index.mjs')
	const list = idx.match(/SCENARIOS = \[([^\]]+)\]/)[1].split(',').map((s) => s.trim())
	assert.equal(list.filter((x) => x === 'E117').length, 1)
	assert.equal(list.indexOf('E117'), list.indexOf('E116') + 1, 'directly after E116')
	assert.ok(list.indexOf('E117') < list.indexOf('E09'), 'before E09 (own boards)')
	assert.match(idx, /^import \{ E117 \} from '\.\/boards6b\.mjs'$/m)
	assert.ok(idx.includes('--only E117 --repeat 3.') && src.includes('--only E117 --repeat 3.'), 'flake gate named')
	assert.match(src, /export const E117 = \{\n\tid: 'E117',/)
})

test('E117: the boards of the fixture with fresh ids, one actor, the anchors from scene().chronos, one owner per check label', async () => {
	assert.match(src, /'fixtures', 'boards6b\.json'/)
	assert.match(src, /const built = freshIds\(spec\)/)
	assert.match(src, /new Map\(b\.ops\.map\(\(o\) => \[o\.id, ulid\(\)\]\)\)/)
	assert.match(src, /seedOps\('alice', board, built\.ops\)/)
	assert.equal((src.match(/\bworld\.actor\(/g) || []).length, 1)
	assert.match(src, /ch\.anchors/)
	assert.doesNotMatch(src, /dispatchEvent|dispatch\(/, 'no synthetic events')
	const labels = [...src.matchAll(/[`']\[([A-Z]+)\] \((?:\$\{step\}|4)\)/g)].map((m) => m[1])
	assert.equal(labels.length, (src.match(/\bt\.(?:check|must)\(/g) || []).length, 'one label per check')
	for (const o of labels) assert.match(o, /^[SCBD]$/, o)
	// the snapshot: three boards; the fixture gives fresh ids when asked
	const snap = JSON.parse(read('fixtures/boards6b.json'))
	assert.deepEqual(snap.boards.map((b) => b.title), ['Deutsche Geschichte seit 1945', 'Herbst 1989', 'Website-Relaunch'])
	assert.ok(snap.boards.every((b) => b.ops.every((o) => /^[0-9A-Z]{26}$/.test(o.id))), 'ids freshIds can find')
	const { BOARDS_6B } = await import('./fixtures/boards6b.mjs')
	assert.deepEqual(BOARDS_6B.map((b) => b.title), ['Deutsche Geschichte seit 1945', 'Herbst 1989', 'Website-Relaunch'])
	let n = 0
	const ids = BOARDS_6B[1].build({ id: () => 'X' + String(++n).padStart(25, '0') }).ops.map((o) => o.id)
	assert.equal(new Set(ids).size, ids.length)
	assert.ok(ids.every((i) => i.startsWith('X')))
})

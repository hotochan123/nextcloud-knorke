/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Self-test of E139 (factory job 781), no browser, no stack: registered once
 * directly after E138 and before E09 with its flake gate; it scrolls only by
 * the wheel or a finger's swipe; every check label names one owner.
 * Run: node --test 'dev/e2e/*.test.mjs'
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const DIR = path.dirname(fileURLToPath(import.meta.url))
const read = (p) => fs.readFileSync(path.join(DIR, p), 'utf8')
const src = read('scenarios/wholecontrols.mjs')

test('index: E139 once per device, directly after E138, before E09; flake gate named', () => {
	const idx = read('scenarios/index.mjs')
	const list = idx.match(/SCENARIOS = \[([^\]]+)\]/)[1].split(',').map((s) => s.trim())
	assert.deepEqual(list.slice(list.indexOf('E138_PHONE'), list.indexOf('E138_PHONE') + 5), ['E138_PHONE', 'E139', 'E139_TABLET', 'E139_PHONE', 'E09'])
	assert.equal(list.filter((x) => x === 'E139').length, 1)
	assert.ok(idx.includes('--only E139 --repeat 3.') && src.includes('--only E139 --repeat 3.'))
	assert.equal((src.match(/\bworld\.board\(/g) || []).length, 1, 'one board per case')
})

test('E139 scrolls only as a person does and names one owner per check', () => {
	assert.ok(!/scrollIntoView|\.scroll(Top|Left)\s*=[^=]|\.scroll(To|By)\(/.test(src))
	const labels = [...src.matchAll(/'\[([A-Z]+)\] \(\d+\)/g)].map((m) => m[1])
	assert.equal(labels.length, (src.match(/\bt\.(?:check|must)\(/g) || []).length, 'one label per check')
	for (const o of labels) assert.match(o, /^[CBD]$/, o)
})

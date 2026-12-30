/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Self-test of E138 (the time views reached the way a person scrolls,
 * factory job 674), no browser, no stack: registered once directly after
 * E137 with its flake gate; it gets to a control only by the
 * wheel or a finger swipe (no scrollIntoView, no scrollTop/scrollLeft =, no
 * locator click, tap or focus); it measures with IntersectionObserver and
 * elementFromPoint; laptop, tablet and phone, light and dark; every check
 * label names exactly one owner.
 * Run: node --test 'dev/e2e/*.test.mjs'
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const DIR = path.dirname(fileURLToPath(import.meta.url))
const read = (p) => fs.readFileSync(path.join(DIR, p), 'utf8')
const src = read('scenarios/timereach.mjs')
const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

test('index: E138 once, directly after E137, one case per device; flake gate named', () => {
	const idx = read('scenarios/index.mjs')
	const list = idx.match(/SCENARIOS = \[([^\]]+)\]/)[1].split(',').map((s) => s.trim())
	assert.equal(list.filter((x) => x === 'E138').length, 1)
	assert.equal(list.indexOf('E138'), list.indexOf('E137') + 1, 'directly after E137')
	assert.deepEqual(list.slice(list.indexOf('E138'), list.indexOf('E138') + 4), ['E138', 'E138_TABLET', 'E138_PHONE', 'E139'], 'one case per device')
	assert.match(idx, /^import \{ E138, E138_TABLET, E138_PHONE \} from '\.\/timereach\.mjs'$/m)
	assert.ok(idx.includes('--only E138 --repeat 3.') && src.includes('--only E138 --repeat 3.'), 'flake gate named')
	assert.match(src, /^export const E138 = reachPass\('Laptop'\)\nexport const E138_TABLET = reachPass\('Tablet', TABLET\)\nexport const E138_PHONE = reachPass\('Telefon', PHONE\)$/m)
	assert.equal((src.match(/\bworld\.board\(/g) || []).length, 1, 'one board per case')
})

test('E138 scrolls only as a person does', () => {
	assert.ok(!/scrollIntoView/.test(code), 'no scrollIntoView*')
	assert.ok(!/\.scroll(Top|Left)\s*=[^=]/.test(code), 'no scrollTop/scrollLeft =')
	assert.ok(!/\.scroll(To|By)\(/.test(code), 'no scrollTo/scrollBy')
	assert.ok(!/locator\([^)]*\)[^\n]*\.(click|tap|focus|hover)\(/.test(code), 'no locator click, tap, focus or hover')
	assert.ok(!/\.(click|tap|focus)\(\s*\{/.test(code), 'no locator click/tap/focus with options')
	assert.match(code, /mouse\.wheel\(/)
	assert.match(code, /type: 'touchMove'/)
	assert.match(code, /IntersectionObserver/)
	assert.match(code, /intersectionRatio/)
	assert.match(code, /elementFromPoint/)
})

test('E138: laptop, tablet and phone, each light and dark, the finger through CDP', () => {
	for (const v of ['LAPTOP', 'TABLET', 'PHONE']) {
		for (const s of ['light', 'dark']) assert.match(src, new RegExp(`viewport: ${v}, touch: (true|false), scheme: '${s}'`), `${v} ${s}`)
	}
	assert.match(src, /colorScheme: run\.scheme/)
	assert.match(src, /viewport: TABLET, touch: true/)
	assert.match(src, /viewport: PHONE, touch: true/)
	assert.match(src, /Input\.dispatchTouchEvent/)
	assert.ok(!/sleep\(\s*(?:[5-9]\d\d|\d{4,})/.test(src), 'no press held 500 ms or longer')
})

test('E138: one owner per check label', () => {
	const labels = [...src.matchAll(/[`'"]\[([A-Z]+)\] \(\d+[a-z]?\)/g)].map((m) => m[1])
	assert.equal(labels.length, (src.match(/\bt\.(?:check|must)\(/g) || []).length, 'one label per check')
	for (const o of labels) assert.match(o, /^[SCBD]$/, o)
})

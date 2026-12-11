/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 594: src/ has no import cycle, and the values of project plan and
 * chronology that were kept twice stay what they were:
 * - AK1 the static imports and re-exports of every .js and .vue file under src/
 *   form no cycle beyond the allowed list; the finder itself reports a cycle
 * - AK2 the merged values and functions are the ones from before
 * - AK3 each of them is defined once, in its one file
 * - AK4 the unused exports of chrono.js and chronoEdit.js are gone
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as aiChangeBase from '../../../src/board/aiChangeBase.js'
import { aiMessage } from '../../../src/board/sessionAi.js'
import * as chrono from '../../../src/model/chrono.js'
import * as chronoEdit from '../../../src/model/chronoEdit.js'
import { BAR_W_MAX, BAR_W_MIN } from '../../../src/model/planEdit.js'
import { FLAG_H, FLAG_SIZE, lineWidth } from '../../../src/model/planView.js'
import * as text from '../../../src/model/text.js'
import { localToday as tlToday } from '../../../src/model/timeline.js'
import { TOUCH_HIT_PX } from '../../../src/model/tokens.js'

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../../../src')
/** The cycles that may exist, each as its sorted files relative to src/: none (job 594 broke the two there were). */
const ALLOWED = []

/** @return {Array<string>} every .js and .vue file under dir */
function sources(dir) {
	const out = []
	for (const e of readdirSync(dir, { withFileTypes: true })) {
		const p = join(dir, e.name)
		if (e.isDirectory()) out.push(...sources(p))
		else if (/\.(js|vue)$/.test(e.name)) out.push(p)
	}
	return out
}

/** The relative static imports and re-exports of a source text (a dynamic import() loads a part later and does not count). */
const IMPORT_RE = /(?:^|[\n;])[ \t]*(?:import|export)\s+(?:[^'"()]*?\sfrom\s+)?['"](\.{1,2}\/[^'"]+)['"]/g

/**
 * @param {Map<string, Array<string>>} graph file → the files it imports
 * @return {Array<Array<string>>} its cycles: the strongly connected components of more than one file, and a file importing itself; each sorted
 */
function cycles(graph) {
	let n = 0
	const index = new Map(), low = new Map(), stack = [], on = new Set(), out = []
	const visit = (v) => {
		index.set(v, n); low.set(v, n); n++
		stack.push(v); on.add(v)
		for (const w of graph.get(v) ?? []) {
			if (!index.has(w)) { visit(w); low.set(v, Math.min(low.get(v), low.get(w))) } else if (on.has(w)) low.set(v, Math.min(low.get(v), index.get(w)))
		}
		if (low.get(v) !== index.get(v)) return
		const c = []
		let w
		do { w = stack.pop(); on.delete(w); c.push(w) } while (w !== v)
		if (c.length > 1 || (graph.get(v) ?? []).includes(v)) out.push(c.sort())
	}
	for (const v of graph.keys()) if (!index.has(v)) visit(v)
	return out.sort((a, b) => (a[0] < b[0] ? -1 : 1))
}

/** @return {{graph: Map<string, Array<string>>, missing: Array<string>}} the import graph of src/, files relative to it */
function srcGraph() {
	const graph = new Map(), missing = []
	for (const f of sources(SRC)) {
		const to = new Set()
		for (const m of readFileSync(f, 'utf8').matchAll(IMPORT_RE)) {
			const p = resolve(dirname(f), m[1])
			if (existsSync(p)) to.add(relative(SRC, p))
			else missing.push(relative(SRC, f) + ' → ' + m[1])
		}
		graph.set(relative(SRC, f), [...to])
	}
	return { graph, missing }
}

test('AK1 the finder reports a cycle of three, a self import, and nothing else', () => {
	const g = new Map([['a', ['b', 'd']], ['b', ['c']], ['c', ['a']], ['d', ['e']], ['e', []], ['s', ['s', 'e']]])
	assert.deepEqual(cycles(g), [['a', 'b', 'c'], ['s']])
	assert.deepEqual(cycles(new Map([['a', ['b']], ['b', []]])), [])
})

test('AK1 the reader sees imports, re-exports and side-effect imports, not a dynamic import()', () => {
	const text = "import { a } from './a.js'\nimport {\n\tb,\n} from '../b.js'\nexport { c } from './c.js'\nexport * from './d.js'\nimport './e.js'\nconst f = () => import('./f.js')\nimport g from 'pkg'\n"
	assert.deepEqual([...text.matchAll(IMPORT_RE)].map((m) => m[1]), ['./a.js', '../b.js', './c.js', './d.js', './e.js'])
})

test('AK1 src/ has no import cycle beyond the allowed list, and every relative import resolves', () => {
	const { graph, missing } = srcGraph()
	assert.ok(graph.size > 200, 'the sources were read')
	assert.deepEqual(missing, [])
	assert.deepEqual(cycles(graph), [...ALLOWED].sort((a, b) => (a[0] < b[0] ? -1 : 1)))
})

test('AK2 the merged values and functions stay the same', () => {
	assert.equal(chrono.DAY, 86400000)
	assert.equal(tlToday, chrono.localToday)
	assert.equal(tlToday(new Date(2026, 10, 4, 12)), '2026-11-04')
	assert.equal(TOUCH_HIT_PX, 44)
	assert.equal(lineWidth, text.lineWidth)
	assert.equal(aiMessage, aiChangeBase.aiMessage)
	assert.deepEqual([BAR_W_MIN, BAR_W_MAX], [10, 20000])
	assert.deepEqual([FLAG_H, FLAG_SIZE], [20, 12])
	assert.equal(lineWidth('Projektplan 2026', 12), 96)
	assert.equal(lineWidth('', 12), 0)
	assert.equal(aiMessage('ai_cancelled'), null)
	assert.equal(aiMessage('ai_limit', { max: 3 }), 'You have used your 3 AI tasks for today.')
	assert.equal(aiMessage(''), 'The AI could not finish. Try again later.')
})

test('AK3 each merged value and function is defined once, in its one file', () => {
	const where = {
		'const DAY =': 'model/chrono.js',
		'function localToday(': 'model/chrono.js',
		'const BAR_W_MIN =': 'model/planEdit.js',
		'const BAR_W_MAX =': 'model/planEdit.js',
		'const FLAG_H =': 'model/planView.js',
		'const FLAG_SIZE =': 'model/planView.js',
		'const TOUCH_HIT_PX =': 'model/tokens.js',
		'function lineWidth(': 'model/text.js',
		'function aiMessage(': 'board/aiChangeBase.js',
	}
	const found = Object.fromEntries(Object.keys(where).map((k) => [k, []]))
	for (const f of sources(SRC)) {
		const s = readFileSync(f, 'utf8')
		for (const k of Object.keys(where)) for (let i = s.indexOf(k); i >= 0; i = s.indexOf(k, i + 1)) found[k].push(relative(SRC, f))
	}
	assert.deepEqual(found, Object.fromEntries(Object.entries(where).map(([k, f]) => [k, [f]])))
})

test('AK4 the unused exports are gone', () => {
	for (const k of ['CH_CARD_H', 'CH_BAND_H', 'CH_BAND_GAP', 'CH_DISPLAYS', 'CH_SIDES']) assert.equal(k in chrono, false, k)
	assert.equal('catList' in chronoEdit, false)
	assert.equal(typeof chrono.CH_CARD_W, 'number', 'the namespace is the real one')
})

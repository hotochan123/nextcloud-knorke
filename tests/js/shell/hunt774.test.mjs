/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Bughunt job 774, windows and bars: each test names its find (F<n>) and fails without its fix.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { withRetry } from '../../../build/retry-import.mjs'
import { barGroups } from '../../../src/components/contextbar.js'
import { aiPreview, labelRows } from '../../../src/components/aiPreview.js'
import { draftOf, keepDraft } from '../../../src/components/processDraft.js'

test('F33 an unfinished process text waits for the next opening of the same diagram, until it is applied', () => {
	keepDraft(['b', 'a'], 'half')
	assert.equal(draftOf(['a', 'b']), 'half')
	assert.equal(draftOf(null), null, 'a new diagram has its own')
	keepDraft(['a', 'b'], null)
	assert.equal(draftOf(['a', 'b']), null)
	keepDraft(null, 'new one')
	assert.equal(draftOf(null), 'new one')
	keepDraft(null, null)
})

test('F36 texts of a preview wrap inside their boxes; too many lines end in "…"', () => {
	const rows = labelRows({ label: 'Antrag in der Liste suchen', x: 0, y: 0, w: 140, h: 80 })
	assert.deepEqual(rows.map((x) => x.text), ['Antrag in der', 'Liste suchen'])
	assert.equal((rows[0].y + rows[1].y) / 2, 40, 'around the middle')
	const slim = labelRows({ label: 'Genug Tage übrig hier?', x: 0, y: 0, w: 100, h: 60, slim: true })
	assert.equal(slim.length, 1)
	assert.match(slim[0].text, /…$/)
	const p = aiPreview({ nodes: [{ type: 'decision', text: 'A' }, { type: 'step', text: 'B' }], edges: [{ from: 0, to: 1, label: 'yes' }, { from: 0, to: 1, label: 'no' }] }, 'flowchart')
	assert.equal(new Set(p.lines).size, 2, 'two arrows between the same boxes are two lines')
	assert.deepEqual(p.labels.map((l) => l.text), ['yes', 'no'])
	assert.notDeepEqual([p.labels[0].x, p.labels[0].y], [p.labels[1].x, p.labels[1].y])
})

test('F51 a chunk that failed to load is asked for again under another address', () => {
	const code = withRetry('a=()=>import("./share-CNEy20Yr.chunk.mjs"),b=()=>import("./ai-x.chunk.mjs").then(s=>s.A);import"./vendor.chunk.mjs"')
	assert.equal(code, 'a=()=>import("./share-CNEy20Yr.chunk.mjs").catch(()=>import("./share-CNEy20Yr.chunk.mjs?r="+(Date.now()/1e4|0))),b=()=>import("./ai-x.chunk.mjs").catch(()=>import("./ai-x.chunk.mjs?r="+(Date.now()/1e4|0))).then(s=>s.A);import"./vendor.chunk.mjs"')
})

test('F35 a card of an org chart has "Role" in the bar, a mind map node has not', () => {
	const sel = (layout) => ({ version: 2, count: 1, ids: ['a'], types: ['mindmap'], mindmap: { id: 'a', layout, locked: false, node: { key: 'n1', root: false, color: null, shape: 'rect', kids: 0, folded: false } } })
	assert.ok(barGroups(sel('org')).flat().includes('mm-role'))
	assert.equal(barGroups(sel('both')).flat().includes('mm-role'), false)
})

test('F25 "Add reaction", "Comment" and "Tags" say that their field is open', () => {
	const bar = readFileSync(new URL('../../../src/components/ContextBar.vue', import.meta.url), 'utf8')
	for (const f of ['react', 'comment', 'tags']) {
		assert.ok(bar.includes(`:aria-expanded="openField === '${f}' ? 'true' : 'false'"`), f)
	}
})

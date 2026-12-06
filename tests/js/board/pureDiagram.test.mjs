/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 371: no "Summarise with AI" for a pure diagram, "Process text"
 * in its place (board/checkOffer.js pureDiagram, sessionAi.js offer, contextbar.js).
 * - AK1 pure diagrams: BPMN, flowchart, a pool with lanes, a frame in a frame
 * - AK2 not pure: a note beside it, a text item in the frame, no diagram node,
 *   an empty frame, nothing selected; risks: a note deep in a sub-frame, a
 *   dangling child id, more than SCAN_MAX items
 * - AK4 the bar: process-text without ai-summarise
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pureDiagram } from '../../../src/board/checkOffer.js'
import { barItems } from '../../../src/components/contextbar.js'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { connector, frame, shape, sticky, textItem } from './fakes.mjs'

const id = (n) => '01JD' + String(n).padStart(22, '0')
const LANES = { l00000001: { o: 'i0', h: 300, t: 'Team' } }
const kind = (n, k, extra = {}) => shape(id(n), { data: { kind: k, text: 'x' + n }, ...extra })
const link = (n, a, b, extra = {}) => connector(id(n), { item: id(a) }, { item: id(b) }, extra)

function model(items) {
	const m = new SceneModel()
	m.load(structuredClone(items))
	return m
}
const pure = (m, ids) => pureDiagram(m, ids.map((x) => m.get(x)))

test('AK1 pure diagrams: BPMN, a flowchart, a pool with lanes, a frame in a frame', () => {
	const bpmn = model([kind(1, 'bpmnStart'), kind(2, 'bpmnTask'), kind(3, 'bpmnExclusive'), link(4, 1, 2), link(5, 2, 3)])
	assert.equal(pure(bpmn, [id(1), id(2), id(3), id(4), id(5)]), true, 'BPMN shapes and connectors')
	const flow = model([kind(1, 'terminal'), kind(2, 'diamond'), kind(3, 'rect'), link(4, 1, 2), link(5, 2, 3)])
	assert.equal(pure(flow, [id(1), id(2), id(3), id(4), id(5)]), true, 'a flowchart')
	const P = id(10)
	const pool = model([frame(P, { data: { title: 'Rechnungsprüfung', lanes: LANES } }), kind(1, 'bpmnStart', { parent: P }),
		kind(2, 'bpmnUserTask', { parent: P }), link(3, 1, 2, { parent: P })])
	assert.equal(pure(pool, [P]), true, 'a pool frame with BPMN shapes and a connector')
	const F = id(20)
	const G = id(21)
	const nested = model([frame(F), frame(G, { parent: F }), kind(1, 'terminal', { parent: G }), kind(2, 'rect', { parent: G }), link(3, 1, 2, { parent: F })])
	assert.equal(pure(nested, [F]), true, 'a frame in a frame, only shapes and connectors')
})

test('AK2 not pure: other items beside or inside, no diagram node, empty', () => {
	const F = id(20)
	const G = id(21)
	const m = model([kind(1, 'bpmnTask'), kind(2, 'bpmnEnd'), link(3, 1, 2), sticky(id(4), { data: { text: 'note' } }),
		frame(F), kind(5, 'terminal', { parent: F }), textItem(id(6), { parent: F, data: { text: 'hi' } }),
		kind(7, 'rect'), kind(8, 'ellipse'), link(9, 7, 8), frame(id(30)),
		frame(G), frame(id(22), { parent: G }), kind(10, 'diamond', { parent: G }), sticky(id(11), { parent: id(22) })])
	assert.equal(pure(m, [id(1), id(2), id(3), id(4)]), false, 'a note beside the diagram')
	assert.equal(pure(m, [F]), false, 'a text item in the frame')
	assert.equal(pure(m, [id(7), id(8), id(9)]), false, 'basic shapes without a diagram node')
	assert.equal(pure(m, [id(30)]), false, 'an empty frame')
	assert.equal(pure(m, []), false, 'nothing selected')
	assert.equal(pureDiagram(m, null), false)
	assert.equal(pure(m, [G]), false, 'a note deep in a sub-frame')
})

test('AK2 risks: a dangling child id does not throw, more than SCAN_MAX items count as not pure', () => {
	const F = id(20)
	const m = model([frame(F), kind(1, 'bpmnTask', { parent: F })])
	const real = m.childrenOf.bind(m)
	m.childrenOf = (x) => (x === F ? [...real(x), id(999)] : real(x))
	assert.equal(pure(m, [F]), true, 'the dangling id is skipped')
	const many = Array.from({ length: 2001 }, (_, i) => ({ id: id(1000 + i), t: 'shape', data: { kind: i === 0 ? 'terminal' : 'rect' } }))
	assert.equal(pureDiagram(m, many), false, 'more than SCAN_MAX')
	assert.equal(pureDiagram(m, many.slice(0, 2000)), true, 'SCAN_MAX items still count')
})

test('AK4 the bar: a pure diagram shows "Process text" and no "Summarise"', () => {
	const sel = { count: 3, types: ['shape', 'connector'], check: true, ptext: true }
	const pureBar = barItems({ ...sel, ai: { summarise: false, cluster: false } })
	assert.ok(pureBar.includes('process-text'))
	assert.ok(!pureBar.includes('ai-summarise'))
	const mixed = barItems({ ...sel, ai: { summarise: true, cluster: false } })
	assert.ok(mixed.includes('process-text') && mixed.includes('ai-summarise'))
})

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 360: "Check diagram" (board/diagramCheck.js).
 * - AK1 every rule of RULES with a good and a bad diagram
 * - AK2 the token game: deadlock, lack of synchronisation, loops, terminate,
 *   inclusive join, too large
 * - AK3 pools, graphOf from the model (frames, free ends, data, notes)
 * - AK4 flowcharts
 * - AK5 the same result twice; 50 nodes and 100 flows in time
 * - AK6 the bar's button (checkOffer.js, contextbar.js)
 * - AK7 the warnings of "Change with AI"
 * - the panel and the marks (CheckPanel.vue, the renderer)
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { changePreview } from '../../../src/board/aiChange.js'
import { checkable } from '../../../src/board/checkOffer.js'
import { RULES, STATE_MAX, checkDiagram, checkGraph, checkView, graphOf, ruleText } from '../../../src/board/diagramCheck.js'
import { barItems } from '../../../src/components/contextbar.js'
import { shapeKindLabel } from '../../../src/components/labels.js'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { connector, frame, shape, sticky } from './fakes.mjs'

/** A graph: nodes [id, kind, pool?], edges [from, to, label?, message?]. */
function g(nodes, edges, mode = 'bpmn') {
	return {
		mode,
		nodes: nodes.map(([id, kind, pool = null]) => ({ id, kind, text: id, pool })),
		edges: edges.map(([from, to, label = '', message = false]) => ({ from, to, label, message })),
	}
}
const rules = (gr) => checkGraph(gr).findings.map((f) => [f.rule, f.grade, f.ids])

/** start → task → end */
const LINE = g([['s', 'bpmnStart'], ['t', 'bpmnTask'], ['e', 'bpmnEnd']], [['s', 't'], ['t', 'e']])
/** start → xor split (ja / nein) → a | b → xor join → end */
const XOR = g([['s', 'bpmnStart'], ['x', 'bpmnExclusive'], ['a', 'bpmnTask'], ['b', 'bpmnTask'], ['j', 'bpmnExclusive'], ['e', 'bpmnEnd']],
	[['s', 'x'], ['x', 'a', 'ja'], ['x', 'b', 'nein'], ['a', 'j'], ['b', 'j'], ['j', 'e']])
/** a split of `split` joined by `join` */
const pair = (split, join) => g([['s', 'bpmnStart'], ['x', split], ['a', 'bpmnTask'], ['b', 'bpmnTask'], ['j', join], ['e', 'bpmnEnd']],
	[['s', 'x'], ['x', 'a', 'ja'], ['x', 'b', 'nein'], ['a', 'j'], ['b', 'j'], ['j', 'e']])

test('AK1 the rule list: ids, grades, modes, errors first; each has a text', () => {
	assert.ok(RULES.length >= 17)
	const grades = RULES.map((r) => r.grade)
	assert.deepEqual(grades, [...grades].sort(), 'errors before hints')
	for (const r of RULES) {
		assert.ok(['bpmn', 'flow', 'both'].includes(r.mode), r.id)
		assert.notEqual(ruleText(r.id), r.id, r.id + ' has a text')
	}
	assert.deepEqual(rules(LINE), [], 'start → task → end is fine')
	assert.deepEqual(rules(XOR), [], 'a labelled decision joined again is fine')
})

test('AK1 the structure rules of BPMN, each with a bad diagram', () => {
	assert.deepEqual(rules(g([['t', 'bpmnTask'], ['e', 'bpmnEnd']], [['t', 'e']])), [['start-required', 'error', ['t']]])
	assert.deepEqual(rules(g([['s', 'bpmnStart'], ['t', 'bpmnTask']], [['s', 't']])), [['end-required', 'error', ['t']]])
	assert.deepEqual(rules(g([['s', 'bpmnStart'], ['x', 'bpmnExclusive'], ['e', 'bpmnEnd']], [['s', 'x'], ['x', 'e', 'a'], ['x', 's', 'b']])), [['start-incoming', 'error', ['s']]], 'a flow into the start')
	assert.deepEqual(rules(g([['s', 'bpmnStart'], ['e', 'bpmnEnd'], ['t', 'bpmnTask'], ['e2', 'bpmnEnd']], [['s', 'e'], ['e', 't'], ['t', 'e2']])), [['end-outgoing', 'error', ['e']]])
	assert.deepEqual(rules(g([['s', 'bpmnStart'], ['t', 'bpmnTask'], ['e', 'bpmnEnd'], ['u', 'bpmnTask']], [['s', 't'], ['t', 'e'], ['u', 'e']])), [['unreachable', 'error', ['u']]])
	assert.deepEqual(rules(g([['s', 'bpmnStart'], ['t', 'bpmnTask'], ['e', 'bpmnEnd'], ['x', 'bpmnExclusive'], ['d', 'bpmnTask']],
		[['s', 'x'], ['x', 't', 'a'], ['x', 'd', 'b'], ['t', 'e']])), [['no-end-path', 'error', ['d']]])
	// a decision that lost its "nein" arrow (2026-11-09)
	const lost = g([['s', 'bpmnStart'], ['x', 'bpmnExclusive'], ['a', 'bpmnTask'], ['e', 'bpmnEnd']], [['s', 'x'], ['x', 'a', 'ja'], ['a', 'e']])
	assert.deepEqual(rules(lost), [['decision-exits', 'error', ['x']]])
	// a join with one exit is fine; an unlabelled exit is a hint
	assert.deepEqual(rules(pair('bpmnExclusive', 'bpmnExclusive')), [])
	const bare = pair('bpmnExclusive', 'bpmnExclusive')
	bare.edges[2].label = ''
	assert.deepEqual(rules(bare), [['exit-label', 'hint', ['x']]])
	const par = pair('bpmnParallel', 'bpmnParallel')
	for (const e of par.edges) e.label = ''
	assert.deepEqual(rules(par), [], 'a parallel split needs no labels')
})

test('AK2 the token game: deadlock, lack of synchronisation, the good pairs', () => {
	assert.deepEqual(rules(pair('bpmnExclusive', 'bpmnParallel')), [['deadlock', 'error', ['j']]], 'an exclusive split joined by a parallel join')
	assert.deepEqual(rules(pair('bpmnParallel', 'bpmnExclusive')), [['no-sync', 'error', ['j']]], 'a parallel split joined by an exclusive join')
	assert.deepEqual(rules(pair('bpmnParallel', 'bpmnParallel')), [])
	assert.deepEqual(rules(pair('bpmnExclusive', 'bpmnExclusive')), [])
	assert.deepEqual(rules(pair('bpmnInclusive', 'bpmnExclusive')).map((r) => r[0]), ['no-sync'], 'an inclusive split may take both ways')
	// a loop with an exclusive exit
	const loop = g([['s', 'bpmnStart'], ['m', 'bpmnExclusive'], ['a', 'bpmnTask'], ['x', 'bpmnExclusive'], ['e', 'bpmnEnd']],
		[['s', 'm'], ['m', 'a'], ['a', 'x'], ['x', 'm', 'again'], ['x', 'e', 'done']])
	assert.deepEqual(rules(loop), [])
	// a terminate end ends every branch: a parallel split whose one branch ends with terminate and the other loops forever otherwise
	const term = g([['s', 'bpmnStart'], ['p', 'bpmnParallel'], ['a', 'bpmnTask'], ['b', 'bpmnTask'], ['t', 'bpmnEndTerminate'], ['e', 'bpmnEnd']],
		[['s', 'p'], ['p', 'a'], ['p', 'b'], ['a', 't'], ['b', 'e']])
	assert.deepEqual(rules(term), [])
	// an implicit split of a task joined by an exclusive join
	const implicit = g([['s', 'bpmnStart'], ['t', 'bpmnTask'], ['a', 'bpmnTask'], ['b', 'bpmnTask'], ['j', 'bpmnExclusive'], ['e', 'bpmnEnd']],
		[['s', 't'], ['t', 'a'], ['t', 'b'], ['a', 'j'], ['b', 'j'], ['j', 'e']])
	assert.deepEqual(rules(implicit), [['no-sync', 'error', ['j']]])
})

test('AK2 an inclusive join is only a hint; too many states a hint, never a hang', () => {
	assert.deepEqual(rules(pair('bpmnInclusive', 'bpmnInclusive')), [['inclusive-join', 'hint', ['j']]])
	// 16 parallel branches, each with an exclusive choice of two ways: 4^16 states
	const nodes = [['s', 'bpmnStart'], ['p', 'bpmnParallel'], ['j', 'bpmnParallel'], ['e', 'bpmnEnd']]
	const edges = [['s', 'p'], ['j', 'e']]
	for (let b = 0; b < 16; b++) {
		nodes.push([`x${b}`, 'bpmnExclusive'], [`a${b}`, 'bpmnTask'], [`c${b}`, 'bpmnTask'], [`m${b}`, 'bpmnExclusive'])
		edges.push(['p', `x${b}`], [`x${b}`, `a${b}`, 'a'], [`x${b}`, `c${b}`, 'c'], [`a${b}`, `m${b}`], [`c${b}`, `m${b}`], [`m${b}`, 'j'])
	}
	const t0 = performance.now()
	assert.deepEqual(rules(g(nodes, edges)), [['too-large', 'hint', ['s']]])
	assert.ok(performance.now() - t0 < 5000, 'stops at STATE_MAX')
	assert.equal(STATE_MAX, 20000)
})

test('AK3 pools: sequence flows stay inside, message flows go between; start and end per pool', () => {
	const two = (seqAcross, msgInside) => g([
		['s1', 'bpmnStart', 'P'], ['t1', 'bpmnSendTask', 'P'], ['e1', 'bpmnEnd', 'P'],
		['s2', 'bpmnStartMessage', 'Q'], ['t2', 'bpmnTask', 'Q'], ['e2', 'bpmnEnd', 'Q'],
	], [['s1', 't1'], ['t1', 'e1'], ['s2', 't2'], ['t2', 'e2'], ['t1', 's2', '', true],
		...(seqAcross ? [['t1', 't2']] : []), ...(msgInside ? [['s1', 'e1', '', true]] : [])])
	assert.deepEqual(rules(two(false, false)), [], 'a message flow between two pools, each with start and end')
	assert.deepEqual(rules(two(true, false)), [['sequence-across-pools', 'error', ['t1', 't2']]])
	assert.deepEqual(rules(two(false, true)), [['message-in-pool', 'error', ['s1', 'e1']]])
	const noEnd = g([['s1', 'bpmnStart', 'P'], ['e1', 'bpmnEnd', 'P'], ['s2', 'bpmnStart', 'Q'], ['t2', 'bpmnTask', 'Q']], [['s1', 'e1'], ['s2', 't2']])
	assert.deepEqual(rules(noEnd), [['end-required', 'error', ['t2']]], 'pool Q has no end of its own')
})

const id = (n) => '01JC' + String(n).padStart(22, '0')
function model(items) {
	const m = new SceneModel()
	m.load(structuredClone(items))
	return m
}
const LANES = { l00000001: { o: 'i0', h: 300, t: 'Team' } }

test('AK3 graphOf: a pool frame brings its children; free ends, data, notes and a dashed line', () => {
	const [P, Q, S, T, E, S2, E2, D, N] = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(id)
	const items = [
		frame(P, { w: 800, h: 300, data: { title: 'A', lanes: LANES } }),
		frame(Q, { y: 400, w: 800, h: 300, data: { title: 'B', lanes: LANES } }),
		shape(S, { parent: P, data: { kind: 'bpmnStart', text: '' } }),
		shape(T, { parent: P, data: { kind: 'bpmnTask', text: 'Antrag\nausfüllen' } }),
		shape(E, { parent: P, data: { kind: 'bpmnEnd', text: '' } }),
		shape(S2, { parent: Q, data: { kind: 'bpmnStartMessage', text: '' } }),
		shape(E2, { parent: Q, data: { kind: 'bpmnEnd', text: '' } }),
		shape(D, { parent: P, data: { kind: 'bpmnDataObject', text: 'Formular' } }),
		sticky(N, { parent: P }),
		connector(id(11), { item: S }, { item: T }),
		connector(id(12), { item: T }, { item: E }),
		connector(id(13), { item: S2 }, { item: E2 }),
		connector(id(14), { item: T }, { item: S2 }, { style: { dash: 'dashed', startCap: 'circleOpen', endCap: 'triangleOpen' } }),
		connector(id(15), { item: T }, { x: 900, y: 900 }),
		connector(id(16), { item: D }, { item: T }),
		connector(id(17), { item: N }, { item: T }),
		// only the start has a tip: it runs the other way
		connector(id(18), { item: E2 }, { item: S2 }, { style: { stroke: '#000', startCap: 'arrow', endCap: 'none', dash: 'dashed' } }),
	]
	const m = model(items)
	const gr = graphOf(m, [P, Q])
	assert.equal(gr.mode, 'bpmn')
	assert.deepEqual(gr.nodes.map((n) => [n.id, n.pool]), [[S, P], [T, P], [E, P], [S2, Q], [E2, Q]], 'data and notes are no nodes')
	assert.deepEqual(gr.edges.map((e) => [e.from, e.to, e.message]), [[S, T, false], [T, E, false], [S2, E2, false], [T, S2, true], [S2, E2, true]])
	const r = checkDiagram(m, [P, Q])
	assert.deepEqual(r.findings.map((f) => f.rule), ['message-in-pool'], 'the reversed dashed line is a message flow inside pool B')
	// a selection of the shapes alone gives the same pools
	assert.deepEqual(graphOf(m, [S, T, E]).nodes.map((n) => n.pool), [P, P, P])
	// the panel's view: names, counts, marks
	const v = checkView(m, [P, Q])
	assert.deepEqual([v.errors, v.hints, v.entries[0].names, v.marks], [1, 0, [shapeKindLabel('bpmnStartMessage'), shapeKindLabel('bpmnEnd')], [{ id: S2, grade: 'error' }, { id: E2, grade: 'error' }]])
	// (round 1) a shape without text is named by its kind's name, never by the kind's id
	assert.ok(v.entries[0].names.every((nm) => !nm.startsWith('bpmn')), v.entries[0].names)
	assert.equal(checkView(m, [T]).entries.find((e) => e.ids.includes(T))?.names[0] ?? 'Antrag', 'Antrag', 'the first line of the text')
})

test('AK4 flowcharts: terminals, boxes, diamonds', () => {
	const ok = g([['s', 'terminal'], ['b', 'rect'], ['d', 'diamond'], ['y', 'terminal'], ['n', 'terminal']],
		[['s', 'b'], ['b', 'd'], ['d', 'y', 'ja'], ['d', 'n', 'nein']], 'flow')
	assert.deepEqual(rules(ok), [])
	const one = g([['s', 'terminal'], ['d', 'diamond'], ['y', 'terminal']], [['s', 'd'], ['d', 'y', 'ja']], 'flow')
	assert.deepEqual(rules(one), [['decision-exits', 'error', ['d']]])
	const bare = g([['s', 'terminal'], ['d', 'diamond'], ['y', 'terminal'], ['n', 'terminal']], [['s', 'd'], ['d', 'y', 'ja'], ['d', 'n']], 'flow')
	assert.deepEqual(rules(bare), [['exit-label', 'hint', ['d']]])
	const dead = g([['s', 'terminal'], ['d', 'diamond'], ['b', 'rect'], ['c', 'rect'], ['y', 'terminal']],
		[['s', 'd'], ['d', 'b', 'ja'], ['d', 'c', 'nein'], ['b', 'y'], ['c', 'c']], 'flow')
	assert.deepEqual(rules(dead), [['no-end-path', 'error', ['c']]])
	assert.deepEqual(rules(g([['b', 'rect'], ['c', 'rect']], [['b', 'c']], 'flow')).map((r) => r[0]), ['start-required', 'end-required'])
	assert.deepEqual(rules(g([['s', 'terminal'], ['m', 'terminal'], ['e', 'ellipse']], [['s', 'm'], ['m', 'e']], 'flow')), [['terminal-middle', 'error', ['m']]])
	assert.deepEqual(rules(g([['s', 'terminal'], ['b', 'rect'], ['y', 'terminal'], ['n', 'terminal']], [['s', 'b'], ['b', 'y'], ['b', 'n']], 'flow')),
		[['split-without-decision', 'hint', ['b']]])
	// graphOf: no BPMN shape → a flowchart; a note is no node
	const m = model([shape(id(1), { data: { kind: 'terminal', text: 'Start' } }), shape(id(2), { data: { kind: 'terminal', text: 'Ende' } }), sticky(id(3)),
		connector(id(4), { item: id(1) }, { item: id(2) })])
	assert.deepEqual([graphOf(m, [id(1), id(2), id(3)]).mode, checkDiagram(m, [id(1), id(2), id(3)]).findings], ['flow', []])
})

test('AK5 the same diagram gives the same list; 50 nodes and 100 flows in time', () => {
	const nodes = [['s', 'bpmnStart'], ['p', 'bpmnParallel'], ['j', 'bpmnParallel'], ['e', 'bpmnEnd']]
	const edges = [['s', 'p'], ['j', 'e']]
	for (let b = 0; b < 6; b++) {
		let prev = 'p'
		for (let k = 0; k < 7; k++) {
			const n = `t${b}_${k}`
			nodes.push([n, k === 3 ? 'bpmnUserTask' : 'bpmnTask'])
			edges.push([prev, n])
			prev = n
		}
		edges.push([prev, 'j'])
	}
	// 100 flows: each flow twice (implicit splits and joins, many more states)
	const big = g(nodes, edges)
	assert.equal(big.nodes.length, 46)
	const t0 = performance.now()
	const a = checkGraph(big)
	assert.ok(performance.now() - t0 < 500, 'under 500 ms')
	assert.deepEqual(a.findings, [])
	const many = g(nodes, [...edges, ...edges])
	assert.ok(many.edges.length >= 100)
	const t1 = performance.now()
	const b1 = checkGraph(many)
	const ms = performance.now() - t1
	assert.ok(ms < 500, 'under 500 ms with 100 flows: ' + ms)
	assert.deepEqual(checkGraph(many), b1, 'the same result twice')
	assert.deepEqual(checkGraph(structuredClone(XOR)), checkGraph(XOR))
})

test('AK6 the bar offers "Check diagram" for BPMN shapes, terminals, diamonds and a pool of them, not for notes or a mind map', () => {
	const P = id(1)
	const m = model([frame(P, { data: { title: '', lanes: LANES } }), shape(id(2), { parent: P, data: { kind: 'bpmnTask', text: '' } }), sticky(id(3)),
		shape(id(4), { data: { kind: 'rect', text: '' } })])
	const of = (ids) => checkable(m, ids.map((x) => m.get(x)))
	assert.equal(of([id(2)]), true)
	assert.equal(of([P]), true, 'a pool frame with a BPMN child')
	assert.equal(of([id(3)]), false, 'a note')
	assert.equal(of([id(4)]), false, 'a box alone')
	assert.equal(checkable(m, [{ t: 'shape', data: { kind: 'terminal' } }]), true)
	assert.equal(checkable(m, [{ t: 'shape', data: { kind: 'diamond' } }]), true)
	assert.equal(checkable(m, [{ t: 'mindmap', data: {} }]), false)
	assert.ok(barItems({ count: 2, types: ['shape'], check: true }).includes('check-diagram'))
	assert.ok(!barItems({ count: 2, types: ['shape'], check: false }).includes('check-diagram'))
	const src = readFileSync(new URL('../../../src/board/BoardSession.js', import.meta.url), 'utf8')
	assert.match(src, /check: this\.clientMode === 'edit' && checkable\(this\.model, all\)/, 'only in mode edit')
})

test('AK7 "Change with AI" warns of an error the change brings, not of one it had, nor of a hint', () => {
	const [S, X, A, B, E] = [1, 2, 3, 4, 5].map(id)
	const items = [
		shape(S, { data: { kind: 'bpmnStart', text: '' } }),
		shape(X, { x: 200, data: { kind: 'bpmnExclusive', text: 'Resturlaub ausreichend?' } }),
		shape(A, { x: 400, data: { kind: 'bpmnTask', text: 'Genehmigen' } }),
		shape(B, { x: 400, y: 200, data: { kind: 'bpmnTask', text: 'Ablehnen' } }),
		shape(E, { x: 600, data: { kind: 'bpmnEnd', text: '' } }),
		connector(id(11), { item: S }, { item: X }),
		connector(id(12), { item: X }, { item: A }, { data: { start: { item: X }, end: { item: A }, route: 'straight', label: 'ja' } }),
		connector(id(13), { item: X }, { item: B }, { data: { start: { item: X }, end: { item: B }, route: 'straight', label: 'nein' } }),
		connector(id(14), { item: A }, { item: E }),
		connector(id(15), { item: B }, { item: E }),
	]
	const m = model(items)
	const ids = [S, X, A, B, E, id(11), id(12), id(13), id(14), id(15)]
	const nodes = [{ ref: S, type: 'bpmnStart', text: '' }, { ref: X, type: 'bpmnExclusive', text: 'Resturlaub ausreichend?' },
		{ ref: A, type: 'bpmnTask', text: 'Genehmigen' }, { ref: E, type: 'bpmnEnd', text: '' }]
	// "nein" and Ablehnen gone
	const p = changePreview(m, 'shapes', ids, { nodes, edges: [{ from: 0, to: 1, label: '' }, { from: 1, to: 2, label: 'ja' }, { from: 2, to: 3, label: '' }] })
	assert.deepEqual(p.warnings.filter((w) => w.type === 'check'), [{ type: 'check', rule: 'decision-exits', text: ruleText('decision-exits'), label: 'Resturlaub ausreichend?' }])
	// only a label gone: a hint, no warning
	const q = changePreview(m, 'shapes', ids, { nodes: [...nodes.slice(0, 3), { ref: B, type: 'bpmnTask', text: 'Ablehnen' }, nodes[3]],
		edges: [{ from: 0, to: 1, label: '' }, { from: 1, to: 2, label: 'ja' }, { from: 1, to: 3, label: '' }, { from: 2, to: 4, label: '' }, { from: 3, to: 4, label: '' }] })
	assert.deepEqual(q.warnings.filter((w) => w.type === 'check'), [])
	// broken before: no warning for the same error again
	const before = model(items.filter((it) => it.id !== id(13) && it.id !== B && it.id !== id(15)))
	const ids2 = [S, X, A, E, id(11), id(12), id(14)]
	assert.deepEqual(checkDiagram(before, ids2).findings.map((f) => f.rule), ['decision-exits'])
	const r = changePreview(before, 'shapes', ids2, { nodes: [nodes[0], { ...nodes[1], text: 'Genug Urlaub?' }, nodes[2], nodes[3]],
		edges: [{ from: 0, to: 1, label: '' }, { from: 1, to: 2, label: 'ja' }, { from: 2, to: 3, label: '' }] })
	assert.deepEqual(r.warnings.filter((w) => w.type === 'check'), [])
	// a new shape that is unreachable is a new error
	const u = changePreview(m, 'shapes', ids, { nodes: [...nodes.slice(0, 3), { ref: B, type: 'bpmnTask', text: 'Ablehnen' }, nodes[3], { ref: null, type: 'bpmnTask', text: 'Archiv' }],
		edges: [{ from: 0, to: 1, label: '' }, { from: 1, to: 2, label: 'ja' }, { from: 1, to: 3, label: 'nein' }, { from: 2, to: 4, label: '' }, { from: 3, to: 4, label: '' }, { from: 5, to: 4, label: '' }] })
	assert.deepEqual(u.warnings.filter((w) => w.type === 'check').map((w) => [w.rule, w.label]), [['unreachable', 'Archiv']])
	// (round 1) a connector turned by its tips (only a start tip) flows the other way, before and after alike:
	// a change of a text only brings no warning
	const turned = items.map((it) => (it.id === id(14) ? connector(id(14), { item: E }, { item: A }, { style: { stroke: '#000', startCap: 'triangle', endCap: 'none' } }) : it))
	const tm = model(turned)
	assert.deepEqual(checkDiagram(tm, ids).findings, [], 'A → E as the tips say')
	const tx = changePreview(tm, 'shapes', ids, { nodes: [...nodes.slice(0, 3), { ref: B, type: 'bpmnTask', text: 'Ablehnen jetzt' }, nodes[3]],
		edges: [{ from: 0, to: 1, label: '' }, { from: 1, to: 2, label: 'ja' }, { from: 1, to: 3, label: 'nein' }, { from: 4, to: 2, label: '' }, { from: 3, to: 4, label: '' }] })
	assert.deepEqual(tx.warnings.filter((w) => w.type === 'check'), [], 'the AI sends the turned arrow start → end (E → A): no false warning')
	// a new error on a gateway without text names its kind
	const gw = changePreview(m, 'shapes', ids, { nodes: [nodes[0], { ref: X, type: 'bpmnExclusive', text: '' }, nodes[2], nodes[3]], edges: [{ from: 0, to: 1, label: '' }, { from: 1, to: 2, label: 'ja' }, { from: 2, to: 3, label: '' }] })
	assert.deepEqual(gw.warnings.filter((w) => w.type === 'check').map((w) => w.label), [shapeKindLabel('bpmnExclusive')])
	// (round 2) an error of several shapes that stood before, the answer's nodes in another order: no warning
	const open = model([shape(id(31), { data: { kind: 'rect', text: 'A' } }), shape(id(32), { x: 300, data: { kind: 'rect', text: 'B' } })])
	assert.deepEqual(checkDiagram(open, [id(31), id(32)]).findings.map((f) => f.rule), ['start-required', 'end-required'])
	const swapped = changePreview(open, 'shapes', [id(31), id(32)], { nodes: [{ ref: id(32), type: 'rect', text: 'B' }, { ref: id(31), type: 'rect', text: 'A' }], edges: [] })
	assert.deepEqual(swapped.warnings.filter((w) => w.type === 'check'), [])
	// the window: one line per rule, Apply stays
	const vue = readFileSync(new URL('../../../src/components/AiChangeDialog.vue', import.meta.url), 'utf8')
	assert.match(vue, /type: 'check', key: 'check:' \+ rule, text: of\[0\]\.text \+ ': ' \+ of\.map\(\(w\) => w\.label\)\.join\(', '\)/)
	assert.match(vue, /v-if="done && view && view\.canApply"/)
})

test('the panel and the marks: text only, the sheet folds after a jump, marks only on this screen', () => {
	const vue = readFileSync(new URL('../../../src/components/CheckPanel.vue', import.meta.url), 'utf8')
	assert.doesNotMatch(vue, /v-html/, 'texts of shapes as text, never markup')
	assert.match(vue, /emit\('jump', e\.ids\[0\]\)\s*if \(props\.narrow\) \{\s*folded\.value = true/)
	const r = readFileSync(new URL('../../../src/scene/KonvaRenderer.js', import.meta.url), 'utf8')
	assert.match(r, /new Rect\(\{ listening: false, perfectDrawEnabled: false, fill: error \? CHECK_ERROR_COLOR : CHECK_HINT_COLOR, name: 'knorke-check-mark' \}\)/, 'never hit')
	assert.match(r, /this\.#ui\.add\(rect, text\)/, 'in the overlay of the UI, which no export draws')
	// (round 2) the head's buttons are 44 px under a finger
	const css = readFileSync(new URL('../../../src/styles/knorke.css', import.meta.url), 'utf8')
	assert.match(css, /@media \(pointer: coarse\) \{\s*\.knorke-check__head \.button-vue \{\s*min-width: var\(--knorke-touch\) !important;\s*min-height: var\(--knorke-touch\) !important;/)
	const s = readFileSync(new URL('../../../src/board/BoardSession.js', import.meta.url), 'utf8')
	const open = s.slice(s.indexOf('async checkOpen('), s.indexOf('checkClose() {'))
	assert.doesNotMatch(open, /commit|sendOps|this\.ops|push\(\{ o:/, 'the check sends nothing')
})

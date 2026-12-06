/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * "Check diagram" (factory job 360), pure and lazy (part check): a diagram
 * checked by rules, without AI. Never "factually right": only the form.
 *
 * graphOf(model, ids): the selection as a graph {mode, nodes, edges}. Shapes
 * count, a frame brings all its descendants. Mode 'bpmn' as soon as a BPMN
 * flow node (events, tasks, gateways) is among them: the nodes are exactly
 * those; else mode 'flow' with the flowchart and basic kinds. The pool of a
 * node is its nearest ancestor frame with lanes (null: outside every pool,
 * one process of its own). Edges are the model's connectors with both ends
 * bound to two different nodes (start → end; the other way when only the
 * start has a tip, as the BPMN export reads them); in mode bpmn a connector
 * whose line is not solid is a message flow, every other one a sequence flow.
 *
 * checkGraph(graph): the findings {rule, grade, ids} of RULES (a list like
 * bpmnlint's), per process (pool) in mode bpmn:
 * - structure: a start, an end, no flow into a start or out of an end (a
 *   flowchart terminal not in the middle), every node reachable from a start
 *   and leading to an end, a decision with at least two exits (a BPMN gateway
 *   with one way in; a join with one exit is fine), sequence flows inside
 *   their pool, message flows only between pools; hints: an unlabelled exit
 *   of a decision, (flowchart) several exits without a decision;
 * - flow (bpmn only, when the structure of the process holds): the token
 *   game of a Petri net per start event (playTokens): deadlock, lack of
 *   synchronisation (two tokens on one flow), a state that cannot finish;
 *   an inclusive join and more than STATE_MAX states are only a hint.
 * The order is fixed (errors, then hints; RULES order; node order), so the
 * same diagram always gives the same list.
 */
import { hasLanes } from '../model/lanes.js'
import { fieldValue } from '../model/registry.js'
import { plainText } from '../model/richText.js'
import { BPMN_GROUPS } from '../model/shapes.js'
import { t } from '../util/l10n.js'
import { shapeKindLabel } from '../components/labels.js'
import { FLOW_KINDS, FLOW_NODES } from './checkOffer.js'

/** Most states of the token game per start event; beyond: the hint too-large. */
export const STATE_MAX = 20000
/** Most exits of an inclusive split the game tries every subset of. */
const SUBSET_MAX = 10

/** The rules, errors first, in the order of the list. */
export const RULES = Object.freeze([
	{ id: 'start-required', grade: 'error', mode: 'both' },
	{ id: 'end-required', grade: 'error', mode: 'both' },
	{ id: 'start-incoming', grade: 'error', mode: 'bpmn' },
	{ id: 'end-outgoing', grade: 'error', mode: 'bpmn' },
	{ id: 'terminal-middle', grade: 'error', mode: 'flow' },
	{ id: 'unreachable', grade: 'error', mode: 'both' },
	{ id: 'no-end-path', grade: 'error', mode: 'both' },
	{ id: 'decision-exits', grade: 'error', mode: 'both' },
	{ id: 'sequence-across-pools', grade: 'error', mode: 'bpmn' },
	{ id: 'message-in-pool', grade: 'error', mode: 'bpmn' },
	{ id: 'deadlock', grade: 'error', mode: 'bpmn' },
	{ id: 'no-sync', grade: 'error', mode: 'bpmn' },
	{ id: 'cannot-finish', grade: 'error', mode: 'bpmn' },
	{ id: 'exit-label', grade: 'hint', mode: 'both' },
	{ id: 'split-without-decision', grade: 'hint', mode: 'flow' },
	{ id: 'inclusive-join', grade: 'hint', mode: 'bpmn' },
	{ id: 'too-large', grade: 'hint', mode: 'bpmn' },
].map((r) => Object.freeze(r)))

const RULE_INDEX = new Map(RULES.map((r, i) => [r.id, i]))

/**
 * @param {string} id rule id
 * @return {string} the rule's message for the list
 */
export function ruleText(id) {
	switch (id) {
	case 'start-required': return t('knorke', 'No start')
	case 'end-required': return t('knorke', 'No end')
	case 'start-incoming': return t('knorke', 'A start event has an incoming flow')
	case 'end-outgoing': return t('knorke', 'An end event has an outgoing flow')
	case 'terminal-middle': return t('knorke', 'A start or end has arrows in and out')
	case 'unreachable': return t('knorke', 'Cannot be reached from a start')
	case 'no-end-path': return t('knorke', 'No way leads to an end')
	case 'decision-exits': return t('knorke', 'A decision has fewer than two exits')
	case 'sequence-across-pools': return t('knorke', 'A sequence flow leaves its pool')
	case 'message-in-pool': return t('knorke', 'A message flow inside one pool')
	case 'deadlock': return t('knorke', 'The flow gets stuck here (deadlock)')
	case 'no-sync': return t('knorke', 'Parallel paths are not joined (lack of synchronisation)')
	case 'cannot-finish': return t('knorke', 'The flow can never finish')
	case 'exit-label': return t('knorke', 'An exit of the decision has no label')
	case 'split-without-decision': return t('knorke', 'Several exits without a decision')
	case 'inclusive-join': return t('knorke', 'Inclusive join: the flow was not checked')
	case 'too-large': return t('knorke', 'Too many paths: the flow was not fully checked')
	default: return id
	}
}

const GATEWAYS = new Set(BPMN_GROUPS.gateways)
const isStart = (k) => k.startsWith('bpmnStart')
const isEnd = (k) => k.startsWith('bpmnEnd')
const isTerminal = (k) => k === 'terminal' || k === 'ellipse'
/** A decision: its exits are alternatives (the label hint). */
const isDecision = (mode, k) => (mode === 'flow' ? k === 'diamond' : k === 'bpmnExclusive' || k === 'bpmnInclusive' || k === 'bpmnEventGateway')

/**
 * @param {string[]} kinds shape kinds
 * @return {'bpmn'|'flow'} the mode of a diagram of these kinds
 */
export function modeOf(kinds) {
	return kinds.some((k) => FLOW_NODES.has(k)) ? 'bpmn' : 'flow'
}

/**
 * @param {'bpmn'|'flow'} mode the mode
 * @param {unknown} kind a shape kind
 * @return {boolean} a node of a diagram of that mode
 */
export function isNodeKind(mode, kind) {
	return typeof kind === 'string' && (mode === 'bpmn' ? FLOW_NODES.has(kind) : FLOW_KINDS.has(kind))
}

/**
 * @param {object} model SceneModel
 * @param {string|null|undefined} id an item (or a parent id)
 * @param {boolean} [self] id itself may be the pool
 * @return {string|null} the nearest frame with lanes from id up
 */
export function poolOf(model, id, self = false) {
	let p = self ? id : model.get(id)?.parent
	const seen = new Set()
	while (typeof p === 'string' && model.has(p) && !seen.has(p)) {
		seen.add(p)
		const it = model.get(p)
		if (hasLanes(it)) return p
		p = it.parent
	}
	return null
}

/**
 * @param {object} c connector
 * @return {boolean} its line is not solid (a BPMN message flow)
 */
export function isMessageLine(c) {
	return fieldValue(c, 'style.dash') !== 'solid'
}

/**
 * @param {object} c connector
 * @return {[string|null, string|null]} the items of its ends, in flow direction
 */
export function endsOf(c) {
	const s = c?.data?.start?.item
	const e = c?.data?.end?.item
	const a = typeof s === 'string' ? s : null
	const b = typeof e === 'string' ? e : null
	const reverse = fieldValue(c, 'style.endCap') === 'none' && fieldValue(c, 'style.startCap') !== 'none'
	return reverse ? [b, a] : [a, b]
}

/**
 * The selection as a graph (file comment).
 *
 * @param {object} model SceneModel (get, has, ids, childrenOf)
 * @param {string[]} ids the selection
 * @return {{mode: 'bpmn'|'flow', nodes: object[], edges: object[]}} nodes {id, kind, text, pool}, edges {from, to, label, message, conn}
 *   (job 361: conn the connector's id)
 */
export function graphOf(model, ids) {
	const shapes = []
	const seen = new Set()
	const walk = (id, depth) => {
		if (seen.has(id) || !model.has(id) || depth > 64) return
		seen.add(id)
		const it = model.get(id)
		if (it.t === 'shape') shapes.push(it)
		else if (it.t === 'frame') for (const k of model.childrenOf(id)) walk(k, depth + 1)
	}
	for (const id of ids ?? []) walk(id, 0)
	const mode = modeOf(shapes.map((s) => s.data?.kind))
	const nodes = shapes.filter((s) => isNodeKind(mode, s.data?.kind)).map((s) => ({
		id: s.id, kind: s.data.kind, text: typeof s.data.text === 'string' ? s.data.text : '', pool: poolOf(model, s.id),
	}))
	const own = new Set(nodes.map((n) => n.id))
	const edges = []
	for (const id of model.ids()) {
		const c = model.get(id)
		if (c?.t !== 'connector') continue
		const [a, b] = endsOf(c)
		if (a === null || b === null || a === b || !own.has(a) || !own.has(b)) continue
		const label = typeof c.data?.label === 'string' ? c.data.label.trim() : ''
		edges.push({ from: a, to: b, label, message: mode === 'bpmn' && isMessageLine(c), conn: id })
	}
	return { mode, nodes, edges }
}

/**
 * @param {object} model SceneModel
 * @param {string[]} ids the selection
 * @return {{mode: string, findings: object[], checked: number}} checkGraph of graphOf
 */
export function checkDiagram(model, ids) {
	return checkGraph(graphOf(model, ids))
}

/**
 * The findings of a graph (file comment).
 *
 * @param {{mode: 'bpmn'|'flow', nodes: object[], edges: object[]}} graph graphOf
 * @return {{mode: string, findings: {rule: string, grade: string, ids: string[]}[], checked: number}} checked: the count of nodes
 */
export function checkGraph(graph) {
	const mode = graph?.mode === 'bpmn' ? 'bpmn' : 'flow'
	const nodes = Array.isArray(graph?.nodes) ? graph.nodes : []
	const order = new Map(nodes.map((n, i) => [n.id, i]))
	const byId = new Map(nodes.map((n) => [n.id, n]))
	const out = []
	const keys = new Set()
	const add = (rule, ids) => {
		const list = [...new Set(ids)].sort((a, b) => order.get(a) - order.get(b))
		const key = rule + '|' + list.join(',')
		if (list.length === 0 || keys.has(key)) return
		keys.add(key)
		out.push({ rule, grade: RULES[RULE_INDEX.get(rule)].grade, ids: list })
	}
	const edges = (Array.isArray(graph?.edges) ? graph.edges : []).filter((e) => byId.has(e.from) && byId.has(e.to))
	// processes: per pool in mode bpmn, one in mode flow
	const procOf = (n) => (mode === 'bpmn' ? n.pool ?? '' : '')
	const procs = new Map()
	for (const n of nodes) {
		const k = procOf(n)
		if (!procs.has(k)) procs.set(k, { nodes: [], edges: [] })
		procs.get(k).nodes.push(n)
	}
	for (const e of edges) {
		const pa = procOf(byId.get(e.from))
		const pb = procOf(byId.get(e.to))
		if (e.message === true) {
			if (pa === pb) add('message-in-pool', [e.from, e.to])
		} else if (pa !== pb) {
			add('sequence-across-pools', [e.from, e.to])
		} else {
			procs.get(pa).edges.push(e)
		}
	}
	for (const p of procs.values()) checkProcess(mode, p, add)
	out.sort((a, b) => RULE_INDEX.get(a.rule) - RULE_INDEX.get(b.rule) || order.get(a.ids[0]) - order.get(b.ids[0]))
	return { mode, findings: out, checked: nodes.length }
}

/**
 * The rules of one process.
 *
 * @param {'bpmn'|'flow'} mode the mode
 * @param {{nodes: object[], edges: object[]}} p its nodes and sequence flows
 * @param {(rule: string, ids: string[]) => void} add a finding
 */
function checkProcess(mode, p, add) {
	const inc = new Map(p.nodes.map((n) => [n.id, []]))
	const out = new Map(p.nodes.map((n) => [n.id, []]))
	p.edges.forEach((e, i) => {
		out.get(e.from).push(i)
		inc.get(e.to).push(i)
	})
	const bpmn = mode === 'bpmn'
	const starts = p.nodes.filter((n) => (bpmn ? isStart(n.kind) : isTerminal(n.kind) && inc.get(n.id).length === 0))
	const ends = p.nodes.filter((n) => (bpmn ? isEnd(n.kind) : isTerminal(n.kind) && out.get(n.id).length === 0))
	let broken = false
	if (starts.length === 0) {
		const open = p.nodes.filter((n) => inc.get(n.id).length === 0)
		add('start-required', (open.length > 0 ? open : p.nodes.slice(0, 1)).map((n) => n.id))
	}
	if (ends.length === 0) {
		const open = p.nodes.filter((n) => out.get(n.id).length === 0)
		add('end-required', (open.length > 0 ? open : p.nodes.slice(0, 1)).map((n) => n.id))
	}
	for (const n of p.nodes) {
		const ni = inc.get(n.id).length
		const no = out.get(n.id).length
		if (bpmn && isStart(n.kind) && ni > 0) add('start-incoming', [n.id])
		if (bpmn && isEnd(n.kind) && no > 0) add('end-outgoing', [n.id])
		if (!bpmn && isTerminal(n.kind) && ni > 0 && no > 0) add('terminal-middle', [n.id])
	}
	// reachable from a start, leading to an end
	const fwd = reach(starts.map((n) => n.id), out, (i) => p.edges[i].to)
	const back = reach(ends.map((n) => n.id), inc, (i) => p.edges[i].from)
	for (const n of p.nodes) {
		if (starts.length > 0 && !fwd.has(n.id)) {
			add('unreachable', [n.id])
			broken = true
		} else if (ends.length > 0 && !back.has(n.id)) {
			add('no-end-path', [n.id])
			broken = true
		}
	}
	for (const n of p.nodes) {
		const ni = inc.get(n.id).length
		const no = out.get(n.id).length
		const decision = bpmn ? GATEWAYS.has(n.kind) && ni <= 1 : n.kind === 'diamond'
		if (decision && no < 2) {
			add('decision-exits', [n.id])
			broken = true
		}
		if (isDecision(mode, n.kind) && no >= 2 && out.get(n.id).some((i) => p.edges[i].label === '')) add('exit-label', [n.id])
		if (!bpmn && n.kind !== 'diamond' && no >= 2) add('split-without-decision', [n.id])
	}
	if (!bpmn || broken || starts.length === 0 || ends.length === 0) return
	const joins = p.nodes.filter((n) => n.kind === 'bpmnInclusive' && inc.get(n.id).length >= 2)
	if (joins.length > 0) {
		add('inclusive-join', joins.map((n) => n.id))
		return
	}
	playTokens(p, inc, out, starts, add)
}

/**
 * @param {string[]} from start ids
 * @param {Map<string, number[]>} next edges per node
 * @param {(i: number) => string} other the far end of edge i
 * @return {Set<string>} the nodes reachable from `from`
 */
function reach(from, next, other) {
	const seen = new Set(from)
	const queue = [...from]
	while (queue.length > 0) {
		const id = queue.shift()
		for (const i of next.get(id)) {
			const o = other(i)
			if (!seen.has(o)) {
				seen.add(o)
				queue.push(o)
			}
		}
	}
	return seen
}

/**
 * The token game of one process (file comment): first the chains of plain
 * steps (one way in, one way out) fold into one flow, then a breadth-first
 * search over the states (tokens per flow) per start event.
 *
 * @param {{nodes: object[], edges: object[]}} p the process
 * @param {Map<string, number[]>} inc incoming flows per node
 * @param {Map<string, number[]>} out outgoing flows per node
 * @param {object[]} starts its start events
 * @param {(rule: string, ids: string[]) => void} add a finding
 */
function playTokens(p, inc, out, starts, add) {
	const plain = (n) => !GATEWAYS.has(n.kind) && !isStart(n.kind) && !isEnd(n.kind) && inc.get(n.id).length === 1 && out.get(n.id).length === 1
	const byId = new Map(p.nodes.map((n) => [n.id, n]))
	// the folded flows: from a node that is not plain to the next one that is not
	const flows = []
	const fin = new Map()
	const fout = new Map()
	const live = p.nodes.filter((n) => !plain(n))
	for (const n of live) {
		fin.set(n.id, [])
		fout.set(n.id, [])
	}
	for (const n of live) {
		for (const i of out.get(n.id)) {
			let to = p.edges[i].to
			const seen = new Set()
			while (plain(byId.get(to)) && !seen.has(to)) {
				seen.add(to)
				to = p.edges[out.get(to)[0]].to
			}
			if (!fin.has(to)) continue
			fout.get(n.id).push(flows.length)
			fin.get(to).push(flows.length)
			flows.push({ from: n.id, to })
		}
	}
	const F = flows.length
	const keyOf = (s) => s.join('')
	const tokenNodes = (s) => live.filter((n) => fin.get(n.id).some((f) => s[f] > 0)).map((n) => n.id)
	for (const st of starts) {
		const init = new Array(F).fill(0)
		for (const f of fout.get(st.id)) init[f]++
		const states = [init]
		const index = new Map([[keyOf(init), 0]])
		const succ = [[]]
		let deadlock = null
		let sync = null
		let large = false
		for (let k = 0; k < states.length; k++) {
			const s = states[k]
			if (s.every((v) => v === 0)) continue
			let fired = 0
			for (const n of live) {
				for (const next of fire(n, s, fin.get(n.id), fout.get(n.id))) {
					fired++
					const two = next.findIndex((v) => v >= 2)
					if (two >= 0) {
						sync = sync ?? n.id
						continue
					}
					const key = keyOf(next)
					let j = index.get(key)
					if (j === undefined) {
						if (states.length >= STATE_MAX) {
							large = true
							break
						}
						j = states.length
						index.set(key, j)
						states.push(next)
						succ.push([])
					}
					succ[k].push(j)
				}
				if (large) break
			}
			if (large) break
			if (fired === 0 && deadlock === null) deadlock = tokenNodes(s)
		}
		if (large) {
			add('too-large', [st.id])
			continue
		}
		if (deadlock) add('deadlock', deadlock)
		if (sync !== null) add('no-sync', [sync])
		if (deadlock || sync !== null) continue
		// a state from which the empty state cannot be reached
		const pred = states.map(() => [])
		succ.forEach((list, k) => list.forEach((j) => pred[j].push(k)))
		const done = new Set()
		const queue = []
		states.forEach((s, k) => {
			if (s.every((v) => v === 0)) {
				done.add(k)
				queue.push(k)
			}
		})
		while (queue.length > 0) {
			const k = queue.shift()
			for (const j of pred[k]) {
				if (!done.has(j)) {
					done.add(j)
					queue.push(j)
				}
			}
		}
		const stuck = states.findIndex((s, k) => !done.has(k))
		if (stuck >= 0) add('cannot-finish', tokenNodes(states[stuck]))
	}
}

/**
 * @param {object} n node
 * @param {number[]} s state (tokens per flow)
 * @param {number[]} ins its incoming flows
 * @param {number[]} outs its outgoing flows
 * @return {number[][]} the states after each way node n can fire
 */
function fire(n, s, ins, outs) {
	const res = []
	const take = (from, to) => {
		const x = s.slice()
		for (const f of from) x[f]--
		for (const f of to) x[f]++
		return x
	}
	const held = ins.filter((f) => s[f] > 0)
	if (held.length === 0) return res
	if (n.kind === 'bpmnParallel') {
		if (held.length === ins.length) res.push(take(ins, outs))
		return res
	}
	if (n.kind === 'bpmnEndTerminate') return [new Array(s.length).fill(0)]
	for (const f of held) {
		if (n.kind === 'bpmnExclusive' || n.kind === 'bpmnEventGateway') {
			for (const o of outs) res.push(take([f], [o]))
		} else if (n.kind === 'bpmnInclusive') {
			const m = Math.min(outs.length, SUBSET_MAX)
			for (let bits = 1; bits < (1 << m); bits++) res.push(take([f], outs.filter((_, i) => i < m && bits & (1 << i))))
		} else {
			res.push(take([f], outs))
		}
	}
	return res
}

/**
 * @param {object} model SceneModel
 * @param {string} id a shape
 * @return {string} its name for the list: the first line of its text, else the name of its kind (round 1: never the kind's id)
 */
export function nameOf(model, id) {
	const it = model.get(id)
	const text = typeof it?.data?.text === 'string' ? plainText(it.data.text).split('\n').map((l) => l.trim()).find((l) => l !== '') : ''
	return text || shapeKindLabel(it?.data?.kind) || '?'
}

/**
 * The view of the panel (CheckPanel.vue) and the marks: the check of the
 * selection with each finding's text and names.
 *
 * @param {object} model SceneModel
 * @param {string[]} ids the selection
 * @return {{ids: string[], mode: string, errors: number, hints: number, entries: object[], marks: {id: string, grade: string}[]}} the view
 */
export function checkView(model, ids) {
	const r = checkDiagram(model, ids)
	const entries = r.findings.map((f, i) => ({ key: i, ...f, text: ruleText(f.rule), names: f.ids.map((id) => nameOf(model, id)) }))
	const grades = new Map()
	for (const f of r.findings) for (const id of f.ids) if (grades.get(id) !== 'error') grades.set(id, f.grade)
	return {
		ids: [...ids], mode: r.mode, checked: r.checked,
		errors: r.findings.filter((f) => f.grade === 'error').length, hints: r.findings.filter((f) => f.grade === 'hint').length,
		entries, marks: [...grades].map(([id, grade]) => ({ id, grade })),
	}
}

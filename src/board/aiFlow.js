/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * A flowchart from a prompt (factory job 269), pure: the AI gives only steps
 * and arrows (route 59 flow {nodes: [{type, text}], edges: [{from, to,
 * label}]}, ends as indexes, AiLayout::flow); Knorke lays them out from top
 * to bottom and builds the payload "Insert" pastes. Part of the lazy part
 * ai (util/parts.js aiFlow; the preview, components/aiPreview.js, uses
 * flowLayout too).
 *
 * flowLayout:
 * - a type is a flowchart shape of FLOW_SHAPES with its size;
 * - back arrows: a depth-first search from the nodes without an incoming
 *   arrow (in answer order), then from every node not reached yet; an arrow
 *   to a node on the current path is a back arrow (so every cycle has one);
 * - the layer of a node is the longest path over the forward arrows from a
 *   node of layer 0; the rows run top to bottom, GAP_Y apart, the nodes of a
 *   row top-aligned, GAP_X apart, the row centred on x = 0;
 * - within a row: layer 0 in answer order, every other row by the mean of
 *   the centres of its forward predecessors (each such node has one), ties
 *   in answer order. Deterministic: the same flow, the same boxes.
 *
 * flowPayload: one shape per node (registry defaults, the text as data.text)
 * and one elbow connector per arrow (registry defaults, the label as
 * data.label when not empty), both ends bound to the anchor of the shape
 * nearest to the bottom middle (start) and the top middle (end); a back
 * arrow from the right to the right. The payload goes through
 * validatePayload, as every pasted one does.
 *
 * (Job 340) A process (BPMN) and a flowchart with lanes: the flow of route
 * 59 also has lanes (role names), title and each node's lane (lanes.length
 * = the lane "Other", AiLayout::flow). laneLayout: the same back arrows
 * and layers (ranked), but a layer is a column, left to right, COL_GAP
 * apart; a node lies in the band of its lane, nodes of one lane and column
 * stacked in answer order STACK_GAP apart, the stack centred in the lane
 * and each node in its column. An event or gateway has its text as a label
 * below (shapes.js hasLabel): its cell is max(w, SYMBOL_LABEL_WRAP_W) wide
 * and LABEL_ROOM higher. A lane is the highest stack + 2 · LANE_PAD high,
 * at least LANE_LEAST; the frame has the head column of its lanes
 * (laneHeadW: 0 for one lane without a name) and SIDE left and right.
 * lanePayload: the frame with data.lanes (newLanes, the heights of the
 * layout) and data.title, its shapes as children (relative boxes; BPMN
 * shapes with the BPMN border), elbow connectors from the right to the
 * left anchor (a back arrow top to top: an event's or gateway's label is
 * below it, round 1); in a process an arrow at a
 * data object is an association (dotted, open arrow), every other one a
 * sequence flow (FLOWS.sequence).
 *
 * (Job 361) The flow of a process text (board/processText.js textFlow): a
 * node may carry kind, a shape kind of its own (its size from shapes.js
 * create, the type stays the table's fallback), an arrow message: true, a
 * message flow (FLOWS.message) in a process.
 */
import { anchorsFor, FLOWS } from '../model/connectors.js'
import { ulid } from '../model/ids.js'
import { laneHeadW, newLanes, orderedLanes } from '../model/lanes.js'
import { checkField, TYPES } from '../model/registry.js'
import { hasLabel, shapeOf } from '../model/shapes.js'
import { SYMBOL_LABEL_WRAP_W, TEXT_COLOR } from '../model/tokens.js'
import { validatePayload } from './clipboard.js'

// (job 276) the workshop from a prompt comes in the same part
export { workshopPayload } from './aiWorkshop.js'

/** The shape kind and size of each step type (AiLayout::FLOW_TYPES). */
export const FLOW_SHAPES = Object.freeze({
	start: Object.freeze({ kind: 'terminal', w: 160, h: 60 }),
	end: Object.freeze({ kind: 'terminal', w: 160, h: 60 }),
	step: Object.freeze({ kind: 'rect', w: 180, h: 80 }),
	decision: Object.freeze({ kind: 'diamond', w: 180, h: 110 }),
	document: Object.freeze({ kind: 'document', w: 180, h: 90 }),
	data: Object.freeze({ kind: 'parallelogram', w: 180, h: 80 }),
})
/** (Job 340) The BPMN shape kind and size of each step type of a process (AiLayout::PROCESS_TYPES). */
export const PROCESS_SHAPES = Object.freeze({
	start: Object.freeze({ kind: 'bpmnStart', w: 48, h: 48 }),
	end: Object.freeze({ kind: 'bpmnEnd', w: 48, h: 48 }),
	timer: Object.freeze({ kind: 'bpmnIntermediateTimer', w: 48, h: 48 }),
	message: Object.freeze({ kind: 'bpmnIntermediateMessage', w: 48, h: 48 }),
	task: Object.freeze({ kind: 'bpmnTask', w: 140, h: 80 }),
	user_task: Object.freeze({ kind: 'bpmnUserTask', w: 140, h: 80 }),
	exclusive: Object.freeze({ kind: 'bpmnExclusive', w: 64, h: 64 }),
	parallel: Object.freeze({ kind: 'bpmnParallel', w: 64, h: 64 }),
	data: Object.freeze({ kind: 'bpmnDataObject', w: 50, h: 64 }),
})
/** (Job 340) Gaps and room of a layout in lanes (see the header). */
export const COL_GAP = 80
export const STACK_GAP = 40
export const LANE_PAD = 40
export const LANE_LEAST = 160
export const SIDE = 40
export const LABEL_ROOM = 44
/** (Job 340) Most lanes (AiLayout::LANES_MAX). */
const LANES_AI_MAX = 8
/** Gap between the boxes of a row, and between two rows (room for labels). */
export const GAP_X = 60
export const GAP_Y = 80
/** Most nodes and arrows (AiLayout::DIAGRAM_NODES, FLOW_EDGES). */
const NODES_MAX = 50
const EDGES_MAX = 100

/**
 * @param {unknown} flow {nodes, edges} of route 59
 * @return {{nodes: object[], edges: object[], x: number, y: number, w: number, h: number}|null} boxes
 *   {type, kind, text, x, y, w, h, layer} and arrows {from, to, label, back}; x/y/w/h the hull; null: not a flow
 *   of at least two nodes and one arrow
 */
export function flowLayout(flow) {
	const g = ranked(flow, FLOW_SHAPES, 'step')
	if (!g) return null
	const { nodes, edges, preds } = g

	// rows top to bottom, each centred on x = 0
	const rows = []
	nodes.forEach((nd, i) => (rows[nd.layer] ??= []).push(i))
	let y = 0
	for (const row of rows) {
		if (!row) continue
		const key = new Map(row.map((i) => [i, preds[i].length === 0 ? null : preds[i].reduce((s, p) => s + nodes[p].x + nodes[p].w / 2, 0) / preds[i].length]))
		row.sort((a, b) => (key.get(a) === null || key.get(b) === null ? 0 : key.get(a) - key.get(b)) || a - b)
		let x = -(row.reduce((s, i) => s + nodes[i].w, 0) + GAP_X * (row.length - 1)) / 2
		for (const i of row) {
			nodes[i].x = x
			nodes[i].y = y
			x += nodes[i].w + GAP_X
		}
		y += Math.max(...row.map((i) => nodes[i].h)) + GAP_Y
	}
	const x0 = Math.min(...nodes.map((nd) => nd.x))
	const x1 = Math.max(...nodes.map((nd) => nd.x + nd.w))
	const y1 = Math.max(...nodes.map((nd) => nd.y + nd.h))
	return { nodes, edges, x: x0, y: 0, w: x1 - x0, h: y1 }
}

/**
 * The nodes (with their type, shape, lane and layer) and arrows (with back)
 * of a flow, the back arrows and layers of flowLayout.
 *
 * @param {unknown} flow {nodes, edges} of route 59
 * @param {object} table the shape of each type
 * @param {string} fallback the type of an unknown one
 * @return {{nodes: object[], edges: object[], preds: number[][]}|null} null: not a flow of at least two nodes and one arrow
 */
function ranked(flow, table, fallback) {
	if (!flow || typeof flow !== 'object' || !Array.isArray(flow.nodes) || !Array.isArray(flow.edges)) return null
	const nodes = flow.nodes.slice(0, NODES_MAX).map((nd) => {
		const type = Object.hasOwn(table, nd?.type) ? nd.type : fallback
		// (job 361) a node of the process text may name another kind: its own size
		const own = typeof nd?.kind === 'string' && checkField('shape', 'data.kind', nd.kind).ok ? shapeOf(nd.kind)?.create ?? {} : null
		const s = own ? { kind: nd.kind, w: own.w ?? TYPES.shape.defaults.w, h: own.h ?? TYPES.shape.defaults.h } : table[type]
		return { type, kind: s.kind, text: typeof nd?.text === 'string' ? nd.text : '', x: 0, y: 0, w: s.w, h: s.h, layer: 0, lane: nd?.lane }
	})
	const n = nodes.length
	const seen = new Set()
	const pairs = new Map()
	const edges = []
	for (const e of flow.edges) {
		if (edges.length >= EDGES_MAX) break
		const from = e?.from
		const to = e?.to
		if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from >= n || to >= n || from === to) continue
		// (job 774) the same two nodes again: an arrow of its own when it has its own label, on another side (twin)
		const label = typeof e.label === 'string' ? e.label : ''
		const key = JSON.stringify([from, to, label.trim(), e.message === true])
		if (seen.has(key)) continue
		seen.add(key)
		const twin = pairs.get(from + '>' + to) ?? 0
		pairs.set(from + '>' + to, twin + 1)
		edges.push({ from, to, label, back: false, message: e.message === true, twin })
	}
	if (n < 2 || edges.length === 0) return null

	// back arrows: iterative depth-first search, roots first
	const out = nodes.map(() => [])
	const indeg = new Array(n).fill(0)
	edges.forEach((e, i) => {
		out[e.from].push(i)
		indeg[e.to]++
	})
	const state = new Array(n).fill(0) // 0 new, 1 on the path, 2 done
	const roots = [...nodes.keys()].filter((i) => indeg[i] === 0).concat([...nodes.keys()])
	for (const r of roots) {
		if (state[r] !== 0) continue
		state[r] = 1
		const stack = [[r, 0]]
		while (stack.length > 0) {
			const top = stack[stack.length - 1]
			const [u, k] = top
			if (k >= out[u].length) {
				state[u] = 2
				stack.pop()
				continue
			}
			top[1]++
			const e = edges[out[u][k]]
			if (state[e.to] === 1) {
				e.back = true
			} else if (state[e.to] === 0) {
				state[e.to] = 1
				stack.push([e.to, 0])
			}
		}
	}

	// layers: longest path over the forward arrows (Kahn, answer order)
	const fin = new Array(n).fill(0)
	const preds = nodes.map(() => [])
	for (const e of edges) {
		if (e.back) continue
		fin[e.to]++
		preds[e.to].push(e.from)
	}
	const queue = [...nodes.keys()].filter((i) => fin[i] === 0)
	for (let qi = 0; qi < queue.length; qi++) {
		const u = queue[qi]
		for (const ei of out[u]) {
			const e = edges[ei]
			if (e.back) continue
			nodes[e.to].layer = Math.max(nodes[e.to].layer, nodes[u].layer + 1)
			if (--fin[e.to] === 0) queue.push(e.to)
		}
	}
	return { nodes, edges, preds }
}

/**
 * @param {string} kind shape kind
 * @param {number} px wanted anchor x (0..1)
 * @param {number} py wanted anchor y (0..1)
 * @return {[number, number]} the anchor of the kind nearest to it
 */
function nearestAnchor(kind, px, py) {
	let best = null
	for (const [ax, ay] of anchorsFor('shape', kind)) {
		const d = Math.hypot(ax - px, ay - py)
		if (best === null || d < best.d) best = { d, ax, ay }
	}
	return [best.ax, best.ay]
}

/**
 * @param {unknown} flow {nodes, edges} of route 59
 * @param {() => string} [newId] id generator
 * @return {object|null} a validated payload knorke:1 (board null): shapes, then connectors; null: no flow
 */
export function flowPayload(flow, newId = ulid) {
	const l = flowLayout(flow)
	if (!l) return null
	const ids = l.nodes.map(() => newId())
	const items = l.nodes.map((nd, i) => ({
		id: ids[i], t: 'shape', x: nd.x, y: nd.y, w: nd.w, h: nd.h, r: 0, parent: null,
		data: { kind: nd.kind, text: nd.text }, style: { ...TYPES.shape.defaults.style }, group: null,
	}))
	const end = (i, px, py) => {
		const [ax, ay] = nearestAnchor(l.nodes[i].kind, px, py)
		return { item: ids[i], ax, ay }
	}
	for (const e of l.edges) {
		const side = e.twin % 2 === 0 ? 0 : 1
		const data = e.twin > 0
			? { start: end(e.from, side, 0.5), end: end(e.to, side, 0.5), route: 'elbow' }
			: e.back
			? { start: end(e.from, 1, 0.5), end: end(e.to, 1, 0.5), route: 'elbow' }
			: { start: end(e.from, 0.5, 1), end: end(e.to, 0.5, 0), route: 'elbow' }
		if (e.label.trim() !== '') data.label = e.label.trim()
		items.push({ id: newId(), t: 'connector', x: 0, y: 0, w: 0, h: 0, r: 0, parent: null, data, style: { ...TYPES.connector.defaults.style }, group: null })
	}
	const v = validatePayload({ knorke: 1, board: null, origin: [l.x, l.y], items }, { maxItems: Infinity })
	return v.ok && v.skipped === 0 ? { ...v.payload, board: null } : null
}

/**
 * (Job 340) A process, or a flowchart with lanes, laid out in lanes (see
 * the header). Boxes relative to the frame's top left corner.
 *
 * @param {unknown} flow {nodes, edges, lanes, title} of route 59
 * @param {string} shape process | flowchart
 * @param {string} [other] the name of the lane "Other"
 * @return {{nodes: object[], edges: object[], lanes: {name: string, y: number, h: number}[], head: number, title: string, w: number, h: number}|null}
 *   null: not a flow of at least two nodes and one arrow
 */
export function laneLayout(flow, shape, other = 'Other') {
	const process = shape === 'process'
	const g = ranked(flow, process ? PROCESS_SHAPES : FLOW_SHAPES, process ? 'task' : 'step')
	if (!g) return null
	const { nodes, edges } = g
	const named = (Array.isArray(flow.lanes) ? flow.lanes : []).slice(0, LANES_AI_MAX).map((n) => (typeof n === 'string' ? n : ''))
	// lanes.length is the lane "Other"; without names one lane without a name
	for (const nd of nodes) {
		nd.lane = named.length === 0 ? 0 : Number.isInteger(nd.lane) && nd.lane >= 0 && nd.lane < named.length ? nd.lane : named.length
	}
	const lanes = named.length === 0 ? [{ name: '' }] : named.map((name) => ({ name }))
	if (named.length > 0 && nodes.some((nd) => nd.lane === named.length)) lanes.push({ name: other })

	const below = (nd) => process && hasLabel(nd.kind)
	const cellW = (nd) => (below(nd) ? Math.max(nd.w, SYMBOL_LABEL_WRAP_W) : nd.w)
	const cellH = (nd) => nd.h + (below(nd) ? LABEL_ROOM : 0)
	const cols = Math.max(...nodes.map((nd) => nd.layer)) + 1
	const colW = new Array(cols).fill(0)
	for (const nd of nodes) colW[nd.layer] = Math.max(colW[nd.layer], cellW(nd))
	// the stacks: lane × column, answer order
	const stacks = lanes.map(() => Array.from({ length: cols }, () => []))
	nodes.forEach((nd, i) => stacks[nd.lane][nd.layer].push(i))
	const stackH = (list) => list.reduce((s, i) => s + cellH(nodes[i]), 0) + STACK_GAP * Math.max(0, list.length - 1)
	let y = 0
	for (const [li, lane] of lanes.entries()) {
		lane.y = y
		lane.h = Math.max(LANE_LEAST, Math.max(...stacks[li].map(stackH)) + 2 * LANE_PAD)
		y += lane.h
	}
	const H = y
	const inner = colW.reduce((s, w) => s + w, 0) + COL_GAP * (cols - 1) + 2 * SIDE
	// the head column of the frame as it will be (laneHeadW)
	const probe = { t: 'frame', w: inner + 400, h: H, data: { lanes: newLanes(H, lanes.map((l) => l.name), seededRand()) } }
	const head = laneHeadW(probe)
	const W = head + inner
	let x = head + SIDE
	const colX = colW.map((w) => {
		const at = x
		x += w + COL_GAP
		return at
	})
	for (const [li, lane] of lanes.entries()) {
		for (let c = 0; c < cols; c++) {
			const list = stacks[li][c]
			let sy = lane.y + (lane.h - stackH(list)) / 2
			for (const i of list) {
				const nd = nodes[i]
				nd.x = colX[c] + (colW[c] - nd.w) / 2
				nd.y = sy
				sy += cellH(nd) + STACK_GAP
			}
		}
	}
	const title = typeof flow.title === 'string' ? flow.title : ''
	return { nodes, edges, lanes, head, title, w: W, h: H }
}

/** @return {() => number} fixed random numbers (the probe's lane keys need not be random) */
function seededRand() {
	let s = 11
	return () => {
		s = (s * 16807) % 2147483647
		return s / 2147483647
	}
}

/**
 * (Job 340) The payload of a process, or a flowchart with lanes: the frame
 * with lanes, its shapes as children, the connectors (see the header).
 *
 * @param {unknown} flow {nodes, edges, lanes, title} of route 59
 * @param {string} shape process | flowchart
 * @param {{newId?: () => string, rand?: () => number, other?: string}} [opts] id generator, random numbers (lane keys), the name of "Other"
 * @return {object|null} a validated payload knorke:1 (board null): the frame, its shapes, the connectors; null: no flow
 */
export function lanePayload(flow, shape, { newId = ulid, rand = Math.random, other = 'Other' } = {}) {
	const l = laneLayout(flow, shape, other)
	if (!l) return null
	const process = shape === 'process'
	const lanes = newLanes(l.h, l.lanes.map((ln) => ln.name), rand)
	orderedLanes(lanes).forEach((ln, i) => {
		lanes[ln.key].h = l.lanes[i].h
	})
	const fid = newId()
	const frameData = { lanes }
	if (l.title.trim() !== '') frameData.title = l.title.trim()
	const items = [{
		id: fid, t: 'frame', x: 0, y: 0, w: l.w, h: l.h, r: 0, parent: null,
		data: frameData, style: { fill: TYPES.frame.defaults.style.fill }, group: null,
	}]
	const shapeStyle = process ? { ...TYPES.shape.defaults.style, stroke: TEXT_COLOR } : { ...TYPES.shape.defaults.style }
	const ids = l.nodes.map(() => newId())
	l.nodes.forEach((nd, i) => items.push({
		id: ids[i], t: 'shape', x: nd.x, y: nd.y, w: nd.w, h: nd.h, r: 0, parent: fid,
		data: { kind: nd.kind, text: nd.text }, style: { ...shapeStyle }, group: null,
	}))
	const end = (i, px, py) => {
		const [ax, ay] = nearestAnchor(l.nodes[i].kind, px, py)
		return { item: ids[i], ax, ay }
	}
	const flat = (f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k.slice('style.'.length), v]))
	const sequence = flat(FLOWS.sequence)
	// (job 361) a message flow of the process text
	const message = flat(FLOWS.message)
	for (const e of l.edges) {
		const side = e.twin % 2 === 0 ? 0 : 1
		const data = e.twin > 0
			? { start: end(e.from, 0.5, side), end: end(e.to, 0.5, side), route: 'elbow' }
			: e.back
			? { start: end(e.from, 0.5, 0), end: end(e.to, 0.5, 0), route: 'elbow' }
			: { start: end(e.from, 1, 0.5), end: end(e.to, 0, 0.5), route: 'elbow' }
		if (e.label.trim() !== '') data.label = e.label.trim()
		const style = { ...TYPES.connector.defaults.style }
		if (process) {
			const assoc = l.nodes[e.from].type === 'data' || l.nodes[e.to].type === 'data'
			Object.assign(style, assoc ? { dash: 'dotted', startCap: 'none', endCap: 'arrow' } : e.message ? message : sequence)
		}
		items.push({ id: newId(), t: 'connector', x: 0, y: 0, w: 0, h: 0, r: 0, parent: null, data, style, group: null })
	}
	const v = validatePayload({ knorke: 1, board: null, origin: [0, 0], items }, { maxItems: Infinity })
	return v.ok && v.skipped === 0 ? { ...v.payload, board: null } : null
}

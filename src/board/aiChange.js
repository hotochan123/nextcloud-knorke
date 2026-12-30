/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * "Change with AI" (factory job 341), pure and lazy (part ai): the AI's
 * answer (route 59 change, AiChange) turned into ops against the diagram as
 * it is in the model, and the preview of the result.
 *
 * planChange (shapes; change {nodes: [{ref, type, text}], edges: [{from,
 * to, label}]}, ends as indexes):
 * - a node with ref keeps its shape: place, size, colour, comments, votes;
 *   a new text (other than its plain text, its lines joined, cut to
 *   TEXT_CUT, as the AI saw it) patches data.text, another type data.kind;
 * - a shape of the diagram without a node is deleted (actions.deleteItems,
 *   with its connectors);
 * - a connector between two kept shapes stays when its pair is in the
 *   answer (a new label patches data.label, '' removes it), else it is
 *   deleted; a new pair gets a new connector: the style and route of the
 *   diagram's first connector (none: the registry's, route elbow), ends at
 *   the anchors of the sides facing each other;
 * - a new node, in answer order: its neighbour is its first placed
 *   predecessor, else its first placed successor; it takes the neighbour's
 *   size, style and parent (none: the default size of its kind, the
 *   default style, the board). The axis runs from the neighbour to the next
 *   placed node on its way (mostly across: x, else y; none: down), the gap
 *   is theirs on that axis (none or overlapping: GAP). After a predecessor
 *   the new shape sits behind it on the axis, centred across; before a
 *   successor it takes the successor's place. Every placed shape reachable
 *   from the new one over the answer's arrows that does not start before
 *   its place moves on by its size plus the gap. A node without placed
 *   neighbours goes right of the diagram's hull (GAP_SIDE), one under the
 *   other.
 * One commit: patches, deletes, new shapes, new connectors; the inverse the
 * other way round. full when the board would have more than maxItems.
 *
 * planMindmapChange (change {nodes: [{ref, parent, text}]}, breadth-first):
 * new nodes as addChild makes them (a main branch gets its colour and
 * side), at their place among their siblings (o between their neighbours),
 * then moved nodes (p, o), then texts, then the deleted nodes children
 * first; each prefix of that list is a valid mind map, so the patches of at
 * most MM_PATCH_PATHS paths and their inverse (the same list backwards) are
 * too. The box as mindmapStep adds it (withBox); full over maxItemBytes or
 * MM_MAX_NODES.
 *
 * changePreview: the boxes and lines of the result for the window's SVG,
 * each with a status same | new | changed | removed (removed shapes at
 * their old place); a mind map's removed nodes as a list of texts; (job
 * 357) warnings of shapes that change their kind or lose all their arrows;
 * (job 360) and of each error of "Check diagram" (board/diagramCheck.js)
 * the result has and the diagram did not have before (checkWarnings).
 *
 * (Job 361) A process text (board/processText.js textChange) gives a node
 * cy, the absolute centre y of the lane of its role (the shape moves across
 * only, a kept one counts as changed), and an arrow message (true or false):
 * a new connector takes the line and tips of FLOWS of that kind over the
 * copied style, a kept one is patched to them when its kind differs.
 */
import { anchorsFor, FLOWS } from '../model/connectors.js'
import { ulid } from '../model/ids.js'
import {
	MM_MAX_NODES, addChild, applyMindmapPatch, estimateNodeSize, mindTree, mindmapBytes, mindmapLayout, nodePath, nodeText, nodesOf,
	textPath, toPatches, withBox,
} from '../model/mindmap.js'
import { checkField, fieldValue, TYPES } from '../model/registry.js'
import { plainText } from '../model/richText.js'
import { outlinePoints, shapeOf } from '../model/shapes.js'
import { keyBetween } from '../model/zorder.js'
import { deleteItems, maxItemsOf } from './actions.js'
import { absOf, clone, q2 } from './actionsBase.js'
import { endItem } from './aiChangeBase.js'
import { previewLabel } from '../components/aiPreview.js'
import { checkGraph, endsOf, graphOf, isMessageLine, isNodeKind, modeOf, poolOf, ruleText } from './diagramCheck.js'
import { shapeKindLabel } from '../components/labels.js'

/** Gap between a new shape and its neighbour without a measured one; right of the hull for one without neighbours. */
export const GAP = 80
export const GAP_SIDE = 60
/** Most code points of a text and a label the AI gets back (AiLayout::NODE_MAX, LABEL_MAX). */
const TEXT_CUT = 200
const LABEL_CUT = 50

/**
 * @param {unknown} text stored text
 * @param {number} max code points
 * @return {string} as the AI's cleaned answer would carry it: plain, lines trimmed and joined, cut
 */
function asSeen(text, max) {
	const plain = typeof text === 'string' ? plainText(text) : ''
	const lines = plain.split('\n').map((l) => l.trim()).filter((l) => l !== '')
	return [...lines.join(' ')].slice(0, max).join('').trim()
}

/**
 * @param {string} kind shape kind
 * @param {number} px wanted anchor x (0..1)
 * @param {number} py wanted anchor y (0..1)
 * @return {{ax: number, ay: number}} the anchor of the kind nearest to it
 */
function nearestAnchor(kind, px, py) {
	let best = null
	for (const [ax, ay] of anchorsFor('shape', kind)) {
		const d = Math.hypot(ax - px, ay - py)
		if (best === null || d < best.d) best = { d, ax, ay }
	}
	return best ? { ax: best.ax, ay: best.ay } : { ax: 0.5, ay: 0.5 }
}

/**
 * @param {{x: number, y: number, w: number, h: number}} a box
 * @param {{x: number, y: number, w: number, h: number}} b box
 * @return {[[number, number], [number, number]]} the wanted anchors of a and b on the sides facing each other
 */
function facing(a, b) {
	const dx = b.x + b.w / 2 - (a.x + a.w / 2)
	const dy = b.y + b.h / 2 - (a.y + a.h / 2)
	if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? [[1, 0.5], [0, 0.5]] : [[0, 0.5], [1, 0.5]]
	return dy >= 0 ? [[0.5, 1], [0.5, 0]] : [[0.5, 0], [0.5, 1]]
}

/**
 * The diagram of the state's ids in the model, with the answer's nodes on it.
 *
 * @param {object} model SceneModel
 * @param {string[]} ids state ids
 * @param {object} change route 59 change
 * @return {object|null} null: not a usable answer for these items
 */
function prepare(model, ids, change) {
	if (!change || !Array.isArray(change.nodes) || !Array.isArray(change.edges)) return null
	const shapes = ids.filter((id) => model.has(id) && model.get(id).t === 'shape')
	const conns = ids.filter((id) => model.has(id) && model.get(id).t === 'connector')
	const own = new Set(shapes)
	const nodes = []
	const used = new Set()
	for (const nd of change.nodes) {
		const ref = typeof nd?.ref === 'string' && own.has(nd.ref) && !used.has(nd.ref) ? nd.ref : null
		if (ref !== null) used.add(ref)
		const type = typeof nd?.type === 'string' && checkField('shape', 'data.kind', nd.type).ok ? nd.type : (ref ? model.get(ref).data.kind : 'rect')
		// (job 361) cy: the wanted absolute centre y (the lane of a process text's role)
		const cy = Number.isFinite(nd?.cy) ? nd.cy : null
		nodes.push({ ref, type, text: typeof nd?.text === 'string' ? nd.text : '', cy })
	}
	const n = nodes.length
	const seen = new Set()
	const pairs = new Map()
	const edges = []
	for (const e of change.edges) {
		const { from, to } = e ?? {}
		if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from >= n || to >= n || from === to) continue
		// (job 774) as aiFlow.js: two arrows with their own labels between the same two shapes
		const label = typeof e.label === 'string' ? e.label.trim() : ''
		const key = JSON.stringify([from, to, label, e.message === true])
		if (seen.has(key)) continue
		seen.add(key)
		const twin = pairs.get(from + '>' + to) ?? 0
		pairs.set(from + '>' + to, twin + 1)
		// (job 361) message: a process text names the kind of flow (true, false; else as before)
		edges.push({ from, to, label, message: typeof e.message === 'boolean' ? e.message : null, twin })
	}
	return { shapes, conns, nodes, edges }
}

/**
 * Places the new nodes (file comment).
 *
 * @param {object} model SceneModel
 * @param {object} d prepare()
 * @return {{box: object[], parent: (string|null)[], size: object[], style: object[]}} per node: absolute box, parent, size, style
 */
function place(model, d) {
	const { nodes, edges } = d
	const box = []
	const parent = []
	const style = []
	const placed = new Set()
	/** the node of each kept shape */
	const index = new Map()
	nodes.forEach((nd, i) => {
		if (nd.ref !== null) {
			index.set(nd.ref, i)
			const a = model.abs(nd.ref)
			const it = model.get(nd.ref)
			box[i] = { x: a.x, y: a.y, w: it.w, h: it.h }
			parent[i] = it.parent ?? null
			style[i] = clone(it.style ?? {})
			placed.add(i)
		}
	})
	const hullOf = () => {
		const bs = [...placed].map((i) => box[i])
		if (bs.length === 0) return { x: 0, y: 0, w: 0, h: 0 }
		const x0 = Math.min(...bs.map((b) => b.x))
		const y0 = Math.min(...bs.map((b) => b.y))
		return { x: x0, y: y0, w: Math.max(...bs.map((b) => b.x + b.w)) - x0, h: Math.max(...bs.map((b) => b.y + b.h)) - y0 }
	}
	let side = null
	const centre = (b, ax) => (ax === 'x' ? b.x + b.w / 2 : b.y + b.h / 2)
	const lead = (b, ax) => (ax === 'x' ? b.x : b.y)
	const len = (b, ax) => (ax === 'x' ? b.w : b.h)
	nodes.forEach((nd, i) => {
		if (nd.ref !== null) return
		const pred = edges.find((e) => e.to === i && placed.has(e.from))?.from
		const succ = pred === undefined ? edges.find((e) => e.from === i && placed.has(e.to))?.to : undefined
		const nb = pred ?? succ
		const kindSize = shapeOf(nd.type)?.create ?? null
		if (nb === undefined) {
			const w = kindSize?.w ?? TYPES.shape.defaults.w
			const h = kindSize?.h ?? TYPES.shape.defaults.h
			if (side === null) {
				const hl = hullOf()
				side = { x: hl.x + hl.w + GAP_SIDE, y: hl.y }
			}
			box[i] = { x: side.x, y: side.y, w, h }
			side.y += h + GAP / 4
			parent[i] = null
			style[i] = { ...clone(TYPES.shape.defaults.style), ...clone(kindSize?.style ?? {}) }
			placed.add(i)
			return
		}
		const nbBox = box[nb]
		const w = nbBox.w
		const h = nbBox.h
		parent[i] = parent[nb]
		style[i] = clone(style[nb])
		// the axis: the flow at the neighbour, from it to its successor, else from its predecessor to it;
		// first by the connectors of the board, then by the answer
		const ref = nodes[nb].ref
		const byBoard = (from, to) => (ref === null ? undefined : d.conns.map((c) => model.get(c))
			.map((c) => (endItem(c, from) === ref ? index.get(endItem(c, to)) : undefined)).find((k) => k !== undefined && k !== i))
		const after = byBoard('start', 'end') ?? edges.find((e) => e.from === nb && e.to !== i && placed.has(e.to))?.to
		const before = after === undefined ? byBoard('end', 'start') ?? edges.find((e) => e.to === nb && e.from !== i && placed.has(e.from))?.from : undefined
		let ax = 'y'
		let sign = 1
		let gap = GAP
		if (after !== undefined || before !== undefined) {
			const [a, b] = after !== undefined ? [nbBox, box[after]] : [box[before], nbBox]
			const dx = centre(b, 'x') - centre(a, 'x')
			const dy = centre(b, 'y') - centre(a, 'y')
			ax = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
			sign = (ax === 'x' ? dx : dy) < 0 ? -1 : 1
			const between = sign > 0 ? lead(b, ax) - (lead(a, ax) + len(a, ax)) : lead(a, ax) - (lead(b, ax) + len(b, ax))
			if (between > 1) gap = between
		}
		const nw = { x: 0, y: 0, w, h }
		const cross = ax === 'x' ? 'y' : 'x'
		if (cross === 'x') nw.x = centre(nbBox, 'x') - w / 2
		else nw.y = centre(nbBox, 'y') - h / 2
		if (pred !== undefined) {
			nw[ax] = sign > 0 ? lead(nbBox, ax) + len(nbBox, ax) + gap : lead(nbBox, ax) - gap - len(nw, ax)
		} else {
			nw[ax] = sign > 0 ? lead(nbBox, ax) : lead(nbBox, ax) + len(nbBox, ax) - len(nw, ax)
		}
		// the following ones move aside: reachable from the new node, not starting before its place
		const shift = len(nw, ax) + gap
		const reach = new Set()
		const queue = [i]
		while (queue.length > 0) {
			const k = queue.shift()
			for (const e of edges) {
				if (e.from === k && !reach.has(e.to) && e.to !== i) {
					reach.add(e.to)
					queue.push(e.to)
				}
			}
		}
		for (const k of reach) {
			if (!placed.has(k)) continue
			const b = box[k]
			const after = sign > 0 ? lead(b, ax) >= lead(nw, ax) - 1 : lead(b, ax) + len(b, ax) <= lead(nw, ax) + len(nw, ax) + 1
			if (after) box[k] = { ...b, [ax]: b[ax] + sign * shift }
		}
		box[i] = nw
		placed.add(i)
	})
	// (job 361) a wanted centre y moves the shape across only
	nodes.forEach((nd, i) => {
		if (nd.cy !== null && box[i]) box[i] = { ...box[i], y: nd.cy - box[i].h / 2 }
	})
	return { box, parent, style }
}

/**
 * The plan of a change of shapes (file comment).
 *
 * @param {object} model SceneModel
 * @param {string[]} ids state ids (shapes, then connectors)
 * @param {object} change route 59 change
 * @param {{limits?: object, newId?: () => string}} [o] board limits, id generator
 * @return {{ops: object[], inverse: object[], selectIds: string[], full: boolean, status: object}|null} status: per node and per arrow
 */
export function planChange(model, ids, change, { limits = null, newId = ulid } = {}) {
	const d = prepare(model, ids, change)
	if (!d) return null
	const { nodes, edges, shapes, conns } = d
	const { box, parent, style } = place(model, d)
	const ops = []
	const inv = []
	const status = { nodes: [], edges: [], removed: [], removedEdges: [] }
	// kept shapes: text, kind, place
	nodes.forEach((nd, i) => {
		if (nd.ref === null) {
			status.nodes[i] = 'new'
			return
		}
		const it = model.get(nd.ref)
		const a = model.abs(nd.ref)
		const p = {}
		const q = {}
		let changed = false
		if (nd.text !== '' && nd.text !== asSeen(it.data?.text, TEXT_CUT)) {
			p['data.text'] = nd.text
			q['data.text'] = it.data?.text ?? ''
			changed = true
		}
		if (nd.type !== it.data?.kind) {
			p['data.kind'] = nd.type
			q['data.kind'] = it.data?.kind
			changed = true
		}
		const dx = box[i].x - a.x
		const dy = box[i].y - a.y
		// (job 361) moved into the lane of its role
		if (nd.cy !== null && Math.abs(dy) > 0.5) changed = true
		if (Math.abs(dx) > 0.005 || Math.abs(dy) > 0.005) {
			// the whole placement group (x, y, parent): the server refuses a part of it
			p.x = q2(it.x + dx)
			p.y = q2(it.y + dy)
			p.parent = it.parent ?? null
			q.x = it.x
			q.y = it.y
			q.parent = it.parent ?? null
		}
		status.nodes[i] = changed ? 'changed' : 'same'
		if (Object.keys(p).length > 0) {
			ops.push({ o: 'patch', id: nd.ref, p })
			inv.push({ o: 'patch', id: nd.ref, p: q })
		}
	})
	const kept = new Set(nodes.filter((nd) => nd.ref !== null).map((nd) => nd.ref))
	const removedShapes = shapes.filter((id) => !kept.has(id))
	status.removed = removedShapes
	// connectors: by pair
	const pairs = new Map()
	for (const c of conns) {
		const it = model.get(c)
		const key = endItem(it, 'start') + '>' + endItem(it, 'end')
		pairs.set(key, [...(pairs.get(key) ?? []), c])
	}
	// (job 774) of several between the same two shapes the one with the same label, else the next one
	const labelOf = (c) => asSeen(typeof model.get(c).data?.label === 'string' ? model.get(c).data.label : '', LABEL_CUT)
	const ends = (e) => (nodes[e.from].ref !== null && nodes[e.to].ref !== null ? pairs.get(nodes[e.from].ref + '>' + nodes[e.to].ref) ?? [] : [])
	const connOf = edges.map(() => undefined)
	const taken = new Set()
	for (const exact of [true, false]) {
		edges.forEach((e, j) => {
			if (connOf[j] !== undefined) return
			connOf[j] = ends(e).find((c) => !taken.has(c) && (!exact || labelOf(c) === e.label))
			if (connOf[j] !== undefined) taken.add(connOf[j])
		})
	}
	const keptConns = new Set()
	const fresh = []
	edges.forEach((e, j) => {
		const c = connOf[j]
		if (c !== undefined) {
			keptConns.add(c)
			const it = model.get(c)
			const old = typeof it.data?.label === 'string' ? it.data.label : ''
			const p = {}
			const q = {}
			if (e.label !== asSeen(old, LABEL_CUT)) {
				p['data.label'] = e.label === '' ? null : e.label
				q['data.label'] = old === '' ? null : old
			}
			// (job 361) a flow that becomes a message flow (or no longer is one) takes its line and tips
			if (e.message !== null && e.message !== isMessageLine(it)) {
				for (const [k, v] of Object.entries(FLOWS[e.message ? 'message' : 'sequence'])) {
					p[k] = v
					q[k] = fieldValue(it, k)
				}
			}
			if (Object.keys(p).length > 0) {
				ops.push({ o: 'patch', id: c, p })
				inv.push({ o: 'patch', id: c, p: q })
				status.edges[j] = 'changed'
			} else {
				status.edges[j] = 'same'
			}
		} else {
			fresh.push(j)
			status.edges[j] = 'new'
		}
	})
	const removedConns = conns.filter((c) => !keptConns.has(c))
	status.removedEdges = removedConns
	const del = removedShapes.length + removedConns.length > 0 ? deleteItems(model, [...removedShapes, ...removedConns]) : { ops: [], inverse: [] }
	const newShapes = nodes.map((nd, i) => i).filter((i) => nodes[i].ref === null)
	if (model.size - removedShapes.length - removedConns.length + newShapes.length + fresh.length > maxItemsOf(limits)) {
		return { ops: [], inverse: [], selectIds: [], full: true, status }
	}
	// new shapes and connectors
	const idOf = nodes.map((nd) => nd.ref)
	const puts = []
	let z = model.maxZ(TYPES.shape.layer)
	for (const i of newShapes) {
		const id = newId()
		idOf[i] = id
		z = keyBetween(z, null)
		const pa = absOf(model, parent[i]) ?? { x: 0, y: 0 }
		puts.push({
			o: 'put', id, t: 'shape',
			p: { x: q2(box[i].x - pa.x), y: q2(box[i].y - pa.y), w: q2(box[i].w), h: q2(box[i].h), r: 0, z, parent: parent[i], data: { kind: nodes[i].type, text: nodes[i].text }, style: style[i] },
		})
	}
	const tmpl = conns.length > 0 ? model.get(conns[0]) : null
	const route = tmpl && checkField('connector', 'data.route', tmpl.data?.route).ok ? tmpl.data.route : 'elbow'
	let cz = model.maxZ(TYPES.connector.layer)
	const connPuts = []
	for (const j of fresh) {
		const e = edges[j]
		let [pa, pb] = facing(box[e.from], box[e.to])
		// (job 774) a second arrow between the same two shapes leaves on another side
		if (e.twin > 0) pa = pb = pa[0] === 0.5 ? [e.twin % 2, 0.5] : [0.5, e.twin % 2]
		const data = { ...clone(TYPES.connector.defaults.data ?? {}), route, start: { item: idOf[e.from], ...nearestAnchor(nodes[e.from].type, ...pa) }, end: { item: idOf[e.to], ...nearestAnchor(nodes[e.to].type, ...pb) } }
		if (e.label !== '') data.label = e.label
		cz = keyBetween(cz, null)
		const cs = clone(tmpl?.style ?? TYPES.connector.defaults.style)
		// (job 361) the kind of flow the process text names
		if (e.message !== null) for (const [k, v] of Object.entries(FLOWS[e.message ? 'message' : 'sequence'])) cs[k.slice('style.'.length)] = v
		connPuts.push({ o: 'put', id: newId(), t: 'connector', p: { x: 0, y: 0, w: 0, h: 0, r: 0, z: cz, parent: null, data, style: cs } })
	}
	const allOps = [...ops, ...del.ops, ...puts, ...connPuts]
	const inverse = [...connPuts.map((p) => ({ o: 'remove', id: p.id })), ...puts.map((p) => ({ o: 'remove', id: p.id })), ...del.inverse, ...inv]
	const selectIds = [
		...nodes.map((nd, i) => (status.nodes[i] === 'same' ? null : idOf[i])).filter((x) => x !== null),
		...connPuts.map((p) => p.id),
	]
	return { ops: allOps, inverse, selectIds: selectIds.length > 0 ? selectIds : [...kept], full: false, status, box, parent }
}

/**
 * The plan of a change of a mind map (file comment).
 *
 * @param {object} item the mind map
 * @param {object} change route 59 change {nodes}
 * @param {{measure?: Function, maxBytes?: number, rand?: () => number}} [o] text size, the item byte limit, random numbers
 * @return {{patches: object[], inverse: object[], full: boolean, status: object}|null} status {nodes: per answer node, removed: texts}
 */
export function planMindmapChange(item, change, { measure = estimateNodeSize, maxBytes = Infinity, rand = Math.random } = {}) {
	if (item?.t !== 'mindmap' || !Array.isArray(change?.nodes) || change.nodes.length === 0) return null
	const tree = mindTree(item)
	if (tree.root === null) return null
	const list = change.nodes
	const keys = []
	const used = new Set()
	for (let i = 0; i < list.length; i++) {
		const nd = list[i]
		const parent = i === 0 ? -1 : nd?.parent
		if (i > 0 && (!Number.isInteger(parent) || parent < 0 || parent >= i)) return null
		const ref = typeof nd?.ref === 'string' && tree.nodes.has(nd.ref) && !used.has(nd.ref) ? nd.ref : null
		if (i === 0 && ref !== tree.root) return null
		if (ref !== null) used.add(ref)
		keys.push(ref)
	}
	if (nodesOf(item.data).size + keys.filter((k) => k === null).length > MM_MAX_NODES) return { patches: [], inverse: [], full: true, status: null }
	const fwd = []
	const back = []
	const set = (path, value, before) => {
		fwd.push([path, value])
		back.push([path, before === undefined ? null : before])
	}
	let work = item
	const status = { nodes: [], removed: [] }
	// the children of each parent in the answer's order
	const kids = new Map()
	for (let i = 1; i < list.length; i++) {
		if (!kids.has(list[i].parent)) kids.set(list[i].parent, [])
		kids.get(list[i].parent).push(i)
	}
	const order = new Map()
	// new nodes first (parents before children: breadth-first)
	const fresh = new Set()
	for (let i = 1; i < list.length; i++) {
		if (keys[i] !== null) continue
		const r = addChild(work, keys[list[i].parent], {}, rand)
		if (r.error) return null
		keys[i] = r.key
		fresh.add(i)
		// a folded parent unfolds, as when adding by hand
		for (const [p, v] of Object.entries(r.p)) set(p, v, r.inv[p])
		work = applyMindmapPatch(work, r.p)
	}
	// the order among siblings: a kept child that stays and keeps the order keeps o
	for (const [pi, cs] of kids) {
		const pk = keys[pi]
		let prev = null
		cs.forEach((ci, n) => {
			const k = keys[ci]
			const old = tree.nodes.get(k)
			const stays = old && old.parent === pk && !fresh.has(ci) && (prev === null || old.n.o > prev)
			if (stays) {
				prev = old.n.o
				return
			}
			let next = null
			for (let m = n + 1; m < cs.length; m++) {
				const o2 = tree.nodes.get(keys[cs[m]])
				if (o2 && o2.parent === pk && !fresh.has(cs[m]) && (prev === null || o2.n.o > prev)) {
					next = o2.n.o
					break
				}
			}
			const o = keyBetween(prev, next)
			order.set(ci, o)
			prev = o
		})
	}
	// a new node gets its place among its siblings in its creation entry
	for (const i of fresh) {
		const at = fwd.findIndex(([p]) => p === nodePath(keys[i]))
		fwd[at] = [fwd[at][0], { ...fwd[at][1], o: order.get(i) }]
	}
	// moved nodes (breadth-first: a new parent's chain is final already)
	for (let i = 1; i < list.length; i++) {
		if (fresh.has(i)) continue
		const k = keys[i]
		const old = tree.nodes.get(k)
		const pk = keys[list[i].parent]
		if (old.parent !== pk) {
			set(nodePath(k) + '.p', pk, old.n.p)
			// a node of another parent has no side of its own
			if (old.n.d !== undefined && pk !== tree.root) set(nodePath(k) + '.d', null, old.n.d)
		}
		if (order.has(i)) set(nodePath(k) + '.o', order.get(i), old.n.o)
	}
	// texts
	for (let i = 0; i < list.length; i++) {
		const k = keys[i]
		const text = typeof list[i].text === 'string' ? list[i].text : ''
		if (fresh.has(i)) {
			if (text !== '') set(textPath(k), text, null)
			status.nodes[i] = 'new'
			continue
		}
		const before = nodeText(item.data, k)
		const old = tree.nodes.get(k)
		const changed = text !== '' && text !== asSeen(before, TEXT_CUT)
		if (changed) set(textPath(k), text, before === '' ? null : before)
		status.nodes[i] = changed || (i > 0 && old.parent !== keys[list[i].parent]) ? 'changed' : 'same'
	}
	// deleted nodes, children first (in the old tree)
	const keep = new Set(keys)
	const post = []
	const walk = (k) => {
		for (const c of tree.nodes.get(k)?.kids ?? []) walk(c)
		post.push(k)
	}
	walk(tree.root)
	for (const k of post) {
		if (keep.has(k)) continue
		const before = nodeText(item.data, k)
		status.removed.push(before)
		if (before !== '') set(textPath(k), null, before)
		set(nodePath(k), null, structuredClone(tree.nodes.get(k).n))
	}
	if (fwd.length === 0) return { patches: [], inverse: [], full: false, status }
	const patches = toPatches(fwd)
	const inverse = toPatches([...back].reverse())
	const box = withBox(item, { p: Object.assign({}, ...patches), inv: {} }, measure)
	const tail = ['x', 'y', 'parent', 'w', 'h'].filter((k) => Object.prototype.hasOwnProperty.call(box.p, k))
	if (tail.length > 0) {
		const last = patches[patches.length - 1]
		const into = Object.keys(last).length + tail.length <= 50 ? last : {}
		for (const k of tail) into[k] = box.p[k]
		if (into !== last) patches.push(into)
		for (const k of tail) inverse[inverse.length - 1][k] = box.inv[k]
	}
	let state = item
	for (const x of patches) state = applyMindmapPatch(state, x)
	if (mindmapBytes(state) > maxBytes) return { patches: [], inverse: [], full: true, status }
	return { patches, inverse, full: false, status, result: state }
}

/**
 * The preview of a change for the window (file comment).
 *
 * @param {object} model SceneModel
 * @param {'shapes'|'mindmap'} mode the task's mode
 * @param {string[]} ids state ids
 * @param {object} change route 59 change
 * @param {{measure?: Function}} [o] text size of mind map nodes
 * @return {{w: number, h: number, boxes: object[], lines: object[], removed: string[], counts: {added: number, changed: number, removed: number}}|null}
 */
export function changePreview(model, mode, ids, change, { measure = estimateNodeSize } = {}) {
	if (mode === 'mindmap') {
		const item = model.has(ids[0]) ? model.get(ids[0]) : null
		const plan = item ? planMindmapChange(item, change, { measure, rand: seeded() }) : null
		if (!plan || plan.full) return null
		const after = plan.result ?? item
		const l = mindmapLayout(after, measure)
		const keyStatus = new Map()
		// the keys of the answer's nodes: the kept ones by ref; new ones are those the item did not have
		const before = nodesOf(item.data)
		change.nodes.forEach((nd, i) => { if (typeof nd?.ref === 'string') keyStatus.set(nd.ref, plan.status.nodes[i]) })
		const byKey = new Map(l.nodes.map((nd) => [nd.key, nd]))
		const boxes = l.nodes.map((nd) => ({
			x: nd.x, y: nd.y, w: nd.w, h: nd.h, label: previewLabel(nd.text), d: null,
			status: before.has(nd.key) ? (keyStatus.get(nd.key) ?? 'same') : 'new',
		}))
		const lines = []
		for (const nd of l.nodes) {
			const p = nd.parent === null || nd.parent === undefined ? null : byKey.get(nd.parent)
			if (p) lines.push({ x1: p.x + p.w / 2, y1: p.y + p.h / 2, x2: nd.x + nd.w / 2, y2: nd.y + nd.h / 2, status: before.has(nd.key) ? 'same' : 'new', arrow: false })
		}
		const counts = { added: boxes.filter((b) => b.status === 'new').length, changed: boxes.filter((b) => b.status === 'changed').length, removed: plan.status.removed.length }
		return { w: l.w, h: l.h, boxes, lines, labels: [], removed: plan.status.removed.map((tx) => previewLabel(tx)), counts, warnings: [] }
	}
	const plan = planChange(model, ids, change, { newId: counter() })
	if (!plan) return null
	const d = prepare(model, ids, change)
	// removed shapes first: a shape that moves onto their old place is drawn above them
	const boxes = []
	for (const id of plan.status.removed) {
		const a = model.abs(id)
		const it = model.get(id)
		boxes.push({ x: a.x, y: a.y, w: it.w, h: it.h, kind: it.data?.kind ?? 'rect', label: previewLabel(plainText(it.data?.text ?? '')), status: 'removed' })
	}
	const lines = []
	const labels = []
	const edge = (a, b, status, label) => {
		const [p, q] = [rim(a, b), rim(b, a)]
		lines.push({ x1: p.x, y1: p.y, x2: q.x, y2: q.y, status, arrow: true })
		if (label) labels.push({ x: (p.x + q.x) / 2 + 4, y: (p.y + q.y) / 2 - 4, text: previewLabel(label), status })
	}
	const boxOfId = new Map()
	d.nodes.forEach((nd, i) => { if (nd.ref) boxOfId.set(nd.ref, plan.box[i]) })
	for (const id of plan.status.removed) {
		const a = model.abs(id)
		boxOfId.set(id, { x: a.x, y: a.y, w: model.get(id).w, h: model.get(id).h })
	}
	for (const c of plan.status.removedEdges) {
		const it = model.get(c)
		const a = boxOfId.get(endItem(it, 'start'))
		const b = boxOfId.get(endItem(it, 'end'))
		if (a && b) edge(a, b, 'removed', typeof it.data?.label === 'string' ? it.data.label : '')
	}
	// then the result above what goes
	d.edges.forEach((e, j) => edge(plan.box[e.from], plan.box[e.to], plan.status.edges[j], e.label))
	boxes.push(...d.nodes.map((nd, i) => ({ ...plan.box[i], kind: nd.type, label: previewLabel(nd.text), status: plan.status.nodes[i] })))
	if (boxes.length === 0) return null
	const x0 = Math.min(...boxes.map((b) => b.x))
	const y0 = Math.min(...boxes.map((b) => b.y))
	const x1 = Math.max(...boxes.map((b) => b.x + b.w))
	const y1 = Math.max(...boxes.map((b) => b.y + b.h))
	for (const b of boxes) {
		b.x -= x0
		b.y -= y0
		b.d = outlinePath(b.kind, b.w, b.h, b.x, b.y)
	}
	for (const l of lines) {
		l.x1 -= x0
		l.x2 -= x0
		l.y1 -= y0
		l.y2 -= y0
	}
	for (const lb of labels) {
		lb.x -= x0
		lb.y -= y0
	}
	const counts = {
		added: boxes.filter((b) => b.status === 'new').length,
		changed: boxes.filter((b) => b.status === 'changed').length,
		removed: plan.status.removed.length,
	}
	// the removed shapes also as a list below the picture: a shape that moves onto their place covers them
	const removed = plan.status.removed.map((x) => previewLabel(plainText(model.get(x).data?.text ?? '')) || model.get(x).data?.kind || '?')
	return { w: x1 - x0, h: y1 - y0, boxes, lines, labels, removed, counts, warnings: [...warningsOf(model, d), ...checkWarnings(model, ids, d, plan)] }
}

/**
 * (Job 357) What the user should look at before applying: a kept shape that
 * changes its kind, a kept shape that had arrows in the diagram and has none
 * afterwards (at most one per shape, kind first).
 *
 * @param {object} model SceneModel
 * @param {object} d prepare()
 * @return {{type: 'kind'|'alone', label: string}[]} label: its text, else its kind
 */
function warningsOf(model, d) {
	const out = []
	d.nodes.forEach((nd, i) => {
		if (!nd.ref) return
		const kind = model.get(nd.ref).data?.kind ?? 'rect'
		const label = previewLabel(nd.text) || previewLabel(plainText(model.get(nd.ref).data?.text ?? '')) || nd.type
		if (nd.type !== kind) {
			out.push({ type: 'kind', label })
			return
		}
		const before = d.conns.some((c) => endItem(model.get(c), 'start') === nd.ref || endItem(model.get(c), 'end') === nd.ref)
		if (before && !d.edges.some((e) => e.from === i || e.to === i)) out.push({ type: 'alone', label })
	})
	return out
}

/**
 * (Job 360) The errors of "Check diagram" the result has and the diagram had
 * not: the check of the state ids before, and of the answer's nodes and
 * arrows after (a kept shape in its pool, a new one in the pool of the
 * parent place() gives it; a kept pair's arrow is a message flow as its
 * connector was, a new one as the diagram's first connector, the one
 * planChange copies). An error is new when no error of the same rule had
 * the same kept shapes before (new shapes do not count in that key).
 *
 * @param {object} model SceneModel
 * @param {string[]} ids state ids
 * @param {object} d prepare()
 * @param {object} plan planChange
 * @return {{type: 'check', rule: string, text: string, label: string}[]} label: the names of its shapes
 */
function checkWarnings(model, ids, d, plan) {
	const mode = modeOf(d.nodes.map((nd) => nd.type))
	const nid = (i) => d.nodes[i].ref ?? 'new:' + i
	const pairs = new Map()
	for (const c of d.conns) {
		const it = model.get(c)
		const k = endItem(it, 'start') + '>' + endItem(it, 'end')
		if (!pairs.has(k)) pairs.set(k, it)
	}
	const tmpl = d.conns.length > 0 ? model.get(d.conns[0]) : null
	const nodes = d.nodes.map((nd, i) => ({
		id: nid(i), kind: nd.type, text: nd.text, pool: nd.ref ? poolOf(model, nd.ref) : poolOf(model, plan.parent?.[i] ?? null, true),
	})).filter((n) => isNodeKind(mode, n.kind))
	const edges = d.edges.map((e) => {
		const a = d.nodes[e.from].ref
		const b = d.nodes[e.to].ref
		const kept = a && b ? pairs.get(a + '>' + b) ?? null : null
		const c = kept ?? tmpl
		// (round 1) a kept connector flows as its tips say, as in graphOf (the AI gets it start → end)
		const [fa, fb] = kept ? endsOf(kept) : [a, b]
		const turned = kept !== null && fa === b && fb === a
		// (job 361) a process text names the kind of flow
		const message = e.message !== null ? e.message : !!c && isMessageLine(c)
		return { from: nid(turned ? e.to : e.from), to: nid(turned ? e.from : e.to), label: e.label, message: mode === 'bpmn' && message }
	})
	// (round 2) sorted: the order of the answer's nodes is not the order of the selection
	const key = (f) => f.rule + '|' + f.ids.filter((x) => !x.startsWith('new:')).sort().join(',')
	const had = new Set(checkGraph(graphOf(model, ids)).findings.filter((f) => f.grade === 'error').map(key))
	const name = (x) => {
		const i = x.startsWith('new:') ? Number(x.slice(4)) : d.nodes.findIndex((nd) => nd.ref === x)
		return previewLabel(d.nodes[i]?.text ?? '') || shapeKindLabel(d.nodes[i]?.type) || '?'
	}
	return checkGraph({ mode, nodes, edges }).findings
		.filter((f) => f.grade === 'error' && !had.has(key(f)))
		.map((f) => ({ type: 'check', rule: f.rule, text: ruleText(f.rule), label: f.ids.map(name).join(', ') }))
}

/**
 * @param {{x: number, y: number, w: number, h: number}} a box
 * @param {{x: number, y: number, w: number, h: number}} b box
 * @return {{x: number, y: number}} where the line from a's centre to b's centre leaves a
 */
function rim(a, b) {
	const cx = a.x + a.w / 2
	const cy = a.y + a.h / 2
	const dx = b.x + b.w / 2 - cx
	const dy = b.y + b.h / 2 - cy
	if (dx === 0 && dy === 0) return { x: cx, y: cy }
	const s = Math.min(dx === 0 ? Infinity : (a.w / 2) / Math.abs(dx), dy === 0 ? Infinity : (a.h / 2) / Math.abs(dy))
	return { x: cx + dx * s, y: cy + dy * s }
}

/**
 * @param {string} kind shape kind
 * @param {number} w width
 * @param {number} h height
 * @param {number} x left
 * @param {number} y top
 * @return {string|null} the outline of the kind as an SVG path, null: draw a rectangle
 */
function outlinePath(kind, w, h, x, y) {
	const pts = outlinePoints(kind, w, h)
	if (!Array.isArray(pts) || pts.length < 6) return null
	let d = ''
	for (let i = 0; i + 1 < pts.length; i += 2) d += (i === 0 ? 'M' : 'L') + r1(x + pts[i]) + ' ' + r1(y + pts[i + 1])
	return d + 'Z'
}

const r1 = (v) => Math.round(v * 10) / 10

/** @return {() => string} ids for the preview (never sent) */
function counter() {
	let n = 0
	return () => 'P' + String(++n).padStart(25, '0')
}

/** @return {() => number} the same random numbers each time (the preview's keys) */
function seeded() {
	let s = 7
	return () => {
		s = (s * 16807) % 2147483647
		return s / 2147483647
	}
}

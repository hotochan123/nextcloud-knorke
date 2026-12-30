/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * The preview of an AI diagram (factory job 268, AiDiagramDialog.vue): the
 * tree as the mind map "Insert" would put (actions.outlineOfTree,
 * mindmapFromOutline, mindmapLayout with estimateNodeSize), reduced to boxes
 * and lines for a small SVG. Texts are the first line of a node, cut to
 * LABEL_MAX characters; the dialog shows them as SVG text, never as markup.
 * Lines: from the middle of the parent to the middle of the child; in an
 * org chart right-angled (down, across, down) from the bottom of the parent
 * to the top of the child.
 * (Job 269) A flowchart (shape flowchart, the result {nodes, edges}):
 * flowPreview, the boxes of aiFlow.js flowLayout with their outlines (d),
 * right-angled arrows with tips and their labels.
 * (Job 276) A workshop (shape workshop, the result {parts}):
 * workshopPreview, one frame per part with its title at the top and a
 * small square for the note, WS_ROW frames per row.
 * (Job 340) A process (shape process) and a flowchart with lanes (its flow
 * has lanes): lanePreview, the boxes of aiFlow.js laneLayout in the pool
 * (pool: the frame, the lanes' borders and their names, turned), BPMN
 * outlines (bpmnOutline), the text of an event or gateway below it, the
 * arrows right-angled from right to left (a back arrow above), an
 * association dashed (dashed).
 */
import { outlineOfTree } from '../board/actions.js'
import { flowLayout, GAP_Y, laneLayout } from '../board/aiFlow.js'
import { WS_FILLS, workshopParts } from '../board/aiWorkshop.js'
import { mindmapFromOutline, mindmapLayout } from '../model/mindmap.js'
import { hasLabel } from '../model/shapes.js'
import { wrapLabel } from '../model/text.js'
import { t } from '../util/l10n.js'

/** Characters of a node's label in the preview. */
export const LABEL_MAX = 24

/**
 * @param {string} text node text
 * @return {string} its first line, at most LABEL_MAX characters (else cut with …)
 */
export function previewLabel(text) {
	const first = String(text ?? '').split('\n')[0].trim()
	const chars = [...first]
	return chars.length > LABEL_MAX ? chars.slice(0, LABEL_MAX - 1).join('') + '…' : first
}

/**
 * @param {unknown} tree {text, children} (route 59); (job 269) a flowchart's {nodes, edges}
 * @param {string} shape mindmap | org | tree | flowchart
 * @return {{w: number, h: number, boxes: object[], lines: string[]}|null} world units from 0/0; null: no tree
 */
export function aiPreview(tree, shape) {
	if (shape === 'process' || (shape === 'flowchart' && Array.isArray(tree?.lanes))) return lanePreview(tree, shape)
	if (shape === 'flowchart') return flowPreview(tree)
	if (shape === 'workshop') return workshopPreview(tree)
	const outline = outlineOfTree(tree)
	if (!outline) return null
	const { data } = mindmapFromOutline(outline, { rand: seeded() })
	const style = shape === 'org' || shape === 'tree' ? { layout: shape } : {}
	const l = mindmapLayout({ t: 'mindmap', data, style })
	const byKey = new Map(l.nodes.map((nd) => [nd.key, nd]))
	const boxes = l.nodes.map((nd) => ({
		key: nd.key, x: nd.x, y: nd.y, w: nd.w, h: nd.h, root: nd.key === l.root,
		stroke: nd.border ?? nd.color ?? '#3d4044', fill: nd.fill ?? '#ffffff', label: previewLabel(nd.text),
	}))
	const lines = []
	for (const nd of l.nodes) {
		const p = nd.parent === null || nd.parent === undefined ? null : byKey.get(nd.parent)
		if (!p) continue
		if (shape === 'org') {
			const x1 = p.x + p.w / 2
			const y1 = p.y + p.h
			const x2 = nd.x + nd.w / 2
			const mid = (y1 + nd.y) / 2
			lines.push(`M${r(x1)} ${r(y1)}V${r(mid)}H${r(x2)}V${r(nd.y)}`)
		} else {
			lines.push(`M${r(p.x + p.w / 2)} ${r(p.y + p.h / 2)}L${r(nd.x + nd.w / 2)} ${r(nd.y + nd.h / 2)}`)
		}
	}
	return { w: l.w, h: l.h, boxes, lines }
}

/** @param {number} v @return {number} rounded to 0.1 */
function r(v) {
	return Math.round(v * 10) / 10
}

/** @return {() => number} fixed random numbers (the preview's keys need not be random) */
function seeded() {
	let s = 7
	return () => {
		s = (s * 16807) % 2147483647
		return s / 2147483647
	}
}

/** (Job 774) Font size and line height of a box's text in a preview, the width a label below its box may take. */
const FS = 15
const LINE = 18
const BELOW_W = 120

/**
 * (Job 774) The lines of a box's label: wrapped inside its box (a diamond's
 * inside its middle), one below the box (ty) at BELOW_W, the last line that
 * fits ends in "…".
 *
 * @param {{label: string, x: number, y: number, w: number, h: number, ty?: number, slim?: boolean}} b box
 * @return {{text: string, y: number}[]} each line with its middle
 */
export function labelRows(b) {
	const below = b.ty !== undefined
	const w = below ? Math.max(b.w, BELOW_W) : b.w * (b.slim ? 0.62 : 1) - 16
	const max = below ? 2 : Math.max(1, Math.floor((b.h * (b.slim ? 0.6 : 1) - 8) / LINE))
	const all = wrapLabel(b.label, Math.max(FS, w), FS).map((x) => x.text.trim())
	const rows = all.slice(0, max)
	if (all.length > max) rows[max - 1] = rows[max - 1].replace(/.$/u, '…')
	const mid = below ? b.ty : b.y + b.h / 2 - ((rows.length - 1) * LINE) / 2
	return rows.map((text, i) => ({ text, y: r(mid + i * LINE) }))
}

/** (Job 269) Room right of the boxes for each back arrow of a flowchart preview. */
const BACK_STEP = 14

/**
 * (Job 269) The outline of a flowchart box as an SVG path (the preview's
 * simple forms: rectangle, pill, diamond, parallelogram, wavy-bottomed
 * document).
 *
 * @param {string} kind shape kind (aiFlow.js FLOW_SHAPES)
 * @param {number} x left
 * @param {number} y top
 * @param {number} w width
 * @param {number} h height
 * @return {string} path data
 */
export function flowOutline(kind, x, y, w, h) {
	const [X, Y, W, H] = [r(x), r(y), r(w), r(h)]
	if (kind === 'terminal') {
		const rr = r(h / 2)
		return `M${r(x + rr)} ${Y}H${r(x + w - rr)}A${rr} ${rr} 0 0 1 ${r(x + w - rr)} ${r(y + h)}H${r(x + rr)}A${rr} ${rr} 0 0 1 ${r(x + rr)} ${Y}Z`
	}
	if (kind === 'diamond') return `M${r(x + w / 2)} ${Y}L${r(x + w)} ${r(y + h / 2)}L${r(x + w / 2)} ${r(y + h)}L${X} ${r(y + h / 2)}Z`
	if (kind === 'parallelogram') return `M${r(x + w * 0.2)} ${Y}H${r(x + w)}L${r(x + w * 0.8)} ${r(y + h)}H${X}Z`
	if (kind === 'document') return `M${X} ${Y}H${r(x + w)}V${r(y + h * 0.85)}Q${r(x + w * 0.75)} ${r(y + h * 0.7)} ${r(x + w / 2)} ${r(y + h * 0.85)}T${X} ${r(y + h * 0.85)}Z`
	return `M${X} ${Y}h${W}v${H}h${-W}Z`
}

/**
 * (Job 269) The preview of a flowchart: the boxes of flowLayout with their
 * outlines, the arrows right-angled (forward: down, across, down into the
 * top middle; back: out of the right side, around the right of all boxes,
 * into the right side of the target) with a tip, each label as text at the
 * start of its line.
 *
 * @param {unknown} flow {nodes, edges} (route 59)
 * @return {{w: number, h: number, boxes: object[], lines: string[], labels: object[], arrows: true}|null} from 0/0; null: no flow
 */
export function flowPreview(flow) {
	const l = flowLayout(flow)
	if (!l) return null
	const dx = -l.x
	const boxes = l.nodes.map((nd, i) => ({
		key: 'n' + i, x: nd.x + dx, y: nd.y, w: nd.w, h: nd.h, root: false, stroke: '#3d4044', fill: '#ffffff',
		label: previewLabel(nd.text), slim: nd.kind === 'diamond', d: flowOutline(nd.kind, nd.x + dx, nd.y, nd.w, nd.h),
	}))
	const lines = []
	const labels = []
	let lane = l.w
	for (const e of l.edges) {
		const a = boxes[e.from]
		const b = boxes[e.to]
		const label = e.label === '' ? '' : previewLabel(e.label)
		// (job 774) a second arrow between the same two boxes runs around them too
		if (e.back || e.twin > 0) {
			lane += BACK_STEP
			const y1 = a.y + a.h / 2
			const y2 = b.y + b.h / 2
			lines.push(`M${r(a.x + a.w)} ${r(y1)}H${r(lane)}V${r(y2)}H${r(b.x + b.w)}`)
			if (label) labels.push({ x: r(a.x + a.w + 4), y: r(y1 - 4), text: label })
		} else {
			const x1 = a.x + a.w / 2
			const y1 = a.y + a.h
			const mid = b.y - GAP_Y / 2
			lines.push(`M${r(x1)} ${r(y1)}V${r(mid)}H${r(b.x + b.w / 2)}V${r(b.y)}`)
			if (label) labels.push({ x: r(x1 + 4), y: r(y1 + 14), text: label })
		}
	}
	return { w: lane, h: l.h, boxes, lines, labels, arrows: true }
}

/** (Job 276) Frames of a workshop preview per row, their size, gap, note square. */
const WS_ROW = 4
const WS_W = 200
const WS_H = 150
const WS_GAP = 24
const WS_NOTE = 56

/**
 * (Job 276) The preview of a workshop: one frame per part in rows of
 * WS_ROW (reading order = the order of the parts), the title (with its
 * minutes) at the top, a coloured square for the note of a part with a
 * question. frames = the count of frames (the dialog's label).
 *
 * @param {unknown} ws {parts} (route 59)
 * @return {{w: number, h: number, boxes: object[], lines: string[], frames: number}|null} from 0/0; null: no workshop
 */
export function workshopPreview(ws) {
	const parts = workshopParts(ws)
	if (!parts) return null
	const boxes = []
	parts.forEach((p, i) => {
		const x = (i % WS_ROW) * (WS_W + WS_GAP)
		const y = Math.floor(i / WS_ROW) * (WS_H + WS_GAP)
		boxes.push({ key: 'f' + i, x, y, w: WS_W, h: WS_H, root: false, stroke: '#3d4044', fill: '#ffffff', label: previewLabel(p.title), ty: y + 22 })
		if (p.question !== '') {
			boxes.push({ key: 'n' + i, x: x + 16, y: y + 48, w: WS_NOTE, h: WS_NOTE, root: false, stroke: 'none', fill: WS_FILLS[i % WS_FILLS.length], label: '' })
		}
	})
	const cols = Math.min(parts.length, WS_ROW)
	const rows = Math.ceil(parts.length / WS_ROW)
	return { w: cols * WS_W + (cols - 1) * WS_GAP, h: rows * WS_H + (rows - 1) * WS_GAP, boxes, lines: [], frames: parts.length }
}

/**
 * (Job 340) The outline of a BPMN box as an SVG path: a circle (an
 * intermediate event two), a rounded box, a diamond with its mark (× or
 * +), a sheet with a folded corner.
 *
 * @param {string} kind BPMN shape kind (aiFlow.js PROCESS_SHAPES)
 * @param {number} x left
 * @param {number} y top
 * @param {number} w width
 * @param {number} h height
 * @return {string} path data
 */
export function bpmnOutline(kind, x, y, w, h) {
	const circle = (rr) => `M${r(x + w / 2 - rr)} ${r(y + h / 2)}a${r(rr)} ${r(rr)} 0 1 0 ${r(2 * rr)} 0a${r(rr)} ${r(rr)} 0 1 0 ${r(-2 * rr)} 0Z`
	if (kind === 'bpmnIntermediateTimer' || kind === 'bpmnIntermediateMessage') return circle(w / 2) + circle(w / 2 - 4)
	if (kind.startsWith('bpmnStart') || kind.startsWith('bpmnEnd')) return circle(w / 2)
	const cx = x + w / 2
	const cy = y + h / 2
	if (kind === 'bpmnExclusive' || kind === 'bpmnParallel') {
		const m = w * 0.18
		const mark = kind === 'bpmnExclusive'
			? `M${r(cx - m)} ${r(cy - m)}L${r(cx + m)} ${r(cy + m)}M${r(cx + m)} ${r(cy - m)}L${r(cx - m)} ${r(cy + m)}`
			: `M${r(cx)} ${r(cy - m)}V${r(cy + m)}M${r(cx - m)} ${r(cy)}H${r(cx + m)}`
		return `M${r(cx)} ${r(y)}L${r(x + w)} ${r(cy)}L${r(cx)} ${r(y + h)}L${r(x)} ${r(cy)}Z` + mark
	}
	if (kind === 'bpmnDataObject') {
		return `M${r(x)} ${r(y)}H${r(x + w * 0.75)}L${r(x + w)} ${r(y + h * 0.2)}V${r(y + h)}H${r(x)}Z`
			+ `M${r(x + w * 0.75)} ${r(y)}V${r(y + h * 0.2)}H${r(x + w)}`
	}
	const k = 8
	return `M${r(x + k)} ${r(y)}H${r(x + w - k)}Q${r(x + w)} ${r(y)} ${r(x + w)} ${r(y + k)}V${r(y + h - k)}Q${r(x + w)} ${r(y + h)} ${r(x + w - k)} ${r(y + h)}`
		+ `H${r(x + k)}Q${r(x)} ${r(y + h)} ${r(x)} ${r(y + h - k)}V${r(y + k)}Q${r(x)} ${r(y)} ${r(x + k)} ${r(y)}Z`
}

/** (Job 340) Room above the boxes for each back arrow of a preview in lanes. */
const BACK_DROP = 8

/**
 * (Job 340) The preview of a process or a flowchart with lanes (see the header).
 *
 * @param {unknown} flow {nodes, edges, lanes, title} (route 59)
 * @param {string} shape process | flowchart
 * @return {{w: number, h: number, boxes: object[], lines: string[], dashed: string[], labels: object[], arrows: true, pool: object}|null} from 0/0; null: no flow
 */
export function lanePreview(flow, shape) {
	const l = laneLayout(flow, shape, t('knorke', 'Other'))
	if (!l) return null
	const process = shape === 'process'
	const boxes = l.nodes.map((nd, i) => {
		const below = process && hasLabel(nd.kind)
		return {
			key: 'n' + i, x: nd.x, y: nd.y, w: nd.w, h: nd.h, root: false, stroke: '#3d4044', fill: '#ffffff',
			label: previewLabel(nd.text), ty: below ? nd.y + nd.h + 16 : undefined, slim: nd.kind === 'diamond',
			sw: nd.kind.startsWith('bpmnEnd') ? 4 : 2,
			d: process ? bpmnOutline(nd.kind, nd.x, nd.y, nd.w, nd.h) : flowOutline(nd.kind, nd.x, nd.y, nd.w, nd.h),
		}
	})
	const lines = []
	const dashed = []
	const labels = []
	let backs = 0
	for (const e of l.edges) {
		const a = boxes[e.from]
		const b = boxes[e.to]
		const label = e.label === '' ? '' : previewLabel(e.label)
		let d
		if (e.twin > 0) {
			// (job 774) a second arrow between the same two boxes below them
			const y = Math.max(a.y + a.h, b.y + b.h) + 8 + 6 * e.twin
			d = `M${r(a.x + a.w / 2)} ${r(a.y + a.h)}V${r(y)}H${r(b.x + b.w / 2)}V${r(b.y + b.h)}`
			if (label) labels.push({ x: r(a.x + a.w / 2 + 4), y: r(y - 3), text: label })
		} else if (e.back) {
			// (round 1) above the boxes: the label of an event or gateway is below it
			const y = Math.max(2, Math.min(a.y, b.y) - 12 - BACK_DROP * backs++)
			d = `M${r(a.x + a.w / 2)} ${r(a.y)}V${r(y)}H${r(b.x + b.w / 2)}V${r(b.y)}`
			if (label) labels.push({ x: r(a.x + a.w / 2 + 4), y: r(a.y - 6), text: label })
		} else {
			const x1 = a.x + a.w
			const y1 = a.y + a.h / 2
			const x2 = b.x
			const mid = (x1 + x2) / 2
			d = `M${r(x1)} ${r(y1)}H${r(mid)}V${r(b.y + b.h / 2)}H${r(x2)}`
			if (label) labels.push({ x: r(x1 + 4), y: r(y1 - 6), text: label })
		}
		// (job 361) a message flow of a process text dashed too
		const assoc = process && (l.nodes[e.from].type === 'data' || l.nodes[e.to].type === 'data' || e.message === true)
		;(assoc ? dashed : lines).push(d)
	}
	const pool = {
		w: l.w, h: l.h, head: l.head, title: previewLabel(l.title),
		lanes: l.lanes.map((ln, i) => ({ key: 'lane' + i, y: ln.y, h: ln.h, label: previewLabel(ln.name), cx: r(l.head / 2), cy: r(ln.y + ln.h / 2) })),
	}
	return { w: l.w, h: l.h, boxes, lines, dashed, labels, arrows: true, pool }
}

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * "Check diagram" (factory job 360), the part every page needs: the kinds of
 * a diagram's nodes and whether the context bar offers the button. The check
 * itself is the lazy board/diagramCheck.js.
 */
import { BASIC_KINDS, BPMN_GROUPS, FLOWCHART_KINDS } from '../model/shapes.js'

/** The BPMN flow nodes: events, tasks, gateways (not data). */
export const FLOW_NODES = new Set([...BPMN_GROUPS.events, ...BPMN_GROUPS.tasks, ...BPMN_GROUPS.gateways])
/** The nodes of a flowchart. */
export const FLOW_KINDS = new Set([...FLOWCHART_KINDS, ...BASIC_KINDS])
/** The kinds that make a selection a diagram the bar offers to check. */
const MARKS = new Set([...FLOW_NODES, 'terminal', 'diamond'])
/** Most items the offer looks at below the selected frames. */
const SCAN_MAX = 2000

/**
 * @param {object} model SceneModel (get, has, childrenOf)
 * @param {object[]} items the selected items
 * @return {boolean} the selection (frames with their descendants) holds a BPMN flow node, a terminal or a diamond
 */
export function checkable(model, items) {
	const queue = [...items]
	for (let n = 0; n < queue.length && n < SCAN_MAX; n++) {
		const it = queue[n]
		if (it?.t === 'shape' && MARKS.has(it.data?.kind)) return true
		if (it?.t === 'frame' && model) for (const k of model.childrenOf(it.id)) if (model.has(k)) queue.push(model.get(k))
	}
	return false
}

/** (Job 371) The types a pure diagram consists of (frames only as containers). */
const DIAGRAM_TYPES = new Set(['shape', 'connector', 'frame'])

/**
 * (Job 371) The selection is only a diagram: every selected item and every
 * item below a selected frame is a shape, a connector or a frame, and it holds
 * a diagram node (checkable). Such a selection gets "Process text" instead of
 * "Summarise with AI". A selection larger than SCAN_MAX counts as not pure.
 *
 * @param {object} model SceneModel (get, has, childrenOf)
 * @param {object[]} items the selected items
 * @return {boolean} only shapes and connectors (in frames too), with a BPMN flow node, a terminal or a diamond
 */
export function pureDiagram(model, items) {
	if (!Array.isArray(items) || items.length === 0) return false
	const queue = [...items]
	for (let n = 0; n < queue.length; n++) {
		if (n >= SCAN_MAX) return false
		const it = queue[n]
		if (!DIAGRAM_TYPES.has(it?.t)) return false
		if (it.t === 'frame' && model) for (const k of model.childrenOf(it.id)) if (model.has(k)) queue.push(model.get(k))
	}
	return checkable(model, items)
}

/**
 * (Job 366) The board menu's "Check diagram" and "Process text" for people
 * who do not edit: the whole board holds a diagram. Walks the model without
 * a copy and stops at the first node (it runs after every model change).
 *
 * @param {object} model SceneModel (ids, get)
 * @return {boolean} a BPMN flow node, a terminal or a diamond lies on the board
 */
export function boardCheckable(model) {
	if (!model || typeof model.ids !== 'function') return false
	for (const id of model.ids()) {
		const it = model.get(id)
		if (it?.t === 'shape' && MARKS.has(it.data?.kind)) return true
	}
	return false
}

/** (Job 639) The kinds of the BPMN shapes "As BPMN" saves (board/bpmnFile.js ELEMENTS). */
const BPMN_KINDS = new Set(Object.values(BPMN_GROUPS).flat())

/**
 * (Job 639) The menu's "Export ▸" offers "As BPMN": a selected item or one
 * below it (its children, theirs, …) is a BPMN shape, as "As BPMN" would find
 * one (board/bpmnFile.js bpmnXml of scene/exportImage.js exportIds). A
 * selection with more than SCAN_MAX items to look at counts as holding one
 * (better offered than missing; the export says when there is none).
 *
 * @param {object} model SceneModel (get, has, childrenOf)
 * @param {object[]} items the selected items
 * @return {boolean}
 */
export function bpmnIn(model, items) {
	if (!Array.isArray(items)) return false
	const queue = [...items]
	for (let n = 0; n < queue.length; n++) {
		if (n >= SCAN_MAX) return true
		const it = queue[n]
		if (it?.t === 'shape' && BPMN_KINDS.has(it.data?.kind)) return true
		if (model && typeof it?.id === 'string') for (const k of model.childrenOf(it.id) ?? []) if (model.has(k)) queue.push(model.get(k))
	}
	return false
}

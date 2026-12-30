/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Pure keys of the board session (job 774, out of BoardSession.js): the lease key and the patch path of a text, what
 * an item shows in the context bar, and the comparison of two boxes. No state, no DOM.
 */
import {
	CGROUP_KEY_RE, COL_KEY_RE, LANE_KEY_RE, LGROUP_KEY_RE, colBands, colRuns, hasLanes, laneBands, laneRuns,
} from '../model/lanes.js'
import { NODE_KEY_RE, nodeOfTextPath, nodesOf, textPath as nodeTextPath } from '../model/mindmap.js'
import { itemKey } from '../model/paths.js'
import { fieldRule, fieldValue } from '../model/registry.js'
import { shownBorder } from '../model/shapes.js'
import { cellOfPath, cellPath, hasCell } from '../model/table.js'
import { shownColor, shownLine } from '../model/tokens.js'

/**
 * (Job 173) The lease key of an item's text, or of one cell of a table.
 *
 * @param {string} id item id
 * @param {string|null} [cell] "<col>.<row>" of a table
 * @return {string} '<id>' or '<id>#<col>.<row>'
 */
export function leaseKey(id, cell = null) {
	return typeof cell === 'string' && cell !== '' ? id + '#' + cell : id
}

/**
 * @param {string} key lease key (leaseKey)
 * @return {[string, (string|null)]} item id and cell (null for an item's text)
 */
export function leaseParts(key) {
	const i = typeof key === 'string' ? key.indexOf('#') : -1
	return i < 0 ? [key, null] : [key.slice(0, i), key.slice(i + 1)]
}

/**
 * (Job 195) The text path of a sub-key: a table's cell "<col>.<row>" or a
 * mind map's node "n<8>" (its text data.texts.<pot>.<key>); (job 199) a
 * frame's lane "l<8>" (its name data.lanes.<key>.t); (job 208) its column
 * "c<8>" (data.cols.<key>.t).
 *
 * @param {string} cell sub-key
 * @return {string} its patch path
 */
export function subPath(cell) {
	if (COL_KEY_RE.test(cell)) return 'data.cols.' + cell + '.t'
	// job 225: the name of a lane group or a column group
	if (LGROUP_KEY_RE.test(cell)) return 'data.lgroups.' + cell
	if (CGROUP_KEY_RE.test(cell)) return 'data.cgroups.' + cell
	return NODE_KEY_RE.test(cell) ? nodeTextPath(cell) : LANE_KEY_RE.test(cell) ? 'data.lanes.' + cell + '.t' : cellPath(cell)
}

/** (job 774) The name paths of a frame: a lane or a column (data.lanes.<key>.t), a group of them (data.lgroups.<key>). */
const NAME_PATH_RE = /^data\.(?:(?:lanes|cols)\.([^.]+)\.t|(?:lgroups|cgroups)\.([^.]+))$/

/**
 * @param {unknown} path patch path
 * @return {string|null} (job 195) its sub-key: the cell of data.cells.<col>.<row>, the node of
 *   data.texts.<pot>.<key>, (job 774) the lane, column or group whose name it is, else null
 */
export function subOfPath(path) {
	const name = typeof path === 'string' ? NAME_PATH_RE.exec(path) : null
	return name ? name[1] ?? name[2] : cellOfPath(path) ?? nodeOfTextPath(path)
}

/**
 * @param {object|null} item table, mind map or (job 199) frame with lanes
 * @param {string} cell sub-key
 * @return {boolean} (job 195) the table has the cell, the mind map the node; (job 199) the frame the lane (job 208:
 *   or the column)
 */
export function hasSub(item, cell) {
	// job 225: or a group of its lanes or columns
	if (item?.t === 'frame') return hasLanes(item) && [...laneBands(item), ...colBands(item), ...laneRuns(item), ...colRuns(item)].some((b) => b.key === cell)
	return item?.t === 'mindmap' ? nodesOf(item.data).has(cell) : hasCell(item, cell)
}

/**
 * @param {{x: number, y: number, w: number, h: number, r?: number}|null} a absolute box (SceneModel.abs)
 * @param {{x: number, y: number, w: number, h: number, r?: number}|null} b absolute box
 * @return {boolean} the same x, y, w, h and r (job 146)
 */
export function sameAbs(a, b) {
	if (!a || !b) {
		return a === b
	}
	return a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h && (a.r ?? 0) === (b.r ?? 0)
}

/** (job 774) What the context bar never shows of an item: its texts, votes and reactions. */
const BAR_BLIND = Object.freeze(['text', 'title', 'label', 'cells', 'texts', 'react'])

/**
 * (Job 774) Everything of an item the context bar may show, as one string: when it changes, the selection is reported
 * again. Its place, lock and group are compared on their own (flushVisible).
 *
 * @param {object} it WireItem
 * @return {string}
 */
export function barKey(it) {
	const data = Object.fromEntries(Object.entries(it.data ?? {}).filter(([k]) => !BAR_BLIND.includes(k)))
	return itemKey({ id: it.id, t: it.t, data, style: it.style })
}

/**
 * (Job 227) The display value of a field for selection v2: a colour field
 * (rule 'color') as it is drawn (tokens.shownColor; a connector's line
 * through shownLine, job 260: a shape's border through shownBorder), anything else as fieldValue gives it.
 *
 * @param {object} it WireItem
 * @param {string} path field path
 * @return {unknown} the value, null when there is none
 */
export function shownField(it, path) {
	const v = fieldValue(it, path) ?? null
	if (fieldRule(it.t, path)?.[0] !== 'color') {
		return v
	}
	if (path === 'style.stroke' && it.t === 'connector') return shownLine(v)
	// job 260: a shape's old default border as it is drawn (shapes.js shownBorder)
	if (path === 'style.stroke' && it.t === 'shape') return shownBorder(fieldValue(it, 'data.kind'), v)
	return shownColor(v)
}

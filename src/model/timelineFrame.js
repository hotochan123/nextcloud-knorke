/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Timeline on the board (factory job 291): the parts of model/timeline.js
 * that need a timeline frame and its lanes (model/lanes.js), pure.
 *
 * - axisOf: the axis of a timeline at its absolute box: x0 (world x of unit
 *   0, right of the head column), the units it shows (a fraction for a cut
 *   last one), top (the axis height) and the line of today
 * - timelineAt: the topmost timeline whose rows (below the axis, right of
 *   the head column) hold a world point
 * - snapBox: the live snap of one dragged bar or milestone whose centre lies
 *   in the rows of a timeline (x only)
 * - timelineCsv: one CSV line per bar and milestone (direct children of the
 *   kinds tlBar and tlMilestone) in the order of the rows (lanes.js members),
 *   then by their start, then by y; Row (the lane's name), Text (plainText),
 *   Start and End (job 320: the exact dates read off the axis,
 *   model/timeline.js barDates, milestoneDate)
 * - retimeOps (job 320): the patches that keep the dates of the bars and
 *   milestones when the axis changes (job 324: too short or long bars clamped)
 */
import { colTop, isTimeline, laneBands, laneHeadW, laneMembers } from './lanes.js'
import { isLocked } from './locks.js'
import { plainText } from './richText.js'
import { csvField } from './table.js'
import {
	TL_UNIT_W, barDates, dayUnits, isTlShape, localToday, milestoneDate, remapBox, snapX,
} from './timeline.js'

/**
 * @param {object} item a timeline (isTimeline)
 * @param {{x: number, y: number, w: number, h: number}} a its absolute box
 * @param {string} [today] the local date of today (timeline.js localToday)
 * @return {{x0: number, units: number, top: number, head: number, today: (number|null)}} today: x of its line relative
 *   to the frame, null when it lies outside the axis
 */
export function axisOf(item, a, today = localToday()) {
	const head = laneHeadW(item, a.w)
	const units = Math.max(0, (a.w - head) / TL_UNIT_W)
	const u = dayUnits(item.data.tl, today)
	const lx = u === null ? null : head + u * TL_UNIT_W
	return { x0: a.x + head, units, top: colTop(item, a.h), head, today: lx !== null && lx >= head && lx <= a.w ? lx : null }
}

/**
 * @param {object} model SceneModel (topContainerAt, get, abs)
 * @param {number} wx world x
 * @param {number} wy world y
 * @param {Iterable<string>} [exclude] containers to skip
 * @return {string|null} the topmost container at the point when it is a timeline and the point lies in its rows
 */
export function timelineAt(model, wx, wy, exclude = new Set()) {
	const id = model.topContainerAt(wx, wy, exclude)
	const it = id !== null ? model.get(id) : null
	if (!isTimeline(it)) return null
	const a = model.abs(id)
	if (!a || a.r) return null
	return wx >= a.x + laneHeadW(it, a.w) && wy >= a.y + colTop(it, a.h) ? id : null
}

/**
 * The live snap of a dragged bar or milestone (x only).
 *
 * @param {object} model SceneModel
 * @param {object} item the dragged item (a shape)
 * @param {{x: number, y: number, w: number, h: number}} box its box after the raw move (world, unrotated)
 * @param {Iterable<string>} [exclude] the dragged items (never the target)
 * @return {number|null} the snapped x, null when it does not snap (no bar or milestone, no timeline under its centre)
 */
export function snapBox(model, item, box, exclude = new Set()) {
	if (!isTlShape(item)) return null
	const id = timelineAt(model, box.x + box.w / 2, box.y + box.h / 2, exclude)
	if (id === null) return null
	const a = model.abs(id)
	return snapX(item.data.kind, box.x, box.w, a.x + laneHeadW(model.get(id), a.w))
}

/**
 * @param {object} model SceneModel (get, abs, childrenOf)
 * @param {string} id a timeline
 * @param {string} [sep] separator (table.js csvSeparator)
 * @param {{row: string, text: string, start: string, end: string}} [head] the column names (translated)
 * @return {string|null} UTF-8 with BOM, CRLF after every line; null for no timeline
 */
export function timelineCsv(model, id, sep = ',', head = { row: 'Row', text: 'Text', start: 'Start', end: 'End' }) {
	const it = model?.has?.(id) ? model.get(id) : null
	if (!isTimeline(it)) return null
	const a = model.abs(id)
	const x0 = a.x + laneHeadW(it, a.w)
	const tl = it.data.tl
	const bands = laneBands(it, a.h)
	const members = laneMembers(model, id, bands)
	const lines = [[head.row, head.text, head.start, head.end]]
	for (const b of bands) {
		const rows = []
		for (const cid of members.get(b.key) ?? []) {
			const c = model.get(cid)
			if (!isTlShape(c) || c.parent !== id) continue
			const ca = model.abs(cid)
			const box = { x: ca.x, w: ca.w }
			const d = c.data.kind === 'tlMilestone' ? milestoneDate(tl, box, x0) : barDates(tl, box, x0)
			const first = d.date ?? d.start
			rows.push({ from: d.from, y: ca.y, line: [b.title, plainText(typeof c.data.text === 'string' ? c.data.text : ''), first, d.end ?? first] })
		}
		rows.sort((p, q) => p.from - q.from || p.y - q.y)
		for (const r of rows) lines.push(r.line)
	}
	return '﻿' + lines.map((l) => l.map((f) => csvField(f, sep)).join(sep) + '\r\n').join('')
}

/** Smallest and largest width of a shape (registry.js shape size) and the largest |x| (Limits::NUM_ABS_MAX). */
const BAR_W_MIN = 10
const BAR_W_MAX = 20000
const ABS_MAX = 1e7

/**
 * (Job 320) The patches that keep the dates of the direct children of the
 * kinds tlBar and tlMilestone when a timeline's axis becomes next: a bar
 * moves and stretches, a milestone moves (model/timeline.js remapBox). y,
 * h and the parent stay (sent along: the placement x, y, parent is one
 * group); a child that does not move gets no patch. Job 324: a bar that
 * would get narrower than 10 or wider than 20000 gets that width (its start
 * stays, its end moves), an x beyond ±1e7 gets ±1e7; each such child counts
 * in adjusted (one with a non-finite box gets no patch and counts too).
 *
 * @param {object} model SceneModel (get, childrenOf)
 * @param {string} id the timeline (isTimeline)
 * @param {{start: string, unit: string}} next its new data.tl (checked)
 * @return {{ops: object[], inverse: object[], adjusted: number}|{error: 'locked'}} 'locked': a locked child would move
 */
export function retimeOps(model, id, next) {
	const it = model.get(id)
	const head = laneHeadW(it, it.w)
	const ops = []
	const inverse = []
	let adjusted = 0
	for (const cid of model.childrenOf(id)) {
		const c = model.get(cid)
		if (!isTlShape(c) || c.parent !== id) continue
		const b = remapBox(c.data.kind, { x: c.x, w: c.w }, head, it.data.tl, next)
		if (b.x === c.x && b.w === c.w) continue
		if (isLocked(c)) return { error: 'locked' }
		if (!Number.isFinite(b.x) || !Number.isFinite(b.w)) {
			adjusted++
			continue
		}
		const w = c.data.kind === 'tlBar' ? Math.min(BAR_W_MAX, Math.max(BAR_W_MIN, b.w)) : b.w
		const x = Math.min(ABS_MAX, Math.max(-ABS_MAX, b.x))
		if (w !== b.w || x !== b.x) adjusted++
		if (x === c.x && w === c.w) continue
		// the placement x, y, parent goes whole or not at all (PROTOKOLL §4.7 2a, OpValidator PLACEMENT)
		const same = w === c.w
		ops.push({ o: 'patch', id: cid, p: same ? { x, y: c.y, parent: id } : { x, y: c.y, parent: id, w } })
		inverse.push({ o: 'patch', id: cid, p: same ? { x: c.x, y: c.y, parent: id } : { x: c.x, y: c.y, parent: id, w: c.w } })
	}
	return { ops, inverse, adjusted }
}

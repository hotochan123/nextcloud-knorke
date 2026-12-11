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
 * - regridOps (job 561): the patches that move a plan of the old grid (job
 *   291) to the Z1 grid (job 524), its children along, their dates kept
 */
import { FRAME_MAX, colTop, isTimeline, laneBands, laneHeadW, laneIndexAt, laneMembers } from './lanes.js'
import { isLocked } from './locks.js'
import { plainText } from './richText.js'
import { csvField } from './table.js'
import {
	TL_HEAD_W, TL_UNIT_W, TL_Z1_AXIS_H, TL_Z1_ROW_H, barDates, dayUnits, isTlShape, isZ1, localToday, milestoneDate, remapBox, shownEnd, snapX,
} from './timeline.js'
import { BAR_W_MAX, BAR_W_MIN, snapDayX } from './planEdit.js'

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
 * @param {boolean} [days] (job 526) Alt: on whole days (a bar's left edge on the beginning of a day, a milestone's
 *   centre in the middle of one) instead of the units
 * @return {number|null} the snapped x, null when it does not snap (no bar or milestone, no timeline under its centre)
 */
export function snapBox(model, item, box, exclude = new Set(), days = false) {
	if (!isTlShape(item)) return null
	const id = timelineAt(model, box.x + box.w / 2, box.y + box.h / 2, exclude)
	if (id === null) return null
	const a = model.abs(id)
	const x0 = a.x + laneHeadW(model.get(id), a.w)
	return days ? snapDayX(model.get(id).data.tl, item.data.kind, box.x, box.w, x0) : snapX(item.data.kind, box.x, box.w, x0)
}

/**
 * @param {object} model SceneModel (get, abs, childrenOf)
 * @param {string} id a timeline
 * @param {string} [sep] separator (table.js csvSeparator)
 * @param {{row: string, text: string, start: string, end: string}} [head] the column names (translated)
 * @return {string|null} UTF-8 with BOM, CRLF after every line; null for no timeline
 */
export function timelineCsv(model, id, sep = ',', head = { row: 'Row', text: 'Text', start: 'Start', end: 'End', progress: 'Progress' }) {
	const it = model?.has?.(id) ? model.get(id) : null
	if (!isTimeline(it)) return null
	const a = model.abs(id)
	const x0 = a.x + laneHeadW(it, a.w)
	const tl = it.data.tl
	const bands = laneBands(it, a.h)
	const members = laneMembers(model, id, bands)
	// (job 524) the progress of a bar (data.progress), empty for none and for a milestone
	const lines = [[head.row, head.text, head.start, head.end, head.progress ?? 'Progress']]
	for (const b of bands) {
		const rows = []
		for (const cid of members.get(b.key) ?? []) {
			const c = model.get(cid)
			if (!isTlShape(c) || c.parent !== id) continue
			const ca = model.abs(cid)
			const box = { x: ca.x, w: ca.w }
			const d = c.data.kind === 'tlMilestone' ? milestoneDate(tl, box, x0) : barDates(tl, box, x0)
			const first = d.date ?? d.start
			// (job 593) a bar's end as the table and the board show it (shownEnd, F4)
			const p = c.data.kind === 'tlBar' && Number.isInteger(c.data.progress) && c.data.progress >= 0 && c.data.progress <= 100 ? String(c.data.progress) : ''
			rows.push({ from: d.from, y: ca.y, line: [b.title, plainText(typeof c.data.text === 'string' ? c.data.text : ''), first, d.end ? shownEnd(tl, d.start, d.end) : first, p] })
		}
		rows.sort((p, q) => p.from - q.from || p.y - q.y)
		for (const r of rows) lines.push(r.line)
	}
	return '﻿' + lines.map((l) => l.map((f) => csvField(f, sep)).join(sep) + '\r\n').join('')
}

/** The largest |x| (Limits::NUM_ABS_MAX). */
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

const q2 = (v) => Math.round(v * 100) / 100

/**
 * (Job 561) The patches that move a project plan of the old grid (job 291:
 * head column laneHeadW, 48 or 0, axis TL_AXIS_H, rows of their own height)
 * to the Z1 grid (job 524, data.tl.v 2): head column TL_HEAD_W, axis
 * TL_Z1_AXIS_H, every row TL_Z1_ROW_H. The axis keeps its width (at least
 * TL_HEAD_W, so the head column is drawn whole), so every bar and milestone
 * keeps its dates: each direct child moves right by the difference of the
 * head columns. A child whose centre (a group's: its hull's) lies in a row
 * keeps its share of the row's height; above the first row it moves with
 * the axis, below the last with the plan's bottom. The lanes of job 541
 * follow after the commit (BoardSession.laneFixes) in the same undo step.
 *
 * @param {object} model SceneModel (get, has, childrenOf)
 * @param {string} id the plan
 * @return {{ops: object[], inverse: object[]}|{error: 'locked'|'big'}|null} null: no plan of the old grid
 */
export function regridOps(model, id) {
	const it = typeof id === 'string' && model?.has?.(id) ? model.get(id) : null
	if (!isTimeline(it) || isZ1(it.data.tl)) return null
	const bands = laneBands(it, it.h)
	if (bands.length === 0) return null
	const oldHead = laneHeadW(it, it.w)
	const W = q2(TL_HEAD_W + Math.max(it.w - oldHead, TL_HEAD_W))
	const H = q2(TL_Z1_AXIS_H + bands.length * TL_Z1_ROW_H)
	if (W > FRAME_MAX || H > FRAME_MAX) return { error: 'big' }
	const dx = TL_HEAD_W - oldHead
	const first = bands[0]
	const last = bands[bands.length - 1]
	// the new y of a centre cy (relative to the plan)
	const newY = (cy) => {
		if (cy < first.y) return cy + TL_Z1_AXIS_H - first.y
		if (cy >= last.y + last.h) return cy + H - it.h
		const i = laneIndexAt(bands, cy)
		return TL_Z1_AXIS_H + i * TL_Z1_ROW_H + TL_Z1_ROW_H * (cy - bands[i].y) / bands[i].h
	}
	const kids = (model.childrenOf(id) ?? []).filter((k) => model.has(k) && model.get(k).parent === id)
	// the children of one group move together, by the centre of their hull
	const hull = new Map()
	for (const k of kids) {
		const c = model.get(k)
		const g = typeof c.group === 'string' ? c.group : k
		const b = hull.get(g) ?? { y0: Infinity, y1: -Infinity }
		hull.set(g, { y0: Math.min(b.y0, c.y), y1: Math.max(b.y1, c.y + c.h) })
	}
	const p = { w: W, h: H, 'data.tl.v': 2 }
	const inv = { w: it.w, h: it.h, 'data.tl.v': null }
	for (const b of bands) {
		p['data.lanes.' + b.key + '.h'] = TL_Z1_ROW_H
		inv['data.lanes.' + b.key + '.h'] = it.data.lanes[b.key].h
	}
	const ops = [{ o: 'patch', id, p }]
	const inverse = [{ o: 'patch', id, p: inv }]
	for (const k of kids) {
		const c = model.get(k)
		const b = hull.get(typeof c.group === 'string' ? c.group : k)
		const cy = (b.y0 + b.y1) / 2
		const x = q2(c.x + dx)
		const y = q2(c.y + newY(cy) - cy)
		if (x === c.x && y === c.y) continue
		if (isLocked(c)) return { error: 'locked' }
		// the placement x, y, parent goes whole (PROTOKOLL §4.7 2a)
		ops.push({ o: 'patch', id: k, p: { x, y, parent: id } })
		inverse.push({ o: 'patch', id: k, p: { x: c.x, y: c.y, parent: id } })
	}
	return { ops, inverse }
}

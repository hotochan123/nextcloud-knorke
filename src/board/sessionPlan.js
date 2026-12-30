/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/**
 * The project plan of a board session (factory jobs 291, 320, 324, 524, 526,
 * 534, 540, 542, 556, 561, 565, 578, 580; factory job 597 moved it out of
 * BoardSession.js): the texts the scene draws on a plan, new bars and
 * milestones, the zones at the edge, the fields of a bar's section "Dates",
 * the arrow keys, the axis (start, unit, the new grid), the CSV export,
 * "Detach as shape", the source of the plan's and the chronology's view
 * (TimeView.vue), the plan's part of the selection info and of the menu.
 * The methods run on the session's state through the host callbacks of the
 * constructor (the pattern of SessionChrono, sessionChrono.js). BoardSession
 * keeps a thin method of the same name for each one (BoardView, applyIntent,
 * the move path, the menus and the tests call them on the session); this
 * module never imports BoardSession.js. Every callback reads the session at
 * the time of the call; the state (newEdit, tlMsMode, selection) stays a
 * field of the session, newEdit written through h.set. The lanes of a plan
 * that a step changes (plansBefore, laneFixes) stay in the session's commit.
 */
import { isTimeline, laneBands, laneIndexAt } from '../model/lanes.js'
import { isLocked } from '../model/locks.js'
import { detachOps } from '../model/planDetach.js'
import { checkPlanField } from '../model/planFields.js'
import { arrowStep, barDays, barFromDays, barSpan, keyBar, keyMilestone, keySpot, milestoneDay, milestoneX, planEditTexts, planGeo, planNudge, typedBarDays } from '../model/planEdit.js'
import { durationGrowOps, typedGrowOps, zoneOps } from '../model/planZones.js'
import { isChShape } from '../model/chrono.js'
import { isChrono } from '../model/chronoFrame.js'
import { csvFileName } from '../model/table.js'
import { formatDay } from '../model/timeFormat.js'
import { TL_BAR_H, TL_BAR_UNITS, TL_MS_SIZE, TL_UNIT_W, checkTimeline, dayOf, isTlShape, isZ1, isoOf, shownEnd } from '../model/timeline.js'
import { axisOf, regridOps, retimeOps, timelineCsv } from '../model/timelineFrame.js'
import { isFingerFirst } from '../util/device.js'
import { n, t } from '../util/l10n.js'
import * as actions from './actions.js'
import { pick } from './sessionConsts.js'

/** (Job 534) The longest name of a bar or milestone typed in the plan's table (code points). */
const PLAN_NAME_MAX = 1000

/** The session's fields the host gives as functions without arguments (read at the call). */
export const PLAN_STATE = Object.freeze(['board', 'clientMode', 'frozen', 'model', 'rand', 'scene', 'selection', 'tlMsMode', 'undoStack', 'viewOnly'])

/** The session's methods the host hands over under the same name (looked up on the session at the call). */
export const PLAN_CALLS = Object.freeze(['actionFailed', 'chronoFollow', 'chronoKeyOps', 'chronoRefused', 'commit', 'commitReported', 'csvSep', 'download', 'emitSelection', 'flushVisible', 'frames', 'guard', 'info', 'nudgeKey', 'select', 'undo'])

/** The session's fields this module may write (h.set). */
export const PLAN_SETS = Object.freeze(['newEdit'])

export class SessionPlan {
	/**
	 * @param {object} h host: one function per name of PLAN_STATE and PLAN_CALLS, plus
	 *   set(k, v) for the names of PLAN_SETS
	 */
	constructor(h) {
		this.h = h
	}

	/**
	 * @return {{view: object, edit: object}} the translated texts the scene draws on a project plan (job 524,
	 *   planView.js setPlanTexts) and the texts of using one (job 526, planEdit.js setPlanEditTexts)
	 */
	planTexts() {
		return {
			view: { today: t('knorke', 'Today'), week: t('knorke', 'W{n}') },
			edit: {
				// job 526: "+ Row", the unit button, the badge of a side handle
				row: t('knorke', 'Row'),
				// job 532: the ghost row of an empty plan; (job 774) a dragging finger pans, a held one opens the menu
				// with "Add bar"
				empty: isFingerFirst() ? t('knorke', 'Hold here to add a bar') : t('knorke', 'Drag here to add a bar'),
				// job 533: the pen's offer in an empty row
				barHere: t('knorke', 'Bar here'),
				units: { day: t('knorke', 'Day'), week: t('knorke', 'Week'), month: t('knorke', 'Month'), quarter: t('knorke', 'Quarter') },
				from: t('knorke', 'from {date}', { date: '{date}' }),
				to: t('knorke', 'to {date}', { date: '{date}' }),
				// job 539: the badge of a bar or milestone stopped at an edge of its plan
				edgeEnd: t('knorke', 'End of plan · {range}', { range: '{range}' }),
				edgeStart: t('knorke', 'Start of plan · {range}', { range: '{range}' }),
				lastRow: t('knorke', 'Last row · {row}', { row: '{row}' }),
				// job 541: the badge of a bar dragged into a second (third, …) lane
				lane: t('knorke', '{row} · lane {n} · {range}', { row: '{row}', n: '{n}', range: '{range}' }),
				// job 540: the zones at the edge of a plan, their badges and notices
				addUnit: t('knorke', 'Add {count}', { count: '{count}' }),
				before: t('knorke', 'Before'),
				rowHere: t('knorke', 'New row: drop here'),
				releaseGrow: t('knorke', 'Release: plan +{count}', { count: '{count}' }),
				releaseStart: t('knorke', 'Release: plan starts {date}', { date: '{date}' }),
				releaseRow: t('knorke', 'Release: new row · {range}', { range: '{range}' }),
				grown: t('knorke', 'Plan extended to {date}', { date: '{date}' }),
				earlier: t('knorke', 'Plan now starts on {date}', { date: '{date}' }),
				newRow: t('knorke', 'New row'),
				count: (unit, k) => unit === 'week' ? n('knorke', '%n week', '%n weeks', k)
					: unit === 'month' ? n('knorke', '%n month', '%n months', k)
						: unit === 'quarter' ? n('knorke', '%n quarter', '%n quarters', k) : n('knorke', '%n day', '%n days', k),
			},
		}
	}

	/**
	 * A notice for 8 s with "Undo" (job 540 "Plan extended to …", job 542
	 * "“…” is now a shape"): it undoes the step just committed while that
	 * step is the newest own one, else it only closes.
	 *
	 * @param {string} text the notice
	 * @param {string} hook its test hook
	 */
	undoNotice(text, hook) {
		const h = this.h
		const step = h.undoStack().peek('undo')
		h.info(text, {
			timeout: 8000,
			hook,
			action: { label: t('knorke', 'Undo'), onClick: () => { if (h.undoStack().peek('undo') === step) h.undo() } },
		})
	}

	/**
	 * (Job 291) A menu on the one selected timeline: {timeline: {locked}}
	 * (contextbar.js menuEntries: rows instead of lanes, tl-bar, tl-milestone,
	 * tl-csv), else nothing.
	 *
	 * @param {object} m the menu state
	 * @return {object} {timeline} or {}
	 */
	menuTimeline(m) {
		const h = this.h
		const it = m.id !== null && h.selection().length === 1 && h.selection()[0] === m.id ? h.model()?.get(m.id) : null
		return isTimeline(it) ? { timeline: { locked: isLocked(it) } } : {}
	}

	/**
	 * (Job 291) "Add bar" and "Add milestone" on the timeline of the menu: a
	 * shape of the kind tlBar (TL_BAR_UNITS units from the unit under W) or
	 * tlMilestone (in the middle of that unit), in the middle of the row of the
	 * menu (else the row under W), in the frame; one undo step, selected, its
	 * editor opens. Nothing in mode view or vote, on a frozen board or at a
	 * locked timeline.
	 *
	 * @param {string|null} id the timeline
	 * @param {'tlBar'|'tlMilestone'} kind what
	 * @param {{x: number, y: number}|null} world W
	 * @param {string|null} [lane] the row of the menu
	 * @return {string|null} the new item's id
	 */
	timelineAdd(id, kind, world, lane = null) {
		const h = this.h
		const it = typeof id === 'string' && h.model()?.has(id) ? h.model().get(id) : null
		if (!isTimeline(it) || isLocked(it) || h.clientMode() !== 'edit' || h.viewOnly() || h.frozen() || !world) {
			return null
		}
		const a = h.model().abs(id)
		const ax = axisOf(it, a)
		const bands = laneBands(it, a.h)
		const band = bands.find((b) => b.key === lane) ?? bands[laneIndexAt(bands, world.y - a.y)]
		if (!band) {
			return null
		}
		const last = Math.max(0, Math.ceil(ax.units) - 1)
		const i = Math.max(0, Math.min(last, Math.floor((world.x - ax.x0) / TL_UNIT_W)))
		const cy = a.y + band.y + band.h / 2
		const rect = kind === 'tlMilestone'
			? { x: ax.x0 + (i + 0.5) * TL_UNIT_W - TL_MS_SIZE / 2, y: cy - TL_MS_SIZE / 2, w: TL_MS_SIZE, h: TL_MS_SIZE }
			: { x: ax.x0 + i * TL_UNIT_W, y: cy - TL_BAR_H / 2, w: TL_BAR_UNITS * TL_UNIT_W, h: TL_BAR_H }
		return this.timelineCreate(id, kind, rect)
	}

	/**
	 * (Job 526) A bar or milestone at a box (absolute) in a plan: one undo
	 * step, selected, its editor opens. Same conditions as timelineAdd; the
	 * box's centre must lie in the plan's rows.
	 *
	 * @param {string|null} id the plan
	 * @param {'tlBar'|'tlMilestone'} kind what
	 * @param {{x: number, y: number, w: number, h: number}} rect its box (world)
	 * @return {string|null} the new item's id
	 */
	timelineCreate(id, kind, rect) {
		const h = this.h
		const it = typeof id === 'string' && h.model()?.has(id) ? h.model().get(id) : null
		if (!isTimeline(it) || isLocked(it) || h.clientMode() !== 'edit' || h.viewOnly() || h.frozen() || (kind !== 'tlBar' && kind !== 'tlMilestone')) {
			return null
		}
		if (!rect || ![rect.x, rect.y, rect.w, rect.h].every((v) => Number.isFinite(v)) || rect.w <= 0 || rect.h <= 0) {
			return null
		}
		const r = actions.createItem(h.model(), { t: 'shape', rect: { x: rect.x, y: rect.y, w: rect.w, h: rect.h }, data: { kind } }, undefined, h.rand())
		if (r.ops.length === 0) {
			return null
		}
		const nid = r.selectIds[0]
		const key = 'new:' + nid
		h.commit(r, { urgent: true, mergeKey: key })
		h.select(r.selectIds)
		h.scene()?.openTextEditor(nid)
		h.set('newEdit', { id: nid, key })
		return nid
	}

	/**
	 * (Job 540, design round 6b step 2, R3) A bar or milestone of a plan released
	 * on a zone at the edge (model/planZones.js zoneOps): the plan grows and the
	 * item lies in it, one undo step. 'end' and 'start' show a notice for 8 s
	 * with "Undo" (it undoes this step while it is the newest own one, else it
	 * only closes), 'row' opens the editor of the new row's name. A locked plan,
	 * mode view or vote, a frozen board, a refused zone: the item goes back to
	 * where it was (nothing is sent).
	 *
	 * @param {{id: string, plan: string, side: string, kind: string, box: object, days?: boolean, origin: object}} i the intent
	 * @return {boolean} sent
	 */
	planZoneNow(i) {
		const h = this.h
		const g = h.model() ? planGeo(h.model(), i.plan) : null
		const item = typeof i.id === 'string' && h.model()?.has(i.id) ? h.model().get(i.id) : null
		const ok = g !== null && item !== null && isTlShape(item) && item.data.kind === i.kind && i.origin?.parent === i.plan && !isLocked(g.it) &&
			h.clientMode() === 'edit' && !h.viewOnly() && !h.frozen()
		const r = ok ? zoneOps(h.model(), g, { id: i.id, kind: i.kind, box: i.box, origin: i.origin, days: i.days === true }, i.side, { rand: h.rand() }) : null
		if (r === null || r.error) {
			// the dragged item shows its stored place again
			if (item !== null) h.flushVisible(new Set([i.id]))
			return false
		}
		h.guard(() => h.commit(r, { urgent: true }))
		if (i.side === 'row') {
			h.scene()?.openTextEditor(i.plan, { cell: r.key, selectAll: true })
			return true
		}
		this.planGrownNotice(i.side, r.date)
		return true
	}

	/**
	 * (Job 540; job 556 for typed dates) The notice of a plan grown at its end
	 * ("Plan extended to …") or start ("Plan now starts on …") for 8 s with
	 * "Undo": it undoes the step just committed while it is the newest own
	 * one, else it only closes.
	 *
	 * @param {'end'|'start'} side where the plan grew
	 * @param {string} date its new last (end) or first (start) day
	 */
	planGrownNotice(side, date) {
		const T = planEditTexts()
		this.undoNotice((side === 'end' ? T.grown : T.earlier).replace('{date}', formatDay(date, undefined, false)), side === 'end' ? 'plan-grown' : 'plan-earlier')
	}

	/**
	 * (Job 556) A date typed beyond the axis of a plan: the plan grows
	 * (model/planZones.js typedGrowOps) and the bar or milestone takes the
	 * days, one undo step, with the notice of planGrownNotice. Refused: the
	 * notice "Outside the plan’s dates." and nothing.
	 *
	 * @param {{c: object, g: object, a: object}} pc planChild
	 * @param {number} lo the first day number
	 * @param {number} hi the last one
	 * @return {boolean|null} sent; null when both days lie on the axis
	 */
	planTypedGrow(pc, lo, hi) {
		const h = this.h
		return this.planGrowSend(typedGrowOps(h.model(), pc.g, pc, lo, hi))
	}

	/**
	 * (Job 565) Sends the ops of a plan that grows for a typed value
	 * (typedGrowOps, durationGrowOps): one undo step and the notice of
	 * planGrownNotice; refused: "Outside the plan’s dates." and nothing.
	 *
	 * @param {null|{error: string}|{ops: object[], inverse: object[], side: string, date: string}} r the ops
	 * @return {boolean|null} sent; null when nothing had to grow
	 */
	planGrowSend(r) {
		const h = this.h
		if (r === null) {
			return null
		}
		if (r.error) {
			h.info(t('knorke', 'Outside the plan’s dates.'), { hook: 'tl-outside' })
			return false
		}
		h.guard(() => {
			h.commit({ ops: r.ops, inverse: r.inverse }, { urgent: true })
			h.emitSelection()
		})
		this.planGrownNotice(r.side, r.date)
		return true
	}

	/**
	 * (Job 526) The key B (a bar of one unit) or Enter in the milestone mode
	 * (a milestone on the first day of that unit) at the spot of the keys
	 * (model/planEdit.js keySpot: after the hinted bar or milestone in its
	 * row, else the first row at today or unit 0); the context bar's "Bar" too.
	 *
	 * @param {string|null} id the plan
	 * @param {'tlBar'|'tlMilestone'} kind what
	 * @param {string|null} hint a selected bar or milestone of the plan
	 * @return {string|null} the new item's id
	 */
	timelineKeyAdd(id, kind, hint = null) {
		const h = this.h
		const g = h.model() ? planGeo(h.model(), id) : null
		const spot = g !== null ? keySpot(h.model(), g, hint) : null
		if (spot === null) {
			return null
		}
		return this.timelineCreate(id, kind, kind === 'tlMilestone' ? keyMilestone(g, spot) : keyBar(g, spot))
	}

	/**
	 * (Job 526) The context bar's "Milestone" of a plan: its milestone mode
	 * starts (a second press ends it).
	 *
	 * @param {string|null} id the plan
	 * @return {boolean} the mode runs now
	 */
	timelineMilestoneMode(id) {
		const h = this.h
		if (!h.scene() || typeof id !== 'string') {
			return false
		}
		if (h.tlMsMode() === id) {
			h.scene().endMilestoneMode?.()
			return false
		}
		return h.scene().startMilestoneMode?.(id) === true
	}

	/**
	 * (Job 580) The bars and milestones among ids that a locked project plan
	 * holds: their plan (the parent at the start of the gesture when origin
	 * has it, and the one they have now) is locked. They keep their dates,
	 * row and look like the events of a locked chronology.
	 *
	 * @param {Iterable<string>} [ids] items
	 * @param {Map<string, object>|object} [origin] a move's placements before it
	 * @return {string[]} those of ids
	 */
	planHeld(ids, origin = null) {
		const h = this.h
		const lockedPlan = (fid) => {
			const f = typeof fid === 'string' && h.model()?.has(fid) ? h.model().get(fid) : null
			return isTimeline(f) && isLocked(f)
		}
		return [...(ids ?? [])].filter((id) => {
			const c = typeof id === 'string' && h.model()?.has(id) ? h.model().get(id) : null
			return isTlShape(c) && (lockedPlan(c.parent) || lockedPlan(pick(origin, id)?.parent))
		})
	}

	/**
	 * @param {string|null} id a bar or milestone
	 * @return {{c: object, g: object, a: object}|null} (job 526) it, the geometry of its plan and its absolute box,
	 *   when it is an unlocked direct child of an unlocked plan and the board may be edited
	 */
	planChild(id) {
		const h = this.h
		const c = typeof id === 'string' && h.model()?.has(id) ? h.model().get(id) : null
		if (!isTlShape(c) || isLocked(c) || h.clientMode() !== 'edit' || h.viewOnly() || h.frozen()) {
			return null
		}
		const g = planGeo(h.model(), c.parent ?? null)
		if (g === null || isLocked(g.it)) {
			return null
		}
		const a = h.model().abs(id)
		return a && !a.r ? { c, g, a } : null
	}

	/**
	 * (Job 526) One patch of the absolute x and the width of a bar or
	 * milestone of a plan (the placement x, y, parent goes whole), one undo step.
	 *
	 * @param {{c: object, a: object}} pc planChild
	 * @param {{x: number, w: number}} b its new absolute x and width
	 * @param {object} [more] more fields of the patch (e.g. data.progress)
	 * @return {boolean} sent
	 */
	planChildPatch(pc, b, more = {}) {
		const h = this.h
		const { c, a } = pc
		const x = Math.round((c.x + b.x - a.x) * 100) / 100
		const p = { x, y: c.y, parent: c.parent, ...(b.w !== c.w ? { w: b.w } : {}) }
		const q = { x: c.x, y: c.y, parent: c.parent, ...(b.w !== c.w ? { w: c.w } : {}) }
		if (x === c.x && b.w === c.w) {
			return false
		}
		h.guard(() => {
			h.commit({ ops: [{ o: 'patch', id: c.id, p: { ...p, ...more } }], inverse: [{ o: 'patch', id: c.id, p: q }] }, { urgent: true })
			h.emitSelection()
		})
		return true
	}

	/**
	 * (Job 526) The section "Dates" of the one selected bar of a plan: its
	 * start and end (the end as shown, F4), its duration and the unit of it (planEdit.js barSpan:
	 * units of the plan, else days), its progress; null for anything else or a locked one.
	 *
	 * @param {object} it the selected item
	 * @return {{id: string, start: string, end: string, units: number, unit: string, progress: (number|null)}|null}
	 */
	planBarInfo(it) {
		const h = this.h
		if (it?.data?.kind !== 'tlBar' || isLocked(it)) {
			return null
		}
		const g = planGeo(h.model(), it.parent ?? null)
		const a = g !== null ? h.model().abs(it.id) : null
		if (!a || a.r || isLocked(g.it)) {
			return null
		}
		const d = barDays(g, a)
		return {
			id: it.id, start: d.start, end: shownEnd(g.tl, d.start, d.end), ...barSpan(g.tl, a, g.x0),
			progress: Number.isInteger(it.data.progress) ? it.data.progress : null,
		}
	}

	/**
	 * @param {object} it a milestone
	 * @return {string|null} (job 526) its date ("YYYY-MM-DD") in its plan, null outside one
	 */
	planMsDate(it) {
		const h = this.h
		const g = planGeo(h.model(), it?.parent ?? null)
		const a = g !== null ? h.model().abs(it.id) : null
		return a && !a.r ? isoOf(milestoneDay(g, a)) : null
	}

	/**
	 * (Job 526) ← → on a bar or milestone of a plan: one unit; with Shift a
	 * bar's end one unit, a milestone one day (model/planEdit.js arrowStep);
	 * never beyond the axis. One undo step.
	 *
	 * @param {string} id the bar or milestone
	 * @param {number} dir −1 or 1
	 * @param {boolean} shift Shift held
	 * @return {boolean} sent
	 */
	timelineStep(id, dir, shift) {
		const pc = this.planChild(id)
		if (pc === null || (dir !== 1 && dir !== -1)) {
			return false
		}
		const b = arrowStep(pc.g, pc.c, pc.a, dir, shift)
		return b !== null && this.planChildPatch(pc, b)
	}

	/**
	 * (Job 578) An arrow key on a selection with bars or milestones of project
	 * plans (model/planEdit.js planNudge): ← → the whole selection one unit, ↑ ↓
	 * each bar and milestone one row (job 618: the other items go along by the
	 * distance of the first of them); nothing when one
	 * of them cannot go. They keep their plan as parent; the other items move
	 * as in a drag (chronoMove, actions.moveItems). One undo step per key series.
	 *
	 * @param {{ids: string[], ux: number, uy: number, origin: object}} i the intent
	 * @return {boolean} sent
	 */
	planNudgeNow(i) {
		const h = this.h
		const ids = (Array.isArray(i.ids) ? i.ids : []).filter((id) => typeof id === 'string' && h.model().has(id))
		// (job 580) a locked plan keeps its bars and milestones: nothing moves
		if (this.planHeld(ids, i.origin).length > 0) {
			return h.chronoRefused('locked')
		}
		const ux = i.ux === 1 || i.ux === -1 ? i.ux : 0
		const uy = ux === 0 && (i.uy === 1 || i.uy === -1) ? i.uy : 0
		const r = ux === 0 && uy === 0 ? null : planNudge(h.model(), ids, ux, uy)
		if (r === null || r.moves === null) {
			return false
		}
		const q = (v) => Math.round(v * 100) / 100
		const ops = []
		const inverse = []
		for (const [id, m] of r.moves) {
			const c = h.model().get(id)
			if (m.dx === 0 && m.dy === 0) continue
			ops.push({ o: 'patch', id, p: { x: q(c.x + m.dx), y: q(c.y + m.dy), parent: c.parent } })
			inverse.push({ o: 'patch', id, p: { x: c.x, y: c.y, parent: c.parent } })
		}
		let rest = ids.filter((id) => !r.moves.has(id))
		let lead
		if (ux !== 0 && rest.length > 0) {
			// (job 583) events and periods among them: one unit of their line, not the plan's 80
			const k = h.chronoKeyOps(rest, ux)
			if (k?.stuck) return false
			if (k?.refused) return h.chronoRefused(k.refused)
			if (k) {
				ops.push(...k.ops)
				inverse.push(...k.inverse)
				rest = k.rest
				lead = k.lead
			}
			if (rest.length > 0) {
				const o = actions.moveItems(h.model(), { ids: rest, dx: ux * TL_UNIT_W, dy: 0, origin: i.origin })
				ops.push(...o.ops)
				inverse.push(...o.inverse)
			}
		}
		if (ops.length === 0) {
			return false
		}
		const mergeKey = h.nudgeKey(ids)
		h.chronoFollow(h.model().get(lead)?.parent, lead, () => {
			const m = h.model()
			const first = r.moves.keys().next().value
			const y0 = uy !== 0 ? m.abs(first).y : 0
			h.commit({ ops, inverse }, { urgent: true, mergeKey })
			if (uy === 0 || rest.length === 0) return
			// (job 618) ↑ ↓: the other items go along by the distance of the first bar or milestone, as it lies now
			// (the lanes of its new row placed it, job 541), in the same undo step; an event or period of a
			// chronology that does not move with them stays (its line places it)
			const dy = q(m.abs(first).y - y0)
			const along = rest.filter((id) => {
				const c = m.get(id)
				const fid = c?.parent ?? null
				return c && !(isChShape(c) && fid !== null && m.has(fid) && isChrono(m.get(fid)) && !ids.includes(fid))
			})
			if (along.length === 0 || dy === 0) return
			const origin = new Map(along.map((id) => [id, { x: m.get(id).x, y: m.get(id).y, parent: m.get(id).parent ?? null }]))
			h.commit(actions.moveItems(m, { ids: along, dx: 0, dy, origin }), { urgent: true, mergeKey })
		})
		return true
	}

	/**
	 * (Job 526) The fields of a bar's section "Dates": start or end (a typed
	 * day, model/planFields.js checkPlanField; a start after the end or an end before the start
	 * moves the bar, which keeps its length: job 595), duration (whole
	 * units ≥ 1 from its start; (job 774) days, when it shows days) or progress (0–100; empty removes it). One
	 * undo step. (Job 556) A typed day beyond the axis grows the plan
	 * (planTypedGrow), (job 565) a duration beyond it too (durationGrowOps);
	 * a width out of range or a plan that cannot grow: the notice "Outside
	 * the plan's dates." and nothing;
	 * anything else invalid: nothing. A milestone takes 'date'.
	 *
	 * @param {string} id the bar or milestone
	 * @param {'start'|'end'|'duration'|'progress'|'date'} field what
	 * @param {string} text what was typed
	 * @return {boolean} sent
	 */
	setPlanField(id, field, text) {
		const h = this.h
		const pc = this.planChild(id)
		if (pc === null) {
			return false
		}
		const { c, g, a } = pc
		// (job 602) one check of what was typed for the context bar, the table and here: model/planFields.js
		const typed = checkPlanField(field, typeof text === 'string' ? text : '')
		if (!typed.ok || (c.data.kind === 'tlMilestone') !== (field === 'date')) {
			return false
		}
		if (c.data.kind === 'tlMilestone') {
			const iso = typed.iso
			const x = milestoneX(g, dayOf(iso))
			if (x === null) {
				return this.planTypedGrow(pc, dayOf(iso), dayOf(iso)) === true
			}
			return this.planChildPatch(pc, { x, w: c.w })
		}
		if (field === 'progress') {
			const was = Number.isInteger(c.data.progress) ? c.data.progress : null
			const next = typed.number
			if (next === was || (next === 0 && was === null)) {
				return false
			}
			h.guard(() => {
				h.commit({ ops: [{ o: 'patch', id, p: { 'data.progress': next === 0 ? null : next } }], inverse: [{ o: 'patch', id, p: { 'data.progress': was } }] }, { urgent: true })
				h.emitSelection()
			})
			return true
		}
		const d = barDays(g, a)
		let b = null
		if (field === 'duration' && barSpan(g.tl, a, g.x0).unit === g.tl.unit) {
			const w = typed.number * TL_UNIT_W
			const grown = this.planGrowSend(durationGrowOps(g, pc, w))
			if (grown !== null) {
				return grown
			}
			b = { x: a.x, w }
		} else {
			// (job 595) a start after the end or an end before the start moves the bar; (job 593) a typed
			// Friday or Saturday end fills its week (model/planEdit.js typedBarDays)
			const { lo, hi } = field === 'duration' ? { lo: d.from, hi: d.from + typed.number - 1 } : typedBarDays(g, d, field, dayOf(typed.iso))
			const grown = this.planTypedGrow(pc, lo, hi)
			if (grown !== null) {
				return grown
			}
			b = barFromDays(g, lo, hi)
			if (b === null) {
				h.info(t('knorke', 'Outside the plan’s dates.'), { hook: 'tl-outside' })
				return false
			}
		}
		return this.planChildPatch(pc, b)
	}

	/**
	 * (Job 534) What the view of a plan or chronology (components/TimeView.vue)
	 * reads: the model, the frame's shown title and whether a plan's table may
	 * be edited here (mode edit, not view-only, not frozen). Never an op.
	 *
	 * @param {string} id a plan or chronology
	 * @return {{model: object, title: string, editable: boolean}|null} null when it is gone
	 */
	timeViewSource(id) {
		const h = this.h
		if (!h.model() || typeof id !== 'string' || !h.model().has(id)) {
			return null
		}
		const it = h.model().get(id)
		if (!isTimeline(it) && !isChrono(it)) {
			return null
		}
		const f = h.frames().find((x) => x.id === id)
		return { model: h.model(), title: f?.title ?? '', editable: h.clientMode() === 'edit' && !h.viewOnly() && !h.frozen() }
	}

	/**
	 * (Job 534) The name of a bar or milestone typed in the plan's table: its
	 * text (data.text) as typed, one undo step; unchanged, locked or outside
	 * mode edit: nothing.
	 *
	 * @param {string} id the bar or milestone
	 * @param {string} text the new name
	 * @return {boolean} sent
	 */
	planRename(id, text) {
		const h = this.h
		const pc = this.planChild(id)
		if (pc === null || typeof text !== 'string') {
			return false
		}
		const next = text.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim()
		const cut = Array.from(next).slice(0, PLAN_NAME_MAX).join('')
		const was = typeof pc.c.data.text === 'string' ? pc.c.data.text : ''
		if (cut === was) {
			return false
		}
		h.guard(() => {
			h.commit({ ops: [{ o: 'patch', id, p: { 'data.text': cut } }], inverse: [{ o: 'patch', id, p: { 'data.text': pc.c.data.text ?? null } }] }, { urgent: true })
			h.emitSelection()
		})
		return true
	}

	/**
	 * (Job 291) "Export as CSV" of a timeline (model/timelineFrame.js
	 * timelineCsv): "<board title> - Timeline.csv". Never an op.
	 *
	 * @param {string|null} id the timeline
	 * @return {boolean} a file downloaded
	 */
	exportTimelineCsv(id) {
		const h = this.h
		const text = typeof id === 'string' ? timelineCsv(h.model(), id, h.csvSep(), {
			row: t('knorke', 'Row'), text: t('knorke', 'Text'), start: t('knorke', 'Start date'), end: t('knorke', 'End date'), progress: t('knorke', 'Progress'),
		}) : null
		if (text === null) {
			return false
		}
		try {
			return h.download(csvFileName(h.board()?.title, t('knorke', 'Project plan')), text) !== false
		} catch (e) {
			h.actionFailed(e)
			return false
		}
	}

	/**
	 * (Job 291) The context bar's "Timeline": data.tl.start (a date "YYYY-MM-DD")
	 * or data.tl.unit (day, week, month) of the one selected timeline; one undo
	 * step, with the patches that keep the dates of its bars and milestones (job
	 * 320, model/timelineFrame.js retimeOps; a locked one in the way: a notice and
	 * nothing; job 324: bars clamped to width 10 or 20000: a notice how many). Nothing for an invalid value, the same value, a locked timeline, in
	 * mode view or vote, or on a frozen board.
	 *
	 * @param {string} id the timeline
	 * @param {'start'|'unit'} field what
	 * @param {string} value its new value
	 * @return {boolean} sent
	 */
	setTimeline(id, field, value) {
		const h = this.h
		const it = typeof id === 'string' && h.model()?.has(id) ? h.model().get(id) : null
		if (!isTimeline(it) || isLocked(it) || h.clientMode() !== 'edit' || h.viewOnly() || h.frozen()) {
			return false
		}
		if ((field !== 'start' && field !== 'unit') || it.data.tl[field] === value || !checkTimeline({ ...it.data.tl, [field]: value })) {
			return false
		}
		// job 320: the bars and milestones keep their dates (one undo step with the axis)
		const r = retimeOps(h.model(), id, { ...it.data.tl, [field]: value })
		if (r.error === 'locked') {
			h.info(t('knorke', 'Locked items are in the way. Unlock them first.'), { hook: 'lane-locked' })
			return false
		}
		const path = 'data.tl.' + field
		h.guard(() => h.commitReported({
			ops: [{ o: 'patch', id, p: { [path]: value } }, ...r.ops],
			inverse: [{ o: 'patch', id, p: { [path]: it.data.tl[field] } }, ...r.inverse],
		}))
		// job 324: bars clamped to the smallest or largest width (their dates changed)
		if (r.adjusted > 0) {
			h.info(n('knorke', '%n bar was adjusted.', '%n bars were adjusted.', r.adjusted), { hook: 'tl-adjusted' })
		}
		return true
	}

	/**
	 * (Job 561) The context bar's "Switch to the new grid": the one selected
	 * project plan of the old grid (job 291) moves to the Z1 grid (job 524,
	 * model/timelineFrame.js regridOps), its children along with their dates;
	 * one undo step, the lanes of job 541 amended to it (commit, laneFixes). A
	 * locked child in the way: a notice and nothing. Nothing for a plan of the
	 * Z1 grid, a locked plan, in mode view or vote, or on a frozen board.
	 *
	 * @param {string} id the plan
	 * @return {boolean} sent
	 */
	regridTimeline(id) {
		const h = this.h
		const it = typeof id === 'string' && h.model()?.has(id) ? h.model().get(id) : null
		if (!isTimeline(it) || isZ1(it.data.tl) || isLocked(it) || h.clientMode() !== 'edit' || h.viewOnly() || h.frozen()) {
			return false
		}
		const r = regridOps(h.model(), id)
		if (r === null || r.error === 'big') {
			return false
		}
		if (r.error === 'locked') {
			h.info(t('knorke', 'Locked items are in the way. Unlock them first.'), { hook: 'lane-locked' })
			return false
		}
		h.guard(() => h.commitReported({ ops: r.ops, inverse: r.inverse }))
		return true
	}

	/**
	 * (Job 524) "Across all rows" of the one selected milestone of a project plan
	 * (context bar section tl-ms): data.allRows on ↔ off, one undo step. Nothing for
	 * a locked milestone or plan (job 580), outside a plan, in mode view or vote, or on a frozen board.
	 *
	 * @param {string} id the milestone
	 * @return {boolean} sent
	 */
	milestoneAllRows(id) {
		const h = this.h
		const ms = typeof id === 'string' && h.model()?.has(id) ? h.model().get(id) : null
		const plan = ms?.parent ? h.model().get(ms.parent) : null
		if (ms?.t !== 'shape' || ms.data?.kind !== 'tlMilestone' || !isTimeline(plan) || isLocked(ms) || isLocked(plan)
			|| h.clientMode() !== 'edit' || h.viewOnly() || h.frozen()) {
			return false
		}
		const was = ms.data.allRows ?? null
		const next = was === 'on' ? 'off' : 'on'
		h.guard(() => {
			h.commit({ ops: [{ o: 'patch', id, p: { 'data.allRows': next } }], inverse: [{ o: 'patch', id, p: { 'data.allRows': was } }] }, { urgent: true })
			h.emitSelection()
		})
		return true
	}

	/**
	 * (Job 542, design round 6b step 4) "Detach as shape" of the one selected
	 * bar of a project plan ("⋯" and the context menu): planDetach.js detachOps,
	 * one undo step (the lanes fix of job 541 joins it through commit), the
	 * shape selected alone, the notice "“{name}” is now a shape" with "Undo"
	 * for 8 s (only while that step is the newest own one).
	 *
	 * @return {boolean} sent
	 */
	detachBar() {
		const h = this.h
		if (h.viewOnly() || h.frozen() || !h.model() || h.clientMode() !== 'edit') {
			return false
		}
		const ids = h.selection().filter((id) => h.model().has(id))
		const r = ids.length === 1 ? detachOps(h.model(), ids[0]) : null
		if (r === null) {
			return false
		}
		let sent = false
		h.guard(() => {
			h.commit(r, { urgent: true })
			h.select([ids[0]])
			sent = true
		})
		if (!sent) {
			return false
		}
		this.undoNotice(t('knorke', '“{name}” is now a shape', { name: r.name !== '' ? r.name : r.text }), 'plan-detached')
		return true
	}

	/**
	 * The plan's part of the selection info (BoardSession selectionInfo): the
	 * one selected timeline (job 291, the bar's section timeline), the one
	 * selected bar of a project plan (job 526, section tl-bar: its dates and
	 * progress), the one selected milestone of one (job 524, section tl-ms).
	 *
	 * @param {object[]} all the selected items
	 * @return {{timeline: (object|null), tlBar: (object|null), tlMs: (object|null)}}
	 */
	planInfo(all) {
		const h = this.h
		return {
			timeline: all.length === 1 && isTimeline(all[0]) ? { id: all[0].id, start: all[0].data.tl.start, unit: all[0].data.tl.unit, locked: isLocked(all[0]),
				// job 561: a plan of the old grid (the bar's "Switch to the new grid")
				old: !isZ1(all[0].data.tl),
				// job 526: its milestone mode runs
				msMode: h.tlMsMode() === all[0].id } : null,
			tlBar: all.length === 1 ? this.planBarInfo(all[0]) : null,
			tlMs: all.length === 1 && all[0].t === 'shape' && all[0].data?.kind === 'tlMilestone' && isTimeline(h.model().get(all[0].parent ?? ''))
				? { id: all[0].id, allRows: all[0].data.allRows === 'on', locked: isLocked(all[0]) || isLocked(h.model().get(all[0].parent)), date: this.planMsDate(all[0]) } : null,
		}
	}

	/**
	 * The plan's entries of the context menu (BoardSession menuAction: tl-bar,
	 * tl-milestone, tl-csv, tl-unit-day, -week, -month, -quarter).
	 *
	 * @param {string} name the entry
	 * @param {object} m the menu state
	 * @return {boolean} the editor of a new bar or milestone takes the focus
	 */
	planMenuAction(name, m) {
		if (name === 'tl-bar' || name === 'tl-milestone') {
			// job 291: the new bar's (milestone's) editor takes the focus
			this.timelineAdd(m.id, name === 'tl-bar' ? 'tlBar' : 'tlMilestone', m.world, m.cell ?? null)
			return true
		}
		if (name === 'tl-csv') {
			this.exportTimelineCsv(m.id)
		} else if (name.startsWith('tl-unit-')) {
			// job 526: the list of the unit button of a plan
			this.setTimeline(m.id, 'unit', name.slice('tl-unit-'.length))
		}
		return false
	}
}

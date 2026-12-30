/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * The rules of project plans and chronologies in the scene (factory job 599,
 * out of SceneManager): where a dragged bar, milestone, event or period may
 * go (dragShift), the zones at the edge of a plan and "Extend line" of a
 * chronology, the lanes of a plan's row while a bar is dragged, the date
 * badge, Tab through a plan or a chronology, and stats().chronos.
 * SceneManager keeps the drag itself (its state d, the object snap, the move
 * of the model, the guides), the input wiring and stats(); this module
 * reaches the scene only through the host it is given, which reads the
 * scene's state at the time of each call, and keeps two values of its own:
 * the lane preview and the badge shown.
 *
 * The lane preview draws its plan through KonvaRenderer.setTablePreview
 * itself, beside the one preview slot of StructureController.
 *
 * This module does not import SceneManager.
 */
import { isTimeline } from '../model/lanes.js'
import { isLocked } from '../model/locks.js'
import { handleBadgeText, timeBadgeText } from '../model/timeBadge.js'
import { planViews } from '../model/planView.js'
import { clampToPlan, planChildren, planEdgeText, planEditTexts, planGeo, planLaneText, planRoom, snapDayX, snapInPlan } from '../model/planEdit.js'
import { addLabel, growUnits, releaseText, touchedSides, zoneAt, zoneRects, zonesPossible } from '../model/planZones.js'
import { planLaneLayout } from '../model/planLanes.js'
import { isTlShape, snapX } from '../model/timeline.js'
import { chronoLine, isChrono, lineYOf, snapDrag } from '../model/chronoFrame.js'
import { edgeText as chEdgeText, lineEndOf, lineStartOf, onZone, releaseText as chReleaseText, startText as chStartText, startZoneDates, zoneDates, zoneLabel, zonePossible, zoneRect } from '../model/chronoZone.js'
import { chronoViews } from '../model/chronoView.js'
import { kidsByDate } from '../model/chronoEdit.js'
import { checkDate, chronoTexts, isChShape, lensUnits, lineEnd, localToday as chToday, padOf, refX, xOf } from '../model/chrono.js'

/** (job 530) The characters of an event's source its hover badge shows. */
const SOURCE_CHARS = 60

/**
 * @typedef {object} TimeHost what the rules read and call of the scene, at the time of each call
 * @property {import('../model/SceneModel.js').SceneModel} model the scene model
 * @property {object} renderer the renderer (setPlanZones, setTablePreview, setTimeBadge, setTimeBadgeInsets)
 * @property {object} selection the selection (values(), set())
 * @property {boolean} keys the keys of a plan or chronology work: mode edit, the select tool, no open text editor
 * @property {object|null} drag the running drag (SceneManager's drag state)
 * @property {object} xf the transformer (active, anchor, ids, frame, startFrame, all)
 * @property {object|null} plans the PlanController (badge())
 * @property {{x: number, y: number}|null} hoverW the hovered world point
 * @property {string|null} editing (job 657) the item of the open text editor, null without one
 * @property {boolean} mounted mounted and not destroyed
 * @property {function(): number} scale the scale of the live camera
 * @property {function(): void} presence draws the presence again (a plan becomes a live preview)
 * @property {function(): void} selectionChanged the selection was set by a key
 * @property {function(): (object|null)} viewInsets the bars at the sides of the view
 */

/**
 * @param {object} s a shift {dx, dy, guides, gaps, gapLen}
 * @param {number} dx the shift it becomes
 * @param {number} dy the shift it becomes
 * @param {boolean} keepX the guides, gaps and gap length along x still hold
 * @param {boolean} keepY those along y
 * @return {object} the shift with the guides of the axes that still hold
 */
function shiftTo(s, dx, dy, keepX, keepY) {
	return {
		dx,
		dy,
		guides: s.guides.filter((g) => g.axis === 'x' ? keepX : keepY),
		gaps: s.gaps.filter((g) => g.axis === 'x' ? keepX : keepY),
		gapLen: { x: keepX ? s.gapLen.x : null, y: keepY ? s.gapLen.y : null },
	}
}

/**
 * The one comparison of both zone previews (a plan's sides, "Extend line").
 *
 * @param {object|null} cur the zones shown ({hot, scale, …})
 * @param {object|null} next the zones now
 * @param {function(object): Array<{side?: string, x: number, y: number, w: number, h: number}>} rects their rectangles
 * @return {boolean} the renderer already draws next
 */
function sameZones(cur, next, rects) {
	if (cur === next) return true
	if (cur === null || next === null || cur.hot !== next.hot || cur.scale !== next.scale) return false
	const a = rects(cur)
	const b = rects(next)
	return a.length === b.length && a.every((r, i) => r.side === b[i].side && r.x === b[i].x && r.y === b[i].y && r.w === b[i].w && r.h === b[i].h)
}

export class TimeDragRules {
	/** @type {TimeHost} */
	#h
	/** (job 541) the lane preview of the plan of a dragged bar: {plan, key, moves, heights}, else null */
	#lanePrev = null
	/** (job 523) the date badge the renderer shows: {text, x, top, bottom}, else null */
	#timeBadge = null

	/** @param {TimeHost} host the scene */
	constructor(host) {
		this.#h = host
	}

	/** @return {object|null} the lane preview ({plan, moves}), null: none */
	get lanePrev() {
		return this.#lanePrev
	}

	/** @return {object|null} the date badge shown, null: none */
	get timeBadge() {
		return this.#timeBadge
	}

	/** The scene is destroyed: no badge (the renderer is gone, it hears nothing). */
	reset() {
		this.#timeBadge = null
	}

	/**
	 * One step of a drag: what a plan or a chronology makes of the shift the
	 * object snap gave. In this order: one bar or milestone stays in its plan
	 * (job 539) and shows the zones at its edge (job 540); one event or period
	 * goes along its line only (jobs 509, 550); any other single item takes
	 * other(s). Then several items with bars or milestones stop together at
	 * their plans' edges (job 563), and the children of chronologies among
	 * several items go along their lines, as far as the line reaches (job 550,
	 * F18). Writes d.planEdge, d.chStop, d.chStart, d.zone, d.chZone, d.planKids, d.chKids.
	 *
	 * @param {object} d drag state
	 * @param {object} s the shift after the object snap {dx, dy, guides, gaps, gapLen}
	 * @param {object|null} one the one dragged item with a box, null: several or a connector
	 * @param {function(object): object} other the shift of one item that is no child of a plan or chronology
	 * @return {{s: object, pg: (object|null), kids: (Set<string>|null), kdx: number}} the shift, the plan's geometry
	 *   of the one bar or milestone, the chronology children that move by kdx along x instead
	 */
	dragShift(d, s, one, other) {
		const model = this.#h.model
		// (job 539, design round 6b step 1) one bar or milestone of a plan stays in it, Ctrl/⌘ too:
		// between its start and end and in its rows; the pointer may go further, the badge names the edge
		const pg = one && isTlShape(one) && !(model.abs(d.top[0])?.r) ? planGeo(model, d.origin.get(d.top[0])?.parent ?? null) : null
		d.planEdge = null
		if (pg !== null) {
			const b0 = d.box0
			const c = clampToPlan(pg, one.data.kind, { x: b0.x + s.dx, y: b0.y + s.dy, w: b0.w, h: b0.h })
			const x = d.ctrl ? c.x : snapInPlan(pg, one.data.kind, c.x, b0.w, d.alt === true)
			s = shiftTo(s, x - b0.x, c.y - b0.y, d.ctrl && x === b0.x + s.dx, c.y === b0.y + s.dy)
			d.planEdge = c.edge
			this.planZoneStep(d, pg, one.data.kind, { x: b0.x + d.tx, y: c.y, w: b0.w, h: b0.h }, { x: x, y: c.y, w: b0.w, h: b0.h }, c.edge)
		} else if (one && isChShape(one) && isChrono(model.get(d.origin.get(d.top[0])?.parent ?? '')) && !(model.abs(d.top[0])?.r)) {
			// (job 509) one event or period of a chronology: along its line only, on the rounded date, Ctrl/⌘ and an
			// object snap too; (job 528) an event's date at its point: its place in the box at the press; (job 550,
			// design round 6b step 8) it stops at the last date of an even or "lens" line, the zone "Extend line" shows
			const b0 = d.box0
			const cs = snapDrag(model, one, { x: b0.x + d.tx, y: b0.y, w: b0.w, h: b0.h }, undefined, b0)
			if (cs !== null) s = { dx: cs.x - b0.x, dy: 0, guides: [], gaps: [], gapLen: { x: null, y: null } }
			d.chStop = cs?.stopped ?? null
			d.chStart = cs?.stoppedStart ?? null
			this.chronoZoneStep(d, one, [...(d.chStop !== null ? ['end'] : []), ...(d.chStart !== null ? ['start'] : [])])
		} else {
			s = other(s)
		}
		if (pg === null) this.planZoneStep(d, null)
		// (job 563) several items with bars or milestones of a plan: the whole selection stops, its shape kept,
		// where the first of them reaches the start, the end or the last row of its plan (Ctrl/⌘ too)
		if (d.planKids === undefined) d.planKids = d.top.length > 1 ? this.planKids(d) : null
		if (d.planKids !== null) {
			let dxMin = -Infinity
			let dxMax = Infinity
			let dyMin = -Infinity
			let dyMax = Infinity
			for (const k of d.planKids) {
				const r = planRoom(k.g, k.kind, k.box, d.ctrl, d.alt === true)
				dxMin = Math.max(dxMin, r.dxMin)
				dxMax = Math.min(dxMax, r.dxMax)
				dyMin = Math.max(dyMin, r.dyMin)
				dyMax = Math.min(dyMax, r.dyMax)
			}
			const dx = Math.min(dxMax, Math.max(dxMin, s.dx))
			const dy = Math.min(dyMax, Math.max(dyMin, s.dy))
			if (dx !== s.dx || dy !== s.dy) s = shiftTo(s, dx, dy, dx === s.dx, dy === s.dy)
		}
		// (job 550, F18) the children of a chronology in a larger selection: only along their line, by the same shift,
		// stopped where the latest of them reaches the last date of an even or "lens" line, the earliest the first date of any line
		if (d.chKids === undefined) d.chKids = d.top.length > 1 ? this.chronoKids(d) : null
		const kids = d.chKids?.ids ?? null
		return { s, pg, kids, kdx: kids === null ? s.dx : Math.max(d.chKids.roomLeft, Math.min(s.dx, d.chKids.room)) }
	}

	/**
	 * (Job 541, design round 6b step 3) The lanes while one bar of a plan is
	 * dragged (model/planLanes.js, on the model as the drag moved it): the plan
	 * is drawn with its rows at their new heights, the other bars and the rows
	 * below at their new places (local previews, nothing is sent; attached
	 * connectors follow), and d.planLane names the bar's lane for the badge
	 * from the second lane on. The bar itself follows the pointer; its row
	 * is the one of the stored rows, so a growing row does not jump under it.
	 *
	 * @param {object} d drag state
	 * @param {string|null} plan the plan of the dragged bar, null: none
	 */
	laneStep(d, plan) {
		const L = plan !== null ? planLaneLayout(this.#h.model, plan) : null
		const bar = d.top[0]
		const row = L?.rows.find((r) => r.lane.has(bar)) ?? null
		d.planLane = row !== null && row.lane.get(bar) >= 1 ? { lane: row.lane.get(bar) + 1, title: row.title } : null
		let next = null
		if (L !== null && (L.heights.size > 0 || [...L.moves.keys()].some((k) => k !== bar))) {
			const moves = new Map()
			for (const [k, dy] of L.moves) {
				const a = k !== bar ? this.#h.model.abs(k) : null
				if (a) moves.set(k, { x: a.x, y: a.y + dy })
			}
			const heights = Object.fromEntries(L.heights)
			const key = JSON.stringify([plan, [...moves], heights])
			next = { plan, key, moves, heights }
		}
		this.setLanePrev(next)
	}

	/**
	 * @param {{plan: string, key: string, moves: Map<string, {x: number, y: number}>, heights: object}|null} next
	 *   (job 541) the lane preview, null ends it
	 */
	setLanePrev(next) {
		const cur = this.#lanePrev
		if (cur === next || (cur !== null && next !== null && cur.key === next.key)) return
		this.#lanePrev = next
		if (cur !== null && (next === null || cur.plan !== next.plan)) this.#h.renderer.setTablePreview(cur.plan, null)
		// the plan becomes live (a preview) before its node is drawn with the new heights
		this.#h.presence()
		if (next !== null) this.#h.renderer.setTablePreview(next.plan, { heights: next.heights })
	}

	/**
	 * (Job 540, design round 6b step 2, R3) The zones at the edge of the plan of
	 * the one dragged bar or milestone (model/planZones.js): a side shows once the
	 * kept box touched it (till the drag ends), the zone under the pointer is hot;
	 * the renderer hears only of changes. d.zone = {plan, hot, n, raw} or null.
	 *
	 * @param {object} d drag state
	 * @param {object|null} pg planGeo of its plan, null: no zones
	 * @param {'tlBar'|'tlMilestone'} [kind] the kind
	 * @param {{x: number, y: number, w: number, h: number}} [raw] where the pointer would put it (world, y kept)
	 * @param {{x: number, y: number, w: number, h: number}} [kept] where it stays
	 * @param {('end'|'start'|'lastRow'|null)} [edge] clampToPlan's edge
	 */
	planZoneStep(d, pg, kind, raw, kept, edge) {
		const scale = this.#h.scale()
		let next = null
		if (pg !== null) {
			d.zoneOk ??= zonesPossible(this.#h.model, pg)
			d.zoneSides ??= new Set()
			for (const side of touchedSides(pg, kind, kept, edge)) if (d.zoneOk[side]) d.zoneSides.add(side)
			if (d.zoneSides.size > 0) {
				const rects = zoneRects(pg, ['end', 'start', 'row'].filter((x) => d.zoneSides.has(x)), scale)
				const hot = zoneAt(rects, d.pw ?? null)
				// the box the right zone takes: on the units (Alt: days), Ctrl/⌘ free
				const rx = d.ctrl ? raw.x : d.alt === true ? snapDayX(pg.tl, kind, raw.x, raw.w, pg.x0) : snapX(kind, raw.x, raw.w, pg.x0)
				const box = { ...raw, x: rx }
				const n = hot === 'end' ? growUnits(pg, kind, box) : 0
				next = { plan: pg.it.id, hot, n, raw: box, kind, rects, scale, labels: { end: addLabel(pg), start: planEditTexts().before, row: planEditTexts().rowHere } }
			}
		}
		const cur = d.zone ?? null
		d.zone = next
		if (!sameZones(cur, next, (z) => z.rects)) {
			this.#h.renderer.setPlanZones(next === null ? null : {
				scale,
				zones: next.rects.map((r) => ({ ...r, hot: r.side === next.hot, label: next.labels[r.side] })),
			})
		}
	}

	/**
	 * (Job 550, design round 6b step 8) The zone "Extend line" right of the
	 * chronology of the one dragged event or period (model/chronoZone.js), (job
	 * 627) and the one left of it: each shows once the child stopped at that end
	 * of the line (till the drag ends), hot under the pointer; the renderer hears
	 * only of changes. d.chZone = {chrono, zones: [{side, n, x, y, w, h}], hot (a
	 * side or null), scale} or null.
	 *
	 * @param {object} d drag state
	 * @param {object|null} one the dragged child, null: no zone
	 * @param {Array<'end'|'start'>} [stopped] the ends it stopped at now
	 */
	chronoZoneStep(d, one, stopped = []) {
		const scale = this.#h.scale()
		const fid = one?.parent ?? null
		let next = null
		if (one !== null && (d.chZone || stopped.length > 0)) {
			const m = this.#h.model
			// what a release on each side adds, null: no zone there; read once a drag
			d.chZoneN ??= {}
			for (const side of stopped) {
				if (side in d.chZoneN) continue
				const today = chToday()
				d.chZoneN[side] = zonePossible(m, fid, side, today) ? (side === 'start' ? startZoneDates : zoneDates)(m, one, today)?.n ?? null : null
			}
			const a = m.abs(fid)
			const zones = ['end', 'start'].filter((side) => Number.isFinite(d.chZoneN[side])).map((side) => ({ side, n: d.chZoneN[side], ...zoneRect(a, scale, side) }))
			if (zones.length > 0) next = { chrono: fid, zones, hot: zones.find((z) => onZone(z, d.pw ?? null))?.side ?? null, scale }
		}
		const cur = d.chZone ?? null
		d.chZone = next
		if (!sameZones(cur, next, (z) => z.zones)) {
			this.#h.renderer.setPlanZones(next === null ? null : {
				scale,
				zones: next.zones.map(({ n, ...z }) => ({ ...z, hot: z.side === next.hot, label: zoneLabel(), ...(z.side === 'start' ? { upright: true } : {}) })),
			})
		}
	}

	/**
	 * @param {object} d drag state (several items)
	 * @return {Array<{g: object, kind: string, box: object}>|null} (job 563) the dragged bars and milestones of plans
	 *   (not rotated, their plan not dragged) with their plan's geometry and their box at the press; null: none
	 */
	planKids(d) {
		const out = []
		for (const id of d.top) {
			const it = this.#h.model.get(id)
			const a = this.#h.model.abs(id)
			if (!isTlShape(it) || !a || a.r) continue
			const g = planGeo(this.#h.model, d.origin.get(id)?.parent ?? null)
			if (g !== null) out.push({ g, kind: it.data.kind, box: { x: a.x - d.dx, y: a.y - d.dy, w: a.w, h: a.h } })
		}
		return out.length > 0 ? out : null
	}

	/**
	 * @param {object} d drag state (several items)
	 * @return {{ids: Set<string>, room: number, roomLeft: number}|null} (job 550, F18) the dragged children of chronologies that stay
	 *   (their chronology is not dragged) and how far right they may go together (world): until the latest of them
	 *   reaches the last date of its even or "lens" line; roomLeft (≤ 0): how far left, until the earliest
	 *   reaches the first date of its line; null: none
	 */
	chronoKids(d) {
		const top = new Set(d.top)
		const ids = new Set()
		let room = Infinity
		let roomLeft = -Infinity
		const today = chToday()
		for (const id of d.top) {
			const c = this.#h.model.get(id)
			const fid = d.origin.get(id)?.parent ?? null
			if (!isChShape(c) || fid === null || top.has(fid) || !isChrono(this.#h.model.get(fid))) continue
			ids.add(id)
			const L = lineEndOf(this.#h.model, fid, today)
			const end = c.data.kind === 'chEvent' ? c.data.at : c.data.to
			if (L !== null && checkDate(end)) room = Math.min(room, xOf(L.ch, L.last, L.a.w, today) - xOf(L.ch, end, L.a.w, today))
			const S = lineStartOf(this.#h.model, fid, today)
			const start = c.data.kind === 'chEvent' ? c.data.at : c.data.from
			if (S !== null && checkDate(start)) roomLeft = Math.max(roomLeft, xOf(S.ch, S.first, S.a.w, today) - xOf(S.ch, start, S.a.w, today))
		}
		return ids.size > 0 ? { ids, room: Math.max(0, room), roomLeft: Math.min(0, roomLeft) } : null
	}

	/**
	 * (Job 526) The plan the keys B, M, ← → and Tab work on: the one selected
	 * plan, or the plan of the one selected bar or milestone (child); only an
	 * unlocked plan in mode edit with the select tool, and an unlocked child.
	 *
	 * @return {{plan: string, child: (string|null)}|null}
	 */
	planOfSelection() {
		const sel = this.#h.selection.values()
		if (sel.length !== 1 || !this.#h.keys) return null
		const it = this.#h.model.get(sel[0])
		if (isTimeline(it)) return isLocked(it) ? null : { plan: it.id, child: null }
		const plan = isTlShape(it) ? this.#h.model.get(it.parent ?? '') : null
		if (!isTimeline(plan) || isLocked(plan) || isLocked(it)) return null
		return { plan: plan.id, child: it.id }
	}

	/**
	 * (Job 585) B and M stay the keys of a project plan while the selection
	 * lies in one: it holds a plan, or a bar or milestone of a plan (locked or
	 * not, alone or with other items). Under the conditions of the plan's keys
	 * (mode edit, the select tool, no editor); where planOfSelection gives no
	 * target the keys then do nothing instead of choosing the table or mind
	 * map tool.
	 *
	 * @return {boolean}
	 */
	planKeysHeld() {
		if (!this.#h.keys) return false
		return this.#h.selection.values().some((id) => {
			const it = this.#h.model.get(id)
			return isTimeline(it) || (isTlShape(it) && isTimeline(this.#h.model.get(it.parent ?? '')))
		})
	}

	/**
	 * (Job 526) Tab and Shift+Tab with a plan or one of its bars or milestones
	 * selected: the next (previous) bar or milestone of the plan (planEdit.js
	 * planChildren); from the plan the first (last) one.
	 *
	 * @param {number} dir 1 or −1
	 * @return {boolean} one was selected (false after the last: Tab goes on as usual)
	 */
	planTab(dir) {
		const pl = this.planOfSelection()
		const g = pl !== null ? planGeo(this.#h.model, pl.plan) : null
		if (g === null) return false
		return this.#tabTo(planChildren(this.#h.model, g), pl.child, dir)
	}

	/**
	 * @param {string[]} kids the children in the order of Tab
	 * @param {string|null} child the selected one, null: their plan or chronology is selected
	 * @param {number} dir 1 or −1
	 * @return {boolean} the next one was selected (false after the last)
	 */
	#tabTo(kids, child, dir) {
		const i = child === null ? (dir > 0 ? -1 : kids.length) : kids.indexOf(child)
		const next = kids[i + dir] ?? null
		if (next === null) return false
		if (this.#h.selection.set([next])) this.#h.selectionChanged()
		return true
	}

	/**
	 * (Job 530) The chronology the keys E, R, ← → and Tab work on: the one
	 * selected chronology, or the chronology of the one selected event or
	 * period (child); only an unlocked chronology in mode edit with the select
	 * tool, and an unlocked child.
	 *
	 * @return {{chrono: string, child: (string|null), even: boolean}|null}
	 */
	chronoOfSelection() {
		const sel = this.#h.selection.values()
		if (sel.length !== 1 || !this.#h.keys) return null
		const it = this.#h.model.get(sel[0])
		if (isChrono(it)) return isLocked(it) ? null : { chrono: it.id, child: null, even: it.data.ch.scale !== 'log' }
		const f = isChShape(it) ? this.#h.model.get(it.parent ?? '') : null
		if (!isChrono(f) || isLocked(f) || isLocked(it)) return null
		return { chrono: f.id, child: it.id, even: f.data.ch.scale !== 'log' }
	}

	/**
	 * (Job 530) Tab and Shift+Tab with a chronology or one of its events or
	 * periods selected: the next (previous) child by date (chronoEdit.js
	 * kidsByDate); from the chronology the first (last) one.
	 *
	 * @param {number} dir 1 or −1
	 * @return {boolean} one was selected (false after the last: Tab goes on as usual)
	 */
	chronoTab(dir) {
		const c = this.chronoOfSelection()
		if (c === null) return false
		return this.#tabTo(kidsByDate(this.#h.model, c.chrono), c.child, dir)
	}

	/**
	 * @param {string} id an item
	 * @param {'tlBar'|'tlMilestone'} [kind] (job 605) the kind asked for
	 * @return {boolean} (job 526) a bar (tlBar; job 605: or a milestone) whose parent is a timeline, not rotated
	 */
	isPlanBar(id, kind = 'tlBar') {
		const it = this.#h.model.get(id)
		return it?.t === 'shape' && it.data?.kind === kind && !it.r && isTimeline(this.#h.model.get(it.parent ?? ''))
	}

	/**
	 * (job 523) The date badge (header): while one bar or milestone over the rows of a timeline,
	 * or one event or period of a chronology, is dragged, or its length changed with a handle
	 * (not 'rot'), the dates it would store (model/timeBadge.js), above its box. The renderer
	 * hears only of changes.
	 *
	 * @return {'drag'|'xf'|null} what shows a badge now
	 */
	syncTimeBadge() {
		let next = null
		let from = null
		// (job 526) a bar being drawn, the milestone of the mode
		const planBadge = this.#h.plans?.badge() ?? null
		if (planBadge !== null) {
			next = planBadge
			from = 'plan'
		} else if (this.#h.mounted) {
			const d = this.#h.drag
			if (d !== null && d.top.length === 1 && d.box0 !== null) {
				const b = d.box0
				const box = { x: b.x + d.dx, y: b.y + d.dy, w: b.w, h: b.h }
				const it = this.#h.model.get(d.top[0])
				let text = it && !this.#h.model.abs(d.top[0])?.r ? timeBadgeText(this.#h.model, it, box, d.all, { from: b }) : null
				// (job 539) stopped at an edge of its plan: "End of plan · Mar 8–26", "Last row · Launch"
				const pg = text && d.planEdge ? planGeo(this.#h.model, d.origin.get(d.top[0])?.parent ?? null) : null
				const range = text
				if (pg !== null) text = planEdgeText(pg, d.planEdge, text)
				// (job 550) stopped at the end of its chronology's line: "End of line · Dec 31, 1989"; over its zone what a
				// release there does ("Release: line +1 month")
				if (text && d.chZone?.hot) text = chReleaseText(chronoLine(this.#h.model, d.chZone.chrono), d.chZoneN[d.chZone.hot])
				else if (text && d.chStop) text = chEdgeText(d.chStop)
				else if (text && d.chStart) text = chStartText(d.chStart)
				// (job 540) over a zone at the edge: what a release does ("Release: plan +1 week")
				const zg = text && d.zone?.hot ? planGeo(this.#h.model, d.zone.plan) : null
				if (zg !== null) text = releaseText(zg, d.zone.hot, { n: d.zone.n, range })
				// (job 541) in the second (third, …) lane of its row: "Launch · lane 2 · Mar 8–19"
				else if (text && pg === null && d.planLane) text = planLaneText(d.planLane.title, d.planLane.lane, range)
				if (text) {
					next = { text, x: box.x + box.w / 2, top: box.y, bottom: box.y + box.h }
					from = 'drag'
				}
			} else if (d === null && this.#h.xf.active && this.#h.xf.anchor !== 'rot' && this.#h.xf.ids.length === 1) {
				const f = this.#h.xf.frame
				const it = this.#h.model.get(this.#h.xf.ids[0])
				const side = this.#h.xf.anchor === 'l' || this.#h.xf.anchor === 'r' ? this.#h.xf.anchor : null
				// (job 526) a side handle of a bar of a plan: "to … · 3 weeks (+1)"
				const text = !it || f.r ? null
					: side !== null && it.data?.kind === 'tlBar' ? handleBadgeText(this.#h.model, it, f, this.#h.xf.startFrame, side, this.#h.xf.all)
						: timeBadgeText(this.#h.model, it, f, this.#h.xf.all)
				if (text) {
					next = { text, x: f.x + f.w / 2, top: f.y, bottom: f.y + f.h }
					from = 'xf'
				}
			} else if (d === null && !this.#h.xf.active && this.#h.hoverW !== null) {
				next = this.hoverBadge(this.#h.hoverW)
			}
		}
		const cur = this.#timeBadge
		if (!(cur === next || (cur !== null && next !== null && cur.text === next.text && cur.x === next.x && cur.top === next.top && cur.bottom === next.bottom))) {
			this.#timeBadge = next
			if (this.#h.mounted) {
				// (job 539) the badge stays clear of the bars at the sides of the view
				if (next !== null) this.#h.renderer.setTimeBadgeInsets(this.#h.viewInsets())
				this.#h.renderer.setTimeBadge(next)
			}
		}
		return from
	}

	/**
	 * (Job 524) The badge of a bar of a project plan that shows no text (planView.js
	 * mode none) while the pointer hovers it: "name · dates".
	 *
	 * @param {{x: number, y: number}} w the hovered world point
	 * @return {{text: string, x: number, top: number, bottom: number}|null}
	 */
	hoverBadge(w) {
		const id = this.#h.model.hitTest(w.x, w.y, 0)
		const it = id !== null ? this.#h.model.get(id) : null
		// (job 530, F10) an event of a chronology with a source: "Source: …" (at most SOURCE_CHARS characters);
		// (job 657) none while a text editor is open: it lay under the format bar or between the bars at the top
		if (it?.t === 'shape' && it.data?.kind === 'chEvent' && (this.#h.editing ?? null) !== null) return null
		if (it?.t === 'shape' && it.data?.kind === 'chEvent' && typeof it.data.src === 'string' && it.data.src.trim() !== '' && isChrono(this.#h.model.get(it.parent ?? ''))) {
			const a = this.#h.model.abs(id)
			const src = it.data.src.trim()
			const text = chronoTexts().source.replace('{s}', src.length > SOURCE_CHARS ? src.slice(0, SOURCE_CHARS - 1) + '…' : src)
			// (job 657) at the top of the view it stays on the card, below the bars (stay)
			return a && !a.r ? { text, x: a.x + a.w / 2, top: a.y, bottom: a.y + a.h, stay: true } : null
		}
		if (it?.t !== 'shape' || it.data?.kind !== 'tlBar' || it.parent === null) return null
		const v = planViews(this.#h.model, it.parent)?.items.get(id)
		const a = this.#h.model.abs(id)
		if (!v || v.mode !== 'none' || !a || a.r) return null
		return { text: v.name !== '' ? v.name + ' · ' + v.dates : v.dates, x: a.x + a.w / 2, top: a.y, bottom: a.y + a.h }
	}

	/**
	 * (Job 509) stats().chronos: every chronology as {id, unit, scale, start, ref, lineY (world), today (x of its line
	 * relative to the frame, null off the line), events, periods (their counts)}; (job 545) anchors: each event's
	 * anchor {id, x, y} (world).
	 *
	 * @return {Array<object>}
	 */
	chronoStats() {
		const out = []
		const today = chToday()
		for (const id of this.#h.model.ids()) {
			const it = this.#h.model.get(id)
			const a = isChrono(it) ? this.#h.model.abs(id) : null
			if (!a) continue
			// (job 549) the line with its magnifiers
			const ch = chronoLine(this.#h.model, id)
			const tx = xOf(ch, today, a.w, today)
			let events = 0
			let periods = 0
			for (const cid of this.#h.model.childrenOf(id) ?? []) {
				const k = this.#h.model.get(cid)?.data?.kind
				if (k === 'chEvent') events++
				else if (k === 'chPeriod') periods++
			}
			// (job 513) fw: the width of the future area (0: none), refX: x of the reference from the left edge;
			// (job 528) the margin at the right end is no part of the area
			const rx = refX(ch, a.w)
			const anchors = []
			for (const [eid, v] of chronoViews(this.#h.model, id, { today })?.items ?? []) {
				const b = v.kind === 'chEvent' && v.anchor ? this.#h.model.abs(eid) : null
				if (b) anchors.push({ id: eid, x: b.x + v.anchor.x, y: b.y + v.anchor.y })
			}
			out.push({ id, unit: ch.unit, scale: ch.scale, start: ch.start, ref: ch.ref ?? null, lineY: a.y + lineYOf(it.data, a.h), today: tx >= 0 && tx <= a.w ? tx : null, events, periods, fw: Math.max(0, a.w - padOf(ch) - rx), refX: rx, lineEnd: lineEnd(ch, a.w), anchors, lenses: lensUnits(ch).map((l) => ({ a: l.a, b: l.b, k: l.k, x0: xOf(ch, l.a, a.w, today), x1: xOf(ch, l.b, a.w, today) })) })
		}
		return out
	}
}

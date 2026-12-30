/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/**
 * The chronology of a board session (factory jobs 509, 528, 530, 549, 550,
 * 552, 566, 569, 570, 583; factory job 596 moved it out of BoardSession.js):
 * the texts the scene draws on a chronology, new events and periods, the
 * line's fields, ends and categories, the dates typed, stepped and dragged,
 * the picture of an event, the CSV export, the camera that follows a widened
 * "Even" line (chronoFollow), the list of a dense spot with "Back to
 * overview", the chronology's part of the selection info and of the menu.
 * The methods run on the session's state through the host callbacks of the
 * constructor (the pattern of SessionTags, sessionTags.js). BoardSession
 * keeps a thin method of the same name for each one (BoardView, applyIntent,
 * the move path, the menus and the tests call them on the session); this
 * module never imports BoardSession.js. Every callback reads the session at
 * the time of the call, also after the await of chronoPicture and
 * chronoFiles; the state (newEdit, chronoBack, chronoList, selection) stays
 * a field of the session, written through h.set.
 */
import { isLocked } from '../model/locks.js'
import {
	CH_CARD_W, CH_KINDS, CH_UNITS_MIN, CH_UNIT_W, chLabel, checkCats, checkChrono, checkDate, dateAt, decW, isChShape, localToday as chToday, logReach, parseChDate,
	keyDates, lineEnd, noticeYears, refOf, unitW, unitsOf, unitsSpanned, xOf, yearValue, yearsText,
} from '../model/chrono.js'
import { CH_ICONS, CH_SRC_MAX, endRoom, extendPlan, keyDate, nextCatColor, nextCatId, oneUnitAfter, sourceLink, stepUnits } from '../model/chronoEdit.js'
import { BRACKET_H, EV_ABOVE, alwaysAbove, catsOf, chronoCsv, chronoLine, eventSize, fitPlan, isChrono, layoutOps, storedLast, unitWidthFor } from '../model/chronoFrame.js'
import { clampDates, clampStart, dragDates, lineEndOf, lineStartOf, startZoneDates, zoneDates, zonePossible } from '../model/chronoZone.js'
import { rowColor } from '../model/planView.js'
import { splitImage } from '../model/shapeImage.js'
import { csvFileName } from '../model/table.js'
import { NUDGE, NUDGE_BIG } from '../model/tokens.js'
import { t } from '../util/l10n.js'
import * as actions from './actions.js'
import { JUMP_MS, jumpCamera } from './chronoList.js'
import { canPickFiles, pickFromFiles, readPicture } from './chronoPicture.js'
import { pick } from './sessionConsts.js'

/** The session's fields the host gives as functions without arguments (read at the call). */
export const CHRONO_STATE = Object.freeze(['board', 'chronoBack', 'chronoList', 'clientMode', 'destroyed', 'follower', 'frozen', 'mode', 'model', 'rand', 'scene', 'selection', 'ui', 'viewOnly'])

/** The session's methods the host hands over under the same name (looked up on the session at the call). */
export const CHRONO_CALLS = Object.freeze(['actionFailed', 'cameraNow', 'commit', 'commitReported', 'csvSep', 'download', 'emitSelection', 'flushVisible', 'guard', 'info', 'nudgeKey', 'select', 'undoNotice', 'viewInsets', 'viewportWorld'])

/** The session's fields this module may write (h.set). */
export const CHRONO_SETS = Object.freeze(['chronoBack', 'newEdit', 'selection'])

export class SessionChrono {
	/**
	 * @param {object} h host: one function per name of CHRONO_STATE and CHRONO_CALLS, plus
	 *   set(k, v) for the names of CHRONO_SETS
	 */
	constructor(h) {
		this.h = h
	}

	/** @return {object} (job 509) the translated texts the scene draws on a chronology (chrono.js setChronoTexts) */
	chronoTexts() {
		return {
			bc: t('knorke', '{n} BC'),
			year1: t('knorke', '1 year ago'),
			years: t('knorke', '{n} years ago'),
			future: t('knorke', 'Future'),
			ahead1: t('knorke', 'in 1 year'),
			aheads: t('knorke', 'in {n} years'),
			// job 530: the length of a period being drawn, the hint of the line, its ends, the source of a card
			dYear1: t('knorke', '1 year'),
			dYears: t('knorke', '{n} years'),
			dMonth1: t('knorke', '1 month'),
			dMonths: t('knorke', '{n} months'),
			dDay1: t('knorke', '1 day'),
			dDays: t('knorke', '{n} days'),
			hint: t('knorke', 'Click: event · Drag: period'),
			earlier: t('knorke', 'earlier'),
			shorten: t('knorke', 'shorten'),
			later: t('knorke', 'later'),
			source: t('knorke', 'Source: {s}', { s: '{s}' }),
			drop: t('knorke', 'Drop a picture here'),
			// job 532: the hint of an empty chronology
			empty: t('knorke', 'Click the line to add an event. Drag along it to add a period'),
			// job 533: the pen's offer on the line, the period mode
			eventAt: t('knorke', 'Event · {date}', { date: '{date}' }),
			periodHere: t('knorke', 'Period from here'),
			tapEnd: t('knorke', 'Tap the end'),
			// job 549: the name of a magnifier
			lens: t('knorke', 'Magnifier · {k}× stretched', { k: '{k}' }),
			// job 550: the end of the line while a child is dragged
			edgeEnd: t('knorke', 'End of line · {date}', { date: '{date}' }),
			edgeStart: t('knorke', 'Start of line · {date}', { date: '{date}' }),
			extendLine: t('knorke', 'Extend line'),
			releaseLine: t('knorke', 'Release: line +{count}', { count: '{count}' }),
			// job 551: the overview's sign of a dense spot, a magnifier's short name
			cluster: t('knorke', '{range} · {n} events', { range: '{range}', n: '{n}' }),
			lensShort: t('knorke', 'Magnifier {k}×', { k: '{k}' }),
			// (job 620) the label of a squeezed gap; {d} a duration ("12 years")
			gapLater: t('knorke', '{d} later', { d: '{d}' }),
		}
	}

	/**
	 * (Job 509) A menu on the one selected chronology {chrono: {locked, scale}}
	 * (contextbar.js menuEntries: ch-event, ch-period, ch-even, ch-lens, ch-log, ch-csv)
	 * or on the one selected event of a chronology {chEvent: {locked}} (ch-flip),
	 * else nothing.
	 *
	 * @param {object} m the menu state
	 * @return {object} {chrono}, {chEvent} or {}
	 */
	menuChrono(m) {
		const h = this.h
		const it = m.id !== null && h.selection().length === 1 && h.selection()[0] === m.id ? h.model()?.get(m.id) : null
		if (isChrono(it)) return { chrono: { locked: isLocked(it), scale: it.data.ch.scale }, chEven: it.data.ch.scale === 'even', chLens: it.data.ch.scale === 'lens', chLog: it.data.ch.scale === 'log' }
		if (it?.t === 'shape' && it.data?.kind === 'chEvent' && isChrono(h.model().get(it.parent ?? ''))) return { chEvent: { locked: isLocked(it), evKind: eventSize(it.data).kind } }
		return {}
	}

	/**
	 * (Job 509) Whether this session may change a chronology now.
	 *
	 * @param {object|null} it the chronology
	 * @return {boolean}
	 */
	chronoEditable(it) {
		const h = this.h
		return isChrono(it) && !isLocked(it) && h.clientMode() === 'edit' && !h.viewOnly() && !h.frozen()
	}

	/**
	 * (Job 509) Commits the layout of a chronology (chronoFrame.js layoutOps)
	 * with ops before it, one undo step; a locked child in the way refuses it
	 * with a notice.
	 *
	 * @param {string} id the chronology
	 * @param {object} opts layoutOps options
	 * @param {{ops: object[], inverse: object[]}} [pre] ops of the same step before the layout
	 * @return {boolean} committed
	 */
	chronoCommit(id, opts, pre = { ops: [], inverse: [] }) {
		const h = this.h
		const r = layoutOps(h.model(), id, { today: chToday(), ...opts })
		if (r.error) return this.chronoRefused(r.error)
		const ops = [...pre.ops, ...r.ops]
		if (ops.length === 0) return false
		h.guard(() => h.commitReported({ ops, inverse: [...pre.inverse, ...r.inverse] }))
		return true
	}

	/**
	 * (Job 509) "Add event" and "Add period" on the chronology of the menu: an
	 * event at the date under W (chrono.js dateAt), (job 528) its card above
	 * when it lands there not much further out than below (layoutOps), and a
	 * period in the next palette colour (planView.js rowColor); a period from
	 * that date to the date CH_DEC_W (even: two units) further; placed by the
	 * layout (a period on its stack level), one undo step, selected, its
	 * editor opens. Nothing in mode view or vote, on a frozen board or at a
	 * locked chronology.
	 *
	 * @param {string|null} id the chronology
	 * @param {'chEvent'|'chPeriod'} kind what
	 * @param {{x: number, y: number}|null} world W
	 * @return {string|null} the new item's id
	 */
	chronoAdd(id, kind, world) {
		const h = this.h
		const it = typeof id === 'string' && h.model()?.has(id) ? h.model().get(id) : null
		if (!this.chronoEditable(it) || !world || !CH_KINDS.includes(kind)) {
			return null
		}
		const a = h.model().abs(id)
		// (job 549) the line with its magnifiers
		const ch = chronoLine(h.model(), id)
		const today = chToday()
		const x = Math.max(0, Math.min(a.w, world.x - a.x))
		if (kind === 'chEvent') return this.chronoCreate(id, kind, { at: dateAt(ch, x, a.w, today) })
		const from = dateAt(ch, x, a.w, today)
		// (job 566) two steps of the ends: about 160 wide whatever the unit width
		const to = dateAt(ch, x + (ch.scale === 'log' ? decW(ch) : 2 * unitW(ch) * stepUnits(ch)), a.w, today)
		return this.chronoCreate(id, kind, { from, to })
	}

	/**
	 * @param {object} it a chronology
	 * @return {string|null} (job 530) the date at the right end of an even line ("To"), null on a logarithmic one
	 */
	chronoEnd(it) {
		const h = this.h
		const a = h.model().abs(it.id)
		if (!a || it.data.ch.scale === 'log') return null
		const ch = chronoLine(h.model(), it.id)
		// (job 550) the line may end before the room its cards take
		return dateAt(ch, lineEnd(ch, a.w), a.w, chToday())
	}

	/**
	 * (Job 569, 617) A step that widened an even chronology or made it narrower (data.chUnitW) moves the camera of the one who made it by as
	 * much as the date of its item (an event's date, a period's start, read after the step) moved in the world, so
	 * its new, dragged or changed event stays where it was on the screen (else card and editor lay off screen).
	 *
	 * @param {string|null} fid the chronology
	 * @param {string|null} id its item (null: the date in the middle of the view)
	 * @param {Function} fn the step
	 * @return {*} what fn returned
	 */
	chronoFollow(fid, id, fn) {
		const h = this.h
		const m = h.model()
		const it = typeof fid === 'string' && m?.has(fid) ? m.get(fid) : null
		if (!isChrono(it)) return fn()
		const l0 = chronoLine(m, fid)
		const a0 = m.abs(fid)
		const u0 = it.data.chUnitW?.w
		// no item (an undo or redo): the date of the line in the middle of the view
		const v = id === null ? h.viewportWorld() : null
		const v0 = v && a0 ? dateAt(l0, Math.max(0, Math.min(lineEnd(l0, a0.w), v.x + v.w / 2 - a0.x)), a0.w, chToday()) : null
		const out = fn()
		const c = m.has(id) ? m.get(id).data : {}
		const d = v0 ?? (c.kind === 'chEvent' ? c.at : c.from)
		const a1 = m.abs(fid)
		const cam = h.cameraNow()
		if (m.get(fid)?.data?.chUnitW?.w !== u0 && checkDate(d) && a0 && a1 && cam) {
			const dx = a1.x + xOf(chronoLine(m, fid), d, a1.w, chToday()) - a0.x - xOf(l0, d, a0.w, chToday())
			if (Math.abs(dx) > 0.5) h.scene().setCamera({ ...cam, x: cam.x + dx })
		}
		return out
	}

	/**
	 * (Job 609) A step that made the line of an even or "lens" chronology end later ("Line extended to …", the last
	 * date as the badge "End of line" shows it) or start earlier ("Line now starts on …"; a year: "… in 1980"): a
	 * notice for 8 s with "Undo" (sessionPlan.js undoNotice), as a plan that grew. Both ends: the end's notice.
	 * Nothing on a logarithmic line or when the line did not grow, and (rounds 1 and 2) the end's notice only when
	 * the item now holds the last date of the line's content (storedLast), the start's only for a date before the
	 * old start: a magnifier that goes moves the date at the end of a "lens" line of the same length.
	 * (Job 622) A logarithmic line has no end date: it says how far it now reaches, chronoReached.
	 *
	 * @param {string|null} fid the chronology
	 * @param {string} id its event or period the step moves
	 * @param {Function} fn the step
	 * @param {object|null} [dates] (job 627) the item's dates after the step, when it is still dragged: the model takes
	 *   them only once the drag has ended (BoardSession flushVisible); null: read from the model
	 * @return {*} what fn returned
	 */
	chronoGrown(fid, id, fn, dates = null) {
		const h = this.h
		if (this.logReachOf(fid) !== null) return this.chronoReached(fid, id, fn, dates)
		const b = lineEndOf(h.model(), fid, chToday())
		const out = fn()
		const a = b && lineEndOf(h.model(), fid, chToday())
		const c = a && (dates ?? h.model().get(id)?.data)
		if (!c) return out
		// the start after a step that moved it is the first date of the line (chrono.js shiftStart)
		const date = a.ch.start
		if (yearValue(a.last) > yearValue(b.last) && yearValue(c.at ?? c.to) >= yearValue(storedLast(h.model(), fid))) {
			h.undoNotice(t('knorke', 'Line extended to {date}', { date: chLabel(a.last) }), 'ch-grown')
		} else if (yearValue(date) < yearValue(b.ch.start) && yearValue(c.at ?? c.from) < yearValue(b.ch.start)) {
			h.undoNotice(date.length > 9 ? t('knorke', 'Line now starts on {date}', { date: chLabel(date) }) : t('knorke', 'Line now starts in {date}', { date: chLabel(date) }), 'ch-earlier')
		}
		return out
	}

	/**
	 * @param {string|null} fid a chronology
	 * @return {{back: number, ahead: number, ref: number}|null} (job 622) the reach of its logarithmic line in years
	 *   (chrono.js logReach) and the year value of its reference; null for another line or no chronology
	 */
	logReachOf(fid) {
		const m = this.h.model()
		const it = typeof fid === 'string' && m?.has(fid) ? m.get(fid) : null
		if (!isChrono(it) || it.data.ch.scale !== 'log') return null
		const a = m.abs(fid)
		const ch = chronoLine(m, fid)
		const r = a ? logReach(ch, a.w) : null
		return r && { ...r, ref: yearValue(refOf(ch, chToday())) }
	}

	/**
	 * (Job 622) chronoGrown on a logarithmic line: a step that made it reach further ahead ("Line now reaches 120
	 * years into the future") or further back ("Line now reaches back 13,000 years"; the years from the reference to
	 * the item's date, never more than the reach after the step, noticeYears), with "Undo" for 8 s. Only for a date of the item beyond the old reach:
	 * a future area that grew for the card of an event inside it says nothing. Both ends: the future's notice.
	 *
	 * @param {string} fid the chronology (logarithmic)
	 * @param {string} id its event or period the step moves
	 * @param {Function} fn the step
	 * @param {object|null} [dates] as chronoGrown's
	 * @return {*} what fn returned
	 */
	chronoReached(fid, id, fn, dates = null) {
		const h = this.h
		const b = this.logReachOf(fid)
		const out = fn()
		const a = b && this.logReachOf(fid)
		const c = a && (dates ?? h.model().get(id)?.data)
		if (!c) return out
		const say = (n, one, many, hook) => h.undoNotice(n === 1 ? one : many.replace('{n}', yearsText(n)), hook)
		const last = yearValue(c.at ?? c.to)
		const first = yearValue(c.at ?? c.from)
		if (a.ahead > b.ahead && last > b.ref + b.ahead) {
			say(noticeYears(last - b.ref, a.ahead), t('knorke', 'Line now reaches 1 year into the future'), t('knorke', 'Line now reaches {n} years into the future'), 'ch-ahead')
		} else if (a.back > b.back && first < b.ref - b.back) {
			say(noticeYears(b.ref - first, a.back), t('knorke', 'Line now reaches back 1 year'), t('knorke', 'Line now reaches back {n} years'), 'ch-back')
		}
		return out
	}

	/**
	 * (Job 530) A notice for a layout of a chronology that was refused.
	 *
	 * @param {'locked'|'long'} err layoutOps' error
	 * @return {false}
	 */
	chronoRefused(err) {
		const h = this.h
		if (err === 'long') h.info(t('knorke', 'The chronology would get too long.'), { hook: 'ch-long' })
		else h.info(t('knorke', 'Locked items are in the way. Unlock them first.'), { hook: 'ch-locked' })
		return false
	}

	/**
	 * (Job 509, job 530) A new event at a date or period between two dates of a
	 * chronology: an event's card on the side "above first, else below" where
	 * the layout finds room (layoutOps), a period (its dates in order) in the
	 * next palette colour (planView.js rowColor); the line grows to reach it
	 * (job 530). One undo step, selected, its editor opens.
	 *
	 * @param {string|null} id the chronology
	 * @param {'chEvent'|'chPeriod'} kind what
	 * @param {{at?: string, from?: string, to?: string}} dates its dates
	 * @param {{data?: object}} [o] (job 530) more fields of an event (evKind, img, imgR)
	 * @return {string|null} the new item's id
	 */
	chronoCreate(id, kind, dates, o = {}) {
		const h = this.h
		const it = typeof id === 'string' && h.model()?.has(id) ? h.model().get(id) : null
		if (!this.chronoEditable(it) || !CH_KINDS.includes(kind) || !dates) {
			return null
		}
		const today = chToday()
		let data
		let size
		let style = null
		if (kind === 'chEvent') {
			if (!checkDate(dates.at)) return null
			// (job 528) its side "above first, else below" (layoutOps), its card's size
			data = { ...(o.data ?? {}), kind, at: dates.at, side: 'auto' }
			const es = eventSize(data)
			size = { w: es.w, h: es.h + EV_ABOVE }
		} else {
			if (!checkDate(dates.from) || !checkDate(dates.to)) return null
			const swap = yearValue(dates.to) < yearValue(dates.from)
			data = { kind, from: swap ? dates.to : dates.from, to: swap ? dates.from : dates.to }
			size = { w: CH_CARD_W, h: BRACKET_H }
			// (job 528) the next colour of the palette, one per period of the chronology
			const periods = (h.model().childrenOf(id) ?? []).filter((c) => h.model().get(c)?.data?.kind === 'chPeriod' && h.model().get(c).parent === id).length
			const tone = rowColor(periods)
			style = { fill: tone.light, stroke: tone.strong }
		}
		const a = h.model().abs(id)
		// (job 633) layOnce reads the new child's fields (evKind, img, imgR) from add.data
		const lay = layoutOps(h.model(), id, { today, add: { ...data, ...size, data } })
		if (lay.error) {
			this.chronoRefused(lay.error)
			return null
		}
		const box = lay.added
		if (box.side) data.side = box.side
		else delete data.side
		// the frame's corner after the layout: (job 530) it moved left by the shift, up by half its growth
		const fa = { x: a.x - (lay.shift ?? 0), y: a.y - (lay.h - a.h) / 2 }
		const r = actions.createItem(h.model(), { t: 'shape', rect: { x: fa.x + box.x, y: fa.y + box.y, w: box.w, h: box.h }, data, ...(style ? { style } : {}) }, undefined, h.rand())
		if (r.ops.length === 0) {
			return null
		}
		// in the chronology, whatever lies under the new box
		r.ops[0].p = { ...r.ops[0].p, x: box.x, y: box.y, parent: id }
		const nid = r.selectIds[0]
		const key = 'new:' + nid
		// (job 569) a line widened for it keeps the new event where it was added on the screen
		this.chronoFollow(id, nid, () => h.commit({ ...r, ops: [...r.ops, ...lay.ops], inverse: [...lay.inverse, ...r.inverse] }, { urgent: true, mergeKey: key }))
		h.select(r.selectIds)
		h.scene()?.openTextEditor(nid)
		h.set('newEdit', { id: nid, key })
		return nid
	}

	/**
	 * (Job 530) The keys E and R (and the context bar's "Event" and "Period"):
	 * an event at the spot of the keys (chronoEdit.js keyDate), or a period of
	 * one unit (logarithmic: one step) from there.
	 *
	 * @param {string} id the chronology
	 * @param {'chEvent'|'chPeriod'} kind what
	 * @param {string|null} hint its one selected event or period
	 * @return {string|null} the new item's id
	 */
	chronoKeyAdd(id, kind, hint) {
		const h = this.h
		const it = typeof id === 'string' && h.model()?.has(id) ? h.model().get(id) : null
		if (!this.chronoEditable(it)) return null
		const today = chToday()
		const at = keyDate(h.model(), id, hint, today)
		if (at === null) return null
		if (kind === 'chEvent') return this.chronoCreate(id, kind, { at })
		return this.chronoCreate(id, 'chPeriod', { from: at, to: oneUnitAfter(it.data.ch, at, h.model().abs(id).w, today) })
	}

	/**
	 * (Job 530) The ends "earlier" and "later" of a chronology: k steps more
	 * (fewer) on that side (chronoEdit.js extendPlan); every child stays where
	 * it is in the world. One undo step.
	 *
	 * @param {string} id the chronology
	 * @param {'left'|'right'} side which end
	 * @param {number} k steps
	 * @param {number} [per] (job 566) units in one step (setChronoTo: 1); absent: chronoEdit.js stepUnits
	 * @return {boolean} sent
	 */
	chronoExtend(id, side, k, per = undefined) {
		const h = this.h
		const it = typeof id === 'string' && h.model()?.has(id) ? h.model().get(id) : null
		if (!this.chronoEditable(it) || !Number.isInteger(k)) return false
		const plan = extendPlan(h.model(), id, side, k, chToday(), per)
		if (plan === null) return false
		// (job 643) the right end set by hand stays (data.chEnd)
		return this.chronoCommit(id, { ch: plan.ch, extend: plan.extend, ...(side === 'right' ? { end: 'hand' } : {}) })
	}

	/**
	 * (Job 530) ← → on the one selected event or period of a
	 * chronology: its date(s) one unit later or earlier (keyDates); with
	 * Shift a period's end only (never before its start). The line grows to
	 * reach it. One undo step.
	 *
	 * @param {string} id the event or period
	 * @param {number} dir 1 or −1
	 * @param {boolean} shift Shift held
	 * @return {boolean} sent
	 */
	chronoStep(id, dir, shift) {
		const h = this.h
		const c = typeof id === 'string' && h.model()?.has(id) ? h.model().get(id) : null
		const fid = c?.parent ?? null
		const f = fid !== null ? h.model().get(fid) : null
		if (!isChShape(c) || isLocked(c) || !this.chronoEditable(f) || (dir !== 1 && dir !== -1)) return false
		// (job 583) a logarithmic line too: the step of its labels there (chrono.js keyDates)
		const dates = keyDates(f.data.ch, c.data, dir, shift, chToday())
		if (dates === null) return false
		return this.chronoFollow(fid, id, () => this.chronoCommit(fid, { dates: new Map([[id, dates]]) }))
	}

	/**
	 * (Job 583) The step of one arrow key (← →) for the events and periods
	 * among ids whose chronology does not move with them: each one unit of its
	 * line (chrono.js keyDates), placed by the layout of its chronology. No
	 * partial step: one that cannot go stops them all.
	 *
	 * @param {string[]} ids the items that move
	 * @param {number} dir 1 or −1
	 * @return {{ops: object[], inverse: object[], rest: string[], lead: string}|{refused: string}|{stuck: true}|null}
	 *   rest: the other items; refused: a locked chronology or a refused layout; stuck: one of them cannot go
	 *   (the end of the dates, a chronology that may not change now); null: no event or period among ids
	 */
	chronoKeyOps(ids, dir) {
		const h = this.h
		const moved = new Set(ids)
		const today = chToday()
		const groups = new Map()
		const rest = []
		let lead = null
		for (const id of ids) {
			const c = h.model().has(id) ? h.model().get(id) : null
			const fid = c?.parent ?? null
			const f = fid !== null && h.model().has(fid) ? h.model().get(fid) : null
			if (!isChShape(c) || !isChrono(f) || moved.has(fid)) {
				rest.push(id)
				continue
			}
			lead ??= id
			if (!groups.has(fid)) groups.set(fid, new Map())
			groups.get(fid).set(id, c)
		}
		if (groups.size === 0) return null
		const ops = []
		const inverse = []
		for (const [fid, kids] of groups) {
			const f = h.model().get(fid)
			if (isLocked(f)) return { refused: 'locked' }
			if (!this.chronoEditable(f)) return { stuck: true }
			const dates = new Map()
			for (const [id, c] of kids) {
				const d = isLocked(c) ? null : keyDates(f.data.ch, c.data, dir, false, today)
				if (d === null) return { stuck: true }
				dates.set(id, d)
			}
			const r = layoutOps(h.model(), fid, { today, dates })
			if (r.error) return { refused: r.error }
			ops.push(...r.ops)
			inverse.push(...r.inverse)
		}
		return { ops, inverse, rest, lead }
	}

	/**
	 * (Job 583) An arrow key on a selection with events or periods of
	 * chronologies (and no bar or milestone of a plan: planNudgeNow): ← → each
	 * of them one unit of its line, the other items by 1 (Shift: 10) as usual,
	 * nothing when one of them cannot go; ↑ ↓ nothing at all. One undo step
	 * per key series; a key that changes nothing sends nothing.
	 *
	 * @param {{ids: string[], ux: number, uy: number, shift?: boolean, origin: object}} i the intent
	 * @return {boolean} sent
	 */
	chNudgeNow(i) {
		const h = this.h
		const ids = (Array.isArray(i.ids) ? i.ids : []).filter((id) => typeof id === 'string' && h.model().has(id))
		const ux = i.ux === 1 || i.ux === -1 ? i.ux : 0
		const k = ux === 0 ? null : this.chronoKeyOps(ids, ux)
		if (k === null || k.stuck) return false
		if (k.refused) return this.chronoRefused(k.refused)
		const ops = [...k.ops]
		const inverse = [...k.inverse]
		if (k.rest.length > 0) {
			const o = actions.moveItems(h.model(), { ids: k.rest, dx: ux * (i.shift === true ? NUDGE_BIG : NUDGE), dy: 0, origin: i.origin })
			ops.push(...o.ops)
			inverse.push(...o.inverse)
		}
		if (ops.length === 0) return false
		this.chronoFollow(h.model().get(k.lead).parent, k.lead, () => h.commit({ ops, inverse }, { urgent: true, mergeKey: h.nudgeKey(ids) }))
		return true
	}

	/**
	 * (Job 530) The context bar of a chronology and of its one event: one
	 * change, one undo step each (the picture: after it was read).
	 * - on an event: kind (data.evKind), cat (a category's id, '' none),
	 *   cat-new (a name: a new category with the next free colour, set on the
	 *   event), icon (CH_ICONS; circle = none), src (text ≤ CH_SRC_MAX, ''
	 *   none), img-remove, upload (a File), files (Nextcloud Files)
	 * - on a chronology: to (typed: its right end), scale (even, log), event,
	 *   period (as E, R), cat-add (a name), cat-name (id, name), cat-color (id,
	 *   colour), cat-delete (id: gone from the list and from its events)
	 *
	 * @param {string} id the selected event or chronology
	 * @param {string} op what
	 * @param {*} [a] value
	 * @param {*} [b] second value
	 * @return {boolean|Promise<boolean>} sent
	 */
	chronoEdit(id, op, a, b) {
		const h = this.h
		const it = typeof id === 'string' && h.model()?.has(id) ? h.model().get(id) : null
		if (isChrono(it)) return this.chronoLineEdit(it, op, a, b)
		const fid = it?.parent ?? null
		const f = fid !== null ? h.model().get(fid) : null
		if (it?.data?.kind !== 'chEvent' || isLocked(it) || !this.chronoEditable(f)) return false
		if (op === 'upload') return this.chronoPicture(id, null, a)
		if (op === 'files') return this.chronoFiles(id)
		const patch = (fields, ch = null) => {
			const p = {}
			const inv = {}
			for (const [k, v] of Object.entries(fields)) {
				if ((it.data[k] ?? null) === v) continue
				p['data.' + k] = v
				inv['data.' + k] = it.data[k] ?? null
			}
			if (Object.keys(p).length === 0 && ch === null) return false
			const over = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v === null ? undefined : v]))
			return this.chronoCommit(fid, { ...(ch ? { ch } : {}), data: new Map([[id, over]]) }, Object.keys(p).length > 0 ? { ops: [{ o: 'patch', id, p }], inverse: [{ o: 'patch', id, p: inv }] } : undefined)
		}
		const cats = catsOf(f.data.ch)
		switch (op) {
		case 'kind':
			return ['point', 'card', 'image', 'big'].includes(a) ? patch({ evKind: a }) : false
		case 'cat':
			return a === '' || a === null ? patch({ cat: null }) : cats.some((c) => c.id === a) ? patch({ cat: a }) : false
		case 'cat-new': {
			const name = typeof a === 'string' ? a.trim() : ''
			const color = nextCatColor(cats)
			if (name === '' || name.length > 60 || color === null) return false
			const cid = nextCatId(cats)
			const next = { ...f.data.ch, cats: [...cats, { id: cid, name, color }] }
			return checkCats(next.cats) ? patch({ cat: cid }, next) : false
		}
		case 'icon':
			return CH_ICONS.includes(a) ? patch({ icon: a === 'circle' ? null : a }) : false
		case 'src': {
			const v = typeof a === 'string' ? a.trim() : ''
			if (v.length > CH_SRC_MAX) {
				h.info(t('knorke', 'The source is too long.'), { hook: 'ch-src-long' })
				return false
			}
			return patch({ src: v === '' ? null : v })
		}
		case 'img-remove':
			return patch({ img: null, imgR: null, ...(it.data.evKind === 'image' ? { evKind: null } : {}) })
		default:
			return false
		}
	}

	/**
	 * (Job 638) The category of one or several events of the same chronology
	 * (the bar's button "Category", a drag in the view "By category"): one
	 * undo step for all; nothing when one of them is locked, the chronology
	 * may not be edited or nothing changes.
	 *
	 * @param {string[]} ids the events
	 * @param {string|null} cat a category's id, '' or null none, '+' a new one named name (the next free colour)
	 * @param {string} [name] the new category's name
	 * @return {boolean} sent
	 */
	chronoCatSet(ids, cat, name = '') {
		const h = this.h
		const m = h.model()
		if (!m || !Array.isArray(ids) || ids.length === 0) return false
		const its = ids.map((id) => (typeof id === 'string' && m.has(id) ? m.get(id) : null))
		if (its.some((it) => it?.data?.kind !== 'chEvent')) return false
		const fid = its[0].parent ?? null
		const f = fid !== null && m.has(fid) ? m.get(fid) : null
		if (its.some((it) => it.parent !== fid) || !this.chronoEditable(f)) return false
		if (its.some((it) => isLocked(it))) return this.chronoRefused('locked')
		const cats = catsOf(f.data.ch)
		let cid = cat === '' || cat === null ? null : cat
		let ch = null
		if (cat === '+') {
			const n = typeof name === 'string' ? name.trim() : ''
			const color = nextCatColor(cats)
			if (n === '' || n.length > 60 || color === null) return false
			cid = nextCatId(cats)
			ch = { ...f.data.ch, cats: [...cats, { id: cid, name: n, color }] }
			if (!checkCats(ch.cats)) return false
		} else if (cid !== null && !cats.some((c) => c.id === cid)) return false
		const pre = { ops: [], inverse: [] }
		const data = new Map()
		for (const it of its) {
			if ((it.data.cat ?? null) === cid) continue
			pre.ops.push({ o: 'patch', id: it.id, p: { 'data.cat': cid } })
			pre.inverse.push({ o: 'patch', id: it.id, p: { 'data.cat': it.data.cat ?? null } })
			data.set(it.id, { cat: cid === null ? undefined : cid })
		}
		if (pre.ops.length === 0 && ch === null) return false
		return this.chronoCommit(fid, { ...(ch ? { ch } : {}), data }, pre)
	}

	/**
	 * (Job 530) chronoEdit on a chronology.
	 *
	 * @param {object} it the chronology
	 * @param {string} op what
	 * @param {*} a value
	 * @param {*} b second value
	 * @return {boolean} sent
	 */
	chronoLineEdit(it, op, a, b) {
		const h = this.h
		if (!this.chronoEditable(it)) return false
		const id = it.id
		const ch = it.data.ch
		const cats = catsOf(ch)
		const withCats = (list) => (checkCats(list) ? this.chronoCommit(id, { ch: { ...ch, cats: list } }) : false)
		switch (op) {
		case 'to':
			return this.setChronoTo(id, a)
		case 'fit':
			return this.chronoFit(id)
		case 'scale':
			return this.setChrono(id, 'scale', a)
		case 'event':
			return this.chronoKeyAdd(id, 'chEvent', null) !== null
		case 'period':
			return this.chronoKeyAdd(id, 'chPeriod', null) !== null
		case 'cat-add': {
			const name = typeof a === 'string' ? a.trim() : ''
			const color = nextCatColor(cats)
			if (name === '' || name.length > 60 || color === null) return false
			return withCats([...cats, { id: nextCatId(cats), name, color }])
		}
		case 'cat-name': {
			const name = typeof b === 'string' ? b.trim() : ''
			if (name === '' || name.length > 60 || !cats.some((c) => c.id === a)) return false
			return withCats(cats.map((c) => (c.id === a ? { ...c, name } : c)))
		}
		case 'cat-color':
			if (!cats.some((c) => c.id === a)) return false
			return withCats(cats.map((c) => (c.id === a ? { ...c, color: b } : c)))
		case 'cat-move': {
			// job 638: a category to place b of the list (the view "By category"; the legend follows)
			const from = cats.findIndex((c) => c.id === a)
			if (from < 0 || !Number.isInteger(b) || b < 0 || b >= cats.length || b === from) return false
			const list = cats.filter((c) => c.id !== a)
			list.splice(b, 0, cats[from])
			return withCats(list)
		}
		case 'cat-delete': {
			if (!cats.some((c) => c.id === a)) return false
			const pre = { ops: [], inverse: [] }
			for (const cid of h.model().childrenOf(id) ?? []) {
				const c = h.model().get(cid)
				if (c?.parent !== id || c.data?.kind !== 'chEvent' || c.data.cat !== a) continue
				if (isLocked(c)) return this.chronoRefused('locked')
				pre.ops.push({ o: 'patch', id: cid, p: { 'data.cat': null } })
				pre.inverse.push({ o: 'patch', id: cid, p: { 'data.cat': a } })
			}
			const list = cats.filter((c) => c.id !== a)
			const next = { ...ch }
			if (list.length > 0) next.cats = list
			else delete next.cats
			return this.chronoCommit(id, { ch: next }, pre)
		}
		default:
			return false
		}
	}

	/**
	 * (Job 570, 631) "Fit to content": an even or "lens" chronology that reaches past its content starts and ends by
	 * it again (chronoFrame.js fitPlan), a note or picture in it stays inside; "shorten" beside "‹ earlier" and
	 * "later ›" does it at one end. One undo step; nothing when there is nothing to shorten. A locked child holds the
	 * left end (the frame's corner moves): both ends shorten only the right one then, as far as that goes.
	 *
	 * @param {string} id the chronology
	 * @param {'left'|'right'|null} [side] one end; null: both
	 * @return {boolean} sent
	 */
	chronoFit(id, side = null) {
		const h = this.h
		const it = typeof id === 'string' && h.model()?.has(id) ? h.model().get(id) : null
		if (!this.chronoEditable(it)) return false
		const today = chToday()
		let plan = fitPlan(h.model(), id, side, today)
		// (job 643) the right end follows the content again: the end set by hand goes (also when it is not longer)
		const clear = side !== 'left' && it.data.chEnd != null ? { end: 'clear' } : {}
		if (plan === null && clear.end === undefined) return false
		if (plan === null) return this.chronoCommit(id, clear)
		if (plan.extend && plan.fit && layoutOps(h.model(), id, { today, ...plan }).error === 'locked') plan = { fit: true }
		plan = { ...plan, ...clear }
		// a line at its greatest length may get wider units: the view stays at its date
		return this.chronoFollow(id, null, () => this.chronoCommit(id, plan))
	}

	/**
	 * (Job 530) "To" of an even chronology: its right end at the typed date
	 * (whole units, at least CH_UNITS_MIN), never before its last event or
	 * period's end. One undo step.
	 *
	 * @param {string} id the chronology
	 * @param {string} text what was typed (parseChDate)
	 * @return {boolean} sent
	 */
	setChronoTo(id, text) {
		const h = this.h
		const it = typeof id === 'string' && h.model()?.has(id) ? h.model().get(id) : null
		if (!this.chronoEditable(it) || it.data.ch.scale === 'log' || typeof text !== 'string') return false
		const d = parseChDate(text)
		if (d === null) return false
		const ch = it.data.ch
		const W = h.model().abs(id).w
		const n = Math.max(CH_UNITS_MIN, Math.ceil(unitsOf(ch, d) - 1e-9))
		// (job 549) the units the line spans, its magnifiers' stretch taken out
		const k = n - Math.round(unitsSpanned(chronoLine(h.model(), id), W))
		const room = endRoom(h.model(), id, chToday(), 1)
		// (job 643) the end the line has now, typed: it is set by hand from now on (only data.chEnd; nothing when it is so already)
		if (k === 0) return this.chronoCommit(id, { end: 'hand' })
		if (room === null || k < room.right.min) {
			h.info(t('knorke', 'Outside the chronology’s dates.'), { hook: 'ch-to-outside' })
			return false
		}
		return this.chronoExtend(id, 'right', k, 1)
	}

	/**
	 * (Job 530) A picture for an event (it becomes a picture card, a key event
	 * stays one) or, dropped on a chronology, a new picture card at that date
	 * (chronoPicture.js readPicture: a copy in the board). A file of another
	 * type or one that cannot be read: a notice, nothing else.
	 *
	 * @param {string|null} id the event; null: a new one on the chronology
	 * @param {{chrono: string, at: string}|null} drop the chronology and the date of the drop
	 * @param {Blob} file the picture
	 * @return {Promise<boolean>} set
	 */
	async chronoPicture(id, drop, file) {
		const h = this.h
		const r = await readPicture(file)
		if (h.destroyed()) return false
		if (r.error) {
			if (r.error === 'type') h.info(t('knorke', 'Only PNG and JPEG pictures.'), { hook: 'ch-img-type' })
			else h.info(t('knorke', 'The picture could not be read.'), { hook: 'ch-img-read' })
			return false
		}
		const img = splitImage(r.uri)
		if (id === null) {
			if (!drop) return false
			return this.chronoCreate(drop.chrono, 'chEvent', { at: drop.at }, { data: { evKind: 'image', img, imgR: r.imgR } }) !== null
		}
		const it = h.model()?.has(id) ? h.model().get(id) : null
		const fid = it?.parent ?? null
		if (it?.data?.kind !== 'chEvent' || isLocked(it) || !this.chronoEditable(fid !== null ? h.model().get(fid) : null)) return false
		const kind = it.data.evKind === 'big' ? 'big' : 'image'
		const p = { 'data.img': img, 'data.imgR': r.imgR, 'data.evKind': kind }
		const inv = { 'data.img': it.data.img ?? null, 'data.imgR': it.data.imgR ?? null, 'data.evKind': it.data.evKind ?? null }
		return this.chronoCommit(fid, { data: new Map([[id, { img, imgR: r.imgR, evKind: kind }]]) }, { ops: [{ o: 'patch', id, p }], inverse: [{ o: 'patch', id, p: inv }] })
	}

	/**
	 * (Job 530) "From Files" of an event: the Nextcloud file picker (accounts
	 * only), then the picture (chronoPicture).
	 *
	 * @param {string} id the event
	 * @return {Promise<boolean>} set
	 */
	async chronoFiles(id) {
		const h = this.h
		if (!this.chronoCanFiles()) return false
		let file = null
		try {
			file = await pickFromFiles(t('knorke', 'Choose a picture'))
		} catch (e) {
			// (job 774) the picked file did not load: said, unlike a picker closed without a file
			if (!h.destroyed()) h.info(t('knorke', 'The picture could not be loaded.'), { hook: 'ch-img-load' })
			return false
		}
		if (file === null || h.destroyed()) return false
		return this.chronoPicture(id, null, file)
	}

	/** @return {boolean} (job 530) "From Files" is offered: an account on a page with the Nextcloud file picker */
	chronoCanFiles() {
		const h = this.h
		return h.mode() === 'user' && canPickFiles()
	}

	/**
	 * (Job 509) "Move card to other side" of an event of a chronology: data.side
	 * and its y (the layout), one undo step.
	 *
	 * @param {string|null} id the event
	 * @return {boolean} sent
	 */
	chronoFlip(id) {
		const h = this.h
		const ev = typeof id === 'string' && h.model()?.has(id) ? h.model().get(id) : null
		const fid = ev?.parent ?? null
		if (ev?.data?.kind !== 'chEvent' || isLocked(ev) || !this.chronoEditable(fid !== null ? h.model().get(fid) : null)) {
			return false
		}
		// (job 547, round 6b step 6) key events and picture cards always lie above
		if (alwaysAbove(eventSize(ev.data).kind)) return false
		// the layout places the card on its new side (and the event on its date)
		return this.chronoCommit(fid, { dates: new Map([[id, { side: ev.data.side === 'below' ? 'above' : 'below' }]]) })
	}

	/**
	 * (Job 509) The line of the one selected chronology: field start or ref
	 * (typed text, chrono.js parseChDate; ref '' = today), unit (day, week,
	 * month, year) or scale (even, log, also from the menu). Every event and
	 * period keeps its dates and moves to them, the line grows (layoutOps);
	 * one undo step. Nothing for an invalid value, the same value, a locked
	 * chronology, in mode view or vote, or on a frozen board.
	 *
	 * @param {string} id the chronology
	 * @param {'start'|'unit'|'scale'|'ref'} field what
	 * @param {string} value its new value
	 * @return {boolean} sent
	 */
	setChrono(id, field, value) {
		const h = this.h
		const it = typeof id === 'string' && h.model()?.has(id) ? h.model().get(id) : null
		if (!this.chronoEditable(it) || typeof value !== 'string' || !['start', 'unit', 'scale', 'ref'].includes(field)) {
			return false
		}
		const cur = it.data.ch
		const next = { ...cur }
		if (field === 'start' || field === 'ref') {
			const d = value.trim() === '' && field === 'ref' ? null : parseChDate(value)
			if (d === null && !(field === 'ref' && value.trim() === '')) return false
			if (d === null) delete next.ref
			else next[field] = d
		} else next[field] = value
		// a start before Christ has only whole years: the unit becomes year
		if (field === 'start' && next.start.startsWith('-') && next.unit !== 'year') next.unit = 'year'
		if (!checkChrono(next) || JSON.stringify(next) === JSON.stringify(cur)) {
			return false
		}
		// (job 566) a new unit keeps the frame's width: the width of a unit follows from the line's length
		if (next.unit !== cur.unit && next.scale !== 'log') {
			const evs = []
			for (const cid of h.model().childrenOf(id) ?? []) {
				const c = h.model().get(cid)
				if (c?.parent === id && c.data?.kind === 'chEvent' && isChShape(c)) evs.push({ id: cid, at: c.data.at, data: c.data })
			}
			const uw = unitWidthFor(chronoLine(h.model(), id), next, h.model().abs(id).w, storedLast(h.model(), id), chToday(), evs)
			// (job 617) an even line with a coarser unit gets as wide as its cards need, not the length it had: the date
			// in the middle of the view stays where it is on the screen
			if (uw !== null && next.scale === 'even' && uw.w > CH_UNIT_W) return this.chronoFollow(id, null, () => this.chronoCommit(id, { ch: next, unitW: uw }))
			if (uw !== null) return this.chronoCommit(id, { ch: next, unitW: uw })
		}
		return this.chronoCommit(id, { ch: next })
	}

	/**
	 * (Job 509) The date of the one selected event (field at) or period (from,
	 * to) of a chronology, typed (chrono.js parseChDate). A period's from typed
	 * after its to (a to before its from) moves the whole period there: it
	 * keeps its length on the line (the other end follows). It moves there and the line
	 * grows (layoutOps); one undo step. Nothing for an invalid date or the
	 * same one, a locked item or chronology, in mode view or vote, or frozen.
	 *
	 * @param {string} id the event or period
	 * @param {'at'|'from'|'to'} field what
	 * @param {string} text what was typed
	 * @return {boolean} sent
	 */
	setChronoDate(id, field, text) {
		const h = this.h
		const c = typeof id === 'string' && h.model()?.has(id) ? h.model().get(id) : null
		const fid = c?.parent ?? null
		if (!isChShape(c) || isLocked(c) || !this.chronoEditable(fid !== null ? h.model().get(fid) : null)) {
			return false
		}
		if ((c.data.kind === 'chEvent') !== (field === 'at') || !['at', 'from', 'to'].includes(field)) return false
		const d = parseChDate(text)
		if (d === null || d === c.data[field]) return false
		const dates = { [field]: d }
		if (c.data.kind === 'chPeriod' && (field === 'from' ? yearValue(d) > yearValue(c.data.to) : yearValue(d) < yearValue(c.data.from))) {
			const ch = chronoLine(h.model(), fid)
			const W = h.model().abs(fid).w
			const today = chToday()
			const len = xOf(ch, c.data.to, W, today) - xOf(ch, c.data.from, W, today)
			const x = xOf(ch, d, W, today)
			dates[field === 'from' ? 'to' : 'from'] = dateAt(ch, field === 'from' ? x + len : x - len, W, today)
		}
		return this.chronoGrown(fid, id, () => this.chronoFollow(fid, id, () => this.chronoCommit(fid, { dates: new Map([[id, dates]]) })))
	}

	/**
	 * (Job 509) A drag of events and periods of a chronology: each takes its
	 * new date at the dropped x, placed by the layout (its side or level), one
	 * undo step with the drag. (Job 550, design round 6b step 8, F18) Any
	 * selection: the children of a chronology move only along their line, all
	 * by the same shift, stopped so that none passes the last date of an even
	 * or "lens" line and none the first date of any line (chronoZone.js); the other items of the selection move as
	 * usual (actions.moveItems), in the same step. A layout that refuses
	 * ('long', 'locked') or a locked chronology refuses the whole move: never
	 * does a child leave its chronology. Null when no child of a chronology moves.
	 *
	 * @param {object} i move intent
	 * @return {object|null} the change ({refused: string} when refused), null: not such a move
	 */
	chronoMove(i) {
		const h = this.h
		const ids = i.ids ?? []
		if (!h.model() || !Number.isFinite(i.dx)) return null
		const moved = new Set(ids)
		const groups = new Map()
		const rest = []
		for (const id of ids) {
			const c = h.model().has(id) ? h.model().get(id) : null
			const o = c ? pick(i.origin, id) : null
			const fid = o?.parent ?? null
			const f = fid !== null && h.model().has(fid) ? h.model().get(fid) : null
			// a child whose chronology moves too moves with it
			if (isChShape(c) && o && isChrono(f) && !moved.has(fid) && c.parent === fid) {
				if (!groups.has(fid)) groups.set(fid, [])
				groups.get(fid).push({ id, c, o })
			} else rest.push(id)
		}
		if (groups.size === 0) return null
		const today = chToday()
		const ops = []
		const inverse = []
		for (const [fid, kids] of groups) {
			if (isLocked(h.model().get(fid))) return { refused: 'locked' }
			const L = lineEndOf(h.model(), fid, today)
			let dx = i.dx
			if (L !== null && dx > 0) {
				// the shift stops where the latest of them reaches the last date
				for (const k of kids) {
					const end = k.c.data.kind === 'chEvent' ? k.c.data.at : k.c.data.to
					if (!checkDate(end)) continue
					const d = dragDates(h.model(), k.c, k.o, dx, today)
					if (d && clampDates(L.ch, L.a.w, d, L.last, today).stopped) dx = Math.max(0, Math.min(dx, xOf(L.ch, L.last, L.a.w, today) - xOf(L.ch, end, L.a.w, today)))
				}
			}
			const S = lineStartOf(h.model(), fid, today)
			if (S !== null && dx < 0) {
				// to the left it stops where the earliest of them reaches the first date
				for (const k of kids) {
					const start = k.c.data.kind === 'chEvent' ? k.c.data.at : k.c.data.from
					if (!checkDate(start)) continue
					const d = dragDates(h.model(), k.c, k.o, dx, today)
					if (d && clampStart(S.ch, S.a.w, d, S.first, today).stopped) dx = Math.min(0, Math.max(dx, xOf(S.ch, S.first, S.a.w, today) - xOf(S.ch, start, S.a.w, today)))
				}
			}
			const dates = new Map()
			const origin = new Map()
			for (const k of kids) {
				let d = dragDates(h.model(), k.c, k.o, dx, today)
				if (d === null) continue
				if (L !== null) d = clampDates(L.ch, L.a.w, d, L.last, today).dates
				if (S !== null) d = clampStart(S.ch, S.a.w, d, S.first, today).dates
				dates.set(k.id, d)
				origin.set(k.id, { x: k.o.x, y: k.o.y, parent: fid })
			}
			const r = layoutOps(h.model(), fid, { today, dates, origin })
			if (r.error) return { refused: r.error }
			ops.push(...r.ops)
			inverse.push(...r.inverse)
		}
		if (rest.length > 0) {
			const r = actions.moveItems(h.model(), { ...i, ids: rest })
			ops.push(...r.ops)
			inverse.push(...r.inverse)
		}
		return { ops, inverse }
	}

	/**
	 * (Job 550, design round 6b step 8) An event or period released on the zone
	 * "Extend line" of its chronology (chronoZone.js zoneDates): it moves into
	 * the unit after the line's end and the line grows to hold it, one undo
	 * step. (Job 627) side 'start': the zone left of the frame, the unit before
	 * the line's start (startZoneDates). A locked chronology, mode view or vote, a frozen board, a refused
	 * layout: it goes back to where it was (nothing is sent).
	 *
	 * @param {{id: string, chrono: string, side?: string, origin: object}} i the intent
	 * @return {boolean} sent
	 */
	chronoZoneNow(i) {
		const h = this.h
		const c = typeof i.id === 'string' && h.model()?.has(i.id) ? h.model().get(i.id) : null
		const f = c !== null && i.origin?.parent === i.chrono && c.parent === i.chrono && h.model().has(i.chrono) ? h.model().get(i.chrono) : null
		const today = chToday()
		const z = f !== null && this.chronoEditable(f) && isChShape(c) && zonePossible(h.model(), i.chrono, i.side, today)
			? (i.side === 'start' ? startZoneDates : zoneDates)(h.model(), c, today)
			: null
		const r = z !== null
			? layoutOps(h.model(), i.chrono, { today, ...z.ext, ...(i.side === 'start' ? {} : { end: 'hand' }), dates: new Map([[i.id, z.dates]]), origin: new Map([[i.id, { x: i.origin.x, y: i.origin.y, parent: i.chrono }]]) })
			: null
		if (r === null || r.error) {
			if (c !== null) h.flushVisible(new Set([i.id]))
			if (r?.error) this.chronoRefused(r.error)
			return false
		}
		const was = h.model().abs(i.id)
		const cam = h.cameraNow()
		this.chronoGrown(i.chrono, i.id, () => this.chronoFollow(i.chrono, i.id, () => h.guard(() => h.commit(r, { urgent: true }))), z.dates)
		// (job 627) a unit of a wide line can be wider than the view: an item that now lies left of it (or under the bar
		// there) comes back to the place on the screen where it was released. Its new place from the step: the model
		// takes it only once the drag has ended
		const v = h.viewportWorld()
		const now = h.cameraNow()
		if (i.side === 'start' && was && cam && v && now) {
			const x = h.model().abs(i.chrono).x + r.ops.find((op) => op.id === i.id).p.x
			if (x < v.x + (h.viewInsets()?.left ?? 0) / now.scale) h.scene().setCamera({ ...now, x: x - was.x + cam.x })
		}
		return true
	}

	/**
	 * (Job 509) A handle of one period of a chronology: its new dates at its
	 * resized edges, placed by the layout, one undo step. Null for any other
	 * transform.
	 *
	 * @param {object} i transform intent
	 * @return {object|null} the change
	 */
	chronoTransform(i) {
		const h = this.h
		const boxed = [...(i.before?.keys?.() ?? Object.keys(i.before ?? {}))]
		const id = boxed.length === 1 ? boxed[0] : null
		const c = id !== null && h.model()?.has(id) ? h.model().get(id) : null
		const fid = c?.parent ?? null
		const f = fid !== null && h.model().has(fid) ? h.model().get(fid) : null
		const b = c ? pick(i.before, id) : null
		const af = c ? pick(i.after, id) : null
		if (c?.data?.kind !== 'chPeriod' || !isChrono(f) || isLocked(f) || !b || !af || ![af.x, af.w, b.x, b.y, b.w].every(Number.isFinite)) return null
		// before and after are absolute boxes (TransformController result)
		const a = h.model().abs(fid)
		const today = chToday()
		const ch = chronoLine(h.model(), fid)
		const x0 = b.x - a.x
		const x1 = af.x - a.x
		const dates = {}
		if (Math.abs(x1 - x0) > 0.5) dates.from = dateAt(ch, x1, a.w, today)
		if (Math.abs(x1 + af.w - x0 - b.w) > 0.5) dates.to = dateAt(ch, x1 + af.w, a.w, today)
		const r = layoutOps(h.model(), fid, { today, dates: new Map([[id, dates]]), origin: new Map([[id, { x: x0, y: b.y - a.y, parent: fid }]]) })
		if (r.error) return null
		const k = r.ops.findIndex((op) => op.id === id)
		if (k >= 0) {
			r.ops[k].p.w = r.ops[k].p.w ?? c.w
			r.inverse[k].p.w = b.w
		}
		return { ops: r.ops, inverse: r.inverse }
	}

	/**
	 * (Job 509) "Export as CSV" of a chronology (chronoFrame.js chronoCsv):
	 * "<board title> - Chronology.csv". Never an op.
	 *
	 * @param {string|null} id the chronology
	 * @return {boolean} a file downloaded
	 */
	exportChronoCsv(id) {
		const h = this.h
		const text = typeof id === 'string' ? chronoCsv(h.model(), id, h.csvSep(), {
			kind: t('knorke', 'Kind'), text: t('knorke', 'Text'), start: t('knorke', 'Start date'), end: t('knorke', 'End date'),
			event: t('knorke', 'Event'), period: t('knorke', 'Period'),
			// job 528: how each is drawn, and its category
			look: t('knorke', 'Look'), category: t('knorke', 'Category'), point: t('knorke', 'Dot'), card: t('knorke', 'Card'),
			image: t('knorke', 'Picture card'), big: t('knorke', 'Key event'), bracket: t('knorke', 'Bracket'),
		}) : null
		if (text === null) {
			return false
		}
		try {
			return h.download(csvFileName(h.board()?.title, t('knorke', 'Chronology')), text) !== false
		} catch (e) {
			h.actionFailed(e)
			return false
		}
	}

	/**
	 * (Job 552) A row of a chronology's list picked: the list closes, the camera goes to 100 % on the event (in the
	 * part the bars leave free) and, where the board may be edited here, the event is selected. The camera of before
	 * is kept for "Back to overview" (the first one, when a jump follows a jump).
	 *
	 * @param {string} id the event
	 * @return {boolean} it jumped
	 */
	chronoPick(id) {
		const h = this.h
		h.chronoList().close()
		const sc = h.scene()
		const box = h.model()?.has(id) ? h.model().abs?.(id) : null
		if (!sc || !box || h.destroyed()) {
			return false
		}
		const cam = sc.getCamera?.()
		const vp = sc.getViewport?.()
		if (!cam || !vp || !(cam.scale > 0)) {
			return false
		}
		const to = jumpCamera(box, vp.w * cam.scale, vp.h * cam.scale, h.viewInsets())
		h.set('chronoBack', { cam: h.chronoBack()?.cam ?? { x: cam.x, y: cam.y, scale: cam.scale }, id })
		h.follower()?.onUserCamera?.()
		sc.followTo?.(to, JUMP_MS)
		if (h.clientMode() === 'edit' && !h.viewOnly()) {
			sc.setSelection?.([id])
			h.set('selection', sc.getSelection?.() ?? [id])
			h.emitSelection()
		}
		sc.setChronoBack?.(true)
		h.ui().onChronoBack?.(true)
		return true
	}

	/**
	 * (Job 552) "Back to overview" or Esc after a jump: the camera of before, the selection stays.
	 *
	 * @return {boolean} it went back
	 */
	chronoBackNow() {
		const h = this.h
		const b = h.chronoBack()
		if (b === null) {
			return false
		}
		this.dropChronoBack()
		h.scene()?.followTo?.(b.cam, JUMP_MS)
		return true
	}

	/** (Job 552) "Back to overview" goes without moving the camera. */
	dropChronoBack() {
		const h = this.h
		if (h.chronoBack() === null) {
			return
		}
		h.set('chronoBack', null)
		h.scene()?.setChronoBack?.(false)
		h.ui().onChronoBack?.(false)
	}

	/** (Job 552) The list closes when its chronology is gone; "Back to overview" when its event is. */
	checkChronoList() {
		const h = this.h
		const spot = h.chronoList().spot
		if (spot !== null && !h.model()?.has(spot.chrono)) {
			h.chronoList().close()
		}
		if (h.chronoBack() !== null && !h.model()?.has(h.chronoBack().id)) {
			this.dropChronoBack()
		}
	}

	/** (Job 552) The shell's list closed itself (Esc, a tap beside it). */
	closeChronoList() {
		const h = this.h
		h.chronoList().close()
	}

	/** (Job 552) The pointer entered (true) or left (false) the shell's list. */
	chronoListPointer(inside) {
		const h = this.h
		if (inside) h.chronoList().enterList()
		else h.chronoList().leaveList()
	}

	/**
	 * The chronology's part of the selection info (BoardSession selectionInfo):
	 * (job 509) the one selected chronology (the bar's section chrono) with
	 * (job 530) its right end ("To") and its categories, and the one selected
	 * event or period of one (its dates).
	 *
	 * @param {object[]} all the selected items
	 * @return {{chrono: (object|null), chItem: (object|null)}}
	 */
	chronoInfo(all) {
		const h = this.h
		return {
			chrono: all.length === 1 && isChrono(all[0])
				? { id: all[0].id, ...all[0].data.ch, locked: isLocked(all[0]), end: this.chronoEnd(all[0]), cats: catsOf(all[0].data.ch),
					// job 570: "Fit to content" is offered
					fit: this.chronoEditable(all[0]) && fitPlan(h.model(), all[0].id, null, chToday()) !== null } : null,
			// job 530: an event's kind, category, symbol, source and picture, the categories of its chronology, "From Files"
			chItem: all.length === 1 && isChShape(all[0]) && isChrono(h.model().get(all[0].parent ?? ''))
				? { id: all[0].id, kind: all[0].data.kind, at: all[0].data.at ?? null, from: all[0].data.from ?? null, to: all[0].data.to ?? null,
					locked: isLocked(all[0]) || isLocked(h.model().get(all[0].parent)),
					evKind: eventSize(all[0].data).kind, cat: all[0].data.cat ?? null, icon: all[0].data.icon ?? 'circle', src: all[0].data.src ?? '',
					link: sourceLink(all[0].data.src), img: all[0].data.img !== undefined && all[0].data.img !== null,
					cats: catsOf(h.model().get(all[0].parent).data.ch), files: this.chronoCanFiles() } : null,
		}
	}

	/**
	 * (Job 638) Two or more selected items, all events of the same chronology: their ids, their common category
	 * ('' none, null when they differ), the chronology's categories, and whether one of them or the chronology is locked.
	 *
	 * @param {object[]} all the selected items
	 * @return {{ids: string[], cat: (string|null), cats: object[], locked: boolean}|null}
	 */
	chronoEventsInfo(all) {
		const h = this.h
		if (all.length < 2 || !all.every((it) => isChShape(it) && it.data.kind === 'chEvent')) return null
		const fid = all[0].parent ?? ''
		const f = h.model().has(fid) ? h.model().get(fid) : null
		if (!isChrono(f) || all.some((it) => it.parent !== fid)) return null
		const own = new Set(all.map((it) => it.data.cat ?? ''))
		return {
			ids: all.map((it) => it.id), cat: own.size === 1 ? [...own][0] : null, cats: catsOf(f.data.ch),
			locked: isLocked(f) || all.some((it) => isLocked(it)),
		}
	}

	/**
	 * The chronology's entries of the context menu (BoardSession menuAction:
	 * ch-event, ch-period, ch-even, ch-lens, ch-log, ch-flip, ch-csv).
	 *
	 * @param {string} name the entry
	 * @param {{id: (string|null), world: (object|null)}} m the menu that was open
	 * @return {boolean} the focus went to an editor (the canvas does not take it back)
	 */
	chronoMenuAction(name, m) {
		switch (name) {
		case 'ch-event':
		case 'ch-period':
			// job 509: the new event's (period's) editor takes the focus
			this.chronoAdd(m.id, name === 'ch-event' ? 'chEvent' : 'chPeriod', m.world)
			return true
		case 'ch-even':
		case 'ch-lens':
		case 'ch-log':
			this.setChrono(m.id, 'scale', name.slice('ch-'.length))
			return false
		case 'ch-flip':
			this.chronoFlip(m.id)
			return false
		case 'ch-csv':
			this.exportChronoCsv(m.id)
			return false
		default:
			return false
		}
	}
}

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Job 523, design round 6 step 0c) The text of the date badge, pure: what a
 * dragged or resized bar, milestone, event or period would store at a box.
 * - a bar over the rows of a timeline: its days as a range (timeline.js
 *   barDates, timeFormat.js formatRange: "8.–26. Feb.")
 * - a milestone there: the day under its centre (milestoneDate, formatDay)
 * - an event of a chronology: the date under its centre (chrono.js dateAt,
 *   chLabel); a period: both ends (chRange)
 * Anything else, or a bar or milestone off a timeline: null (no badge).
 */
import { laneHeadW } from './lanes.js'
import { TL_UNIT_W, barDates, isTlShape, milestoneDate, shownEnd } from './timeline.js'
import { durationText, planEditTexts } from './planEdit.js'
import { timelineAt } from './timelineFrame.js'
import { chLabel, chRange, dateAt, isChShape, localToday } from './chrono.js'
import { eventPointDx, parentChrono } from './chronoFrame.js'
import { formatDay, formatRange } from './timeFormat.js'

/**
 * @param {object} model SceneModel (get, abs, topContainerAt)
 * @param {object} item the dragged or resized item
 * @param {{x: number, y: number, w: number, h: number}} box its box now (world, unrotated)
 * @param {Iterable<string>} [exclude] the dragged items (never the timeline)
 * @param {{lang?: string, thisYear?: number, today?: string, from?: {x: number, w: number}}} [o] language, current year,
 *   local today (tests); (job 528) from: the dragged event's box where the drag started (world), see chronoFrame.js snapDrag
 * @return {string|null} the badge's text, null for none
 */
export function timeBadgeText(model, item, box, exclude = new Set(), o = {}) {
	if (!box || !Number.isFinite(box.x) || !Number.isFinite(box.w)) return null
	if (isTlShape(item)) {
		const id = timelineAt(model, box.x + box.w / 2, box.y + box.h / 2, exclude)
		if (id === null) return null
		const tlItem = model.get(id)
		const a = model.abs(id)
		const x0 = a.x + laneHeadW(tlItem, a.w)
		if (item.data.kind === 'tlBar') {
			const d = barDates(tlItem.data.tl, box, x0)
			// (job 524, F4) a work week ends on its Friday
			return formatRange(d.start, shownEnd(tlItem.data.tl, d.start, d.end), o.lang, o.thisYear)
		}
		return formatDay(milestoneDate(tlItem.data.tl, box, x0).date, o.lang)
	}
	if (isChShape(item)) {
		const pc = parentChrono(model, item)
		if (pc === null) return null
		const { a, ch } = pc
		const today = o.today ?? localToday()
		// (job 528) the date at its point, not at the middle of its box
		if (item.data.kind === 'chEvent') {
			const dx = eventPointDx(ch, a.w, o.from ? { x: o.from.x - a.x, w: o.from.w, data: item.data } : item, today)
			return chLabel(dateAt(ch, box.x + dx - a.x, a.w, today), o.lang)
		}
		return chRange(dateAt(ch, box.x - a.x, a.w, today), dateAt(ch, box.x + box.w - a.x, a.w, today), o.lang, o.thisYear)
	}
	return null
}

/**
 * (Job 526) The badge of a bar of a plan resized with its side handle: right
 * "to <shown end> · <duration> (+k)", left "from <start> · <duration> (+k)",
 * k the change of its duration in units since the press (left out at 0).
 *
 * @param {object} model SceneModel
 * @param {object} item the bar
 * @param {{x: number, y: number, w: number, h: number}} box its box now
 * @param {{w: number}} box0 its box at the press
 * @param {'l'|'r'} side the handle
 * @param {Iterable<string>} [exclude] the transformed items
 * @param {{lang?: string, thisYear?: number}} [o] language, current year (tests)
 * @return {string|null} null when it is no bar over the rows of a plan
 */
export function handleBadgeText(model, item, box, box0, side, exclude = new Set(), o = {}) {
	if (item?.data?.kind !== 'tlBar' || !isTlShape(item) || !box || !Number.isFinite(box.w)) return null
	const id = timelineAt(model, box.x + box.w / 2, box.y + box.h / 2, exclude)
	if (id === null) return null
	const tl = model.get(id).data.tl
	const a = model.abs(id)
	const x0 = a.x + laneHeadW(model.get(id), a.w)
	const d = barDates(tl, box, x0)
	// the year only outside the current one, as in formatRange
	const thisYear = o.thisYear ?? new Date().getFullYear()
	const day = (iso) => formatDay(iso, o.lang, Number(iso.slice(0, 4)) !== thisYear)
	const tx = planEditTexts()
	const head = side === 'l'
		? tx.from.replace('{date}', day(d.start))
		: tx.to.replace('{date}', day(shownEnd(tl, d.start, d.end)))
	const k = Math.round((box.w - box0.w) / TL_UNIT_W)
	return head + ' · ' + durationText(tl, box, x0) + (k !== 0 ? ' (' + (k > 0 ? '+' : '−') + Math.abs(k) + ')' : '')
}

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Job 602) The typed fields of a project plan, pure: the start, end,
 * duration and progress of a bar and the date of a milestone. One check of
 * what was typed for the context bar (ContextBar.vue), the table view
 * (TimeView.vue) and the session (board/sessionPlan.js setPlanField), so the
 * three never disagree about a value. The names of the fields, the plural of
 * the plan's unit and the notice of a refused value are texts and so live in
 * the shell (components/labels.js planFieldLabel, planUnitPlural,
 * planFieldNotice): the model translates nothing.
 */
import { parseTlStart } from './timeline.js'

/**
 * @param {string} field a field
 * @return {boolean} it holds a day (start, end, a milestone's date)
 */
export function isPlanDateField(field) {
	return field === 'start' || field === 'end' || field === 'date'
}

/**
 * What was typed into a field: start, end and date a full date of 1900–2199
 * (timeline.js parseTlStart), the duration a whole number from 1 with at most
 * four digits, the progress a whole number from 0 to 100 or nothing.
 *
 * @param {string} field start, end, duration, progress or date
 * @param {unknown} text what was typed
 * @return {{ok: boolean, value: string, iso?: string, number?: number|null}} value: the text trimmed; iso: the day
 *   of a date field; number: the duration or the progress (null: none)
 */
export function checkPlanField(field, text) {
	const value = typeof text === 'string' ? text.trim() : ''
	const no = { ok: false, value }
	if (typeof text !== 'string') return no
	if (isPlanDateField(field)) {
		const iso = parseTlStart(value)
		return iso === null ? no : { ok: true, value, iso }
	}
	const number = Number(value)
	if (field === 'duration') return /^\d{1,4}$/.test(value) && number >= 1 ? { ok: true, value, number } : no
	if (field !== 'progress') return no
	if (value === '') return { ok: true, value, number: null }
	return /^\d{1,3}$/.test(value) && number <= 100 ? { ok: true, value, number } : no
}

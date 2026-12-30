/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Factory job 636) Read cut texts without editing: what the hint of an item
 * shows whose text the board draws cut with "…" (the scene asks the renderer,
 * KonvaRenderer.cutTextOf, whether it is cut).
 *
 * wholeText(item, view) → {head, text} or null:
 * - a note, a shape: its stored text (Markdown as typed; the hint draws it
 *   with model/richText.js parseRich), no head; a covered note (private
 *   writing) gives null, its text is not for this person;
 * - a pad, a frame: its title;
 * - an event of a chronology (view: chronoView.js): head its date as the
 *   card shows it, text its title, its second line after an empty line;
 * - a period: head "name · dates" whole, no text;
 * - a bar of a project plan (view: planView.js): head its dates as the plan
 *   shows them, text its name; a milestone: head its date, text its name.
 * Empty parts are ''. Nothing to show at all: null.
 */
import { isCovered } from './privateWriting.js'

/**
 * @param {unknown} v a value
 * @return {string} it as a trimmed text ('' for anything but a string)
 */
function s(v) {
	return typeof v === 'string' ? v.trim() : ''
}

/**
 * @param {string} head head line
 * @param {string} text the whole text
 * @return {{head: string, text: string}|null} both, null when both are empty
 */
function pair(head, text) {
	return head === '' && text === '' ? null : { head, text }
}

/**
 * @param {object|null} item WireItem
 * @param {object|null} [view] its view (a part of a chronology or a project plan: planView.js planViews)
 * @return {{head: string, text: string}|null} what the hint of its whole text shows
 */
export function wholeText(item, view = null) {
	if (!item || typeof item !== 'object') return null
	const data = item.data && typeof item.data === 'object' ? item.data : {}
	if (view && typeof view === 'object') {
		if (view.kind === 'chEvent') {
			const title = s(view.title)
			const rest = s(view.rest)
			return pair(s(view.date), title !== '' && rest !== '' ? title + '\n\n' + rest : title || rest)
		}
		if (view.kind === 'chPeriod') {
			const name = s(view.name)
			const range = s(view.range)
			return pair(name !== '' && range !== '' ? name + ' · ' + range : name || range, '')
		}
		if (view.kind === 'tlBar') return pair(s(view.dates), s(view.name))
		if (view.kind === 'tlMilestone') return pair(s(view.date), s(view.name))
	}
	if (item.t === 'sticky') return isCovered(item) ? null : pair('', s(data.text))
	if (item.t === 'shape') return pair('', s(data.text))
	if (item.t === 'pad' || item.t === 'frame') return pair('', s(data.title))
	return null
}

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * "Detach as shape" (factory job 542, design round 6b step 4), pure: a bar of
 * a project plan becomes a rounded rectangle below the plan, on purpose and
 * only through the bar's "⋯" menu. One patch on the same id, so the
 * connectors at it (its dependencies) keep their ends and become ordinary
 * connectors; its inverse restores every field it changed (kind, name,
 * progress, colours, box, parent).
 *
 * The shape: DETACH_W × DETACH_H, its left edge at the bar's, DETACH_GAP below
 * the plan, in the plan's parent; data.text "<name> · <range with the year>"
 * (the range from the bar's start to its shown end), the fill and border of
 * the bar as drawn (row colour or own), DETACH_FONT, the plan's ink.
 */
import { planGeo, barDays } from './planEdit.js'
import { planViews } from './planView.js'
import { formatRange } from './timeFormat.js'
import { shownEnd } from './timeline.js'
import { isLocked } from './locks.js'

/** The shape's size, its gap below the plan, its border, text size and colour. */
export const DETACH_W = 200
export const DETACH_H = 76
export const DETACH_GAP = 40
export const DETACH_STROKE = 2
export const DETACH_FONT = 15
export const DETACH_INK = '#191b1d'

const q2 = (v) => Math.round(v * 100) / 100

/**
 * @param {object} model SceneModel (get, has, abs, childrenOf, connectorsOf)
 * @param {string} id a bar of a project plan
 * @return {{ops: object[], inverse: object[], name: string, text: string}|null} null: no bar of a plan, or the
 *   bar or its plan is locked
 */
export function detachOps(model, id) {
	const it = typeof id === 'string' && model?.has?.(id) ? model.get(id) : null
	if (it?.t !== 'shape' || it.data?.kind !== 'tlBar' || isLocked(it)) return null
	const g = planGeo(model, it.parent ?? null)
	const a = g !== null ? model.abs(id) : null
	if (!a || a.r || isLocked(g.it)) return null
	const view = planViews(model, g.it.id)?.items.get(id)
	if (!view) return null
	const d = barDays(g, a)
	const range = formatRange(d.start, shownEnd(g.tl, d.start, d.end), undefined, NaN)
	const name = view.name
	const text = name !== '' ? name + ' · ' + range : range
	const pid = g.it.parent ?? null
	const pa = pid !== null ? model.abs(pid) : null
	const ox = pa ? pa.x : 0
	const oy = pa ? pa.y : 0
	const p = {
		parent: pid, x: q2(a.x - ox), y: q2(g.a.y + g.a.h + DETACH_GAP - oy), w: DETACH_W, h: DETACH_H,
		'data.kind': 'roundRect', 'data.text': text, 'data.progress': null,
		'style.fill': view.light, 'style.stroke': view.strong, 'style.strokeWidth': DETACH_STROKE,
		'style.fontSize': DETACH_FONT, 'style.textColor': DETACH_INK,
	}
	const old = (path) => {
		const [root, key] = path.split('.')
		const v = key === undefined ? it[root] : it[root]?.[key]
		return v === undefined ? null : structuredClone(v)
	}
	const inv = Object.fromEntries(Object.keys(p).map((k) => [k, old(k)]))
	return { ops: [{ o: 'patch', id, p }], inverse: [{ o: 'patch', id, p: inv }], name, text }
}

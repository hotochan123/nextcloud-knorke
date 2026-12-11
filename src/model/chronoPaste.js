/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Factory job 581) Pasted and duplicated events and periods go through the
 * layout of their chronology, pure: the puts of a paste (actions.js
 * pasteItems) whose parent is a chronology of the model keep their dates and
 * get the box the layout gives them (chronoFrame.js layoutOps, asked with a
 * model that already holds them), so no card lies on another; the patches of
 * the chronology and of the children that move for them come along in the
 * same step. A chronology pasted whole keeps its children as they are.
 */
import { CH_KINDS, localToday } from './chrono.js'
import { isChrono, layoutOps } from './chronoFrame.js'
import { isLocked } from './locks.js'
import { itemFromPut } from './paths.js'

/**
 * @param {object} model SceneModel (get, has, childrenOf)
 * @param {{ops: object[], inverse: object[]}} r the result of a paste (its puts are changed in place)
 * @param {string} [today] the local date of today
 * @return {object|{error: 'locked'|'long'}} r itself when no put lies in a chronology; else r with the layout's ops
 *   after its own, the layout's inverse before its own and chronos: Map<chronology id, the ids pasted into it>;
 *   error: a locked chronology or child in the way, or a line that would get too long (nothing may be pasted)
 */
export function chronoPasteOps(model, r, today = localToday()) {
	const by = new Map()
	for (const op of r?.ops ?? []) {
		const fid = op?.o === 'put' && op.t === 'shape' && CH_KINDS.includes(op.p?.data?.kind) ? op.p.parent : null
		if (typeof fid !== 'string' || !model.has(fid) || !isChrono(model.get(fid))) continue
		if (!by.has(fid)) by.set(fid, [])
		by.get(fid).push(op)
	}
	if (by.size === 0) return r
	const fresh = new Map()
	for (const list of by.values()) for (const op of list) fresh.set(op.id, itemFromPut(op))
	// the model with the pasted children in it
	const view = {
		has: (id) => fresh.has(id) || model.has(id),
		get: (id) => fresh.get(id) ?? model.get(id),
		childrenOf: (id) => [...(model.childrenOf(id) ?? []), ...(by.get(id) ?? []).map((op) => op.id)],
	}
	const ops = []
	const inverse = []
	const chronos = new Map()
	for (const [fid, list] of by) {
		if (isLocked(model.get(fid))) return { error: 'locked' }
		const dates = new Map(list.map((op) => {
			const d = op.p.data
			return [op.id, d.kind === 'chEvent' ? { at: d.at } : { from: d.from, to: d.to }]
		}))
		const lay = layoutOps(view, fid, { today, dates })
		if (lay.error) return { error: lay.error }
		const puts = new Map(list.map((op) => [op.id, op]))
		lay.ops.forEach((op, i) => {
			const put = puts.get(op.id)
			if (!put) {
				ops.push(op)
				inverse.push(lay.inverse[i])
				return
			}
			// the box (and an event's side) of a pasted child goes into its put
			for (const [k, v] of Object.entries(op.p)) {
				if (k.startsWith('data.')) put.p.data[k.slice(5)] = v
				else put.p[k] = v
			}
		})
		chronos.set(fid, list.map((op) => op.id))
	}
	return { ...r, ops: [...r.ops, ...ops], inverse: [...inverse, ...r.inverse], chronos }
}

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * "Change with AI" (factory job 341), the part every page needs: which
 * diagram a selection is, whether the bar offers the button, and the
 * fingerprint that tells whether the diagram changed while the AI worked.
 * The plan of the change and its preview are the lazy board/aiChange.js.
 *
 * A diagram is one selected mind map alone, or a selection of shapes (no
 * picture, no timeline part) and connectors only, at least one shape: the
 * shapes in the order of the selection and every connector of the model
 * whose both ends are bound to two different of them, by id (the server,
 * AiService::diagramOf, takes the same).
 */
import { isLocked } from '../model/locks.js'
import { nodesOf } from '../model/mindmap.js'
import { t } from '../util/l10n.js'
import { checkable } from './checkOffer.js'

/**
 * (Factory job 369) Whether "Change with AI" is offered for a mind map:
 * frozen (user decision 2026-11-10, the small model kept changing diagrams
 * wrong). (Job 370) BPMN processes and flowcharts are offered again, through
 * their process text; a mind map, an org chart and a tree stay without it.
 */
export const MINDMAP_CHANGE_OFFERED = false

/** Most shapes or mind map nodes, most connectors (AiChange::MAX_NODES, MAX_EDGES). */
export const CHANGE_MAX = 50
export const CHANGE_EDGES = 100
/** Shape kinds that are no part of a diagram here (AiChange::NOT_KINDS). */
export const NOT_KINDS = Object.freeze(['image', 'tlBar', 'tlMilestone', 'chEvent', 'chPeriod'])

/**
 * @param {object} it item
 * @return {boolean} a shape a diagram may hold
 */
export function isPart(it) {
	return it?.t === 'shape' && typeof it.data?.kind === 'string' && !NOT_KINDS.includes(it.data.kind)
}

/**
 * @param {object} c connector
 * @param {'start'|'end'} which end
 * @return {string|null} the item the end is bound to
 */
export function endItem(c, which) {
	const ep = c?.data?.[which]
	return ep && typeof ep === 'object' && typeof ep.item === 'string' ? ep.item : null
}

/**
 * @param {object} model SceneModel
 * @param {string[]} ids the selection
 * @return {{mode: 'mindmap'|'shapes', ids: string[], shapes: string[], connectors: string[]}|null} null: no diagram
 */
export function diagramOf(model, ids) {
	const all = (ids ?? []).filter((id) => model?.has(id)).map((id) => model.get(id))
	if (all.length === 1 && all[0].t === 'mindmap') {
		return { mode: 'mindmap', ids: [all[0].id], shapes: [], connectors: [] }
	}
	if (all.length === 0 || !all.every((it) => isPart(it) || it.t === 'connector')) {
		return null
	}
	const shapes = all.filter(isPart).map((it) => it.id)
	if (shapes.length === 0) {
		return null
	}
	const own = new Set(shapes)
	const connectors = [...(model.connectorsOf?.(shapes) ?? [])].filter((c) => {
		const it = model.get(c)
		const a = endItem(it, 'start')
		const b = endItem(it, 'end')
		return it?.t === 'connector' && a !== null && b !== null && a !== b && own.has(a) && own.has(b)
	}).sort()
	return { mode: 'shapes', ids: [...shapes, ...connectors], shapes, connectors }
}

/**
 * The bar's "Change with AI" for a selection.
 *
 * @param {object} model SceneModel
 * @param {string[]} ids the selection
 * @return {false|'ok'|'many'|'locked'} false: no button; many and locked: greyed with a hint
 */
export function offerChange(model, ids) {
	const d = diagramOf(model, ids)
	if (d === null) return false
	if (d.mode === 'mindmap') {
		// job 369: frozen
		if (!MINDMAP_CHANGE_OFFERED) return false
		const it = model.get(d.ids[0])
		if (nodesOf(it.data).size > CHANGE_MAX) return 'many'
		return isLocked(it) ? 'locked' : 'ok'
	}
	// job 370: only a diagram "Process text" reads (a BPMN flow node, a terminal or a diamond)
	if (!checkable(model, d.shapes.map((id) => model.get(id)))) return false
	if (d.shapes.length > CHANGE_MAX || d.connectors.length > CHANGE_EDGES) return 'many'
	return d.ids.some((id) => isLocked(model.get(id))) ? 'locked' : 'ok'
}

/**
 * @param {unknown} offer offerChange
 * @return {string|null} why the button is greyed (many, locked), null when it is not
 */
export function changeHint(offer) {
	if (offer === 'many') return t('knorke', 'At most {max} shapes can be changed with AI.', { max: CHANGE_MAX })
	if (offer === 'locked') return t('knorke', 'Unlock the items first.')
	return null
}

/**
 * @param {unknown} v value
 * @return {string} JSON with the keys of every map sorted
 */
function canonical(v) {
	if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']'
	if (v && typeof v === 'object') {
		return '{' + Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}'
	}
	return v === undefined ? 'null' : JSON.stringify(v)
}

/**
 * The fingerprint of a diagram: two 32-bit FNV-1a hashes (other seeds) of
 * the canonical JSON of [id, t, x, y, w, h, r, parent, group, locked, data,
 * style] of each id in order (a missing item: null), as 16 hex digits.
 *
 * @param {object} model SceneModel
 * @param {string[]} ids diagram ids
 * @return {string}
 */
export function fingerprint(model, ids) {
	const rows = (ids ?? []).map((id) => {
		const it = model?.has(id) ? model.get(id) : null
		return it ? [id, it.t, it.x, it.y, it.w, it.h, it.r ?? 0, it.parent ?? null, it.group ?? null, isLocked(it), it.data ?? {}, it.style ?? {}] : null
	})
	const s = canonical(rows)
	let a = 0x811c9dc5
	let b = 0x01000193 ^ 0x5bd1e995
	for (let i = 0; i < s.length; i++) {
		const c = s.charCodeAt(i)
		a = Math.imul(a ^ c, 0x01000193)
		b = Math.imul(b ^ c, 0x01000193) ^ (b >>> 15)
	}
	return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0')
}

/**
 * The message of a failed start or task.
 *
 * @param {string} code error code
 * @param {object} [body] error body (max)
 * @return {string|null} the toast, null for none
 */
export function aiMessage(code, body = {}) {
	switch (code) {
	case 'ai_limit': return t('knorke', 'You have used your {max} AI tasks for today.', { max: Number.isInteger(body?.max) ? body.max : 0 })
	case 'ai_unavailable': return t('knorke', 'AI is not available on this board.')
	case 'forbidden': return t('knorke', 'AI is not available on this board.')
	case 'ai_empty': return t('knorke', 'There is no text the AI could work with.')
	case 'ai_too_much': return t('knorke', 'Too much text for the AI. Select fewer items.')
	case 'ai_answer': return t('knorke', 'The AI answer could not be used. Try again.')
	// job 341: a locked part of the diagram
	case 'ai_locked': return t('knorke', 'Unlock the items first.')
	case 'ai_gone': return t('knorke', 'The items changed meanwhile, so the AI result was not placed.')
	// job 275: summarise and cluster wait for the reveal of private writing
	case 'private_on': return t('knorke', 'Not possible during private writing.')
	case 'ai_cancelled': return null
	default: return t('knorke', 'The AI could not finish. Try again later.')
	}
}

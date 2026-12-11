/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Factory job 544) Items of a project plan or a chronology stay in their
 * object, pure: a bar or milestone (model/timeline.js isTlShape) means
 * something only in its project plan (model/lanes.js isTimeline), an event
 * or period (model/chrono.js isChShape) only in its chronology
 * (model/chronoFrame.js isChrono). "Frame around" frames the whole object
 * instead (model/groups.js frameAroundPlan), and no automatic choice of a
 * parent (paste, adoption by a frame, "Align") puts them into another frame.
 */
import { isChShape } from './chrono.js'
import { isChrono } from './chronoFrame.js'
import { isTimeline } from './lanes.js'
import { isTlShape } from './timeline.js'

/**
 * @param {object|null|undefined} item WireItem
 * @param {object|null|undefined} container WireItem of a container (or null: the board)
 * @return {boolean} may item lie in container: a bar or milestone only in a project plan, an event or
 *   period only in a chronology, any other item anywhere (the registry's rules still apply)
 */
export function fitsOwner(item, container) {
	if (isTlShape(item)) return isTimeline(container)
	if (isChShape(item)) return isChrono(container)
	return true
}

/**
 * @param {object} model SceneModel (has, get)
 * @param {string} id item id
 * @return {string|null} the project plan or chronology the item belongs to (its parent, when it is
 *   a bar or milestone in a project plan or an event or period in a chronology), else null
 */
export function ownerOf(model, id) {
	const it = model?.has?.(id) ? model.get(id) : null
	if (!isTlShape(it) && !isChShape(it)) return null
	const p = it.parent ?? null
	const pi = p !== null && model.has(p) ? model.get(p) : null
	return pi !== null && fitsOwner(it, pi) ? p : null
}

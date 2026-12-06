/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Board history (factory job 287, routes 66–70): the saved states of a
 * board for its owner and facilitators. Accounts only (CSRF token, the 412
 * rule of api/boards.js call).
 */
import { api } from '../util/routes.js'
import { call } from './boards.js'

/**
 * @param {number} id board id
 * @return {Promise<Array<{id: string, at: number, kind: string, name: (string|null), sketch: Array}>>} newest first
 */
export async function historyStates(id) {
	const res = await call(api.historyStates(id))
	return Array.isArray(res?.states) ? res.states : []
}

/**
 * @param {number} id board id
 * @param {string} name the state's name
 * @return {Promise<object|null>} the new state
 */
export async function saveHistoryState(id, name) {
	return (await call(api.saveHistoryState(id), { name }))?.state ?? null
}

/**
 * @param {number} id board id
 * @param {string} s state id
 * @return {Promise<object>} the state as a snapshot (role view)
 */
export function historyState(id, s) {
	return call(api.historyState(id, s))
}

/**
 * @param {number} id board id
 * @param {string} s state id (named states only)
 */
export async function deleteHistoryState(id, s) {
	await call(api.deleteHistoryState(id, s))
}

/**
 * @param {number} id board id
 * @param {string} s state id
 * @param {string} title the new board's title
 * @return {Promise<number|null>} the new board's id
 */
export async function restoreHistoryState(id, s, title) {
	const res = await call(api.restoreHistoryState(id), { s, title })
	return Number.isInteger(res?.board) ? res.board : null
}

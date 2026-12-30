/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Board history (factory job 287), pure: the title of a restored copy, the
 * time of a state as people read it, and the transport of the read-only
 * view of a state.
 *
 * The view of a state is a board session like any other (BoardView with
 * deps.transport): snapshot() loads the state (route 68, a snapshot with role
 * view, no comments), sync() answers at once with nothing new and the same
 * rev, so the session stays "online" without any request; there is no
 * comments and no tags transport, so the session shows neither. Selecting
 * and copying work as on any board in mode view, and pasting into the
 * running board afterwards is the normal paste.
 *
 * Lazy part `history` (util/parts.js, chunk moderate) with api/history.js:
 * the board view loads it when a state is opened or restored.
 */
import { historyState, restoreHistoryState } from '../api/history.js'
import { t } from '../util/l10n.js'
import { showError, showInfo } from '../util/toast.js'

/** Most characters of a named state (HistoryStore::NAME_MAX). */
export const STATE_NAME_MAX = 100
/** Named states per board (HistoryStore::NAMED_MAX). */
export const NAMED_MAX = 20
/** Most characters of a board title (Limits::MAX_TITLE). */
export const TITLE_MAX = 200

const two = (n) => String(n).padStart(2, '0')

/**
 * @param {number} at ms
 * @return {string} "02.11. 14:00" in local time
 */
export function shortTime(at) {
	const d = new Date(at)
	return two(d.getDate()) + '.' + two(d.getMonth() + 1) + '. ' + two(d.getHours()) + ':' + two(d.getMinutes())
}

/**
 * @param {number} at ms
 * @return {string} "02.11.2026 14:00" in local time
 */
export function longTime(at) {
	const d = new Date(at)
	return two(d.getDate()) + '.' + two(d.getMonth() + 1) + '.' + d.getFullYear() + ' ' + two(d.getHours()) + ':' + two(d.getMinutes())
}

/**
 * The title of a board restored from a state: "Retro (state 02.11. 14:00)",
 * the board title cut so the whole fits TITLE_MAX; "Board" without a title.
 *
 * @param {unknown} title the board title
 * @param {number} at the state's time (ms)
 * @return {string}
 */
export function copyTitle(title, at) {
	const tail = ' ' + t('knorke', '(state {time})', { time: shortTime(at) })
	const base = typeof title === 'string' && title.trim() !== '' ? title.trim() : t('knorke', 'Board')
	return [...base].slice(0, Math.max(1, TITLE_MAX - [...tail].length)).join('') + tail
}

/**
 * May this person see "History …"? The owner and facilitators (me.mod) of a
 * board opened by an account, never in the view of a state.
 *
 * @param {{mode?: string, me?: (object|null), viewing?: boolean}} o
 * @return {boolean}
 */
export function mayUseHistory({ mode = 'user', me = null, viewing = false } = {}) {
	return mode === 'user' && viewing !== true && me?.mod === true
}

/**
 * The transport of the read-only view of a state (see the file comment).
 *
 * @param {number} boardId board id
 * @param {string} sid state id
 * @param {{load?: Function, now?: Function}} [o] injection points (tests)
 * @return {{kind: 'user', snapshot: Function, sync: Function, state: Function}}
 */
export function historyTransport(boardId, sid, { load = historyState, now = Date.now } = {}) {
	let rev = 0
	let state = null
	let offset = 0
	return {
		kind: 'user',
		async snapshot() {
			const snap = await load(boardId, sid)
			rev = Number.isInteger(snap?.rev) ? snap.rev : 0
			state = snap?.state ?? null
			offset = (Number.isFinite(snap?.now) ? snap.now : now()) - now()
			return snap
		},
		async sync() {
			return { rev, now: now() + offset }
		},
		/** @return {{id: string, at: number, kind: string, name: (string|null)}|null} the state once loaded */
		state: () => state,
	}
}

/**
 * "Restore as copy": a new board of this account from the state, titled by
 * copyTitle; the toast "Copy created", or the error toast (null).
 *
 * @param {number} boardId board id
 * @param {{id: string, at: number}} s state
 * @param {unknown} title the board title
 * @param {{restore?: Function, info?: Function, error?: Function}} [o] injection points (tests)
 * @return {Promise<number|null>} the new board's id
 */
export async function restoreCopy(boardId, s, title, { restore = restoreHistoryState, info = showInfo, error = showError } = {}) {
	try {
		const id = await restore(boardId, s.id, copyTitle(title, s.at))
		if (!Number.isInteger(id)) {
			throw new Error('no board id')
		}
		info(t('knorke', 'Copy created'), { hook: 'history-restored' })
		return id
	} catch (e) {
		error(e?.code === 'rate_limited' ? t('knorke', 'You have reached the maximum number of boards.') : t('knorke', 'The copy could not be created.'), { hook: 'history-failed' })
		return null
	}
}

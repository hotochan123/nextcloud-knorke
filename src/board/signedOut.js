/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Job 774 (F97): a board whose sign-in ended (status 'logged_out') goes on
 * once the person has signed in again in another tab. The board stays frozen
 * meanwhile, its unsent changes stay in the replica.
 *
 * comeBack(session) runs when the person returns to the tab (focus, visible,
 * online; at most once per COME_BACK_MS): once somebody is signed in, it loads
 * the snapshot. The
 * same person (me.pid): the session thaws and the sync goes on where it
 * stopped, with the same batch. Another account: nothing is ever sent in its
 * name; the unsent texts go to the copy dialog, once.
 */
import { PROTOCOL } from '../sync/protocol.js'

/** Shortest time between two attempts. */
export const COME_BACK_MS = 5000

/** Reason of 'logged_out' while changes wait for the new sign-in (components/banner.js). */
export const UNSENT = 'unsent'

const tried = new WeakMap()

/**
 * @param {object} s BoardSession
 * @return {Promise<boolean>} the board goes on
 */
export async function comeBack(s) {
	const waiting = () => !s.destroyed && s.status === 'logged_out' && !!s.sync && !!s.model
	const st = tried.get(s) ?? { at: -Infinity, busy: false, other: false }
	tried.set(s, st)
	if (!waiting() || st.busy || s.now() - st.at < COME_BACK_MS) {
		return false
	}
	st.at = s.now()
	st.busy = true
	let snap
	try {
		if (await s.transport.signedIn?.() === false) return false
		snap = await s.transport.snapshot()
	} catch (e) {
		return false // still signed out, or no network
	} finally {
		st.busy = false
	}
	if (!waiting() || snap?.proto !== PROTOCOL) {
		return false
	}
	if (snap.me?.pid !== s.me?.pid) {
		if (!st.other) {
			st.other = true
			for (const x of s.unsentTexts({ open: false })) s.ui.onRescue?.(x)
		}
		return false
	}
	st.at = -Infinity
	s.thaw()
	return true
}

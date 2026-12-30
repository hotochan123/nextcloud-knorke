/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 653: a tablet that edits with the finger (no fine pointer, no
 * view-only device) still gets the camera onto the voting area at the start
 * of a session (SPEC-M1 §6.5.5), like a phone; a computer does not.
 * BoardSession#afterVoteMeta on a stand-in `this`; util/device.js
 * hasFinePointer.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BoardSession } from '../../../src/board/BoardSession.js'
import { hasFinePointer } from '../../../src/util/device.js'

/** A stand-in session: counts cameraToVoteArea calls. */
function self({ viewOnly = false, coarse = false, mode = 'vote', following = false } = {}) {
	const s = {
		fits: 0,
		board: { meta: {} },
		deviceViewOnly: viewOnly,
		deviceCoarse: coarse,
		clientMode: mode,
		follower: following ? { target: 'p1', onSummon() {} } : { target: null, onSummon() {} },
		slideShow: { sync() {} },
		emitSlides() {},
		cameraToVoteArea() { s.fits++ },
		pushVoteState() {},
		scheduleAutoEnd() {},
		emitVotes() {},
		isPresenting() { return false },
	}
	return s
}

const opened = { opened: true, closed: false }

test('job 653: a tablet that edits (coarse, not view-only) in mode vote fits the voting area at the start', () => {
	const s = self({ coarse: true })
	BoardSession.prototype.afterVoteMeta.call(s, opened, { initial: false })
	assert.equal(s.fits, 1)
})

test('job 653: a phone (view-only device) still fits; a computer, a tablet in mode edit or following does not', () => {
	const phone = self({ viewOnly: true, coarse: true })
	BoardSession.prototype.afterVoteMeta.call(phone, opened, { initial: false })
	assert.equal(phone.fits, 1)
	const desk = self()
	BoardSession.prototype.afterVoteMeta.call(desk, opened, { initial: false })
	assert.equal(desk.fits, 0)
	const editing = self({ coarse: true, mode: 'edit' })
	BoardSession.prototype.afterVoteMeta.call(editing, opened, { initial: false })
	assert.equal(editing.fits, 0)
	const follows = self({ coarse: true, following: true })
	BoardSession.prototype.afterVoteMeta.call(follows, opened, { initial: false })
	assert.equal(follows.fits, 0)
	const later = self({ coarse: true })
	BoardSession.prototype.afterVoteMeta.call(later, { opened: false, closed: false }, { initial: false })
	assert.equal(later.fits, 0, 'only at the start of a session')
})

test('job 653: hasFinePointer follows (any-pointer: fine); no matchMedia or a throwing one counts as fine (no fit forced)', () => {
	const win = (fine) => ({ matchMedia: (q) => ({ matches: fine && /any-pointer:\s*fine/.test(q) }) })
	assert.equal(hasFinePointer(win(true)), true)
	assert.equal(hasFinePointer(win(false)), false)
	assert.equal(hasFinePointer(undefined), true)
	assert.equal(hasFinePointer({}), true)
	assert.equal(hasFinePointer({ matchMedia() { throw new Error('blocked') } }), true)
})

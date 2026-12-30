/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Device class (src/util/device.js isViewOnlyDevice, SPEC-M0 §6.6, SPEC-M1
 * §6.5.4), pinned with Hotfix H1 (SPEC-M1 §35): ONE fine pointer anywhere
 * on the device ((any-pointer: fine)) means "can edit", also on a phone or
 * tablet with a touchscreen. Such a device lands in mode edit, and since H1
 * a finger creates there like the mouse. A device with touch only stays
 * view/vote. The class itself is unchanged by H1.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isFingerFirst, isViewOnlyDevice, TABLET_MIN_SIDE } from '../../../src/util/device.js'
import { bannerFor, modeFor } from '../../../src/board/mode.js'

/** A window whose matchMedia answers the media features in `on` with true. */
function win(on) {
	const asked = []
	return {
		asked,
		matchMedia(q) {
			asked.push(q)
			const m = /\(\s*([a-z-]+)\s*:\s*([a-z]+)\s*\)/.exec(q)
			return { matches: !!m && on.includes(`${m[1]}: ${m[2]}`), media: q }
		},
	}
}

test('touch only (any-pointer: coarse, no fine pointer): view only', () => {
	const w = win(['any-pointer: coarse', 'pointer: coarse'])
	assert.equal(isViewOnlyDevice(w), true)
	assert.deepEqual(w.asked, ['(any-pointer: fine)'], 'only (any-pointer: fine) decides')
})

test('touchscreen plus a fine pointer (pen, touchpad, a driver that reports one): can edit', () => {
	assert.equal(isViewOnlyDevice(win(['any-pointer: coarse', 'any-pointer: fine', 'pointer: coarse'])), false)
})

test('job 774: finger first on a tablet, also with a pen; not on a laptop with a touch screen, nor without matchMedia', () => {
	assert.equal(isFingerFirst(win(['any-pointer: coarse', 'any-pointer: fine', 'pointer: coarse'])), true)
	assert.equal(isFingerFirst(win(['any-pointer: coarse', 'any-pointer: fine', 'pointer: fine'])), false)
	assert.equal(isFingerFirst(undefined), false)
	assert.equal(isFingerFirst({ matchMedia() { throw new Error('blocked') } }), false)
})

test('desktop with a mouse: can edit', () => {
	assert.equal(isViewOnlyDevice(win(['any-pointer: fine', 'pointer: fine'])), false)
})

test('no window, no matchMedia or a throwing matchMedia: not view only (no lock-out)', () => {
	assert.equal(isViewOnlyDevice(undefined), false)
	assert.equal(isViewOnlyDevice({}), false)
	assert.equal(isViewOnlyDevice({ matchMedia() { throw new Error('blocked') } }), false)
})

test('H1 precondition: an editor on a touch device with a fine pointer gets mode edit, on a touch-only device view or vote', () => {
	const fine = isViewOnlyDevice(win(['any-pointer: coarse', 'any-pointer: fine']))
	const touchOnly = isViewOnlyDevice(win(['any-pointer: coarse']))
	assert.equal(modeFor('edit', fine, { sessionOpen: false, preferVote: false }), 'edit')
	assert.equal(modeFor('edit', touchOnly, { sessionOpen: false, preferVote: false }), 'view')
	assert.equal(modeFor('edit', touchOnly, { sessionOpen: true, preferVote: false }), 'vote')
})

// ── Factory job 653: tablets edit with the finger, phones view and vote ──

/** A touch-only window (no fine pointer) whose screen is w × h CSS px. */
function touch(w, h, fine = false) {
	const x = win(fine ? ['any-pointer: coarse', 'any-pointer: fine'] : ['any-pointer: coarse'])
	x.screen = { width: w, height: h }
	return x
}

test('job 653: a touch-only tablet (shorter screen side from TABLET_MIN_SIDE) edits, upright and landscape', () => {
	assert.equal(TABLET_MIN_SIDE, 600)
	assert.equal(isViewOnlyDevice(touch(800, 1280)), false)
	assert.equal(isViewOnlyDevice(touch(1280, 800)), false)
	assert.equal(isViewOnlyDevice(touch(820, 1180)), false)
	assert.equal(isViewOnlyDevice(touch(600, 960)), false, 'exactly 600 is a tablet')
	assert.equal(isViewOnlyDevice(touch(599, 960)), true, '599 is a phone')
})

test('job 653: a touch-only phone stays view-only; a phone with a fine pointer edits as before', () => {
	assert.equal(isViewOnlyDevice(touch(390, 844)), true)
	assert.equal(isViewOnlyDevice(touch(844, 390)), true)
	assert.equal(isViewOnlyDevice(touch(360, 800)), true)
	assert.equal(isViewOnlyDevice(touch(430, 932)), true)
	assert.equal(isViewOnlyDevice(touch(390, 844, true)), false)
})

test('job 653: an unknown screen (missing, 0, NaN, a throwing getter) leaves the decision to (any-pointer: fine)', () => {
	const none = win(['any-pointer: coarse'])
	assert.equal(isViewOnlyDevice(none), true)
	assert.equal(isViewOnlyDevice(touch(0, 1280)), true)
	assert.equal(isViewOnlyDevice(touch(Number.NaN, 1280)), true)
	const thrower = win(['any-pointer: coarse'])
	Object.defineProperty(thrower, 'screen', { get() { throw new Error('blocked') } })
	assert.equal(isViewOnlyDevice(thrower), true)
	const fineThrower = win(['any-pointer: fine'])
	Object.defineProperty(fineThrower, 'screen', { get() { throw new Error('blocked') } })
	assert.equal(isViewOnlyDevice(fineThrower), false)
})

test('job 653: mode and banner, a touch-only tablet like a computer, a phone view/vote with device_vote', () => {
	const tablet = isViewOnlyDevice(touch(800, 1280))
	const phone = isViewOnlyDevice(touch(390, 844))
	assert.equal(modeFor('edit', tablet), 'edit')
	assert.equal(modeFor('owner', tablet), 'edit')
	assert.equal(bannerFor('edit', tablet, { votingEnabled: true }), null)
	assert.equal(modeFor('edit', phone), 'view')
	assert.equal(modeFor('edit', phone, { sessionOpen: true }), 'vote')
	assert.equal(bannerFor('edit', phone, { votingEnabled: true }), 'device_vote')
	assert.equal(modeFor('vote', tablet, { sessionOpen: true }), 'vote', 'the role vote stays vote on a tablet')
	assert.equal(modeFor('view', tablet), 'view')
})

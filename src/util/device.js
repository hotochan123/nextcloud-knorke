/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Device class (SPEC-M0 §6.6). Without a fine pointer M0 only lets you look:
 * pan, zoom, see cursors. The role stays `edit`; only the UI offers no
 * editing. (any-pointer: fine) is false with hasTouch + isMobile in
 * Chromium (checked for E11), true as soon as a mouse or a pen is connected.
 * (Factory job 653, user decision 2026-12-16) A touch device with a large
 * screen (a tablet: the shorter side of the screen at least TABLET_MIN_SIDE
 * CSS px, whatever the window size or orientation) edits with the finger
 * too; only phones stay view-only. No per-device switch.
 */

/** Shorter side of the screen (CSS px) from which a touch device counts as a tablet that edits. */
export const TABLET_MIN_SIDE = 600

/**
 * @param {Window|undefined} win window
 * @return {number|null} the shorter side of the device's screen in CSS px; null when unknown
 */
function screenMinSide(win) {
	try {
		const w = Number(win?.screen?.width)
		const h = Number(win?.screen?.height)
		if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
			return null
		}
		return Math.min(w, h)
	} catch (e) {
		return null
	}
}

/**
 * (Job 653) A fine pointer (mouse, pen, touchpad) anywhere on the device.
 *
 * @param {Window|undefined} [win] window (tests)
 * @return {boolean} (any-pointer: fine); true without matchMedia or when it throws (no lock-out)
 */
export function hasFinePointer(win = globalThis.window) {
	try {
		if (!win || typeof win.matchMedia !== 'function') {
			return true
		}
		return win.matchMedia('(any-pointer: fine)').matches === true
	} catch (e) {
		return true
	}
}

/**
 * @param {Window|undefined} [win] window (tests)
 * @return {boolean} true when the device has no fine pointer and is no
 *   tablet (a phone): it views and votes
 */
export function isViewOnlyDevice(win = globalThis.window) {
	try {
		if (!win || typeof win.matchMedia !== 'function') {
			return false
		}
		if (win.matchMedia('(any-pointer: fine)').matches) {
			return false
		}
	} catch (e) {
		return false
	}
	const side = screenMinSide(win)
	return !(side !== null && side >= TABLET_MIN_SIDE)
}

/**
 * Touch screen (factory jobs 145, 161: the shortcuts overview shows the
 * finger gestures first): the device has a touch screen at all, also a
 * laptop with a touch screen or a computer with a touch monitor, whatever
 * its primary pointer. navigator.maxTouchPoints > 0 or (any-pointer: coarse);
 * a part that is missing or throws counts as false. Some Windows computers
 * report touch points through a pen driver: only the overview's order
 * changes there.
 *
 * @param {Window|undefined} [win] window (tests)
 * @return {boolean} true when the device has a touch screen
 */
export function hasTouchScreen(win = globalThis.window) {
	let points = false
	try {
		points = Number(win?.navigator?.maxTouchPoints) > 0
	} catch (e) {
		points = false
	}
	let coarse = false
	try {
		coarse = typeof win?.matchMedia === 'function' && win.matchMedia('(any-pointer: coarse)').matches === true
	} catch (e) {
		coarse = false
	}
	return points || coarse
}

/**
 * (Job 774) The finger is what this device is mostly used with (a tablet or a phone, also with a pen; not a laptop
 * with a touch screen).
 *
 * @param {Window|undefined} [win] window (tests)
 * @return {boolean} (pointer: coarse); false without matchMedia or when it throws
 */
export function isFingerFirst(win = globalThis.window) {
	try {
		return win?.matchMedia?.('(pointer: coarse)')?.matches === true
	} catch (e) {
		return false
	}
}

/**
 * @param {Window|undefined} [win] window (tests)
 * @return {boolean} true in a secure context (clipboard, randomUUID available)
 */
export function isSecureContext(win = globalThis.window) {
	try {
		return !!(win && win.isSecureContext)
	} catch (e) {
		return false
	}
}

/**
 * Apple platform (macOS, iPadOS, iOS): shortcut hints with ⌘ and
 * aria-keyshortcuts Meta+… instead of Ctrl/Control+… (SPEC-M1 §6.6, §6.5.3).
 *
 * @param {Navigator|undefined} [nav] navigator (tests)
 * @return {boolean} true on an Apple platform
 */
export function isApplePlatform(nav = globalThis.navigator) {
	try {
		const p = nav?.userAgentData?.platform || nav?.platform || ''
		return /^(mac|iphone|ipad|ipod)|macos|macintosh/i.test(String(p))
	} catch (e) {
		return false
	}
}

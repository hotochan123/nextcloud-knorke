/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Factory job 636) The hint of an item's whole text, the session's part:
 * the scene's intent wholeText {id, hold} opens it (id null: the resting
 * mouse left the item; a hint opened by a hold, a tap or the menu stays),
 * ui.onWholeText({id, head, text, rect, hold}) shows it, null hides it.
 * It closes when its item is gone or no longer shows a cut text, when the
 * camera or the client mode changes, and on close() (Esc, a press beside a
 * held hint: the shell). Nothing is stored or sent.
 */

export class WholeTextControl {
	/** {id, hold, cam, mode} of the hint shown, or null */
	state = null

	/**
	 * @param {object} h host
	 * @param {() => object|null} h.scene the scene (cutTextOf, wholeTextOf, itemScreenRect)
	 * @param {() => object} h.ui the shell's callbacks (onWholeText)
	 * @param {() => object|null} h.camera the camera now
	 * @param {() => string} h.mode the client mode now
	 * @param {(at: object, c: object) => boolean} h.moved the camera c moved away from at (BoardSession.cameraMoved)
	 */
	constructor(h) {
		this.h = h
	}

	/**
	 * The scene's intent wholeText.
	 *
	 * @param {{id: (string|null), hold?: boolean}} i the intent
	 */
	intent(i) {
		if (typeof i?.id !== 'string') {
			if (this.state !== null && !this.state.hold) this.close()
			return
		}
		this.open(i.id, i.hold === true)
	}

	/**
	 * Shows the hint of an item that shows a cut text (else nothing, and a hint shown closes).
	 *
	 * @param {string} id item
	 * @param {boolean} hold opened by a hold, a tap or the menu (a popover), else a resting mouse (a tooltip)
	 * @return {boolean} it shows
	 */
	open(id, hold) {
		const sc = this.h.scene()
		if (!sc || sc.cutTextOf?.(id) !== true) {
			this.close()
			return false
		}
		this.state = { id, hold: hold === true, cam: { ...(this.h.camera() ?? {}) }, mode: this.h.mode() }
		return this.emit()
	}

	/** @return {boolean} the hint shows (else it closed) */
	emit() {
		const s = this.state
		if (s === null) return false
		const sc = this.h.scene()
		const w = sc?.wholeTextOf?.(s.id) ?? null
		// (round 1) a selected item with its selection frame and handles
		const rect = sc?.wholeTextRect?.(s.id) ?? sc?.itemScreenRect?.(s.id) ?? null
		if (w === null || rect === null || sc.cutTextOf?.(s.id) !== true) {
			this.close()
			return false
		}
		this.h.ui()?.onWholeText?.({ id: s.id, head: w.head, text: w.text, rect: { x: rect.x, y: rect.y, w: rect.w, h: rect.h }, hold: s.hold })
		return true
	}

	/** Hides the hint. */
	close() {
		if (this.state === null) return
		this.state = null
		this.h.ui()?.onWholeText?.(null)
	}

	/**
	 * After model changes and (check([])) a change of the client mode: the hint follows its item (its text, its
	 * place) or closes, and closes in another client mode.
	 *
	 * @param {Iterable<string>} ids the ids of the change
	 */
	check(ids) {
		const s = this.state
		if (s === null) return
		const set = ids instanceof Set ? ids : new Set(ids)
		if (set.has(s.id)) this.emit()
		else if (this.h.mode() !== s.mode) this.close()
	}

	/** @param {object} c the camera now: a change closes the hint */
	camera(c) {
		if (this.state !== null && this.h.moved(this.state.cam, c)) this.close()
	}
}

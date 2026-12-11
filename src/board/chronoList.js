/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Factory job 552, design round 6b step 10) The list of a dense spot in a chronology's overview:
 *
 * - a mouse (or a hovering pen) resting LIST_OPEN_MS on the sign of a dense spot or on a magnifier opens the list of
 *   its events; leaving the target and the list closes it LIST_CLOSE_MS later (F21); another target replaces it after
 *   LIST_OPEN_MS;
 * - a tap (pen, finger) or a click opens it at once; such a list stays until a tap beside it, Esc, a camera change or
 *   a pick;
 * - a pick zooms to 100 % on the event (jumpCamera) and selects it; "Back to overview" or Esc brings the camera of
 *   before back.
 *
 * Nothing of it is stored or sent (the selection goes out as after any click).
 */
import { freePart } from '../scene/Camera.js'

/** The mouse rests this long on a target before its list opens (ms, F21). */
export const LIST_OPEN_MS = 300
/** The list closes this long after the mouse left the target and the list (ms, F21). */
export const LIST_CLOSE_MS = 300
/** The glide to the event and back (ms; prefers-reduced-motion jumps, SceneManager.followTo). */
export const JUMP_MS = 180

/**
 * The timing of the list: which target's list is shown.
 */
export class ChronoListControl {
	#set
	#clear
	#show
	/** @type {object|null} the target shown */
	spot = null
	#sticky = false
	#inList = false
	#want = null
	#closeT = 0

	/**
	 * @param {{show: function(object|null): void, setTimer?: function, clearTimer?: function}} o show gets the target
	 *   whose list shows now (null: none); the timers default to setTimeout / clearTimeout
	 */
	constructor(o) {
		this.#show = o.show
		this.#set = o.setTimer ?? ((f, ms) => setTimeout(f, ms))
		this.#clear = o.clearTimer ?? ((t) => clearTimeout(t))
	}

	/**
	 * The target under a hovering mouse or pen (null: none).
	 *
	 * @param {object|null} spot the target ({key, …})
	 */
	hover(spot) {
		const key = typeof spot?.key === 'string' ? spot.key : null
		if (key === null) {
			this.#dropWant()
			if (this.spot !== null && !this.#inList && !this.#sticky) this.#armClose()
			return
		}
		if (this.spot !== null && this.spot.key === key) {
			this.#dropWant()
			this.#dropClose()
			return
		}
		if (this.#want !== null && this.#want.key === key) return
		this.#dropWant()
		const want = { key, timer: 0 }
		want.timer = this.#set(() => {
			if (this.#want !== want) return
			this.#want = null
			this.#open(spot, false)
		}, LIST_OPEN_MS)
		this.#want = want
	}

	/**
	 * A tap or click on a target: its list at once (the same one stays as it is).
	 *
	 * @param {object} spot the target
	 */
	tap(spot) {
		if (typeof spot?.key !== 'string') return
		this.#dropWant()
		this.#dropClose()
		if (this.spot !== null && this.spot.key === spot.key) {
			this.#sticky = true
			return
		}
		this.#open(spot, true)
	}

	/** The pointer entered the list. */
	enterList() {
		this.#inList = true
		this.#dropClose()
	}

	/** The pointer left the list (a mouse: it closes unless the pointer comes back). */
	leaveList() {
		this.#inList = false
		if (this.spot !== null && !this.#sticky) this.#armClose()
	}

	/** Closes the list now. */
	close() {
		this.#dropWant()
		this.#dropClose()
		this.#inList = false
		this.#sticky = false
		if (this.spot === null) return
		this.spot = null
		this.#show(null)
	}

	#open(spot, sticky) {
		this.#dropClose()
		this.spot = spot
		this.#sticky = sticky
		this.#inList = false
		this.#show(spot)
	}

	#armClose() {
		if (this.#closeT) return
		this.#closeT = this.#set(() => {
			this.#closeT = 0
			this.close()
		}, LIST_CLOSE_MS)
	}

	#dropClose() {
		if (!this.#closeT) return
		this.#clear(this.#closeT)
		this.#closeT = 0
	}

	#dropWant() {
		if (this.#want === null) return
		this.#clear(this.#want.timer)
		this.#want = null
	}
}

/**
 * The camera of the jump: scale 1, the middle of the event's box in the middle of the part of the canvas the bars
 * leave free (Camera.js freePart).
 *
 * @param {{x: number, y: number, w: number, h: number}} box the event's box (world)
 * @param {number} vw the canvas width (px)
 * @param {number} vh the canvas height (px)
 * @param {{top?: number, right?: number, bottom?: number, left?: number}|null} [insets] covered px per edge
 * @return {{x: number, y: number, scale: number}}
 */
export function jumpCamera(box, vw, vh, insets = null) {
	const f = freePart(vw, vh, 0, insets)
	return { x: box.x + box.w / 2 - (f.x + f.w / 2), y: box.y + box.h / 2 - (f.y + f.h / 2), scale: 1 }
}

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Job 526, design round 6 step 2, A2/A3) The pointer side of using a
 * project plan, for the SceneManager (no Konva; the renderer draws what it
 * is told):
 * - hover: a mouse over an empty spot in the rows of a plan the board may
 *   edit shows the ghost of a bar of one unit there ("+" circle)
 * - draw: a press there and a drag draw a bar from the unit (Alt: the day) of
 *   the press to the one under the pointer; the ghost and the date badge
 *   follow; the release asks for it (intent tlCreate), Esc drops it
 * - milestone mode (startMilestone): the ghost of a diamond on the day under
 *   the pointer in the rows of that plan with its date badge; place() asks
 *   for it there (tlCreate), Enter at the spot of the keys (tlAdd); the mode
 *   ends with either, with Esc, a press elsewhere, another tool or mode, or
 *   when the plan goes. Every change of the mode is the intent tlMode.
 * - the controls of the plans (nodes/planControls.js): which one lies under
 *   a world point, which one the mouse hovers
 * - (job 533, A7) the pen's offer: a pen tap on an empty spot in a row
 *   (offer) shows the ghost of a bar of one unit there and the button "Bar
 *   here" above it (nodes/planControls.js planOfferPill); a tap on the button
 *   (offerAt, takeOffer) asks for that bar (tlCreate) while the spot is still
 *   empty; any other press, Esc, another tool or mode drop it (dropOffer)
 * Boxes are absolute world boxes (model/planEdit.js).
 */
import { isLocked } from '../model/locks.js'
import { drawnBar, milestoneOn, planEditTexts, planGeo, rowSpotAt } from '../model/planEdit.js'
import { timeBadgeText } from '../model/timeBadge.js'
import { TOUCH_HIT_PX } from '../model/tokens.js'
import { planControlAt, planControls, planOfferPill } from './nodes/planControls.js'

const BAR = Object.freeze({ t: 'shape', data: Object.freeze({ kind: 'tlBar' }) })
const MS = Object.freeze({ t: 'shape', data: Object.freeze({ kind: 'tlMilestone' }) })
/** How far (world units) beyond a point the controls of plans are looked for: the footer lies below the frame. */
const NEAR = 60

export class PlanController {
	#model
	#h
	#hover = null
	#draw = null
	#ms = null
	#msAt = null
	#ctlHover = null
	#ghost = null
	/** (job 533) the pen's offer: {id, band, x} of the tapped spot @type {{id: string, band: string, x: number}|null} */
	#offer = null

	/**
	 * @param {object} model SceneModel
	 * @param {{editable: () => boolean, scale: () => number, intent: (i: object) => void,
	 *   ghost: (g: object|null) => void, ui: (u: object) => void}} host editable: mode edit with the select tool;
	 *   ghost: the renderer's setPlanGhost; ui: the renderer's setPlanUi
	 */
	constructor(model, host) {
		this.#model = model
		this.#h = host
	}

	/**
	 * @param {string} id a plan
	 * @return {boolean} it exists, is a plan, unrotated and unlocked, and the board may be edited with the select tool
	 */
	#editablePlan(id) {
		return this.#h.editable() && planGeo(this.#model, id) !== null && !isLocked(this.#model.get(id))
	}

	/**
	 * @param {{x: number, y: number}} w world point
	 * @return {object|null} the spot of rowSpotAt in an editable plan
	 */
	spotAt(w) {
		const s = rowSpotAt(this.#model, w)
		return s !== null && this.#editablePlan(s.id) ? s : null
	}

	/** @return {string|null} the plan of the milestone mode */
	get msMode() {
		return this.#ms
	}

	/** @return {boolean} (job 533) the pen's offer "Bar here" shows */
	get offered() {
		return this.#offer !== null
	}

	/**
	 * (job 533) A pen tap on an empty spot at w: the offer there (a new one replaces the old one).
	 *
	 * @param {{x: number, y: number}} w the tap
	 * @return {boolean} offered (false: w lies in no row of an editable plan, an old offer is dropped)
	 */
	offer(w) {
		const s = this.spotAt(w)
		this.#offer = s !== null ? { id: s.id, band: s.band.key, x: w.x } : null
		this.#hover = null
		this.sync()
		return this.#offer !== null
	}

	/** @return {object|null} the box of the bar the offer makes */
	#offerBox() {
		const o = this.#offer
		if (o === null) return null
		const g = planGeo(this.#model, o.id)
		const band = g?.bands.find((b) => b.key === o.band) ?? null
		return band !== null ? drawnBar(g, band, o.x, o.x) : null
	}

	/**
	 * @param {{x: number, y: number}} w world point
	 * @return {boolean} w lies on the button "Bar here" (at least TOUCH_HIT_PX square)
	 */
	offerAt(w) {
		const box = this.#offerBox()
		if (box === null || !w) return false
		const s = this.#h.scale()
		const p = planOfferPill(box, planEditTexts().barHere, s)
		const min = s > 0 ? TOUCH_HIT_PX / s : 0
		const gx = Math.max(0, (min - p.w) / 2)
		const gy = Math.max(0, (min - p.h) / 2)
		return w.x >= p.x - gx && w.x <= p.x + p.w + gx && w.y >= p.y - gy && w.y <= p.y + p.h + gy
	}

	/**
	 * (job 533) The button "Bar here" tapped: the bar of the offer (tlCreate), while its plan is editable and
	 * no bar or milestone of it lies there meanwhile. The offer ends either way.
	 *
	 * @return {boolean} asked
	 */
	takeOffer() {
		const o = this.#offer
		const box = this.#offerBox()
		this.#offer = null
		this.sync()
		if (o === null || box === null || !this.#editablePlan(o.id)) return false
		// (round 1) only a real overlap counts: a bar ending where the unit starts leaves it free
		const taken = (this.#model.queryRect?.(box, 'intersect') ?? []).some((x) => {
			if (x === o.id || this.#model.get(x)?.parent !== o.id) return false
			const a = this.#model.abs(x)
			return !!a && a.x < box.x + box.w && a.x + a.w > box.x && a.y < box.y + box.h && a.y + a.h > box.y
		})
		if (taken) return false
		this.#h.intent({ type: 'tlCreate', id: o.id, kind: 'tlBar', rect: box })
		return true
	}

	/** (job 533) Drops the offer without a bar. */
	dropOffer() {
		if (this.#offer === null) return
		this.#offer = null
		this.sync()
	}

	/** @return {boolean} a bar is being drawn */
	get drawing() {
		return this.#draw !== null
	}

	/**
	 * The hovering mouse at w on an empty spot (null: none, or not a mouse, or over an item).
	 *
	 * @param {{x: number, y: number}|null} w world point
	 */
	hover(w) {
		this.#hover = w ? { x: w.x, y: w.y } : null
		if (this.#ms !== null) this.#msAt = this.#hover
		this.sync()
	}

	/**
	 * (milestone mode) where the mouse is, over an item too.
	 *
	 * @param {{x: number, y: number}|null} w world point
	 */
	msMove(w) {
		if (this.#ms === null) return
		this.#msAt = w ? { x: w.x, y: w.y } : null
		this.sync()
	}

	/**
	 * @param {{x: number, y: number}} w the press
	 * @param {boolean} alt Alt held
	 * @return {boolean} a bar is being drawn from w
	 */
	beginDraw(w, alt) {
		const s = this.spotAt(w)
		if (s === null) return false
		this.#draw = { id: s.id, band: s.band.key, from: w.x, to: w.x, alt: !!alt }
		this.#hover = null
		this.sync()
		return true
	}

	/**
	 * @param {{x: number, y: number}} w the pointer now
	 * @param {boolean} alt Alt held
	 */
	moveDraw(w, alt) {
		if (this.#draw === null) return
		this.#draw.to = w.x
		this.#draw.alt = !!alt
		this.sync()
	}

	/**
	 * @param {boolean} commit ask for the bar (intent tlCreate)
	 * @return {boolean} asked
	 */
	endDraw(commit) {
		const d = this.#draw
		this.#draw = null
		const box = d !== null ? this.#drawBox(d) : null
		this.sync()
		if (!commit || box === null || !this.#editablePlan(d.id)) return false
		this.#h.intent({ type: 'tlCreate', id: d.id, kind: 'tlBar', rect: box })
		return true
	}

	/**
	 * @param {object} d the draw state
	 * @return {object|null} the box of the bar it draws
	 */
	#drawBox(d) {
		const g = planGeo(this.#model, d.id)
		const band = g?.bands.find((b) => b.key === d.band) ?? null
		return band !== null ? drawnBar(g, band, d.from, d.to, d.alt) : null
	}

	/**
	 * Starts the milestone mode on a plan (another plan's ends first).
	 *
	 * @param {string} id the plan
	 * @return {boolean} started
	 */
	startMilestone(id) {
		if (!this.#editablePlan(id)) return false
		if (this.#ms === id) return true
		this.#ms = id
		this.#msAt = this.#hover
		this.#h.intent({ type: 'tlMode', id })
		this.sync()
		return true
	}

	/** Ends the milestone mode without a change. */
	endMilestone() {
		if (this.#ms === null) return
		this.#ms = null
		this.#msAt = null
		this.#h.intent({ type: 'tlMode', id: null })
		this.sync()
	}

	/**
	 * A press in the milestone mode: in a row of its plan the milestone there.
	 *
	 * @param {{x: number, y: number}} w the press
	 * @return {boolean} placed (the press is used up); false: the mode ended, the press goes on as usual
	 */
	place(w) {
		const id = this.#ms
		if (id === null) return false
		const s = this.spotAt(w)
		const rect = s !== null && s.id === id ? milestoneOn(s.g, s.band, s.day) : null
		this.endMilestone()
		if (rect === null) return false
		this.#h.intent({ type: 'tlCreate', id, kind: 'tlMilestone', rect })
		return true
	}

	/**
	 * Enter in the milestone mode: a milestone at the spot of the keys.
	 *
	 * @param {string|null} hint the selected bar or milestone of the plan
	 * @return {boolean} asked
	 */
	placeByKey(hint) {
		const id = this.#ms
		if (id === null) return false
		this.endMilestone()
		this.#h.intent({ type: 'tlAdd', id, kind: 'tlMilestone', hint })
		return true
	}

	/**
	 * @param {{x: number, y: number}} w world point
	 * @param {boolean} [coarse] a finger or pen: every control is hit within at least TOUCH_HIT_PX
	 * @return {{id: string, part: 'foot'|'chip'}|null} the control of an editable plan under it
	 */
	controlAt(w, coarse = false) {
		if (!this.#h.editable() || !w) return null
		const s = this.#h.scale()
		const min = coarse && s > 0 ? TOUCH_HIT_PX / s : 0
		const near = NEAR + min
		const ids = this.#model.queryRect({ x: w.x - near, y: w.y - near, w: 2 * near, h: 2 * near }, 'intersect')
		return planControlAt(planControls(this.#model, ids, s), w, min)
	}

	/**
	 * @param {{id: string, part: string}|null} ctl the control under the mouse
	 */
	controlHover(ctl) {
		this.#ctlHover = ctl ? { id: ctl.id, part: ctl.part } : null
		this.sync()
	}

	/** @return {boolean} the mouse hovers a control of a plan */
	get hoveredControl() {
		return this.#ctlHover !== null
	}

	/** @return {{kind: string, box: object}|null} the ghost shown now */
	get ghost() {
		return this.#ghost
	}

	/**
	 * @return {{text: string, x: number, top: number, bottom: number}|null} the date badge of a bar being drawn
	 *   or of the milestone of the mode, null for none
	 */
	badge() {
		const g = this.#ghost
		if (g === null || g.plus !== false) return null
		const text = timeBadgeText(this.#model, g.kind === 'ms' ? MS : BAR, g.box)
		return text ? { text, x: g.box.x + g.box.w / 2, top: g.box.y, bottom: g.box.y + g.box.h } : null
	}

	/** Recomputes the ghost and hands it and the controls' state to the renderer. */
	sync() {
		if (this.#ms !== null && !this.#editablePlan(this.#ms)) {
			// the plan went, got locked, or the board left mode edit: the mode ends
			this.#ms = null
			this.#msAt = null
			this.#h.intent({ type: 'tlMode', id: null })
		}
		if (this.#offer !== null && !this.#editablePlan(this.#offer.id)) this.#offer = null
		let next = null
		if (this.#draw !== null) {
			const box = this.#drawBox(this.#draw)
			if (box !== null) next = { kind: 'bar', box, plus: false }
		} else if (this.#ms !== null) {
			const s = this.#msAt ? this.spotAt(this.#msAt) : null
			if (s !== null && s.id === this.#ms) next = { kind: 'ms', box: milestoneOn(s.g, s.band, s.day), plus: false }
		} else if (this.#offer !== null) {
			const box = this.#offerBox()
			if (box !== null) next = { kind: 'bar', box, plus: true, pen: true, offer: planEditTexts().barHere }
			else this.#offer = null
		} else if (this.#hover !== null && this.#ctlHover === null) {
			const s = this.spotAt(this.#hover)
			if (s !== null && this.#h.scale() >= 5 / 22) next = { kind: 'bar', box: drawnBar(s.g, s.band, this.#hover.x, this.#hover.x), plus: true }
		}
		const cur = this.#ghost
		const same = cur === next || (cur !== null && next !== null && cur.kind === next.kind && cur.plus === next.plus && cur.offer === next.offer &&
			cur.box.x === next.box.x && cur.box.y === next.box.y && cur.box.w === next.box.w && cur.box.h === next.box.h)
		if (!same) {
			this.#ghost = next
			this.#h.ghost(next)
		}
		this.#h.ui({ on: true, hover: this.#h.editable() ? this.#ctlHover : null })
	}

	/** Ends everything (Esc, another tool or mode): no draw, no mode, no hover. */
	cancel() {
		this.#draw = null
		this.#hover = null
		this.#ctlHover = null
		this.#offer = null
		this.endMilestone()
		this.sync()
	}
}

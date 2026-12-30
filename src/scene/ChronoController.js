/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Job 530, design round 6 step 4, A4/A5) The pointer side of using a
 * chronology, for the SceneManager (no Konva; the renderer paints what
 * state() gives):
 * - hover: a mouse within ZONE_PX of the line of a chronology the board may
 *   edit (model/chronoEdit.js lineSpot) shows a "+" on the line at the
 *   snapped date, the date's badge above it and the hint below it
 * - draw: a press there; released without a drag it asks for an event at
 *   that date, dragged along the line for a period between the two snapped
 *   dates (the ghost and its badge "from – to · length" follow); Esc drops it
 * - the ends: while one chronology (or one of its children) is selected, a
 *   pill "‹ earlier" before its left end and "later ›" after its right end; a
 *   click adds a step, a drag whole steps (both ways, endRoom); (job 631)
 *   outside of a pill the button "shorten" while its end reaches past the
 *   content (chronoFrame.js fitPlan), a click on it brings the end in
 * - the picture field on the card of the one selected event without a
 *   picture, only while a file is dragged over the board (job 645: before, it
 *   lay above or below the card on every selection and covered the frame's
 *   tab or a neighbouring card)
 * - a picture file dragged over a chronology: the "+" and the date at the
 *   pointer's x (the drop itself: the SceneManager's intent chDrop)
 * - (job 533, A7) the pen's offer: a pen tap in the zone (PEN_ZONE_PX) shows
 *   a dot on the line at the snapped date, the button "Event · <date>" above
 *   and "Period from here" below it (offerPills); the first asks for the
 *   event, the second starts the period mode: its start stays, a hovering pen
 *   or mouse over the same line shows the period with its badge, and the next
 *   tap on that line asks for the period (in order; the same date: nothing);
 *   any other press, Esc, another tool or mode end offer and mode
 * Intents: chCreate, chExtend, chFit.
 */
import { durationText, chLabel, chRange, chronoTexts, isChShape, localToday } from '../model/chrono.js'
import { PEN_ZONE_PX, endDate, endPills, endRoom, lineOf, lineSpot, newLevel, snapSpot } from '../model/chronoEdit.js'
import { offerChronoPills } from './nodes/chronoControls.js'
import { denseEvents, eventGeometry } from '../model/chronoView.js'
import { chronoLine, fitPlan, isChrono } from '../model/chronoFrame.js'
import { bracketRow } from '../model/chronoZoom.js'
import { isLocked } from '../model/locks.js'
import { joinImage } from '../model/shapeImage.js'
import { readable } from '../model/timeFormat.js'
import { planEditTexts } from '../model/planEdit.js'
import { TOUCH_HIT_PX } from '../model/tokens.js'

/** A drag beyond this many screen px makes a period. */
const DRAG_PX = 4
/** (job 645) The picture field goes this long after the last dragover of a file (ms): a cancelled drag without dragleave. */
export const FILE_DRAG_IDLE_MS = 1000

export class ChronoController {
	#model
	#h
	#hover = null
	#draw = null
	#end = null
	#endHover = null
	#over = null
	/** (job 645) a file is dragged over the board (the picture field shows) and its watchdog */
	#fileDrag = false
	#fileTimer = null
	#state = null
	/** (job 533) the pen's offer: the chronology, the snapped date and its world x @type {{id: string, date: string, x: number}|null} */
	#offer = null
	/** (job 533) the period mode: its start and the hovering pointer's world x @type {{id: string, from: string, x0: number, at: (number|null)}|null} */
	#period = null

	/**
	 * @param {object} model SceneModel
	 * @param {{editable: () => boolean, scale: () => number, intent: (i: object) => void, ui: (s: object|null) => void,
	 *   selected: () => string[], today?: () => string}} host editable: mode edit with the select tool; ui: the
	 *   renderer's setChronoUi; selected: the selection
	 */
	constructor(model, host) {
		this.#model = model
		this.#h = host
	}

	/** @return {string} the local date of today */
	#today() {
		return this.#h.today?.() ?? localToday()
	}

	/**
	 * @param {string} id a chronology
	 * @return {boolean} it exists, is unrotated and unlocked, and the board may be edited with the select tool
	 */
	#editable(id) {
		const it = this.#model.has?.(id) ? this.#model.get(id) : null
		return this.#h.editable() && isChrono(it) && !isLocked(it) && lineOf(this.#model, id) !== null
	}

	/**
	 * @param {{x: number, y: number}} w world point
	 * @param {{tall?: boolean, zone?: number}} [o] tall: any height in the frame (a dragged picture); zone (job 533): lineSpot
	 * @return {{id: string, x: number, lineY: number}|null} the zone of an editable chronology there
	 */
	spotAt(w, o = {}) {
		const s = this.#h.scale()
		if (!(s > 0) || (!o.tall && s < 0.4)) return null
		const spot = lineSpot(this.#model, w, s, this.#today(), o)
		return spot !== null && this.#editable(spot.id) ? spot : null
	}

	/** @return {boolean} (job 533) the pen's offer shows */
	get offered() {
		return this.#offer !== null
	}

	/** @return {string|null} (job 533) the chronology of the period mode */
	get periodMode() {
		return this.#period?.id ?? null
	}

	/**
	 * (job 533) A pen tap at w: the offer at the snapped date when w lies in the pen's zone of an editable line.
	 *
	 * @param {{x: number, y: number}} w the tap
	 * @return {boolean} offered (else an old offer is dropped)
	 */
	offer(w) {
		const s = this.spotAt(w, { zone: PEN_ZONE_PX })
		const p = s !== null ? snapSpot(this.#model, s.id, w.x, this.#today()) : null
		this.#offer = s !== null && p !== null ? { id: s.id, date: p.date, x: p.x } : null
		this.#period = null
		this.#hover = null
		this.sync()
		return this.#offer !== null
	}

	/**
	 * @param {number} [scale] camera scale (default the host's)
	 * @return {{event: object, period: object}|null} the two buttons of the offer (offerPill world boxes)
	 */
	offerPills(scale = this.#h.scale()) {
		const o = this.#offer
		const L = o !== null ? lineOf(this.#model, o.id) : null
		if (L === null) return null
		const T = chronoTexts()
		return offerChronoPills({ x: o.x, lineY: L.lineY, event: T.eventAt.replace('{date}', chLabel(o.date)), period: T.periodHere }, scale)
	}

	/**
	 * @param {{x: number, y: number}} w world point
	 * @return {'event'|'period'|null} the offered button under it (at least TOUCH_HIT_PX square)
	 */
	offerAt(w) {
		const p = w ? this.offerPills() : null
		if (p === null) return null
		const s = this.#h.scale()
		const min = s > 0 ? TOUCH_HIT_PX / s : 0
		const inBox = (b) => {
			const gx = Math.max(0, (min - b.w) / 2)
			const gy = Math.max(0, (min - b.h) / 2)
			return w.x >= b.x - gx && w.x <= b.x + b.w + gx && w.y >= b.y - gy && w.y <= b.y + b.h + gy
		}
		return inBox(p.event) ? 'event' : inBox(p.period) ? 'period' : null
	}

	/**
	 * (job 533) An offered button tapped: "Event" asks for the event at the date (chCreate), "Period" starts the
	 * period mode there. The offer ends either way.
	 *
	 * @param {'event'|'period'} which the button
	 * @return {boolean} asked or started
	 */
	takeOffer(which) {
		const o = this.#offer
		this.#offer = null
		if (o === null || !this.#editable(o.id)) {
			this.sync()
			return false
		}
		if (which === 'period') {
			this.#period = { id: o.id, from: o.date, x0: o.x, at: null }
			this.sync()
			return true
		}
		this.sync()
		this.#h.intent({ type: 'chCreate', id: o.id, kind: 'chEvent', at: o.date })
		return true
	}

	/**
	 * (job 533) The hovering pen or mouse in the period mode.
	 *
	 * @param {{x: number, y: number}|null} w world point
	 */
	periodMove(w) {
		const P = this.#period
		if (P === null) return
		const s = w ? this.spotAt(w, { zone: PEN_ZONE_PX }) : null
		const at = s !== null && s.id === P.id ? w.x : null
		if (at === P.at) return
		P.at = at
		this.sync()
	}

	/**
	 * (job 533) A press in the period mode: on its line it ends the period there (chCreate, the earlier date
	 * first; the start's date again: nothing). The mode ends either way.
	 *
	 * @param {{x: number, y: number}} w the press
	 * @return {boolean} the press was on that line (used up); false: it goes on as usual
	 */
	periodEnd(w) {
		const P = this.#period
		if (P === null) return false
		this.#period = null
		const s = this.spotAt(w, { zone: PEN_ZONE_PX })
		this.sync()
		if (s === null || s.id !== P.id || !this.#editable(P.id)) return false
		const p = snapSpot(this.#model, P.id, w.x, this.#today())
		if (p === null || p.date === P.from) return true
		const back = p.x < P.x0
		this.#h.intent({ type: 'chCreate', id: P.id, kind: 'chPeriod', from: back ? p.date : P.from, to: back ? P.from : p.date })
		return true
	}

	/** (job 533) Ends the offer and the period mode without a change. */
	dropOffer() {
		if (this.#offer === null && this.#period === null) return
		this.#offer = null
		this.#period = null
		this.sync()
	}

	/** @return {boolean} a press in the zone is being followed */
	get drawing() {
		return this.#draw !== null
	}

	/** @return {boolean} an end is being dragged */
	get ending() {
		return this.#end !== null
	}

	/** @return {object|null} what the renderer paints now (stats) */
	get state() {
		return this.#state
	}

	/**
	 * The hovering mouse at w (null: none, or not a mouse, or over an item).
	 *
	 * @param {{x: number, y: number}|null} w world point
	 */
	hover(w) {
		this.#hover = w ? { x: w.x, y: w.y } : null
		this.sync()
	}

	/**
	 * @param {{x: number, y: number}} w the press
	 * @param {boolean} alt Alt held
	 * @param {boolean} [pen] (job 533) a pen: the zone is PEN_ZONE_PX
	 * @return {boolean} a press in the zone is followed from w
	 */
	beginDraw(w, alt, pen = false) {
		const s = this.spotAt(w, pen ? { zone: PEN_ZONE_PX } : {})
		if (s === null) return false
		this.#draw = { id: s.id, x0: w.x, x: w.x, alt: !!alt, moved: false }
		this.#hover = null
		this.sync()
		return true
	}

	/**
	 * @param {{x: number, y: number}} w the pointer now
	 * @param {boolean} alt Alt held
	 */
	moveDraw(w, alt) {
		const d = this.#draw
		if (d === null) return
		d.x = w.x
		d.alt = !!alt
		if (Math.abs(d.x - d.x0) * this.#h.scale() >= DRAG_PX) d.moved = true
		this.sync()
	}

	/**
	 * @param {object} d the draw state
	 * @return {{from: string, to: string, x0: number, x1: number}|null} the snapped dates (in order) and their world x
	 */
	#drawn(d) {
		const today = this.#today()
		const a = snapSpot(this.#model, d.id, d.x0, today, d.alt)
		const b = snapSpot(this.#model, d.id, d.x, today, d.alt)
		if (a === null || b === null) return null
		return b.x < a.x ? { from: b.date, to: a.date, x0: b.x, x1: a.x } : { from: a.date, to: b.date, x0: a.x, x1: b.x }
	}

	/**
	 * @param {boolean} commit ask for the event or period (intent chCreate)
	 * @return {boolean} asked
	 */
	endDraw(commit) {
		const d = this.#draw
		this.#draw = null
		const r = d !== null ? this.#drawn(d) : null
		this.sync()
		if (!commit || r === null || !this.#editable(d.id)) return false
		if (!d.moved) {
			const p = snapSpot(this.#model, d.id, d.x0, this.#today(), d.alt)
			if (p === null) return false
			this.#h.intent({ type: 'chCreate', id: d.id, kind: 'chEvent', at: p.date })
		} else {
			this.#h.intent({ type: 'chCreate', id: d.id, kind: 'chPeriod', from: r.from, to: r.to })
		}
		return true
	}

	/** @return {string|null} the chronology whose ends show: the one selected, or the parent of the one selected child */
	#active() {
		const sel = this.#h.selected()
		if (sel.length !== 1 || !this.#model.has?.(sel[0])) return null
		const it = this.#model.get(sel[0])
		const id = isChrono(it) ? it.id : isChShape(it) && !isLocked(it) ? it.parent : null
		return id !== null && this.#editable(id) ? id : null
	}

	/** @return {{id: string, left: object, right: (object|null), fitLeft?: object, fitRight?: object}|null} the pills of the active chronology */
	#pills() {
		const id = this.#active()
		if (id === null) return null
		const T = chronoTexts()
		const today = this.#today()
		// (job 631) none while a zone "Extend line" stands beside the frame
		const fit = (side) => !this.#h.zones?.() && fitPlan(this.#model, id, side, today) !== null
		const p = endPills(this.#model, id, this.#h.scale(), { earlier: T.earlier, later: T.later, shorten: T.shorten }, { left: fit('left'), right: fit('right') })
		return p !== null ? { id, ...p } : null
	}

	/**
	 * @param {{x: number, y: number}} w world point
	 * @param {boolean} [coarse] a finger or pen: within at least TOUCH_HIT_PX
	 * @return {{id: string, side: 'left'|'right', fit?: true}|null} the pill under it; (job 631) fit: its "shorten"
	 */
	endAt(w, coarse = false) {
		const p = this.#pills()
		if (p === null || !w) return null
		const s = this.#h.scale()
		const min = coarse && s > 0 ? TOUCH_HIT_PX / s : 0
		const inBox = (b) => {
			if (!b) return false
			const gx = Math.max(0, (min - b.w) / 2)
			const gy = Math.max(0, (min - b.h) / 2)
			return w.x >= b.x - gx && w.x <= b.x + b.w + gx && w.y >= b.y - gy && w.y <= b.y + b.h + gy
		}
		if (inBox(p.left)) return { id: p.id, side: 'left' }
		if (inBox(p.right)) return { id: p.id, side: 'right' }
		if (inBox(p.fitLeft)) return { id: p.id, side: 'left', fit: true }
		if (inBox(p.fitRight)) return { id: p.id, side: 'right', fit: true }
		return null
	}

	/**
	 * @param {{id: string, side: string, fit?: true}|null} e the pill under the mouse
	 */
	endHover(e) {
		this.#endHover = e ? { id: e.id, side: e.side, fit: e.fit === true } : null
		this.sync()
	}

	/** @return {boolean} the mouse hovers a pill */
	get hoveredEnd() {
		return this.#endHover !== null
	}

	/** @return {boolean} (job 631) the mouse hovers or presses a button "shorten" */
	get onFit() {
		return (this.#end ?? this.#endHover)?.fit === true
	}

	/**
	 * @param {{id: string, side: 'left'|'right', fit?: true}} e the pressed pill
	 * @param {{x: number, y: number}} w the press
	 * @return {boolean} following it
	 */
	beginEnd(e, w) {
		if (!e || !this.#editable(e.id)) return false
		this.#end = { id: e.id, side: e.side, fit: e.fit === true, over: true, x0: w.x, k: 0, moved: false }
		this.sync()
		return true
	}

	/**
	 * @param {{x: number, y: number}} w the pointer now
	 */
	moveEnd(w) {
		const E = this.#end
		if (E === null) return
		if (E.fit) {
			const at = this.endAt(w)
			E.over = at !== null && at.fit === true && at.side === E.side
			this.sync()
			return
		}
		const room = endRoom(this.#model, E.id, this.#today())
		if (room === null) return
		const dx = w.x - E.x0
		if (Math.abs(dx) * this.#h.scale() >= DRAG_PX) E.moved = true
		const steps = Math.round((E.side === 'left' ? -dx : dx) / room.unit)
		const end = E.side === 'left' ? room.left : room.right
		E.k = end === null ? 0 : Math.max(end.min, steps)
		this.sync()
	}

	/**
	 * @param {boolean} commit ask for the change (intent chExtend): a click one step, a drag its steps; (job 631)
	 *   "shorten" (intent chFit) when it is released on the button
	 * @return {boolean} asked
	 */
	endEnd(commit) {
		const E = this.#end
		this.#end = null
		this.sync()
		if (!commit || E === null || !this.#editable(E.id)) return false
		if (E.fit) {
			if (E.over) this.#h.intent({ type: 'chFit', id: E.id, side: E.side })
			return E.over
		}
		const k = E.moved ? E.k : 1
		if (k === 0) return false
		this.#h.intent({ type: 'chExtend', id: E.id, side: E.side, k })
		return true
	}

	/**
	 * A picture file dragged over the board (null: it left or dropped).
	 *
	 * @param {{x: number, y: number}|null} w world point
	 * @return {{id: string, at: string|null, event?: string}|null} the chronology and date it would land on; (job 623)
	 *   event with at null: on the picture field (job 645: the card) of the selected event
	 */
	dragOver(w) {
		this.#fileDragging(Boolean(w))
		// (job 645) the picture field lies on the card: there the file goes to the event, never to the line under it
		const f = w ? this.#field() : null
		if (f !== null && w.x >= f.x && w.x <= f.x + f.w && w.y >= f.y && w.y <= f.y + f.h) {
			this.#over = null
			this.sync()
			const ev = this.#model.get(this.#h.selected()[0])
			return { id: ev.parent, at: null, event: ev.id }
		}
		const s = w ? this.spotAt(w, { tall: true }) : null
		const p = s !== null ? snapSpot(this.#model, s.id, w.x, this.#today()) : null
		this.#over = s !== null && p !== null ? { id: s.id, x: p.x, lineY: s.lineY, date: p.date } : null
		this.sync()
		return this.#over !== null ? { id: this.#over.id, at: this.#over.date } : null
	}

	/**
	 * (job 645) A file drag goes on (on) or ends (off); while on, a watchdog ends it FILE_DRAG_IDLE_MS after the
	 * last dragover (a browser that sends no dragleave when the drag is cancelled).
	 *
	 * @param {boolean} on dragging
	 */
	#fileDragging(on) {
		this.#fileDrag = on
		if (this.#fileTimer !== null) clearTimeout(this.#fileTimer)
		this.#fileTimer = null
		if (!on) return
		this.#fileTimer = setTimeout(() => {
			this.#fileTimer = null
			this.#fileDrag = false
			this.#over = null
			this.sync()
		}, FILE_DRAG_IDLE_MS)
	}

	/** @return {object|null} while a file is dragged over the board, the picture field of the one selected event without a picture: its card (world box) */
	#field() {
		if (!this.#fileDrag) return null
		const sel = this.#h.selected()
		if (sel.length !== 1 || !this.#model.has?.(sel[0])) return null
		const ev = this.#model.get(sel[0])
		if (ev?.t !== 'shape' || ev.data?.kind !== 'chEvent' || isLocked(ev) || !this.#editable(ev.parent ?? '')) return null
		const kind = ev.data.evKind ?? 'card'
		if (kind === 'point' || joinImage(ev.data.img) !== null) return null
		const f = this.#model.get(ev.parent)
		const fa = this.#model.abs(f.id)
		const ea = this.#model.abs(ev.id)
		if (!fa || !ea) return null
		const today = this.#today()
		// (job 549) on the line with its magnifiers
		const g = eventGeometry(chronoLine(this.#model, f.id), fa.w, { x: ea.x - fa.x, w: ea.w, h: ea.h, data: ev.data }, today, denseEvents(this.#model, f.id, today).has(ev.id))
		return { x: ea.x + g.card.x, y: ea.y + g.card.y, w: g.card.w, h: g.card.h, text: readable(13, this.#h.scale()) }
	}

	/** Recomputes what shows and hands it to the renderer. */
	sync() {
		const today = this.#today()
		const s = this.#h.scale()
		const T = chronoTexts()
		let next = null
		const add = (k, v) => {
			next = next ?? {}
			next[k] = v
		}
		// (job 626) a period being drawn: a bracket where it will lie, its dates over the line
		const ghost = (id, L, from, to, x0, x1) => {
			add('ghost', { x: x0, y: L.lineY + bracketRow(newLevel(this.#model, id, from, to), s, L.a.y + L.a.h - L.lineY).y, w: Math.max(1 / s, x1 - x0) })
			const len = durationText(from, to)
			add('badges', [{ text: chRange(from, to) + (len !== '' ? ' · ' + len : ''), x: (x0 + x1) / 2, y: L.lineY - 14, above: true }])
		}
		if (this.#draw !== null && !this.#editable(this.#draw.id)) this.#draw = null
		if (this.#offer !== null && !this.#editable(this.#offer.id)) this.#offer = null
		if (this.#period !== null && !this.#editable(this.#period.id)) this.#period = null
		if (this.#period !== null) {
			// (job 533) the period mode: the start's dot, the period up to the hovering pointer, else "Tap the end"
			const P = this.#period
			const L = lineOf(this.#model, P.id)
			const b = P.at !== null ? snapSpot(this.#model, P.id, P.at, today) : null
			if (L !== null) {
				add('dot', { x: P.x0, y: L.lineY })
				if (b !== null && b.date !== P.from) {
					const [from, to, x0, x1] = b.x < P.x0 ? [b.date, P.from, b.x, P.x0] : [P.from, b.date, P.x0, b.x]
					ghost(P.id, L, from, to, x0, x1)
				} else {
					add('badges', [{ text: T.tapEnd, x: P.x0, y: L.lineY, above: false }])
				}
			}
		} else if (this.#offer !== null && this.#draw === null) {
			// (job 533) the pen's offer: the dot and the two buttons (offerPills, painted in screen size)
			const o = this.#offer
			const L = lineOf(this.#model, o.id)
			if (L !== null) {
				add('dot', { x: o.x, y: L.lineY })
				add('offer', { x: o.x, lineY: L.lineY, event: T.eventAt.replace('{date}', chLabel(o.date)), period: T.periodHere })
			}
		} else if (this.#draw !== null) {
			const d = this.#draw
			const L = lineOf(this.#model, d.id)
			const r = this.#drawn(d)
			if (L !== null && r !== null) {
				if (d.moved) {
					ghost(d.id, L, r.from, r.to, r.x0, r.x1)
				} else {
					const p = snapSpot(this.#model, d.id, d.x0, today, d.alt)
					if (p !== null) {
						add('plus', { x: p.x, y: L.lineY })
						add('badges', [{ text: chLabel(p.date), x: p.x, y: L.lineY, above: true }])
					}
				}
			}
		} else if (this.#over !== null) {
			const o = this.#over
			add('plus', { x: o.x, y: o.lineY })
			add('badges', [{ text: chLabel(o.date), x: o.x, y: o.lineY, above: true }])
		} else if (this.#hover !== null && this.#end === null && this.#endHover === null) {
			const sp = this.spotAt(this.#hover)
			const p = sp !== null ? snapSpot(this.#model, sp.id, this.#hover.x, today) : null
			if (p !== null) {
				add('plus', { x: p.x, y: sp.lineY })
				add('badges', [{ text: chLabel(p.date), x: p.x, y: sp.lineY, above: true }, { text: T.hint, x: p.x, y: sp.lineY, above: false }])
			}
		}
		const pills = this.#pills()
		if (pills !== null) {
			// (job 627) the zone "Extend line" left of the frame lies where "‹ earlier" is
			if (this.#h.startZone?.()) pills.left = null
			const part = (e) => (e?.id !== pills.id ? null : e.fit ? (e.side === 'left' ? 'fitLeft' : 'fitRight') : e.side)
			add('ends', { ...pills, hover: part(this.#endHover), pressed: this.#end?.over ? part(this.#end) : null })
			if (this.#end !== null && this.#end.moved) {
				const E = this.#end
				const date = endDate(this.#model, E.id, E.side, E.k, today)
				const b = E.side === 'left' ? pills.left : pills.right
				if (date !== null && b) {
					const L = lineOf(this.#model, E.id)
					const label = (E.side === 'left' ? planEditTexts().from : planEditTexts().to).replace('{date}', chLabel(date))
					next.badges = [...(next.badges ?? []), { text: label, x: b.x + b.w / 2, y: L.lineY - b.h / 2, above: true }]
				}
			}
		}
		const field = this.#field()
		if (field !== null) add('field', field)
		const cur = this.#state
		if (JSON.stringify(cur) !== JSON.stringify(next)) {
			this.#state = next
			this.#h.ui(next)
		}
	}

	/** Ends everything (Esc, another tool or mode): no draw, no hover, no end, no drag over. */
	cancel() {
		this.#draw = null
		this.#offer = null
		this.#period = null
		this.#hover = null
		this.#end = null
		this.#endHover = null
		this.#over = null
		this.#fileDragging(false)
		this.sync()
	}
}

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Job 532, design round 6 step 5, runde6.html#I3) What an empty project
 * plan or chronology shows while the board is edited, painted inside the
 * one Konva.Shape of the plans' controls in the uiGroup (never in an
 * export, never in view or vote; KonvaRenderer #syncPlanUi):
 * - a plan without bars and milestones: a ghost row in its first row, from
 *   unit 1 to unit 5 (at most to 8 before its end), PLAN_HINT_H high at
 *   PLAN_HINT_DY below the row's top, radius 8; the ghost look of job 523
 *   (main colour at GHOST_FILL_OPACITY, dashed GHOST_DASH border of
 *   GHOST_STROKE_PX screen px), a "+" PLAN_HINT_PLUS and "Drag here to add a
 *   bar" Arial PLAN_HINT_FONT bold in the main colour;
 * - a chronology without events and periods: a ghost box CH_HINT_W ×
 *   CH_HINT_H above the middle of its line, CH_HINT_DY below its top (its
 *   bottom at most CH_HINT_GAP above the line), a dashed stem down to the
 *   line, its hint Arial CH_HINT_FONT bold in the main colour, wrapped and
 *   centred.
 * Texts only while readable (timeFormat.js readable, 7 screen px). Locked,
 * rotated items get none. The hints catch no pointer: they are no hit area.
 * Pure planning (emptyHints) and painting (paintEmptyHints).
 */
import { chronoTexts, isChShape } from '../../model/chrono.js'
import { lineOf } from '../../model/chronoEdit.js'
import { isChrono } from '../../model/chronoFrame.js'
import { isLocked } from '../../model/locks.js'
import { planEditTexts, planGeo } from '../../model/planEdit.js'
import { lineWidth } from '../../model/planView.js'
import { boldLineWidth } from '../../model/text.js'
import { readable } from '../../model/timeFormat.js'
import { TL_UNIT_W, isEmptyPlan } from '../../model/timeline.js'
import { FONT_FAMILY } from '../../model/tokens.js'
import { roundedRect } from './locks.js'
import { GHOST_DASH, GHOST_FILL_OPACITY, GHOST_STROKE_PX } from './planControls.js'

export const PLAN_HINT_H = 48
export const PLAN_HINT_DY = 16
export const PLAN_HINT_FONT = 14
export const PLAN_HINT_PLUS = 18
export const CH_HINT_W = 300
export const CH_HINT_H = 100
export const CH_HINT_DY = 70
export const CH_HINT_GAP = 12
export const CH_HINT_FONT = 15

/**
 * @param {object} model SceneModel
 * @param {string} id a frame
 * @param {(item: object) => boolean} kind what counts as content
 * @return {boolean} it has a child of that kind
 */
function hasKid(model, id, kind) {
	for (const cid of model.childrenOf?.(id) ?? []) {
		const c = model.get(cid)
		if (c && c.parent === id && kind(c)) return true
	}
	return false
}

/**
 * Greedy word wrap by the bold advance widths (model/text.js).
 *
 * @param {string} text the text
 * @param {number} fs font size
 * @param {number} w the width
 * @return {string[]} its lines
 */
export function wrapBold(text, fs, w) {
	const lines = []
	let cur = ''
	for (const word of String(text).split(/\s+/).filter((x) => x !== '')) {
		const next = cur === '' ? word : cur + ' ' + word
		if (cur !== '' && boldLineWidth(next, fs) > w) {
			lines.push(cur)
			cur = word
		} else cur = next
	}
	if (cur !== '') lines.push(cur)
	return lines
}

/**
 * @param {object} model SceneModel (get, abs, childrenOf)
 * @param {Iterable<string>} ids the items in view
 * @param {number} scale camera scale
 * @return {Array<object>} per empty, unlocked, unrotated plan {kind: 'plan', id, box, text} and per such
 *   chronology {kind: 'chrono', id, box, stem: {x, y0, y1}, lines} (world units; text null or lines [] when unreadable)
 */
export function emptyHints(model, ids, scale) {
	const s = Number.isFinite(scale) && scale > 0 ? scale : 1
	const out = []
	for (const id of ids) {
		const it = model.get(id)
		if (!it || isLocked(it)) continue
		if (it.t === 'frame' && it.data?.tl !== undefined) {
			const g = planGeo(model, id)
			if (g === null || g.bands.length === 0 || !isEmptyPlan(model, id)) continue
			const band = g.bands[0]
			const x = g.x0 + TL_UNIT_W
			const w = Math.min(g.x0 + 5 * TL_UNIT_W, g.end - 8) - x
			if (!(w > 0) || band.h < PLAN_HINT_DY + PLAN_HINT_H) continue
			const text = readable(PLAN_HINT_FONT, s) ? planEditTexts().empty : null
			const box = { x, y: g.a.y + band.y + PLAN_HINT_DY, w, h: PLAN_HINT_H }
			// (job 658) a newer frame over the hint hides it
			if (model.hiddenAt?.(id, box.x + box.w / 2, box.y + box.h / 2)) continue
			out.push({ kind: 'plan', id, box, text })
		} else if (isChrono(it)) {
			const L = lineOf(model, id)
			if (L === null || hasKid(model, id, isChShape)) continue
			const w = Math.min(CH_HINT_W, L.a.w - 2 * L.pad)
			const y = Math.max(L.a.y + 8, Math.min(L.a.y + CH_HINT_DY, L.lineY - CH_HINT_GAP - CH_HINT_H))
			const h = Math.min(CH_HINT_H, L.lineY - CH_HINT_GAP - y)
			if (!(w > 0) || !(h > 0)) continue
			const cx = L.a.x + L.a.w / 2
			const lines = readable(CH_HINT_FONT, s) ? wrapBold(chronoTexts().empty, CH_HINT_FONT, w - 32) : []
			const box = { x: cx - w / 2, y, w, h }
			if (model.hiddenAt?.(id, box.x + box.w / 2, box.y + box.h / 2)) continue
			out.push({ kind: 'chrono', id, box, stem: { x: cx, y0: y + h, y1: L.lineY }, lines })
		}
	}
	return out
}

/**
 * Paints the hints (world units, the camera transform on the context).
 *
 * @param {object} c Konva context
 * @param {Array<object>} list emptyHints
 * @param {number} scale camera scale
 * @param {string} color the main colour
 * @return {number} how many were painted
 */
export function paintEmptyHints(c, list, scale, color) {
	const px = 1 / (Number.isFinite(scale) && scale > 0 ? scale : 1)
	for (const h of list) {
		const b = h.box
		c.save()
		roundedRect(c, b.x, b.y, b.w, b.h, h.kind === 'plan' ? 8 : 10)
		c.globalAlpha = GHOST_FILL_OPACITY
		c.fillStyle = color
		c.fill()
		c.globalAlpha = 1
		c.setLineDash(GHOST_DASH.map((v) => v * px))
		c.lineWidth = GHOST_STROKE_PX * px
		c.strokeStyle = color
		c.stroke()
		if (h.kind === 'chrono') {
			c.beginPath()
			c.moveTo(h.stem.x, h.stem.y0)
			c.lineTo(h.stem.x, h.stem.y1)
			c.stroke()
		}
		c.setLineDash([])
		c.fillStyle = color
		c.textBaseline = 'middle'
		if (h.kind === 'plan') {
			if (h.text !== null) {
				const cy = b.y + b.h / 2
				const px0 = b.x + 14 + PLAN_HINT_PLUS / 2
				c.beginPath()
				c.moveTo(px0 - PLAN_HINT_PLUS / 2, cy)
				c.lineTo(px0 + PLAN_HINT_PLUS / 2, cy)
				c.moveTo(px0, cy - PLAN_HINT_PLUS / 2)
				c.lineTo(px0, cy + PLAN_HINT_PLUS / 2)
				c.lineWidth = 2
				c.lineCap = 'round'
				c.stroke()
				c.font = 'bold ' + PLAN_HINT_FONT + 'px ' + FONT_FAMILY
				c.textAlign = 'left'
				c.fillText(h.text, b.x + 40, cy)
			}
		} else if (h.lines.length > 0) {
			const lh = CH_HINT_FONT * 1.35
			c.font = 'bold ' + CH_HINT_FONT + 'px ' + FONT_FAMILY
			c.textAlign = 'center'
			const y0 = b.y + b.h / 2 - (h.lines.length - 1) * lh / 2
			h.lines.forEach((line, i) => c.fillText(line, b.x + b.w / 2, y0 + i * lh))
		}
		c.restore()
	}
	return list.length
}

/** (Job 550, design round 6b step 8) The stub "later" after the end of a line: its length, dash, stroke, gap to the text. */
export const LATER_LEN = 30
export const LATER_DASH = Object.freeze([5, 4])
export const LATER_W = 2
export const LATER_TEXT_DX = 36
export const LATER_FONT = 12
export const LATER_COLOR = '#5c5f63'

/** (Job 584) The stub "later" stays inside its frame: the margin to the frame's edge, and the word below the dashes. */
export const LATER_EDGE = 6
export const LATER_BELOW_DX = 6
export const LATER_BELOW_DY = 12
/** (Job 584) The shortest dashes that still show: one whole dash. */
export const LATER_LEN_MIN = 5

/**
 * (Job 550, design round 6b step 8) The stub "later" behind the end of the line of each unlocked, unrotated even or
 * "lens" chronology in view: it tells that the line can grow (world units, they zoom with the board).
 *
 * (Job 584) It stays inside the frame. R is the room from the line's end to the frame's right edge (the margin and
 * the room of the cards): the word beside the dashes where that fits (or R is 0, a line without margin: the whole
 * stub lies right of the frame as before); else below the dashes; else no word, and dashes that end LATER_EDGE before
 * the edge (none when not one dash fits).
 *
 * @param {object} model SceneModel (get, abs, childrenOf)
 * @param {Iterable<string>} ids the items in view
 * @param {number} scale camera scale
 * @param {string|null} [pills] the chronology whose end pills show: its stub has no text (the pill "later ›" says it)
 * @return {Array<{id: string, x: number, y: number, len: number, text: (string|null), tx?: number, ty?: number}>} x, y
 *   the line's end (world), len the length of the dashes; with a text: tx its left edge, ty its middle
 */
export function laterStubs(model, ids, scale, pills = null) {
	const s = Number.isFinite(scale) && scale > 0 ? scale : 1
	const word = chronoTexts().later
	const tw = lineWidth(word, LATER_FONT)
	const out = []
	for (const id of ids) {
		const it = model.get(id)
		if (!isChrono(it) || isLocked(it) || it.data.ch.scale === 'log') continue
		const L = lineOf(model, id)
		if (L === null) continue
		const x = L.a.x + L.end
		const y = L.lineY
		const R = L.a.w - L.end
		const beside = R <= 0 || R >= LATER_TEXT_DX + tw + LATER_EDGE
		const below = !beside && R >= LATER_BELOW_DX + tw + LATER_EDGE
		const len = beside ? LATER_LEN : Math.min(LATER_LEN, R - LATER_EDGE)
		if (len < LATER_LEN_MIN) continue
		// (job 658) the end of a line under a newer frame
		if (model.hiddenAt?.(id, x - 1, y)) continue
		const st = { id, x, y, len, text: null }
		if ((beside || below) && id !== pills && readable(LATER_FONT, s)) {
			st.text = word
			st.tx = beside ? x + LATER_TEXT_DX : x + LATER_BELOW_DX
			st.ty = beside ? y : y + LATER_BELOW_DY
		}
		out.push(st)
	}
	return out
}

/**
 * Paints the stubs "later" (world units, the camera transform on the context).
 *
 * @param {object} c Konva context
 * @param {Array<object>} list laterStubs
 * @return {number} how many were painted
 */
export function paintLaterStubs(c, list) {
	for (const st of list) {
		c.save()
		c.beginPath()
		c.moveTo(st.x, st.y)
		c.lineTo(st.x + st.len, st.y)
		c.setLineDash([...LATER_DASH])
		c.lineWidth = LATER_W
		c.strokeStyle = LATER_COLOR
		c.stroke()
		c.setLineDash([])
		if (st.text !== null) {
			c.fillStyle = LATER_COLOR
			c.textBaseline = 'middle'
			c.textAlign = 'left'
			c.font = LATER_FONT + 'px ' + FONT_FAMILY
			c.fillText(st.text, st.tx, st.ty)
		}
		c.restore()
	}
	return list.length
}

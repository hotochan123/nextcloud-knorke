/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Factory job 646) Large new items land fully in view, pure: a new frame of
 * any kind (frame, swimlanes, project plan, chronology), table or mind map
 * made by a click of its tool, by the gallery "Insert" or by the pool of the
 * shapes panel lies wholly in the free part of the canvas (the canvas minus
 * the bars at each edge, PLACE_MARGIN_PX inside), its tab (a frame's
 * FRAME_TITLE_BAND above its box) included. When it fits at the current
 * scale it moves as little as it must and the camera stays; when it does not,
 * it stays centred on its start point and the camera zooms out (never in) so
 * that the whole of it lies in the free part. BoardSession.createNow applies
 * the result before the item is made, so its parent and what a pool takes in
 * follow its final place.
 *
 * (Factory job 656) A chronology's end pills "‹ earlier" and "later ›" (screen
 * size, chronoEdit.endPills) count to the width that must show (side, screen
 * px beside the box), on every view (round 1: on a phone too, where the view
 * zooms out further; the pills keep only PLACE_MARGIN_PX to the bars, not the
 * zoom's pad, so it zooms out no more than it must); an item placed at the middle of the free part (the
 * gallery, the pool without a drop point) is made on the top level (root),
 * never in an existing frame. In a view narrower than the start card with its
 * margins (START_CARD_NARROW_PX) a new plan or chronology lies above its start
 * card, which opens at the bottom there (StartCard.vue, START_CARD_H).
 *
 * (Factory job 660) An item placed at the middle of the free part (place
 * 'centre': the gallery "Insert", the pool without a drop point) avoids what
 * lies there: it goes to the free spot of the free part nearest that middle
 * (freeSpot), FREE_GAP_PX away from every item on the top level (connectors
 * aside; a frame with its tab, a chronology with its end pills), its context
 * bar's room above it (CONTEXT_ROOM_PX) included. With no such
 * spot at the current scale (the view full, the item too large, or more than
 * FREE_MAX_OBSTACLES items in view) it lies in the middle on top as before;
 * the view never zooms out to find a spot. A click or a drop point keeps its place.
 */
import { clampScale, freePart } from '../scene/Camera.js'
import { chronoTexts } from '../model/chrono.js'
import { END_FONT_PX, END_GAP_PX, END_PAD_PX } from '../model/chronoEdit.js'
import { rotatedBBox } from '../model/geometry.js'
import { START_CARD_H, START_CARD_MARGIN, START_CARD_NARROW_PX } from '../model/startSetup.js'
import { boldLineWidth } from '../model/text.js'
import { FRAME_TITLE_BAND, MIN_SCALE } from '../model/tokens.js'
import { createItem } from './actions.js'

/** Screen px the new item keeps from each edge of the free part. */
export const PLACE_MARGIN_PX = 16

/** (Job 660) Screen px a new item from the middle keeps from every item it avoids. */
export const FREE_GAP_PX = 24

/** (Job 660) Screen px above a new item from the middle that its context bar takes (one bar row and its gap). */
export const CONTEXT_ROOM_PX = 52

/** (Job 660, round 1) Screen px the context bar of a new mind map or org chart takes in width (job 774: ≈ 289 with "Role", and its air). */
export const CONTEXT_BAR_W_PX = 304

/** (Job 774) Screen px the context bar keeps from the bars at the view's edges (components/barPlace.js EDGE). */
const BAR_EDGE_PX = 8

/** (Job 660) More items than this in the free part: no search, the middle on top (large boards stay smooth). */
export const FREE_MAX_OBSTACLES = 300

/** The item types the rule applies to (frames of every kind included). */
export const PLACED_TYPES = Object.freeze(['frame', 'table', 'mindmap'])

const num = (v) => (Number.isFinite(v) && v > 0 ? v : 0)

/**
 * @param {number} vw canvas width (container px)
 * @param {number} vh canvas height
 * @param {{top?: number, right?: number, bottom?: number, left?: number}|null} insets covered px per edge
 * @return {{x: number, y: number, w: number, h: number}} the free part, PLACE_MARGIN_PX inside (container px)
 */
export function freeInside(vw, vh, insets) {
	const f = freePart(vw, vh, PLACE_MARGIN_PX, insets)
	const M = PLACE_MARGIN_PX
	return { x: f.x + M, y: f.y + M, w: Math.max(1, f.w - 2 * M), h: Math.max(1, f.h - 2 * M) }
}

/**
 * Where a new large item goes and whether the view zooms out.
 *
 * @param {object} o input
 * @param {{x: number, y: number, w: number, h: number}} o.box the item's world box as made at the start point
 * @param {number} [o.band] world units above the box that must show too (a frame's tab)
 * @param {{left?: number, right?: number}} [o.side] (job 656) screen px beside the box that must show too (end pills)
 * @param {{x: number, y: number}|null} [o.at] world start point (click, drop); null: the middle of the free part
 * @param {{x: number, y: number, scale: number}} o.cam the camera now (screen = (world − cam) · scale)
 * @param {number} o.vw canvas width (container px)
 * @param {number} o.vh canvas height
 * @param {{top?: number, right?: number, bottom?: number, left?: number}|null} [o.insets] covered px per edge
 * @param {number} [o.pad] screen px a zoom-out keeps around the item inside the free part (≥ PLACE_MARGIN_PX)
 * @param {number} [o.minScale] lowest scale
 * @param {Array<{x: number, y: number, w: number, h: number}>|null} [o.avoid] (job 660) world boxes the item
 *   avoids when it has no start point (at null) and fits at the current scale, FREE_GAP_PX away
 * @return {{dx: number, dy: number, camera: ({x: number, y: number, scale: number}|null)}|null} the shift of
 *   the box (world) and the new camera (null: it stays); null when nothing can be measured
 */
export function placeNew({ box, band = 0, side = null, at = null, cam, vw, vh, insets = null, pad = 40, minScale = MIN_SCALE, avoid = null }) {
	const s = cam?.scale
	if (!box || !(s > 0) || !(vw > 0) || !(vh > 0) || !Number.isFinite(cam.x) || !Number.isFinite(cam.y)) return null
	const B = num(band)
	const SL = num(side?.left)
	const SR = num(side?.right)
	// the area that must show: the box and its tab
	const area = { x: box.x, y: box.y - B, w: box.w, h: box.h + B }
	const f = freeInside(vw, vh, insets)
	const fw = { x: cam.x + f.x / s, y: cam.y + f.y / s, w: f.w / s, h: f.h / s }
	// the start point: the given one (the box's centre goes there first), else the middle of the free part (the area's)
	const given = at && Number.isFinite(at.x) && Number.isFinite(at.y)
	let dx = given ? at.x - (box.x + box.w / 2) : fw.x + fw.w / 2 - (area.x + area.w / 2)
	let dy = given ? at.y - (box.y + box.h / 2) : fw.y + fw.h / 2 - (area.y + area.h / 2)
	const sl = SL / s
	const sr = SR / s
	if (area.w + sl + sr <= fw.w && area.h <= fw.h) {
		// fits: as little as it must, into the free part (with what lies beside it)
		let x0 = Math.min(Math.max(area.x + dx, fw.x + sl), fw.x + fw.w - sr - area.w)
		let y0 = Math.min(Math.max(area.y + dy, fw.y), fw.y + fw.h - area.h)
		// (job 660) from the middle: the free spot nearest it, else the middle on top
		if (!given && Array.isArray(avoid) && avoid.length > 0) {
			const g = FREE_GAP_PX / s
			// the context bar of the new selection above it must not cover what it avoids either
			// (at the top of the free part viewTop already leaves it room)
			const up = CONTEXT_ROOM_PX / s
			// (round 1) a narrow item (mind map, org chart): its bar is wider than it, centred above it
			const W = area.w + sl + sr
			const ox = Math.max(0, (CONTEXT_BAR_W_PX / s - W) / 2)
			const near = avoid.filter((o) => o.x < fw.x + fw.w + ox + g && o.x + o.w > fw.x - ox - g && o.y < fw.y + fw.h + g && o.y + o.h > fw.y - up - g)
			/** @param {number} r how far the bar may reach out of the free part at each side @return {object|null} the spot */
			const find = (r) => freeSpot({ w: W + 2 * ox, h: area.h + up, region: { x: fw.x - r, y: fw.y - up, w: fw.w + 2 * r, h: fw.h + up }, at: { x: x0 - sl - ox, y: y0 - up }, avoid: near, gap: g })
			// (job 774) the bar stays beside the tool bar (barPlace.js spanOf): first a spot where it needs no push
			const reach = Math.min(ox, (PLACE_MARGIN_PX - BAR_EDGE_PX) / s)
			const spot = near.length === 0 || near.length > FREE_MAX_OBSTACLES ? null : find(reach) ?? (reach < ox ? find(ox) : null)
			if (spot) {
				x0 = spot.x + ox + sl
				y0 = spot.y + up
			}
		}
		dx = x0 - area.x
		dy = y0 - area.y
		return { dx, dy, camera: null }
	}
	// too large: centred on the start point, the view zooms out until the whole area lies in the free part
	const P = Math.max(PLACE_MARGIN_PX, num(pad))
	const g = freePart(vw, vh, P, insets)
	// (job 656, round 1) beside pills only PLACE_MARGIN_PX: they bring their own air
	const PX = SL > 0 || SR > 0 ? PLACE_MARGIN_PX : P
	const aw = Math.max(1, g.w - 2 * PX - SL - SR)
	const ah = Math.max(1, g.h - 2 * P)
	const scale = clampScale(Math.min(aw / area.w, ah / area.h, s), Math.min(minScale, s), s)
	// the middle of the box with its pills (screen px) on the middle of the free part
	const cx = area.x + dx + area.w / 2 + (SR - SL) / 2 / scale
	const cy = area.y + dy + area.h / 2
	return { dx, dy, camera: { x: cx - (g.x + g.w / 2) / scale, y: cy - (g.y + g.h / 2) / scale, scale } }
}

/**
 * (Job 660) The top-left corner of a w × h box inside region nearest to at (also a top-left corner) where the
 * box keeps gap from every box of avoid, or null when there is none. The nearest spot lies in the wanted row
 * or at a top or bottom edge of the region or of a box grown by gap and the size: each such row is scanned,
 * its blocked spans merged, and the column nearest the wanted one taken. Ties: the smaller y, then the smaller x.
 *
 * @param {object} o input
 * @param {number} o.w box width (world)
 * @param {number} o.h box height
 * @param {{x: number, y: number, w: number, h: number}} o.region where the whole box must lie
 * @param {{x: number, y: number}} o.at the wanted top-left corner
 * @param {Array<{x: number, y: number, w: number, h: number}>} o.avoid boxes to keep clear of
 * @param {number} [o.gap] distance to keep from each of them
 * @return {{x: number, y: number}|null} the top-left corner, or null
 */
export function freeSpot({ w, h, region, at, avoid, gap = 0 }) {
	const E = 1e-6
	const minX = region.x
	const maxX = region.x + region.w - w
	const minY = region.y
	const maxY = region.y + region.h - h
	if (!(maxX >= minX - E) || !(maxY >= minY - E)) return null
	const clamp = (v, a, b) => Math.min(Math.max(v, a), Math.max(a, b))
	const tx = clamp(at.x, minX, maxX)
	const ty = clamp(at.y, minY, maxY)
	// the open spans of top-left corners each box forbids
	const bad = avoid.map((o) => ({ x0: o.x - gap - w, x1: o.x + o.w + gap, y0: o.y - gap - h, y1: o.y + o.h + gap })).sort((a, b) => a.x0 - b.x0)
	const set = new Set([ty, minY, maxY])
	for (const b of bad) {
		set.add(b.y0)
		set.add(b.y1)
	}
	// nearest rows first: once a row lies farther than the best spot, no later one can win
	const rows = [...set].filter((y) => y >= minY - E && y <= maxY + E).sort((a, b) => Math.abs(a - ty) - Math.abs(b - ty))
	let best = null
	for (const y of rows) {
		if (best !== null && Math.abs(y - ty) > best.d + E) break
		const spans = bad.filter((b) => y > b.y0 + E && y < b.y1 - E).map((b) => [b.x0, b.x1])
		// merged spans: their ends are free
		const merged = []
		for (const sp of spans) {
			const last = merged[merged.length - 1]
			if (last && sp[0] < last[1] - E) last[1] = Math.max(last[1], sp[1])
			else merged.push([sp[0], sp[1]])
		}
		const hit = merged.find((m) => tx > m[0] + E && tx < m[1] - E)
		const xs = hit ? [hit[0], hit[1]].filter((x) => x >= minX - E && x <= maxX + E) : [tx]
		for (const x of xs) {
			const d = Math.hypot(x - tx, y - ty)
			if (best === null || d < best.d - E || (Math.abs(d - best.d) <= E && (y < best.y - E || (Math.abs(y - best.y) <= E && x < best.x)))) {
				best = { x: clamp(x, minX, maxX), y: clamp(y, minY, maxY), d }
			}
		}
	}
	return best && { x: best.x, y: best.y }
}

/**
 * (Job 660) The world boxes a new item from the middle avoids: every item on the top level but connectors, a
 * frame with its tab (FRAME_TITLE_BAND), a chronology with its end pills (screen px at scale).
 *
 * @param {object} model the scene model (ids, get, has, abs)
 * @param {number} scale the camera's scale
 * @return {Array<{x: number, y: number, w: number, h: number}>}
 */
export function avoidBoxes(model, scale) {
	const out = []
	if (typeof model?.ids !== 'function' || !(scale > 0)) return out
	for (const id of model.ids()) {
		const it = model.get(id)
		if (!it || it.t === 'connector' || (it.parent && model.has(it.parent))) continue
		const a = model.abs(id)
		if (!a || !Number.isFinite(a.x) || !Number.isFinite(a.y) || !(a.w >= 0) || !(a.h >= 0)) continue
		const [x0, y0, x1, y1] = rotatedBBox(a.x, a.y, a.w, a.h, a.r ?? 0)
		const band = it.t === 'frame' ? FRAME_TITLE_BAND : 0
		const side = it.t === 'frame' ? endSides(it.data?.ch) : null
		const sl = (side?.left ?? 0) / scale
		const sr = (side?.right ?? 0) / scale
		out.push({ x: x0 - sl, y: y0 - band, w: x1 - x0 + sl + sr, h: y1 - y0 + band })
	}
	return out
}

/**
 * (Job 774) Where the middle of an inserted diagram goes (process text, "Generate with AI", a BPMN file), so it
 * covers nothing: the wanted middle when its box is free there, else the free spot of the view nearest it
 * (placeNew), else the free spot nearest it anywhere (the view then goes there); on a board with more than
 * FREE_MAX_OBSTACLES items right of all of them.
 *
 * @param {object} model the scene model
 * @param {object[]} items the payload's items
 * @param {{x: number, y: number}} at the wanted middle (world)
 * @param {{vw: number, vh: number, cam: object, insets: object|null}|null} view the canvas now, null: not known
 * @return {{x: number, y: number}} the middle for actions.pasteItems
 */
export function pasteSpot(model, items, at, view) {
	const own = new Set(items.map((i) => i.id))
	const roots = items.filter((i) => i.t !== 'connector' && !own.has(i.parent))
	const scale = view?.cam?.scale > 0 ? view.cam.scale : 1
	const avoid = avoidBoxes(model, scale)
	if (roots.length === 0 || avoid.length === 0) return at
	const w = Math.max(...roots.map((i) => i.x + i.w)) - Math.min(...roots.map((i) => i.x))
	const h = Math.max(...roots.map((i) => i.y + i.h)) - Math.min(...roots.map((i) => i.y))
	const band = roots.some((i) => i.t === 'frame') ? FRAME_TITLE_BAND : 0
	const clear = (c) => !avoid.some((o) => o.x < c.x + w / 2 && o.x + o.w > c.x - w / 2 && o.y < c.y + h / 2 && o.y + o.h > c.y - h / 2 - band)
	if (clear(at)) return at
	const r = view ? placeNew({ box: { x: at.x - w / 2, y: at.y - h / 2, w, h }, band, ...view, avoid }) : null
	const near = r && r.camera === null ? { x: at.x + r.dx, y: at.y + r.dy } : null
	if (near && clear(near)) return near
	const gap = FREE_GAP_PX / scale
	const x0 = Math.min(...avoid.map((o) => o.x))
	const x1 = Math.max(...avoid.map((o) => o.x + o.w))
	const y0 = Math.min(...avoid.map((o) => o.y))
	const y1 = Math.max(...avoid.map((o) => o.y + o.h))
	if (avoid.length > FREE_MAX_OBSTACLES) return { x: x1 + gap + w / 2, y: at.y }
	const H = h + band
	const spot = freeSpot({
		w, h: H, at: { x: at.x - w / 2, y: at.y - h / 2 - band }, avoid, gap,
		region: { x: Math.min(x0, at.x) - w - 2 * gap, y: Math.min(y0, at.y) - H - 2 * gap, w: Math.max(x1, at.x) - Math.min(x0, at.x) + 2 * w + 4 * gap, h: Math.max(y1, at.y) - Math.min(y0, at.y) + 2 * H + 4 * gap },
	})
	return spot ? { x: spot.x + w / 2, y: spot.y + band + h / 2 } : { x: x1 + gap + w / 2, y: at.y }
}

/**
 * A create intent of a large new item (PLACED_TYPES) made without a dragged box (rect null), or with
 * `place` (the pool of the shapes panel: its click size as rect, 'at' its drop point; 'centre': the
 * middle of the free part, the gallery and the pool without a point), moved by placeNew. A dragged box,
 * another type or a view that cannot be measured: the intent as it is.
 *
 * @param {object} model the scene model (abs)
 * @param {object} i create intent (with its lanes, tl or ch)
 * @param {{vw: number, vh: number, cam: object, insets: object|null, pad?: number}} view the canvas now
 *   (job 656: with place 'centre' the intent comes back with root, a chronology's end pills count)
 * @return {{intent: object, camera: ({x: number, y: number, scale: number}|null)}}
 */
export function placeIntent(model, i, { vw, vh, cam, insets, pad }) {
	const keep = { intent: i, camera: null }
	if (!PLACED_TYPES.includes(i.t) || (i.rect && !i.place) || !model || !cam) return keep
	// a dry run with throwaway ids gives the box the item gets at its start point
	const p = createItem(model, i, () => 'probe', () => 0.5).ops[0]?.p
	if (!p) return keep
	const pa = (p.parent && model.abs(p.parent)) || { x: 0, y: 0 }
	const box = { x: p.x + pa.x, y: p.y + pa.y, w: p.w, h: p.h }
	// (job 656) a narrow view: the start card of a new plan or chronology at the bottom, the item above it
	const card = vw < START_CARD_NARROW_PX && (!!p.data?.tl || !!p.data?.ch) ? START_CARD_H + 2 * START_CARD_MARGIN : 0
	const below = card > 0 ? { ...insets, bottom: (Number.isFinite(insets?.bottom) && insets.bottom > 0 ? insets.bottom : 0) + card } : insets
	const centre = i.place === 'centre'
	const r = placeNew({ box, band: i.t === 'frame' ? FRAME_TITLE_BAND : 0, side: endSides(p.data?.ch), at: centre ? null : i.at, cam, vw, vh, insets: below, pad, avoid: centre ? avoidBoxes(model, cam.scale) : null })
	if (!r) return keep
	const { place, ...rest } = i
	return {
		intent: { ...rest, ...(place === 'centre' ? { root: true } : {}), at: { x: box.x + box.w / 2 + r.dx, y: box.y + box.h / 2 + r.dy }, rect: i.rect ? { ...i.rect, x: box.x + r.dx, y: box.y + r.dy } : null },
		camera: r.camera,
	}
}

/**
 * (Job 656) The screen px a chronology's end pills take beside its box, outside its edges (chronoEdit.endPills:
 * the pill and its gap; "later ›" not on a logarithmic line), with the texts the scene draws.
 *
 * @param {object|null|undefined} ch data.ch of the new item
 * @return {{left: number, right: number}|null} null for an item that is no chronology
 */
export function endSides(ch) {
	if (!ch || typeof ch !== 'object') return null
	const T = chronoTexts()
	const w = (label) => boldLineWidth(label, END_FONT_PX) + 2 * END_PAD_PX + END_GAP_PX
	return { left: w('‹ ' + T.earlier), right: ch.scale === 'log' ? 0 : w(T.later + ' ›') }
}

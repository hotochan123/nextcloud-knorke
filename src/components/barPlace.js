/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Where the context bar and its panel stand in the wide layout (factory job
 * 137, like Miro's object menu). Pure rules, no DOM: everything in board px
 * (the board W × H, origin at its top left corner; the scene's container px
 * are the same). The narrow layout (NARROW_QUERY) does not use them.
 *
 * Limits (barLimits): L = EDGE, R = W − EDGE; T = the deeper bottom edge of
 * the TopBar and the visible banners (with the info card) + EDGE; U = the top
 * edge of the visible VoteBar, else H, − EDGE.
 *
 * (Job 774) inL and inR: what the tool bar covers at the left (right to left: at
 * the right) edge; L and R start behind it, for the bar and its panel. Only a
 * bar too wide for what is left keeps the board's edges.
 *
 * The bar (placeBar), w × h measured; its width does not depend on where it
 * stands. b = the scene's onSelectionBox: {box, keep} or null; box is the
 * selection's screen box, keep the box with the space its handles need.
 * 1. 'hidden' when b is null or box shares no area with (0, 0, W, H).
 * 2. Across: centred on the middle of box ∩ [0, W], pushed into [L, R − w];
 *    a bar wider than R − L starts at L.
 * 3. Down, the first rule that fits: 'above' (top = keep.y − GAP − h, when
 *    top ≥ T), 'below' (top = keep.y + keep.h + GAP, when top ≥ T and
 *    top + h ≤ U), else 'pinned' (top = T, over the selection).
 * 4. (job 604) With b.avoid (the boxes of the items a selected connector
 *    joins) the bar shares no area with any of them; the first place that
 *    fits: 'above' (from rule 3's top, raised above every avoid box it
 *    would cover, GAP from the topmost; when top ≥ T), 'below' (likewise
 *    lowered below them; when top ≥ T and top + h ≤ U), 'beside' (top = the
 *    middle of keep − h / 2 pushed into [T, U − h]; right of keep, GAP from
 *    it, when it ends by R, else left of it when it starts at L or later;
 *    only when free of every avoid box), else rules 2 and 3 without avoid.
 *
 * The panel (placePanel), pw × ph measured (job 230: it gives way to the
 * selection and never covers the bar): the first of these places that lies
 * wholly in [L, R] × [T, U] and overlaps neither the bar nor keep wins:
 * (a) the side of the bar away from the selection, PANEL_GAP from it
 *     (upwards for a bar 'above', downwards for one 'below'; a 'pinned'
 *     bar has none), across centred on the bar and pushed into [L, R − pw];
 * (b) right of keep (left = keep.x + keep.w + GAP), top = keep.y pushed
 *     into [T, U − ph] (side 'right');
 * (c) left of keep (left = keep.x − GAP − pw), top as in (b) (side 'left');
 * (d) else the rule of job 137: a bar 'above' opens it upwards when it fits
 *     under T, else downwards; 'below' downwards when it fits above U, else
 *     upwards; 'pinned' always downwards; when neither side fits, the side
 *     with more room (a tie: below). Across as in (a). Never over the bar.
 */

/** Margin to the board's edges and to the bars (board px). */
export const EDGE = 8
/** Distance between the bar and the selection's keep box (board px). */
export const GAP = 8
/** Distance between the panel and its bar (board px). */
export const PANEL_GAP = 6

/**
 * @param {{W:number, H:number, chrome:number, vote?:(number|null)}} o board size, the deeper
 *   bottom edge of the TopBar and the visible banners (chrome), the top edge of the visible
 *   VoteBar (vote, null or missing without one)
 * @return {{L:number, R:number, T:number, U:number}}
 */
export function barLimits({ W, H, chrome, vote = null }) {
	return {
		L: EDGE,
		R: W - EDGE,
		T: chrome + EDGE,
		U: (Number.isFinite(vote) ? vote : H) - EDGE,
	}
}

/**
 * @param {number} W board width
 * @param {number} inL px the tool bar covers at the left edge
 * @param {number} inR px it covers at the right edge
 * @param {number} size width of the thing
 * @return {{L: number, R: number}} the span it may take
 */
function spanOf(W, inL, inR, size) {
	const s = { L: inL + EDGE, R: W - inR - EDGE }
	return size > s.R - s.L ? { L: EDGE, R: W - EDGE } : s
}

/**
 * @param {number} want wanted left edge
 * @param {number} size width of the thing
 * @param {{L: number, R: number}} span spanOf
 * @return {number} left edge inside [L, R − size]; L when it is wider than R − L
 */
function across(want, size, { L, R }) {
	if (size > R - L) return L
	return Math.min(Math.max(want, L), R - size)
}

/**
 * @param {{box:{x:number, y:number, w:number, h:number}, keep:{x:number, y:number, w:number, h:number}, avoid?:{x:number, y:number, w:number, h:number}[]}|null} b
 *   the scene's selection box (onSelectionBox)
 * @param {{W:number, H:number, T:number, U:number, w:number, h:number, inL?:number, inR?:number}} o board size, limits T
 *   and U, the bar's measured size, what the tool bar covers
 * @return {{place:'above'|'below'|'beside'|'pinned'|'hidden', left:(number|null), top:(number|null)}} board px
 *   (null while hidden)
 */
export function placeBar(b, { W, H, T, U, w, h, inL = 0, inR = 0 }) {
	const box = b?.box
	if (!box || !(box.x < W) || !(box.x + box.w > 0) || !(box.y < H) || !(box.y + box.h > 0)) {
		return { place: 'hidden', left: null, top: null }
	}
	const mid = (Math.max(box.x, 0) + Math.min(box.x + box.w, W)) / 2
	const span = spanOf(W, inL, inR, w)
	const left = across(mid - w / 2, w, span)
	const keep = b.keep ?? box
	const avoid = b.avoid ?? []
	if (avoid.length > 0) {
		/** @param {number} x left @param {number} y top @return {object[]} the avoid boxes a bar there covers */
		const hit = (x, y) => avoid.filter((a) => overlaps({ x, y, w, h }, a))
		// above: over every box in the way (each pass leaves at least one box behind)
		let top = keep.y - GAP - h
		for (let over = hit(left, top); over.length > 0; over = hit(left, top)) {
			top = Math.min(...over.map((a) => a.y)) - GAP - h
		}
		if (top >= T) return { place: 'above', left, top }
		// below: under every box in the way
		top = keep.y + keep.h + GAP
		for (let over = hit(left, top); over.length > 0; over = hit(left, top)) {
			top = Math.max(...over.map((a) => a.y + a.h)) + GAP
		}
		if (top >= T && top + h <= U) return { place: 'below', left, top }
		// beside the connector: right, then left
		if (U - h >= T) {
			top = Math.min(Math.max(keep.y + keep.h / 2 - h / 2, T), U - h)
			const right = keep.x + keep.w + GAP
			if (right + w <= span.R && hit(right, top).length === 0) return { place: 'beside', left: right, top }
			const lft = keep.x - GAP - w
			if (lft >= span.L && hit(lft, top).length === 0) return { place: 'beside', left: lft, top }
		}
	}
	const above = keep.y - GAP - h
	if (above >= T) return { place: 'above', left, top: above }
	const below = keep.y + keep.h + GAP
	if (below >= T && below + h <= U) return { place: 'below', left, top: below }
	return { place: 'pinned', left, top: T }
}

/**
 * @param {{x:number, y:number, w:number, h:number}} a box
 * @param {{x:number, y:number, w:number, h:number}} b box
 * @return {boolean} the two share area
 */
function overlaps(a, b) {
	return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}

/**
 * @param {{place:'above'|'below'|'beside'|'pinned', left:number, top:number, w:number, h:number}} bar where the
 *   bar stands (placeBar) and its size
 * @param {{W:number, T:number, U:number, pw:number, ph:number, inL?:number, inR?:number, keep?:({x:number, y:number, w:number, h:number}|null)}} o
 *   board width, limits T and U, the panel's measured size, (job 230) the selection's keep box (onSelectionBox;
 *   missing: only rules (a) and (d))
 * @return {{side:'above'|'below'|'right'|'left', left:number, top:number}} board px
 */
export function placePanel(bar, { W, T, U, pw, ph, keep = null, inL = 0, inR = 0 }) {
	const span = spanOf(W, inL, inR, pw)
	const { L, R } = span
	const up = bar.top - PANEL_GAP - ph
	const down = bar.top + bar.h + PANEL_GAP
	const mid = across(bar.left + bar.w / 2 - pw / 2, pw, span)
	const barBox = { x: bar.left, y: bar.top, w: bar.w, h: bar.h }
	/** @param {number} x left @param {number} y top @return {boolean} wholly inside the limits, over neither bar nor keep */
	const free = (x, y) => x >= L && x + pw <= R && y >= T && y + ph <= U
		&& !overlaps({ x, y, w: pw, h: ph }, barBox) && !(keep && overlaps({ x, y, w: pw, h: ph }, keep))
	// (a) away from the selection
	if (bar.place === 'above' && free(mid, up)) return { side: 'above', left: mid, top: up }
	if (bar.place === 'below' && free(mid, down)) return { side: 'below', left: mid, top: down }
	// (b), (c) beside the selection
	if (keep) {
		const top = Math.min(Math.max(keep.y, T), U - ph)
		const right = keep.x + keep.w + GAP
		if (free(right, top)) return { side: 'right', left: right, top }
		const left = keep.x - GAP - pw
		if (free(left, top)) return { side: 'left', left, top }
	}
	// (d) job 137
	const fitsUp = up >= T
	const fitsDown = down + ph <= U
	let side
	if (bar.place === 'pinned') {
		side = 'below'
	} else if (bar.place === 'above' ? fitsUp : !fitsDown && fitsUp) {
		side = 'above'
	} else if (fitsDown) {
		side = 'below'
	} else {
		// neither side fits: the one with more room, a tie goes below
		side = bar.top - PANEL_GAP - T > U - down ? 'above' : 'below'
	}
	return { side, left: mid, top: side === 'above' ? up : down }
}

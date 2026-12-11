/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Job 532, design round 6 step 5, I3; runde6.html#I3, src6/anlegen6.js
 * gallery) The gallery "Insert", pure: its six diagrams in their order, each
 * with its name, one sentence and a small preview (PREVIEW_W × PREVIEW_H,
 * SVG elements in palette colours only, after miniPlan, miniChron and
 * miniOther of the design), and the keyboard move between its tiles (three
 * columns, two on a narrow screen).
 * BoardSession.insertDiagram(key) does what a pick inserts.
 */
import { t } from '../util/l10n.js'
import { PALETTE } from '../model/tokens.js'

export const PREVIEW_W = 176
export const PREVIEW_H = 84

/** The keys of the gallery, in their order. */
export const GALLERY_KEYS = Object.freeze(['table', 'mindmap', 'lanes', 'plan', 'chrono', 'org'])

const P = Object.fromEntries(PALETTE.map((e) => [e.key, e]))
const INK = P.schwarz.strong
const LINE = P.grau.strong
const HAIR = P.grau.light
const WHITE = P.weiss.light

/**
 * @param {string} tag SVG element
 * @param {object} a its attributes
 * @return {{tag: string, a: object}}
 */
const el = (tag, a) => ({ tag, a })
const rect = (x, y, w, h, fill, stroke = null, r = 3) => el('rect', { x, y, width: w, height: h, rx: r, fill, ...(stroke ? { stroke, 'stroke-width': 1 } : {}) })
const line = (x1, y1, x2, y2, stroke, w = 1) => el('line', { x1, y1, x2, y2, stroke, 'stroke-width': w })
const dot = (cx, cy, r, fill, stroke = null) => el('circle', { cx, cy, r, fill, ...(stroke ? { stroke, 'stroke-width': 1.5 } : {}) })

/**
 * @param {string} key a gallery key
 * @return {Array<{tag: string, a: object}>} the SVG elements of its preview (viewBox 0 0 PREVIEW_W PREVIEW_H)
 */
export function previewOf(key) {
	const W = PREVIEW_W
	const H = PREVIEW_H
	const out = [rect(0.5, 0.5, W - 1, H - 1, WHITE, HAIR, 6)]
	if (key === 'table') {
		for (let i = 0; i < 4; i++) {
			for (let j = 0; j < 3; j++) out.push(rect(10 + i * (W - 20) / 4, 10 + j * (H - 20) / 3, (W - 20) / 4 - 2, (H - 20) / 3 - 2, j === 0 ? HAIR : WHITE, HAIR, 0))
		}
	} else if (key === 'mindmap') {
		const cx = W / 2
		const cy = H / 2;
		[[-0.32, -0.25, 'hellblau'], [0.32, -0.25, 'salbei'], [-0.32, 0.25, 'orange'], [0.32, 0.25, 'lila']].forEach(([a, b, c]) => {
			out.push(el('path', { d: `M${cx} ${cy} Q${cx + a * W * 0.5} ${cy} ${cx + a * W} ${cy + b * H}`, fill: 'none', stroke: P[c].strong, 'stroke-width': 2 }))
			out.push(rect(cx + a * W - 14, cy + b * H - 7, 28, 14, P[c].light, null, 7))
		})
		out.push(rect(cx - 20, cy - 9, 40, 18, INK, null, 9))
	} else if (key === 'lanes') {
		const lh = (H - 16) / 3
		for (let i = 0; i < 3; i++) {
			out.push({ tag: 'rect', a: { x: 6, y: 8 + i * lh, width: W - 12, height: lh, fill: i % 2 ? HAIR : WHITE, 'fill-opacity': i % 2 ? 0.35 : 1 } })
			out.push(rect(6, 8 + i * lh, 12, lh - 1, HAIR, null, 0))
		}
		;[[0.3, 0], [0.55, 1], [0.8, 2]].forEach(([f, r]) => out.push(rect(W * f - 14, 12 + r * lh, 28, lh - 8, WHITE, LINE)))
	} else if (key === 'plan') {
		const rh = (H - 16) / 3
		out.push(rect(W * 0.22, 6, 1, H - 12, HAIR, null, 0))
		;[['hellblau', 0.05, 0.35], ['rosa', 0.3, 0.62], ['salbei', 0.55, 0.9]].forEach(([c, a, b], i) => {
			const y = 10 + i * rh
			out.push(dot(9, y + rh / 2, 3, P[c].strong))
			out.push(rect(15, y + rh / 2 - 2, W * 0.22 - 20, 4, HAIR, null, 1))
			const x0 = W * 0.22 + 4
			const span = W * 0.78 - 8
			out.push(rect(x0 + span * a, y + 4, span * (b - a), rh - 8, P[c].light, P[c].strong))
		})
		const mx = W * 0.9
		const my = 10 + 2.5 * rh
		out.push(el('path', { d: `M${mx} ${my - 5}L${mx + 5} ${my}L${mx} ${my + 5}L${mx - 5} ${my}Z`, fill: INK }))
	} else if (key === 'chrono') {
		const ly = H * 0.66
		out.push(rect(8, ly - 1.5, W - 16, 3, LINE, null, 1))
		out.push(rect(W * 0.3, ly - 4, W * 0.45, 8, P.tuerkis.strong))
		;[[0.18, 'koralle', true], [0.5, 'indigo', true], [0.82, 'salbei', false]].forEach(([f, c, img]) => {
			const cx = W * f
			const cw = W * 0.24
			const ch = H * 0.42
			const cy = 6
			out.push(line(cx, cy + ch, cx, ly, P[c].strong))
			out.push(rect(cx - cw / 2, cy, cw, ch, WHITE, P[c].light))
			if (img) out.push(rect(cx - cw / 2 + 2, cy + 2, cw - 4, ch * 0.5, HAIR, null, 0))
			out.push(rect(cx - cw / 2 + 3, cy + ch - 7, cw * 0.6, 3, P[c].strong, null, 1))
			out.push(dot(cx, ly, 3.5, WHITE, P[c].strong))
		})
	} else if (key === 'org') {
		const cx = W / 2
		out.push(rect(cx - 18, 10, 36, 16, P.indigo.light))
		out.push(el('path', { d: `M${cx} 26V36M${W * 0.2} 36H${W * 0.8}` + [0.2, 0.5, 0.8].map((f) => `M${W * f} 36V44`).join(''), fill: 'none', stroke: LINE, 'stroke-width': 1 }))
		for (const f of [0.2, 0.5, 0.8]) out.push(rect(W * f - 15, 44, 30, 14, P.hellblau.light))
	}
	return out
}

/**
 * @return {Array<{key: string, name: string, desc: string}>} the six diagrams with their translated name and sentence
 */
export function galleryItems() {
	return [
		{ key: 'table', name: t('knorke', 'Table'), desc: t('knorke', 'Rows and columns') },
		{ key: 'mindmap', name: t('knorke', 'Mind map'), desc: t('knorke', 'Ideas around a centre') },
		{ key: 'lanes', name: t('knorke', 'Swimlanes'), desc: t('knorke', 'Processes by responsibility') },
		{ key: 'plan', name: t('knorke', 'Project plan'), desc: t('knorke', 'Bars on weeks and months') },
		{ key: 'chrono', name: t('knorke', 'Chronology'), desc: t('knorke', 'Events on real dates') },
		{ key: 'org', name: t('knorke', 'Org chart'), desc: t('knorke', 'Who belongs to whom') },
	]
}

/**
 * @param {number} i index of the focused tile
 * @param {string} key the arrow key (ArrowLeft, ArrowRight, ArrowUp, ArrowDown), Home or End
 * @param {number} cols columns of the grid
 * @param {number} [count] tiles
 * @return {number} the index the focus goes to (it stays at the edges)
 */
export function galleryMove(i, key, cols, count = GALLERY_KEYS.length) {
	const c = Math.max(1, cols)
	let j = i
	if (key === 'ArrowLeft') j = i - 1
	else if (key === 'ArrowRight') j = i + 1
	else if (key === 'ArrowUp') j = i - c
	else if (key === 'ArrowDown') j = i + c
	else if (key === 'Home') j = 0
	else if (key === 'End') j = count - 1
	return j >= 0 && j < count ? j : i
}

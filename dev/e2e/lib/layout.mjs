/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * The layout check of the reference boards (factory job 637, E125): no text over another text or a picture. Pure
 * except for the page functions at the end (they run in the browser through page.evaluate).
 *
 * A box is {id?, owner, kind: 'text'|'picture', x, y, w, h, text?}: owner the item (or the DOM element group) it
 * belongs to. collisions reports every pair of boxes that overlap by more than tol in both directions, unless one
 * of them is empty, both are pictures, or the pair is in ALLOWED. Each entry of ALLOWED names why the layout stacks
 * the two on purpose; a rule added here needs its reason, never "same owner, anything goes".
 *
 * Every bug found later on a reference board adds its case to fixtures/refboards.mjs or a rule here
 * (factory/CONTEXT.md of the app, Known traps).
 */

/** Overlap in px (or world units) that still counts as touching: anti-aliasing and rounding of the measure. */
export const TOL = 1

/**
 * Pairs the layout stacks on purpose: (a, b) → true when allowed. Each with its reason.
 * @type {Array<{why: string, test: (a: object, b: object) => boolean}>}
 */
export const ALLOWED = Object.freeze([
	{
		// a picture card and a key event show the source of their photo on the photo (job 545, §2 of the 6b handover)
		why: 'the source line of a photo lies on its own photo',
		test: (a, b) => a.kind === 'text' && b.kind === 'picture' && a.owner !== null && a.owner === b.owner && a.source === true,
	},
])

/**
 * @param {object} a box
 * @param {object} b box
 * @param {number} tol touching allowed
 * @return {boolean} they overlap by more than tol in x and in y
 */
export function overlaps(a, b, tol = TOL) {
	const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
	const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
	return ox > tol && oy > tol
}

const empty = (b) => !(b.w > 0 && b.h > 0) || ![b.x, b.y, b.w, b.h].every(Number.isFinite)
const label = (b) => `${b.kind} ${b.owner ?? '-'}${b.text !== undefined ? ' „' + String(b.text).slice(0, 40) + '“' : ''}`

/**
 * @param {object[]} boxes the boxes of one view
 * @param {{tol?: number, allowed?: object[]}} [o] tol: touching allowed; allowed: ALLOWED by default
 * @return {Array<{a: string, b: string, box: object[]}>} each pair that collides, a readable line per box
 */
export function collisions(boxes, { tol = TOL, allowed = ALLOWED } = {}) {
	const list = boxes.filter((b) => !empty(b))
	const hits = []
	for (let i = 0; i < list.length; i++) {
		for (let j = i + 1; j < list.length; j++) {
			const a = list[i]
			const b = list[j]
			if (a.kind === 'picture' && b.kind === 'picture') continue
			if (!overlaps(a, b, tol)) continue
			if (allowed.some((r) => r.test(a, b) || r.test(b, a))) continue
			hits.push({ a: label(a), b: label(b), box: [a, b].map((x) => [Math.round(x.x), Math.round(x.y), Math.round(x.w), Math.round(x.h)]) })
		}
	}
	return hits
}

/** The points of a path (commands M, L, C, Z with absolute coordinates), at most `step` apart: one list per run. */
function sampled(d, step) {
	const runs = []
	let p = null
	let from = null
	const seg = (to, len, f) => {
		const n = Math.max(1, Math.ceil(len / step))
		for (let i = 0; i <= n; i++) runs.at(-1).push(f(i / n))
		p = to
	}
	const line = (to) => {
		const a = p
		seg(to, Math.hypot(to[0] - a[0], to[1] - a[1]), (t) => [a[0] + (to[0] - a[0]) * t, a[1] + (to[1] - a[1]) * t])
	}
	for (const c of d) {
		if (c[0] === 'M') {
			p = from = [c[1], c[2]]
			runs.push([p])
		} else if (c[0] === 'L') line([c[1], c[2]])
		else if (c[0] === 'Z') line(from)
		else if (c[0] === 'C') {
			const q = [p, [c[1], c[2]], [c[3], c[4]], [c[5], c[6]]]
			const len = [1, 2, 3].reduce((s, i) => s + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]), 0)
			seg(q[3], len, (t) => [0, 1].map((k) => (1 - t) ** 3 * q[0][k] + 3 * (1 - t) ** 2 * t * q[1][k] + 3 * (1 - t) * t * t * q[2][k] + t ** 3 * q[3][k]))
		} else throw new Error('unknown path command ' + c[0])
	}
	return runs
}

/** @return {boolean} the point lies inside the path (its rule), each run closed */
function insidePath(runs, rule, x, y) {
	let wind = 0
	let cross = 0
	for (const r of runs) {
		for (let i = 0; i < r.length; i++) {
			const [x0, y0] = r[i]
			const [x1, y1] = r[(i + 1) % r.length]
			if ((y0 > y) === (y1 > y) || x >= x0 + (y - y0) * (x1 - x0) / (y1 - y0)) continue
			cross++
			wind += y1 > y0 ? 1 : -1
		}
	}
	return rule === 'evenodd' ? cross % 2 === 1 : wind !== 0
}

/**
 * (Job 782) Lines over texts (TASTE L1): every text a visible piece of a line lies on. A line is what a connector
 * draws ({owner, d, clip}, __knorke.layoutBoxes lines); a piece outside one of its clips is not drawn.
 *
 * @param {object[]} lines the lines of one view
 * @param {object[]} boxes the texts they must keep off (the same coordinates)
 * @param {{tol?: number, step?: number}} [o] tol: how deep a line may reach into a text's box; step: how finely it is sampled
 * @return {Array<{line: string, text: string, at: number[]}>} each pair, with the first such point
 */
export function linesOverTexts(lines, boxes, { tol = TOL, step = 1 } = {}) {
	const texts = boxes.filter((b) => b.kind === 'text' && !empty(b))
	const hits = []
	for (const l of lines) {
		const clips = (l.clip ?? []).map((c) => ({ rule: c.rule, runs: sampled(c.d, 4) }))
		const pts = sampled(l.d, step).flat()
		for (const b of texts) {
			const at = pts.find(([x, y]) => x > b.x + tol && x < b.x + b.w - tol && y > b.y + tol && y < b.y + b.h - tol && clips.every((c) => insidePath(c.runs, c.rule, x, y)))
			if (at) hits.push({ line: l.owner, text: label(b), at: at.map(Math.round) })
		}
	}
	return hits
}

/**
 * Marks the source line of each photo (ALLOWED): a text of the same owner as a picture whose text is the owner's
 * data.src.
 *
 * @param {object[]} boxes the boxes (world or screen)
 * @param {Map<string, object>} items the items by id (itemMap)
 * @return {object[]} the same boxes, a source line with source: true
 */
export function markSources(boxes, items) {
	return boxes.map((b) => {
		const src = b.owner ? items.get(b.owner)?.data?.src : null
		return b.kind === 'text' && typeof src === 'string' && src !== '' && (src.startsWith(b.text.replace(/…$/, '')) || b.text === src) ? { ...b, source: true } : b
	})
}

/**
 * Page function (page.evaluate): the boxes of the texts and pictures inside the elements of a selector, in page px.
 * A text is each line of a text node (Range.getClientRects), cut to every ancestor below the root that clips
 * (overflow other than visible) and left out when invisible; a picture an <img>, a <canvas> or an element with a
 * background image set inline (a photo; icons come from the stylesheet). owner: the closest data-knorke-layout-owner, data-knorke-timeview-event or data-knorke-item.
 *
 * @param {string} sel the root elements
 * @return {object[]} boxes
 */
export function domBoxes(sel) {
	const out = []
	for (const root of document.querySelectorAll(sel)) {
		const ownerOf = (el) => {
			const o = el.closest('[data-knorke-layout-owner],[data-knorke-timeview-event],[data-knorke-item]')
			if (!o || !root.contains(o)) return null
			return o.getAttribute('data-knorke-layout-owner') ?? o.getAttribute('data-knorke-timeview-event') ?? o.getAttribute('data-knorke-item')
		}
		const visible = (el) => {
			for (let e = el; e && e !== document.body; e = e.parentElement) {
				const s = getComputedStyle(e)
				if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false
			}
			return true
		}
		const clipOf = (el, r) => {
			let x0 = r.left
			let y0 = r.top
			let x1 = r.right
			let y1 = r.bottom
			for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
				const s = getComputedStyle(e)
				if (s.overflowX !== 'visible' || s.overflowY !== 'visible') {
					const c = e.getBoundingClientRect()
					if (s.overflowX !== 'visible') {
						x0 = Math.max(x0, c.left)
						x1 = Math.min(x1, c.right)
					}
					if (s.overflowY !== 'visible') {
						y0 = Math.max(y0, c.top)
						y1 = Math.min(y1, c.bottom)
					}
				}
			}
			return x1 - x0 > 0 && y1 - y0 > 0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null
		}
		const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
		for (let n = walker.nextNode(); n; n = walker.nextNode()) {
			const text = n.textContent.trim()
			if (text === '' || !visible(n.parentElement)) continue
			const range = document.createRange()
			range.selectNodeContents(n)
			// one text node can give overlapping rects of one line (an ellipsis: the cut text and the whole): their union
			const parts = []
			for (const r of range.getClientRects()) {
				const b = clipOf(n.parentElement, r)
				if (!b) continue
				const same = parts.find((q) => q.x < b.x + b.w && b.x < q.x + q.w && q.y < b.y + b.h && b.y < q.y + q.h)
				if (!same) {
					parts.push(b)
					continue
				}
				const x1 = Math.max(same.x + same.w, b.x + b.w)
				const y1 = Math.max(same.y + same.h, b.y + b.h)
				same.x = Math.min(same.x, b.x)
				same.y = Math.min(same.y, b.y)
				same.w = x1 - same.x
				same.h = y1 - same.y
			}
			for (const b of parts) out.push({ owner: ownerOf(n.parentElement), kind: 'text', ...b, text })
		}
		for (const el of root.querySelectorAll('img, canvas, [style*="background-image"]')) {
			if (el.tagName !== 'IMG' && el.tagName !== 'CANVAS' && !/url\(/.test(getComputedStyle(el).backgroundImage)) continue
			if (!visible(el)) continue
			const b = clipOf(el, el.getBoundingClientRect())
			if (b) out.push({ owner: ownerOf(el), kind: 'picture', ...b })
		}
	}
	return out
}

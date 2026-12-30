/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Factory job 635) Export with uncut texts, the parts without the
 * renderer's state.
 *
 * - The texts in scope: a builder marks a text node of a note, a shape, a
 *   pad's title, a frame's title, an event's card or label, a period's name,
 *   a bar's or a milestone's texts, a plan's row names (job 774) with the
 *   attribute uncut (markUncut); only these are counted and drawn uncut.
 *   Other lanes' names, column and axis names, legends,
 *   tables, text items, AI cards and connector labels are not.
 * - isCutText: a Konva.Text whose drawn lines (textArr) do not hold its whole
 *   text (Konva appended "…" or left lines out); a rich shape
 *   (nodes/richText.js) whose layout is cut. cutTexts: the marked texts of a
 *   node tree that are cut.
 * - naturalHeight: the height a Konva.Text needs at its width when it wraps
 *   at words without a height (the rich shape: its layout's height).
 * - uncutText (builders, ctx.uncut): the attributes of a text drawn uncut:
 *   wrapped at words, no "…", as high as its text needs (at least as high as
 *   given). Without ctx.uncut the attributes as given.
 * - EXPORT_TEXTS: the choices of the dialog ('seen', 'uncut'); the stored
 *   choice (localStorage knorke.exportUncut) as it is read.
 */

/** The choices of the dialog, in its order. */
export const EXPORT_TEXTS = Object.freeze(['seen', 'uncut'])
/** The largest size an item grows to (world units; Lanes::MAX_H). */
export const UNCUT_MAX = 100000

/**
 * @param {unknown} v a stored value
 * @return {'seen'|'uncut'} the choice it means ('seen' for anything else)
 */
export function exportTextsChoice(v) {
	return v === 'uncut' ? 'uncut' : 'seen'
}

/**
 * Marks a text node as one in scope of the uncut export.
 *
 * @param {object} node Konva.Text or rich shape
 * @return {object} the node
 */
export function markUncut(node) {
	return setMark(node, 'uncut', true)
}

/**
 * Sets an attribute of a node (Konva's setAttr, or attrs of a node without it).
 *
 * @param {object} node a node
 * @param {string} key attribute
 * @param {unknown} value value
 * @return {object} the node
 */
export function setMark(node, key, value) {
	if (typeof node?.setAttr === 'function') node.setAttr(key, value)
	else if (node?.attrs) node.attrs[key] = value
	return node
}

/**
 * @param {string} s a text
 * @return {string} it without white space
 */
function bare(s) {
	return String(s ?? '').replace(/\s+/g, '')
}

/**
 * @param {object} node Konva.Text or rich shape
 * @param {(text: string, font: string) => number} [measure] width of a text in a CSS font (the rich shape)
 * @param {Function} [richLayout] nodes/richText.js richLayout (the rich shape)
 * @return {boolean} its text is drawn cut ("…" or lines left out)
 */
export function isCutText(node, measure = null, richLayout = null) {
	if (!node) return false
	if (node.getAttr?.('rich') === true) {
		if (!measure || !richLayout) return false
		return richLayout(node, measure).cut === true
	}
	const arr = node.textArr
	if (!Array.isArray(arr)) return false
	const want = bare(node.text?.())
	if (want === '') return false
	return bare(arr.map((l) => l.text).join('')) !== want
}

/**
 * @param {object} root a Konva node (group)
 * @param {(text: string, font: string) => number} [measure] see isCutText
 * @param {Function} [richLayout] see isCutText
 * @return {object[]} its marked text nodes (root included) that are cut, and the nodes the builders marked as showing a
 *   text cut (uncutCut)
 */
export function cutTexts(root, measure = null, richLayout = null) {
	const out = []
	const visit = (n) => {
		if (!n) return
		// (a period's label or a bar without its name: the builder says so, uncutCut)
		if (n.getAttr?.('uncutCut') === true || (n.getAttr?.('uncut') === true && isCutText(n, measure, richLayout))) out.push(n)
		const kids = typeof n.getChildren === 'function' ? n.getChildren() : null
		if (kids) for (const k of kids) visit(k)
	}
	visit(root)
	return out
}

/**
 * @param {Function} Text Konva.Text
 * @param {object} attrs its attributes
 * @return {number} the height the text needs at attrs.width, wrapped at words, without "…"
 */
export function naturalHeight(Text, attrs) {
	const t = new Text({ ...attrs, height: undefined, wrap: 'word', ellipsis: false })
	const h = t.height()
	t.destroy()
	return h
}

/**
 * (Builders) A text's attributes as an export with uncut texts draws it (see the file comment).
 *
 * @param {object} ctx builder context (Text; uncut)
 * @param {object} attrs the text's attributes (width, height, text, font …)
 * @return {object} the attributes to draw it with; marked (uncut) either way
 */
export function uncutText(ctx, attrs) {
	if (ctx?.uncut !== true || typeof ctx.Text !== 'function') return { ...attrs, uncut: true }
	const h = naturalHeight(ctx.Text, attrs)
	const given = Number.isFinite(attrs.height) ? attrs.height : 0
	return { ...attrs, wrap: 'word', ellipsis: false, height: Math.max(given, Math.ceil(h)), uncut: true }
}

/**
 * (Builders) How much higher a text drawn uncut is than given.
 *
 * @param {object} ctx builder context
 * @param {object} attrs the text's attributes as given
 * @return {number} ≥ 0; 0 without ctx.uncut
 */
export function uncutExtra(ctx, attrs) {
	if (ctx?.uncut !== true) return 0
	const given = Number.isFinite(attrs.height) ? attrs.height : 0
	return Math.max(0, uncutText(ctx, attrs).height - given)
}

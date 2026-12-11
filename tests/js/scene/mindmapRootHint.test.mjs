/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 608: the root of a mind map or org chart without text shows
 * a grey placeholder.
 * - AK1 mind map (both, right): "Central topic", grey, regular, centred in the root
 * - AK2 org and tree: "Name", centred in the area beside the band
 * - AK3 only an empty root; an update brings and removes it
 * - AK4 hidden with the root's editor; none at level 1
 * - AK5 a text too wide gets a smaller font, never below 11; the layout stays
 * - AK6 none in an export (ctx.hints false)
 */
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { MM_HINT_MIN_FONT, MM_HINT_PAD, mindmap as spec, rootHint } from '../../../src/scene/nodes/mindmap.js'
import { MM_CARD_BAND, MM_FONT, bucketOf, estimateNodeSize, mindmapLayout } from '../../../src/model/mindmap.js'
import { LINE_HEIGHT, MM_HINT_COLOR } from '../../../src/model/tokens.js'

const ID = '01JA00000000000000000000M1'
const R = 'n00000000'
const A = 'n10000000'

class Node {
	constructor(a = {}) { this.attrs = { ...a }; this.gone = false }
	setAttrs(a) { Object.assign(this.attrs, a) }
	visible(v) { this.attrs.visible = v }
	transformsEnabled() {}
	add() {}
	moveToTop() {}
	destroy() { this.gone = true }
}
const ctxOf = (extra = {}) => ({ Group: class extends Node {}, Rect: class extends Node {}, Text: class extends Node {}, Shape: class extends Node {}, Line: class extends Node {}, shadows: true, ...extra })

/** a mind map: root text, optionally a child (its text) */
function mm(rootText, style = {}, child = null) {
	const nodes = { [bucketOf(R)]: { [R]: { o: 'i0' } } }
	const texts = {}
	if (rootText) texts[bucketOf(R)] = { [R]: rootText }
	if (child !== null) {
		nodes[bucketOf(A)] = { ...(nodes[bucketOf(A)] ?? {}), [A]: { o: 'i0', p: R } }
		if (child) texts[bucketOf(A)] = { ...(texts[bucketOf(A)] ?? {}), [A]: child }
	}
	const it = { id: ID, t: 'mindmap', x: 0, y: 0, w: 0, h: 0, r: 0, z: 'a5', parent: null, data: { nodes, texts }, style }
	const l = mindmapLayout(it)
	return { ...it, w: l.w, h: l.h }
}
const build = (it, ctx = ctxOf(), level = 0, hidden = false) => spec.build(ctx, it, { x: 0, y: 0, w: it.w, h: it.h, r: 0 }, level, hidden)

describe('job 608: the placeholder of an empty root', () => {
	test('AK1: a mind map shows "Central topic" grey, regular, centred in its root (both and right)', () => {
		for (const layout of ['both', 'right']) {
			const e = build(mm('', layout === 'right' ? { layout } : {}))
			assert.deepEqual([...e.parts.texts.keys()], [R + ':h'], layout)
			const a = e.parts.texts.get(R + ':h').attrs
			const n = e.layout.byKey.get(R)
			assert.deepEqual([a.text, a.fill, a.fontStyle, a.align, a.wrap, a.visible], ['Central topic', MM_HINT_COLOR, 'normal', 'center', 'none', true], layout)
			assert.equal(MM_HINT_COLOR, '#6b6b6b')
			assert.equal(a.x - n.x, n.x + n.w - (a.x + a.width), 'same room left and right')
			assert.ok(a.x >= n.x + MM_HINT_PAD && a.width > 0)
			const th = a.fontSize * LINE_HEIGHT
			assert.ok(Math.abs((a.y - n.y) - (n.y + n.h - (a.y + th))) < 1e-9, 'same room above and below')
			assert.ok(a.y >= n.y && a.y + th <= n.y + n.h, 'inside the root')
			assert.equal(a.listening, false)
		}
	})

	test('AK2: org and tree show "Name" in the area beside the band', () => {
		for (const layout of ['org', 'tree']) {
			const e = build(mm('', { layout }))
			const a = e.parts.texts.get(R + ':h').attrs
			const n = e.layout.byKey.get(R)
			assert.equal(a.text, 'Name', layout)
			assert.equal(a.fontSize, MM_FONT, layout + ': fits at 16')
			const [bl, bt] = layout === 'tree' ? [MM_CARD_BAND, 0] : [0, MM_CARD_BAND]
			assert.equal(a.x, n.x + bl + MM_HINT_PAD, layout)
			assert.equal(a.width, n.w - bl - 2 * MM_HINT_PAD, layout)
			const th = a.fontSize * LINE_HEIGHT
			assert.ok(Math.abs((a.y - (n.y + bt)) - (n.y + n.h - (a.y + th))) < 1e-9, layout + ': centred below the band')
		}
	})

	test('AK3: only a root without text; an update brings and removes it; an empty child has none', () => {
		const ctx = ctxOf()
		assert.deepEqual([...build(mm('Thema'), ctx).parts.texts.keys()], [R])
		const empty = mm('', {}, '')
		const e = build(empty, ctx)
		assert.deepEqual([...e.parts.texts.keys()], [R + ':h'], 'the empty child has no placeholder')
		const hint = e.parts.texts.get(R + ':h')
		const full = mm('Thema', {}, '')
		assert.equal(spec.update(ctx, e, full, { x: 0, y: 0, w: full.w, h: full.h, r: 0 }, new Set(['data'])), false)
		assert.deepEqual([...e.parts.texts.keys()], [R])
		assert.equal(hint.gone, true)
		spec.update(ctx, e, empty, { x: 0, y: 0, w: empty.w, h: empty.h, r: 0 }, new Set(['data']))
		assert.deepEqual([...e.parts.texts.keys()], [R + ':h'])
	})

	test('AK4: hidden while the editor of the root is open, back when it closes; none at level 1', () => {
		const it = mm('', {}, 'Kind')
		const e = build(it, ctxOf(), 0, R)
		const hint = e.parts.texts.get(R + ':h')
		assert.equal(hint.attrs.visible, false, 'built with the editor open')
		spec.setTextHidden(e, false)
		assert.equal(hint.attrs.visible, true)
		spec.setTextHidden(e, A)
		assert.equal(hint.attrs.visible, true, 'the editor of another node')
		assert.equal(e.parts.texts.get(A).attrs.visible, false)
		spec.setTextHidden(e, R)
		assert.equal(hint.attrs.visible, false)
		assert.equal(build(it, ctxOf(), 1).parts.texts.size, 0, 'level 1')
		const ctx = ctxOf()
		const f = build(it, ctx)
		spec.setLod(ctx, f, it, null, 1)
		assert.equal(f.parts.texts.size, 0)
		spec.setLod(ctx, f, it, null, 0)
		assert.ok(f.parts.texts.has(R + ':h'))
	})

	test('AK5: a text too wide for the box gets a smaller font, at least 11, and the layout stays as it is', () => {
		// 10.4 per character at 16: "Central topic" is 135 wide, the root holds 120 − 16
		const wide = (text, maxW, size) => ({ w: Math.min(maxW, Array.from(text).length * size * 0.65), h: size * LINE_HEIGHT })
		const it = mm('')
		const plain = mindmapLayout(it, wide).byKey.get(R)
		const e = build(it, ctxOf({ measureNode: wide }))
		const n = e.layout.byKey.get(R)
		assert.deepEqual([n.w, n.h, n.x, n.y], [plain.w, plain.h, plain.x, plain.y], 'the root keeps its size')
		const a = e.parts.texts.get(R + ':h').attrs
		assert.ok(a.fontSize < MM_FONT && a.fontSize >= MM_HINT_MIN_FONT, 'font ' + a.fontSize)
		assert.equal(a.width, n.w - 2 * MM_HINT_PAD)
		assert.ok(wide(a.text, 1e4, a.fontSize).w <= a.width, 'fits in one line')
		assert.equal(a.ellipsis, true)
		// far too wide: the floor
		const huge = (text, maxW, size) => ({ w: Array.from(text).length * size * 3, h: size * LINE_HEIGHT })
		assert.equal(rootHint({ measureNode: huge }, n).fontSize, MM_HINT_MIN_FONT)
		// without the renderer's measurement: the estimate
		assert.equal(rootHint({}, n).fontSize, Math.min(MM_FONT, Math.max(MM_HINT_MIN_FONT, Math.floor(MM_FONT * (n.w - 2 * MM_HINT_PAD) / estimateNodeSize('Central topic', 1e4, MM_FONT, false).w))))
	})

	test('AK6: an export (ctx.hints false) builds no placeholder', () => {
		for (const style of [{}, { layout: 'org' }]) {
			assert.equal(build(mm('', style), ctxOf({ hints: false })).parts.texts.size, 0)
			assert.equal(build(mm('', style), ctxOf()).parts.texts.size, 1)
		}
	})
})

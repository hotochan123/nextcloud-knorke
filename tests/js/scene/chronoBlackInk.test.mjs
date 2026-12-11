/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 560: a key event of the category "Black" on the board draws its
 * date, title, text and symbol in white on its black card (bigCardInk, as the
 * vertical view since job 555); every other key event keeps its dark text and
 * its symbol in the strong tone; a card of "Black" stays white with dark text.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CH_CAT_COLORS } from '../../../src/model/chrono.js'
import { layoutOps } from '../../../src/model/chronoFrame.js'
import { NO_CAT, chronoViews } from '../../../src/model/chronoView.js'
import { applyPatch } from '../../../src/model/paths.js'
import { PALETTE, contrastRatio } from '../../../src/model/tokens.js'
import { PLAN_INK, PLAN_MUTED } from '../../../src/scene/nodes/planParts.js'
import { shape as shapeSpec } from '../../../src/scene/nodes/shape.js'

const T = '2026-12-08'

class Node {
	constructor(a = {}) {
		this.attrs = { ...a }
		this.kids = []
		this.className = new.target.name
	}

	setAttrs(a) { Object.assign(this.attrs, a) }
	visible(v) { this.attrs.visible = v }
	getAttr(k) { return this.attrs[k] }
	transformsEnabled() {}
	add(...k) { this.kids.push(...k) }
	destroy() {}
}
class Group extends Node {}
class Rect extends Node {}
class Text extends Node {}
class Shape extends Node {}
const ctx = { Group, Rect, Text, Shape }

function all(n, out = []) {
	for (const k of n?.kids ?? []) {
		out.push(k)
		all(k, out)
	}
	return out
}

function modelOf(items) {
	const map = new Map(items.map((i) => [i.id, i]))
	return {
		items,
		has: (id) => map.has(id),
		get: (id) => map.get(id),
		childrenOf: (id) => items.filter((i) => i.parent === id).map((i) => i.id),
		abs: (id) => ({ ...map.get(id), r: 0 }),
	}
}

const CATS = [...CH_CAT_COLORS.map((key) => ({ id: key, name: key, color: key }))]
const frame = { id: 'f', t: 'frame', x: 0, y: 0, w: 96 + 60 * 80, h: 420, parent: null, data: { title: 'Ink', ch: { start: '1960', unit: 'year', scale: 'even', v: 2, cats: CATS } }, style: { fill: '#ffffff' } }
const ev = (id, at, data) => ({ id, t: 'shape', x: 0, y: 0, w: 160, h: 120, parent: 'f', data: { kind: 'chEvent', at, side: 'above', text: 'Titel\nZweite Zeile', ...data }, style: {} })

/** Each event laid out and built as the board builds it: its texts' fills, its card's fill and its symbol's fill. */
function built(events) {
	const items = [frame, ...events]
	const r = layoutOps(modelOf(items), 'f', { today: T })
	const after = structuredClone(items)
	for (const op of r.ops ?? []) applyPatch(after.find((i) => i.id === op.id), op.p)
	const m = modelOf(after)
	const views = chronoViews(m, 'f', { today: T, lang: 'de' })
	const out = new Map()
	for (const e of events) {
		const v = views.items.get(e.id)
		const n = shapeSpec.build(ctx, m.get(e.id), { ...m.abs(e.id), plan: v }, 0, false)
		const nodes = all(n.root)
		const body = nodes.find((k) => k.className === 'Shape' && k.attrs.strokeWidth === 1 && k.attrs.fill !== undefined)
		const symbol = nodes.find((k) => k.className === 'Shape' && k.attrs.fill !== undefined && k.attrs.stroke === undefined)
		out.set(e.id, { view: v, body: body.attrs.fill, symbol: symbol.attrs.fill, texts: nodes.filter((k) => k.className === 'Text').map((k) => [k.attrs.text, k.attrs.fill]) })
	}
	return out
}

test('AK1: a key event of "Black" draws date, title, text and symbol in white on its black card', () => {
	const b = built([ev('k', '1970', { evKind: 'big', cat: 'schwarz' })]).get('k')
	assert.equal(b.view.ek, 'big')
	assert.equal(b.body, '#191b1d', 'the card in the black tone')
	assert.equal(b.texts.length, 3, 'date, title, text')
	for (const [t, fill] of b.texts) assert.equal(fill, '#ffffff', t)
	assert.equal(b.symbol, '#ffffff', 'the symbol')
	assert.ok(contrastRatio('#ffffff', b.body) >= 4.5)
})

test('AK2: a key event of every other category and without one keeps dark text, its symbol in the strong tone, at least 4.5 : 1', () => {
	const others = CH_CAT_COLORS.filter((k) => k !== 'schwarz')
	const events = [...others.map((key, i) => ev('k' + i, String(1961 + 3 * i), { evKind: 'big', cat: key })), ev('none', '2015', { evKind: 'big' })]
	const res = built(events)
	others.forEach((key, i) => {
		const b = res.get('k' + i)
		const { light } = PALETTE.find((p) => p.key === key)
		assert.equal(b.body, light, key)
		assert.deepEqual(b.texts.map((x) => x[1]), [PLAN_INK, PLAN_INK, PLAN_INK], key)
		assert.equal(b.symbol, b.view.strong, key)
		assert.ok(contrastRatio(PLAN_INK, light) >= 4.5, key)
	})
	const n = res.get('none')
	assert.equal(n.body, NO_CAT.light)
	assert.deepEqual(n.texts.map((x) => x[1]), [PLAN_INK, PLAN_INK, PLAN_INK])
	assert.equal(n.symbol, NO_CAT.strong)
})

test('AK3: a card of "Black" stays white with a dark title and a muted date', () => {
	const b = built([ev('c', '1970', { evKind: 'card', cat: 'schwarz', text: 'Titel' })]).get('c')
	assert.equal(b.body, '#ffffff')
	assert.deepEqual(b.texts.map((x) => x[1]), [PLAN_MUTED, PLAN_INK])
	assert.equal(b.symbol, '#191b1d')
})

test('round 2: the editor on a key event of "Black" types in white; on any other event it keeps the text colour', async () => {
	const { eventCardInk } = await import('../../../src/model/chronoView.js')
	const items = [frame, ev('k', '1970', { evKind: 'big', cat: 'schwarz' }), ev('o', '1975', { evKind: 'big', cat: 'koralle' }),
		ev('n', '1980', { evKind: 'big' }), ev('c', '1985', { evKind: 'card', cat: 'schwarz' }), { id: 'x', t: 'shape', x: 0, y: 0, w: 10, h: 10, parent: null, data: { kind: 'rect' }, style: {} }]
	const m = modelOf(items)
	assert.equal(eventCardInk(m, 'k'), '#ffffff')
	assert.equal(eventCardInk(m, 'o'), '#191b1d')
	assert.equal(eventCardInk(m, 'n'), '#191b1d')
	assert.equal(eventCardInk(m, 'c'), null, 'a card is white: no ink of its own')
	assert.equal(eventCardInk(m, 'x'), null)
	assert.equal(eventCardInk(m, 'missing'), null)
	// the shape editor's layout takes it only when it is white, else the item's text colour as before
	const fs = await import('node:fs')
	const src = fs.readFileSync(new URL('../../../src/scene/SceneManager.js', import.meta.url), 'utf8')
	assert.match(src, /const ink = eventCardInk\(this\.#model, it\.id\)\n[\s\S]{0,600}color: ink === '#ffffff' \? ink : b\.color,/)
})

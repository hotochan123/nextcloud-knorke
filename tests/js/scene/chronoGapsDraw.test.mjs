/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 620: the squeezed gaps of a "With magnifier" chronology as the view carries them and as the board
 * draws them (dashed borders, the break sign on the line, the label), and the overview at a small zoom.
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { xOf } from '../../../src/model/chrono.js'
import { GAP_W, layoutOps, lineYOf } from '../../../src/model/chronoFrame.js'
import { chronoViews } from '../../../src/model/chronoView.js'
import { sectionsOf, stripClasses, zoomAxis } from '../../../src/model/chronoZoom.js'
import { applyPatch } from '../../../src/model/paths.js'
import { buildChrono } from '../../../src/scene/nodes/frame.js'

const TODAY = '2026-12-10'
const ID = 'f0000001'

class Node {
	constructor(attrs = {}) {
		this.attrs = attrs
		this.kids = []
	}

	add(...k) {
		this.kids.push(...k)
		return this
	}

	visible() {}
}
class Group extends Node {}
class Rect extends Node {}
class Text extends Node {}
class Shape extends Node {}
const ctx = { Group, Rect, Text, Shape }

function modelOf(items) {
	const map = new Map(items.map((i) => [i.id, i]))
	return { items, has: (id) => map.has(id), get: (id) => map.get(id), childrenOf: (id) => items.filter((i) => i.parent === id).map((i) => i.id), abs: (id) => ({ ...map.get(id), r: 0 }) }
}

const event = (id, at) => ({ id, t: 'shape', x: 0, y: 0, w: 160, h: 72, r: 0, z: 'b' + id, parent: ID, data: { kind: 'chEvent', at, side: 'above', text: 'E ' + at }, style: {}, group: null, lock: null })

/** Events 1950 and 1990 on a year line from 1940, laid even, then switched to the scale. */
function board(scale = 'lens') {
	const items = [{ id: ID, t: 'frame', x: 0, y: 0, w: 2 * 48 + 60 * 80, h: 420, r: 0, z: 'a0', parent: null, data: { title: 'T', ch: { start: '1940', unit: 'year', scale: 'even', v: 2 } }, style: {}, group: null, lock: null }, event('e1', '1950'), event('e2', '1990')]
	for (const o of [{}, scale === 'even' ? null : { ch: { start: '1940', unit: 'year', scale, v: 2 } }]) {
		if (o === null) continue
		const r = layoutOps(modelOf(items), ID, { today: TODAY, ...o })
		assert.equal(r.error, undefined)
		for (const op of r.ops) applyPatch(items.find((i) => i.id === op.id), op.p)
	}
	const m = modelOf(items)
	const f = m.get(ID)
	const v = chronoViews(m, ID, { today: TODAY, lang: 'en' }).items.get(ID)
	return { items, m, f, v }
}

function nodes(n, out = []) {
	out.push(n)
	for (const k of n.kids ?? []) nodes(k, out)
	return out
}

function segments(shape) {
	const segs = []
	let at = null
	const c = { beginPath() {}, moveTo(x, y) { at = { x, y } }, lineTo(x, y) { segs.push([at, { x, y }]); at = { x, y } }, strokeShape() {}, fillShape() {}, arc() {}, setAttr() {}, fillText() {} }
	shape.attrs.sceneFunc(c, shape)
	return segs
}

describe('job 620: a squeezed gap in the view and on the board', () => {
	test('AK8 the view carries x0, x1 (96 apart) and "40 years later"; none on an even line', () => {
		const { v, f } = board()
		assert.equal(v.gaps.length, 1)
		const g = v.gaps[0]
		assert.deepEqual([g.a, g.b, g.text], ['1952', '1988', '40 years later'])
		assert.ok(Math.abs(g.x1 - g.x0 - GAP_W) < 1e-6)
		assert.equal(Math.round(g.x0), Math.round(xOf(v.line, '1952', f.w, TODAY)))
		assert.deepEqual(board('even').v.gaps, [])
	})

	test('AK8 the board draws two dashed borders that leave the line free, the break sign on the line and the label over it', () => {
		const { v, f } = board()
		const out = {}
		const all = nodes(buildChrono(ctx, f, f.w, f.h, TODAY, [], v, out))
		const y = lineYOf(f.data, f.h)
		const g = v.gaps[0]
		const border = all.find((n) => n.attrs.name === 'knorke-gap-border')
		assert.deepEqual([border.attrs.dash, border.attrs.strokeWidth, border.attrs.strokeScaleEnabled], [[4, 4], 1, false])
		const segs = segments(border)
		assert.equal(segs.length, 4)
		assert.deepEqual([...new Set(segs.map(([p]) => p.x))], [g.x0, g.x1])
		for (const [p, q] of segs) assert.ok(Math.max(p.y, q.y) <= y - 22 || Math.min(p.y, q.y) >= y + 22)
		const breaks = all.filter((n) => n.attrs.name === 'knorke-gap-break')
		assert.equal(breaks.length, 1)
		const bs = segments(breaks[0])
		assert.equal(bs.length, 2)
		for (const [p, q] of bs) {
			assert.deepEqual([Math.min(p.y, q.y), Math.max(p.y, q.y)], [y - 6, y + 6])
			assert.ok(Math.abs((p.x + q.x) / 2 - (g.x0 + g.x1) / 2) <= 4)
		}
		const texts = all.filter((n) => n.attrs.name === 'knorke-gap-text')
		assert.deepEqual(texts.map((n) => n.attrs.text), ['40 years later'])
		const t = texts[0].attrs
		assert.ok(Math.abs(t.x + t.width / 2 - (g.x0 + g.x1) / 2) < 0.01, 'centred over the gap')
		assert.ok(t.y + t.height < y - 14 && t.y > y - 64, 'between the line and the cards')
		// (round 1) on a white ground that covers the borders behind it, wider than the text
		const plate = all.find((n) => n.attrs.name === 'knorke-gap-plate')
		assert.equal(plate.attrs.fill, '#ffffff')
		assert.ok(plate.attrs.x <= t.x && plate.attrs.x + plate.attrs.width >= t.x + t.width && plate.attrs.y <= t.y && plate.attrs.y + plate.attrs.height >= t.y + t.height)
		assert.ok(all.indexOf(plate) > all.indexOf(border) && all.indexOf(plate) < all.indexOf(texts[0]), 'over the borders, under the text')
		// no grey area, and nothing of a gap on an even line
		assert.equal(all.filter((n) => n.attrs.name === 'knorke-lens').length, 0)
		const e = board('even')
		assert.equal(nodes(buildChrono(ctx, e.f, e.f.w, e.f.h, TODAY, [], e.v, {})).filter((n) => String(n.attrs.name).startsWith('knorke-gap')).length, 0)
	})

	test('AK9 the overview at a small zoom: the points at their squeezed x, no label of the axis and no class of density inside the gap', () => {
		const { v, f } = board()
		const g = v.gaps[0]
		const p = v.points.find((q) => q.id === 'e2')
		assert.equal(Math.round(p.x), Math.round(xOf(v.line, '1990', f.w, TODAY)))
		assert.equal(Math.round(p.x), 48 + 12 * 80 + GAP_W + 2 * 80)
		const secs = sectionsOf(v.line, f.w, TODAY)
		assert.deepEqual(secs.filter((s) => s.gap).map((s) => [s.a, s.b]), [['1952', '1988']])
		for (const s of [0.5, 0.3, 0.1]) {
			const axis = zoomAxis(v.line, f.w, s, TODAY, 'en')
			assert.ok(axis.length > 0)
			assert.ok(axis.every((t) => !(t.x > g.x0 + 1e-6 && t.x < g.x1 - 1e-6)), 'axis at ' + s)
			// (round 1) the date where the gap starts is a mark of the axis (shown while it has room)
			if (s === 0.5) assert.ok(axis.some((t) => t.text === '1952' && Math.abs(t.x - g.x0) < 1e-6), 'the gap\'s start at ' + s)
			const bins = stripClasses(v.line, f.w, s, TODAY)
			assert.ok(bins.every((b) => !(b.x0 >= g.x0 - 1e-6 && b.x1 <= g.x1 + 1e-6 && b.x1 - b.x0 < g.x1 - g.x0 - 1e-6) || b.x1 <= g.x0 + 1e-6 || b.x0 >= g.x1 - 1e-6), 'strip at ' + s)
			const over = v.overview(s)
			assert.ok(over.bins.every((b) => b.x1 <= g.x0 + 1e-6 || b.x0 >= g.x1 - 1e-6))
		}
	})
})

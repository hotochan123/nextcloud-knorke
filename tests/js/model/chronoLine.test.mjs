/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 564 (the line of a chronology off the middle, data.chLine):
 * - AK3: the line stays in the world when the frame grows below or shrinks above; a note stays inside and in its
 *   world place; the inverse restores the frame's box and data.chLine
 * - AK4: a frame of the least height keeps its line in the middle (no data.chLine)
 * - AK5: lineYOf, and the readers of the line (chronoViews, lineOf, lineSpot) follow data.chLine
 * - AK7: an older client: data.ch stays as it was, a height laid without data.chLine puts the line in the middle
 * (the height of the test boards: tests/js/scene/chrono6b6.test.mjs; the form: chrono-golden.json "frames")
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { checkChrono } from '../../../src/model/chrono.js'
import { CH_H_MAX, TOP_PLAIN, checkChLine, isChrono, layoutOps, lineYOf } from '../../../src/model/chronoFrame.js'
import { chronoViews } from '../../../src/model/chronoView.js'
import { lineOf, lineSpot } from '../../../src/model/chronoEdit.js'
import { applyPatch } from '../../../src/model/paths.js'

const TODAY = '2026-12-07'
const ch = { start: '2000', unit: 'year', scale: 'even', v: 2 }
const frame = (o = {}) => ({ id: 'f', t: 'frame', x: 0, y: 0, w: 96 + 12 * 80, h: 360, r: 0, z: 'a0', parent: null, data: { title: 'T', ch }, style: {}, ...o })
const event = (id, at, side) => ({ id, t: 'shape', x: 0, y: 0, w: 184, h: 142, r: 0, z: 'b' + id, parent: 'f', data: { kind: 'chEvent', at, side, text: id }, style: {} })
const bracket = (id, from, to) => ({ id, t: 'shape', x: 0, y: 0, w: 100, h: 20, r: 0, z: 'c' + id, parent: 'f', data: { kind: 'chPeriod', from, to, text: id, display: 'bracket' }, style: {} })
const note = (y) => ({ id: 'n', t: 'sticky', x: 100, y, w: 100, h: 100, r: 0, z: 'n', parent: 'f', data: {}, style: {} })
/** Ten overlapping brackets: ten rows under the years. */
const brackets = (n = 10) => Array.from({ length: n }, (_, i) => bracket('q' + i, '2001', String(2009 - (i % 3))))

function modelOf(items) {
	const map = new Map(items.map((i) => [i.id, i]))
	return { items, has: (id) => map.has(id), get: (id) => map.get(id), childrenOf: (id) => items.filter((i) => i.parent === id).map((i) => i.id), abs: (id) => ({ ...map.get(id), r: 0 }) }
}

/** Lays the chronology out (as its next change does) and applies it to a copy of the items, without the dropped. */
function laid(items, o = {}) {
	const r = layoutOps(modelOf(items), 'f', { today: TODAY, ...o })
	assert.ok(!r.error, String(r.error))
	const after = structuredClone(items).filter((i) => !o.drop?.has(i.id))
	for (const op of r.ops) applyPatch(after.find((i) => i.id === op.id), op.p)
	return { r, after, f: after.find((i) => i.id === 'f') }
}

/** Undoes a layout (the dropped come back as they were). */
function undone(before, r) {
	const back = structuredClone(before)
	const now = new Map(r.ops.map((op) => [op.id, op]))
	for (const op of r.inverse) {
		const it = back.find((i) => i.id === op.id)
		applyPatch(it, now.get(op.id).p)
		applyPatch(it, op.p)
	}
	return back
}

const worldLine = (f) => f.y + lineYOf(f.data, f.h)

describe('job 564 AK5: lineYOf', () => {
	test('data.chLine.y while it was laid for the frame\'s height, else the middle', () => {
		assert.equal(lineYOf({ ch, chLine: { y: 285, h: 499 } }, 499), 285)
		assert.equal(lineYOf({ ch, chLine: { y: 285, h: 499 } }, 600), 300, 'another height (an older client laid it): the middle')
		assert.equal(lineYOf({ ch }, 499), 249.5, 'none: the middle')
		assert.equal(lineYOf({ ch, chLine: null }, 420), 210)
		assert.equal(lineYOf({ ch, chLine: { y: 0, h: 420 } }, 420), 210, 'invalid: the middle')
		assert.equal(lineYOf({ ch, chLine: { y: '100', h: 420 } }, 420), 210)
		assert.equal(lineYOf(null, 420), 210)
	})

	test('checkChLine: exactly y and h, whole, 1 ≤ y < h ≤ CH_H_MAX', () => {
		assert.ok(checkChLine({ y: 1, h: 2 }) && checkChLine({ h: CH_H_MAX, y: CH_H_MAX - 1 }))
		for (const v of [{ y: 0, h: 2 }, { y: 2, h: 2 }, { y: 1, h: CH_H_MAX + 1 }, { y: 1.5, h: 9 }, { y: 1 }, [1, 2], 3, null, { y: 1, h: 9, x: 0 }]) {
			assert.equal(checkChLine(v), false, JSON.stringify(v))
		}
	})
})

describe('job 564 AK5: the readers of the line', () => {
	const m = new SceneModel()
	m.load([frame({ x: 40, y: 100, h: 499, data: { title: 'T', ch, chLine: { y: 285, h: 499 } } })])

	test('chronoViews, lineOf and the zone on the line follow data.chLine', () => {
		assert.equal(chronoViews(m, 'f', { today: TODAY }).items.get('f').lineY, 285)
		assert.equal(lineOf(m, 'f').lineY, 100 + 285)
		assert.deepEqual(lineSpot(m, { x: 300, y: 100 + 285 + 6 }, 1, TODAY), { id: 'f', x: 300, lineY: 385 })
		assert.equal(lineSpot(m, { x: 300, y: 100 + 499 / 2 }, 1, TODAY), null, 'not at the middle of the frame')
		assert.equal(lineSpot(m, { x: 300, y: 100 + 285 + 6 }, 1, TODAY, { zone: 6 })?.lineY, 385, '(job 533) a pen\'s zone too')
	})
})

describe('job 564 AK3: the line stays in the world', () => {
	test('the frame grows below for rows under the years: the line keeps its world y, the frame only as high as both sides', () => {
		const a = laid([frame(), event('a', '2004', 'above'), event('b', '2010', 'below')])
		assert.equal(a.f.h, 360)
		assert.equal(lineYOf(a.f.data, a.f.h), 180, 'the least height: the line in the middle')
		const b = laid([...a.after, ...brackets()])
		assert.equal(worldLine(b.f), worldLine(a.f))
		assert.ok(b.f.h > 360, String(b.f.h))
		assert.deepEqual(b.f.data.chLine, { y: lineYOf(b.f.data, b.f.h), h: b.f.h })
		assert.ok(lineYOf(b.f.data, b.f.h) < b.f.h / 2, 'more room below than above')
		assert.equal(lineYOf(b.f.data, b.f.h), TOP_PLAIN + b.after.find((i) => i.id === 'a').h, 'the line right under its upper row and margin')
		// every child inside the frame
		for (const c of b.after.filter((i) => i.parent === 'f')) assert.ok(c.y >= 0 && c.y + c.h <= b.f.h + 0.01, c.id)
		assert.deepEqual(undone([...a.after, ...brackets()], b.r), [...a.after, ...brackets()], 'the inverse restores the frame\'s box and data.chLine')
	})

	test('the frame shrinks above (its upper card goes): the line keeps its world y, a note stays inside and in its world place', () => {
		const b = laid([frame(), event('a', '2004', 'above'), event('b', '2010', 'below'), ...brackets(), note(0)])
		const before = { line: worldLine(b.f), note: b.f.y + b.after.find((i) => i.id === 'n').y }
		const c = laid(b.after, { drop: new Set(['a']) })
		assert.equal(worldLine(c.f), before.line)
		assert.equal(c.f.y + c.after.find((i) => i.id === 'n').y, before.note, 'the note in its world place')
		const n = c.after.find((i) => i.id === 'n')
		assert.ok(n.y >= 0 && n.y + n.h <= c.f.h, 'the note inside')
		assert.deepEqual(undone(b.after, c.r), b.after)
	})

	test('dropping rows again: the frame shrinks below, the line stays; with the least height the line goes back to the middle', () => {
		const b = laid([frame(), event('a', '2004', 'above'), event('b', '2010', 'below'), ...brackets()])
		const fewer = laid(b.after, { drop: new Set(['q0', 'q1', 'q2', 'q3']) })
		assert.equal(worldLine(fewer.f), worldLine(b.f))
		assert.ok(fewer.f.h < b.f.h)
		assert.equal(lineYOf(fewer.f.data, fewer.f.h), lineYOf(b.f.data, b.f.h), 'the upper row unchanged: the line keeps its place in the frame')
		const none = laid(fewer.after, { drop: new Set(['q4', 'q5', 'q6', 'q7', 'q8', 'q9']) })
		assert.equal(none.f.h, 360)
		assert.equal(none.f.data.chLine ?? null, null, 'no line place: the middle')
		assert.equal(worldLine(none.f), worldLine(b.f))
	})
})

describe('job 564 AK4: the least height', () => {
	test('a small card above, none below: CH_H high, the line in the middle, no data.chLine', () => {
		const a = laid([frame(), event('a', '2004', 'above')])
		assert.equal(a.f.h, 360)
		assert.equal(a.f.data.chLine, undefined)
		assert.deepEqual(a.r.ops.filter((o) => 'data.chLine' in o.p), [], 'nothing to store')
	})

	test('rows below beyond the middle of a frame of the least height: the line moves up, the height stays', () => {
		const a = laid([frame(), ...brackets(4), event('b', '2010', 'below')])
		const ly = lineYOf(a.f.data, a.f.h)
		assert.equal(a.f.h, 360)
		assert.ok(ly < 180, String(ly))
		assert.deepEqual(a.f.data.chLine, { y: ly, h: 360 })
	})
})

describe('job 564 AK7: older clients', () => {
	test('data.chLine lies beside data.ch: an older client\'s checkChrono(data.ch) still sees the chronology', () => {
		const b = laid([frame(), event('a', '2004', 'above'), event('b', '2010', 'below'), ...brackets()])
		assert.ok(b.f.data.chLine)
		assert.deepEqual(Object.keys(b.f.data.ch).sort(), Object.keys(ch).sort(), 'no new key in data.ch')
		assert.ok(checkChrono(b.f.data.ch))
		assert.ok(isChrono(b.f))
	})

	test('an older client lays it anew (the height in the middle, data.chLine left): the line in the middle', () => {
		const b = laid([frame(), event('a', '2004', 'above'), event('b', '2010', 'below'), ...brackets()])
		const H = 2 * Math.max(lineYOf(b.f.data, b.f.h), b.f.h - lineYOf(b.f.data, b.f.h))
		const old = { ...b.f, h: H, y: worldLine(b.f) - H / 2 }
		assert.equal(lineYOf(old.data, old.h), H / 2)
		assert.equal(worldLine(old), worldLine(b.f))
	})
})

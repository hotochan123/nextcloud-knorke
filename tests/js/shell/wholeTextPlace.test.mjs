/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 636, round 1: where the hint of a whole text stands
 * (components/wholeTextPlace.js): below, above, right or left of its item
 * where it fits whole; else on the side with more room, its height limited to
 * that room; never over the item while the board leaves WHOLE_MIN_ROOM.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { WHOLE_MIN_ROOM, wholePlace } from '../../../src/components/wholeTextPlace.js'

const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const LAPTOP = { w: 1366, h: 718 }
const SIZE = { w: 320, h: 320 }

test('below the item when it fits, else above', () => {
	assert.deepEqual(wholePlace({ x: 100, y: 50, w: 200, h: 200 }, SIZE, LAPTOP), { x: 100, y: 256, maxH: null })
	assert.deepEqual(wholePlace({ x: 100, y: 380, w: 200, h: 200 }, SIZE, LAPTOP), { x: 100, y: 54, maxH: null })
})

test('neither below nor above: right, else left of the item, whole', () => {
	const right = wholePlace({ x: 296, y: 200, w: 240, h: 300 }, SIZE, LAPTOP)
	assert.deepEqual(right, { x: 542, y: 200, maxH: null })
	const left = wholePlace({ x: 900, y: 200, w: 400, h: 300 }, SIZE, LAPTOP)
	assert.deepEqual(left, { x: 574, y: 200, maxH: null })
})

test('the measured case of round 1 (1366 × 768, note 296 … 536 high): never over the note', () => {
	for (const rect of [{ x: 208, y: 296, w: 240, h: 240 }, { x: 208, y: 200, w: 240, h: 400 }, { x: 8, y: 150, w: 1340, h: 400 }]) {
		const p = wholePlace(rect, SIZE, LAPTOP)
		const box = { x: p.x, y: p.y, w: SIZE.w, h: p.maxH ?? SIZE.h }
		assert.ok(!overlaps(box, rect), JSON.stringify({ rect, p }))
		assert.ok(box.y >= 8 && box.y + box.h <= LAPTOP.h - 8 && box.x >= 8 && box.x + box.w <= LAPTOP.w - 8, 'in the board: ' + JSON.stringify(p))
	}
})

test('a wide item: the side with more room, the height limited to it', () => {
	const p = wholePlace({ x: 8, y: 150, w: 1340, h: 400 }, SIZE, LAPTOP)
	assert.deepEqual(p, { x: 8, y: 556, maxH: 154 })
	const up = wholePlace({ x: 8, y: 250, w: 1340, h: 400 }, SIZE, LAPTOP)
	assert.deepEqual(up, { x: 8, y: 8, maxH: 236 })
})

test(`an item that fills the board: the hint lies in the board (less than ${WHOLE_MIN_ROOM} px beside it)`, () => {
	const p = wholePlace({ x: -100, y: -50, w: 2000, h: 900 }, SIZE, LAPTOP)
	assert.equal(p.maxH, null)
	assert.ok(p.x >= 8 && p.y >= 8 && p.y + SIZE.h <= LAPTOP.h - 8)
})

test('the phone 390 × 844: a short hint below the note, a tall note leaves the rest', () => {
	const phone = { w: 390, h: 794 }
	assert.deepEqual(wholePlace({ x: 60, y: 200, w: 200, h: 200 }, { w: 320, h: 320 }, phone), { x: 60, y: 406, maxH: null })
	const p = wholePlace({ x: 20, y: 100, w: 350, h: 500 }, { w: 320, h: 320 }, phone)
	assert.ok(!overlaps({ x: p.x, y: p.y, w: 320, h: p.maxH ?? 320 }, { x: 20, y: 100, w: 350, h: 500 }), JSON.stringify(p))
})

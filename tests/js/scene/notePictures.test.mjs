/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Job 292: the rules of the note pictures (src/scene/notePictures.js).
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import {
	PICTURE_BUDGET_PX, PICTURE_MAX_SIDE, PICTURE_MIN_RATIO, PICTURE_PAD, fitsBudget, pictureFrame, pictureRatio, ratioValid, stepBelow,
} from '../../../src/scene/notePictures.js'
import { SHADE_REACH } from '../../../src/scene/nodes/shade.js'
import { LOD_TEXT_SCALE } from '../../../src/model/tokens.js'

describe('notePictures (job 292)', () => {
	test('pictureRatio: the smallest step 2^m or 1.5·2^m at or above k, never below k', () => {
		const cases = [[0.3, 0.375], [0.375, 0.375], [0.4, 0.5], [0.5, 0.5], [0.6, 0.75], [0.75, 0.75], [0.9, 1], [1, 1], [1.2, 1.5],
			[1.5, 1.5], [1.7, 2], [2, 2], [2.5, 3], [3, 3], [3.5, 4], [6, 6], [7, 8]]
		for (const [k, r] of cases) assert.equal(pictureRatio(k), r, `k ${k}`)
		for (let k = LOD_TEXT_SCALE; k < 9; k += 0.013) {
			const r = pictureRatio(k)
			assert.ok(r >= k, `k ${k} r ${r}`)
			assert.ok(r <= Math.max(1.5 * k, PICTURE_MIN_RATIO), `at most 1.5 × k: k ${k} r ${r}`)
			assert.ok(ratioValid(r, k), `a new picture is valid: k ${k}`)
		}
		for (const bad of [0, -1, NaN, Infinity]) assert.equal(pictureRatio(bad), 1)
	})

	test('ratioValid: stepBelow(r) < k ≤ r; a zoom from 100 % to 30 % (DPR 1) passes at most 4 steps', () => {
		assert.equal(stepBelow(1), 0.75)
		assert.equal(stepBelow(0.75), 0.5)
		assert.equal(stepBelow(2), 1.5)
		assert.equal(stepBelow(PICTURE_MIN_RATIO), 0)
		assert.ok(ratioValid(1, 1))
		assert.ok(ratioValid(1, 0.76))
		assert.ok(!ratioValid(1, 0.75), 'shrunk by more than one step: a new picture')
		assert.ok(!ratioValid(1, 1.01), 'never enlarged')
		assert.ok(ratioValid(PICTURE_MIN_RATIO, 0.3))
		let r = pictureRatio(1)
		let renewals = 0
		for (let s = 1; s >= 0.3; s *= 0.98) {
			if (!ratioValid(r, s)) {
				r = pictureRatio(s)
				renewals++
			}
		}
		assert.ok(renewals <= 4, `renewals ${renewals}`)
		for (const dpr of [1.5, 2]) {
			let rr = pictureRatio(dpr)
			let n = 0
			for (let s = 1; s >= 0.3; s *= 0.98) {
				if (!ratioValid(rr, s * dpr)) {
					rr = pictureRatio(s * dpr)
					n++
				}
			}
			assert.ok(n <= 4, `dpr ${dpr}: ${n}`)
		}
	})

	test('pictureFrame: the note plus PICTURE_PAD (≥ the shadow reach), multiples of 8, whole device pixels at every step', () => {
		assert.ok(PICTURE_PAD >= SHADE_REACH + 1)
		const f = pictureFrame(200, 200, 1)
		assert.equal(f.x, -PICTURE_PAD)
		assert.equal(f.y, -PICTURE_PAD)
		assert.ok(f.width >= 200 + 2 * PICTURE_PAD && f.width % 8 === 0)
		assert.ok(f.height >= 200 + 2 * PICTURE_PAD && f.height % 8 === 0)
		assert.equal(f.px, f.width * f.height)
		for (const r of [0.375, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6]) {
			for (const [w, h] of [[200, 200], [13.7, 401.2], [1, 1], [333.3, 77.7]]) {
				const g = pictureFrame(w, h, r)
				if (!g) continue
				assert.ok(Number.isInteger(g.width * r) && Number.isInteger(g.height * r), `r ${r} ${w}×${h}`)
				assert.equal(g.px, g.width * r * g.height * r)
			}
		}
		assert.equal(pictureFrame(0, 100, 1), null)
		assert.equal(pictureFrame(100, NaN, 1), null)
	})

	test('limits: a side above PICTURE_MAX_SIDE device px, or the budget, gives no picture', () => {
		assert.equal(pictureFrame(PICTURE_MAX_SIDE, 100, 1), null)
		assert.ok(pictureFrame(1000, 1000, 2) !== null)
		assert.equal(pictureFrame(2000, 1000, 2), null)
		assert.ok(fitsBudget(0, PICTURE_BUDGET_PX))
		assert.ok(!fitsBudget(1, PICTURE_BUDGET_PX))
		assert.ok(fitsBudget(10, 20, 30))
		assert.ok(!fitsBudget(11, 20, 30))
	})
})

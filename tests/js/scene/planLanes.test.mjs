/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 541 (design round 6b step 3: lanes on overlap in a project plan), the scene:
 * - AK8 a bar dragged onto a bar of another row: the badge "<row> · lane 2 · <range>", the plan drawn with that row
 *   56 higher (setTablePreview {heights}) and the row below 56 lower (local previews, the plan live); the release
 *   ends the preview; a bar in the first lane keeps the plain badge; a drag without overlap shows no preview
 */
import { test, describe, afterEach, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { callsOf, setupScene } from './sceneHarness.mjs'
import { dateLanguage, setDateLanguage } from '../../../src/model/timeFormat.js'

const F = '01JA00000000000000000000F1'
const A = '01JA00000000000000000000B1'
const B = '01JA00000000000000000000B2'
const M = '01JA00000000000000000000M1'
const L = ['l00000001', 'l00000002', 'l00000003']
const ROWS = ['Test', 'Build', 'Launch']

/** A Z1 plan at (100, 100): head 176 (x0 = 276), axis 64, three rows of 80 (world y 164, 244, 324), eight weeks. */
const plan = () => ({
	id: F, t: 'frame', x: 100, y: 100, w: 176 + 8 * 80, h: 64 + 3 * 80, r: 0, z: 'a0', parent: null,
	data: { title: 'Plan', lanes: Object.fromEntries(L.map((k, i) => [k, { o: 'i' + i, h: 80, t: ROWS[i] }])), tl: { start: '2027-01-04', unit: 'week', v: 2 } },
	style: { fill: '#ffffff' },
})
/** A: row Test units 1–2 (world x 356–516, y 180); B: row Build units 2–3 (x 436–596, y 260, centre (516, 284)). */
const barA = () => ({ id: A, t: 'shape', x: 176 + 80, y: 64 + 16, w: 160, h: 48, r: 0, z: 'b1', parent: F, data: { kind: 'tlBar', text: 'Schulung' }, style: {} })
const barB = () => ({ id: B, t: 'shape', x: 176 + 160, y: 64 + 80 + 16, w: 160, h: 48, r: 0, z: 'b2', parent: F, data: { kind: 'tlBar', text: 'Nutzertests' }, style: {} })
/** A milestone in Launch: world centre (636, 364). */
const ms = () => ({ id: M, t: 'shape', x: 176 + 360 - 11, y: 64 + 160 + 29, w: 22, h: 22, r: 0, z: 'm1', parent: F, data: { kind: 'tlMilestone', text: 'Go' }, style: {} })

let h = null
let lang
beforeEach(() => {
	lang = dateLanguage()
	setDateLanguage('en')
})
afterEach(() => {
	h?.restore()
	h = null
	setDateLanguage(lang)
})

function drag(x, y, dx, dy) {
	h.pointer('pointerdown', x, y)
	h.pointer('pointermove', x + dx / 2, y + dy / 2)
	h.pointer('pointermove', x + dx, y + dy)
	h.frame()
	return h.scene.stats().timeBadge
}

describe('job 541: the lanes while a bar is dragged', () => {
	test('AK8 onto a bar of the row above: "Test · lane 2 · …", that row 56 higher, the row below 56 lower; the release ends it', () => {
		h = setupScene([plan(), barA(), barB(), ms()])
		h.frame()
		const badge = drag(516, 284, 0, -80)
		assert.match(badge, /^Test · lane 2 · /)
		const tp = callsOf('setTablePreview').at(-1)
		assert.deepEqual(tp, [F, { heights: { [L[0]]: 136 } }])
		const pv = callsOf('setPreviews').at(-1)[0]
		assert.deepEqual(pv.get(F), { x: 100, y: 100 }, 'the plan is live, unmoved')
		assert.deepEqual(pv.get(M), { x: 276 + 360 - 11, y: 164 + 160 + 29 + 56 }, 'the milestone of Launch 56 lower')
		assert.equal(pv.get(B), undefined, 'the dragged bar follows the pointer')
		h.pointer('pointerup', 516, 204)
		assert.deepEqual(callsOf('setTablePreview').at(-1), [F, null])
		assert.equal(callsOf('setPreviews').at(-1)[0].has(F), false)
	})

	test('AK8 a bar in the first lane keeps the plain badge; a drag without overlap shows no preview', () => {
		h = setupScene([plan(), barA(), barB(), ms()])
		h.frame()
		// A down onto B: A starts earlier, so A takes lane 1 and B shows in lane 2
		const badge = drag(436, 204, 0, 80)
		assert.doesNotMatch(badge, /lane/)
		assert.deepEqual(callsOf('setTablePreview').at(-1), [F, { heights: { [L[1]]: 136 } }])
		h.pointer('pointerup', 436, 284)
		const n = callsOf('setTablePreview').length
		// B to the far right of Test: no overlap, no preview
		drag(516, 284, 160, -80)
		assert.equal(callsOf('setTablePreview').length, n)
		h.pointer('pointerup', 676, 204)
	})
})

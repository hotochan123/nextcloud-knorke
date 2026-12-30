/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 651, round 1 (review-ui 1), the scene: an event the renderer frames on its label (chronoEventBox,
 * between the label step and the card step) gets no "+" handles at its hidden card; without that box (the card
 * step) its handles stay as they were.
 */
import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { KonvaRenderer } from '../../../src/scene/KonvaRenderer.js'
import { frameItem, note, setupScene } from './sceneHarness.mjs'

const F = '01JA0000000000000000000010'
const E = '01JA0000000000000000000012'

let h
let saved
afterEach(() => {
	h?.restore()
	h = null
	if (saved) KonvaRenderer.prototype.chronoEventBox = saved
	saved = null
})

function setup(box) {
	h = setupScene([frameItem(F), note(E, { x: 300, y: 300, w: 120, h: 80, z: 'a2', parent: F, data: { text: 'Ereignis', kind: 'chEvent' } })])
	saved = KonvaRenderer.prototype.chronoEventBox
	KonvaRenderer.prototype.chronoEventBox = (id) => (id === E ? box : null)
	h.scene.setSelection([E])
	h.frame()
	return h
}

test('job 651: framed on its label, the event has no "+" handles at its hidden card', () => {
	setup({ x: 500, y: 100, w: 90, h: 18 })
	const plus = h.scene.handles().filter((x) => x.name.startsWith('plus'))
	assert.deepEqual(plus, [])
})

test('job 651: without a label box (card step) the "+" handles stay', () => {
	setup(null)
	assert.ok(h.scene.handles().some((x) => x.name.startsWith('plus')))
})

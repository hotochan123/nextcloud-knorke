/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 365, round 1 (ui review): the "+" of the side a label stands on
 * (data.labelSide above, right, left, below, belowRight) lies a finger's hit
 * radius beyond the label, so a tap on the label never reaches it; the other
 * "+" stay on the selection frame. A tap on a label above opens no neighbour.
 */
import { afterEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { setupScene, shapeItem } from './sceneHarness.mjs'
import { labelHull } from '../../../src/model/labelSide.js'
import { HANDLE_TOUCH_PX } from '../../../src/model/tokens.js'

const G = '01JA0000000000000000000001'
const gw = (side) => shapeItem(G, { x: 100, y: 100, w: 50, h: 50, data: { kind: 'bpmnExclusive', text: 'Genehmigt?', ...(side ? { labelSide: side } : {}) } })
const PLUS = { above: 'plus-t', right: 'plus-r', left: 'plus-l', below: 'plus-b', belowRight: 'plus-b' }

let h
afterEach(() => {
	h?.restore()
	h = null
})

/** @return {number} distance of a point to a rectangle [x0, y0, x1, y1] (0 inside) */
const dist = (x, y, r) => Math.hypot(Math.max(r[0] - x, 0, x - r[2]), Math.max(r[1] - y, 0, y - r[3]))

for (const side of ['above', 'right', 'left', 'below', 'belowRight']) {
	test(`job 365 round 1: label ${side}: no "+" within a finger's radius of the label`, () => {
		const it = gw(side)
		h = setupScene([it])
		h.scene.setSelection([G])
		h.frame()
		const plus = h.scene.handles().filter((x) => x.name.startsWith('plus-'))
		assert.equal(plus.length, 4)
		const r = labelHull(it, it, side)
		for (const p of plus) {
			assert.ok(dist(p.x, p.y, r) > HANDLE_TOUCH_PX, `${p.name} at (${p.x}, ${p.y}) is ${dist(p.x, p.y, r)} from the label`)
		}
		// the "+" of the other sides stay close to the box
		for (const p of plus.filter((x) => x.name !== PLUS[side])) {
			assert.ok(p.x >= 100 - 10 && p.x <= 150 + 10 && p.y >= 100 - 10 && p.y <= 150 + 10, `${p.name} on the frame (${p.x}, ${p.y})`)
		}
		h.restore()
		h = null
	})
}

test('job 365 round 1: a finger tap on a label above selects the gateway, opens no neighbour', () => {
	h = setupScene([gw('above')])
	h.scene.setSelection([G])
	h.frame()
	const r = labelHull(gw('above'), gw('above'), 'above')
	const x = (r[0] + r[2]) / 2
	const y = r[3] - 2
	h.pointer('pointerdown', x, y, { pointerType: 'touch' })
	h.pointer('pointerup', x, y, { pointerType: 'touch' })
	h.frame()
	assert.equal(h.intents('neighbour').length, 0, 'no neighbour')
	assert.equal(h.intents('connect').length, 0, 'no connector')
})

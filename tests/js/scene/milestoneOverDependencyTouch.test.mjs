/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 616, AK4 (SceneManager, InputController; the renderer is a stub): on the plan "Website-Relaunch" a
 * finger's tap in the middle of the milestone "Design-Freigabe" selects it, not the dependency that starts under
 * it, and the finger then drags it; a mouse click on its right half selects it too; a tap on the dependency one
 * row below still selects the dependency.
 */
import { afterEach, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { websiteRelaunch } from '../../../dev/e2e/fixtures/boards6b.mjs'
import { setupScene } from './sceneHarness.mjs'

let h = null
afterEach(() => {
	h?.restore()
	h = null
})

function setup() {
	const b = websiteRelaunch()
	const named = (text) => b.items.find((i) => i.data?.text === text)
	const ms = named('Design-Freigabe').id
	const dep = b.items.find((i) => i.t === 'connector' && i.data.start.item === named('Visuelles Design').id).id
	h = setupScene(b.items)
	h.frame()
	const a = h.model.abs(ms)
	return { ms, dep, cx: a.x + a.w / 2, cy: a.y + a.h / 2 }
}
const tap = (x, y, pointerType) => {
	h.pointer('pointerdown', x, y, { pointerType, pointerId: 7 })
	h.pointer('pointerup', x, y, { pointerType, pointerId: 7 })
	h.frame()
}

describe('job 616 AK4: a finger on a milestone above the start of a dependency', () => {
	test('a tap in its middle selects the milestone, and a drag by the finger moves it', () => {
		const { ms, cx, cy } = setup()
		tap(cx, cy, 'touch')
		assert.deepEqual(h.scene.getSelection(), [ms])
		h.pointer('pointerdown', cx, cy, { pointerType: 'touch', pointerId: 8 })
		for (const dx of [20, 40, 60, 80]) h.pointer('pointermove', cx + dx, cy, { pointerType: 'touch', pointerId: 8 })
		h.frame()
		h.pointer('pointerup', cx + 80, cy, { pointerType: 'touch', pointerId: 8 })
		h.frame()
		const mv = h.intents('move').at(-1)
		assert.ok(mv, 'a move was asked for')
		assert.deepEqual(mv.ids, [ms])
		assert.ok(mv.dx > 0 && mv.dy === 0, 'along its row')
	})

	test('a mouse click on its right half selects the milestone', () => {
		const { ms, cx, cy } = setup()
		tap(cx + 6, cy, 'mouse')
		assert.deepEqual(h.scene.getSelection(), [ms])
	})

	test('a tap on the dependency between the rows still selects the dependency', () => {
		const { dep } = setup()
		const pts = h.model.routeOf(dep).geom.points
		for (const pointerType of ['touch', 'mouse']) {
			h.scene.setSelection([])
			h.frame()
			tap(pts[2], (pts[3] + pts[5]) / 2, pointerType)
			assert.deepEqual(h.scene.getSelection(), [dep], pointerType)
		}
	})
})

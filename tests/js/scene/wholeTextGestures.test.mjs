/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 636, read cut texts without editing: the scene's gestures on
 * the fake DOM (sceneHarness.mjs; the renderer's cutTextOf answers from a set):
 * - AK3 a mouse resting WHOLE_TEXT_REST_MS on an item with a cut text gives
 *   the intent wholeText (not before, never with a button down, never over
 *   an item without a cut text, never with another tool in mode edit);
 *   leaving it gives wholeText with id null; a press ends it
 * - AK4 a finger's tap outside mode edit on such an item opens the hint
 *   (hold); in mode vote the tap votes and opens it
 * - AK5 in mode edit a finger held LONG_PRESS_MS on such an item opens the
 *   hint and moves nothing; held on empty canvas it still starts the touch
 *   marquee; a finger that moves first drags
 */
import { test, describe, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { LONG_PRESS_MS } from '../../../src/scene/GestureController.js'
import { WHOLE_TEXT_REST_MS } from '../../../src/scene/SceneManager.js'
import { frameItem, note, setupScene } from './sceneHarness.mjs'

const A = '01JW0000000000000000000001'
const B = '01JW0000000000000000000002'

describe('the hint of a whole text in the scene', () => {
	let h
	afterEach(() => {
		h?.restore()
		h = null
		mock.timers.reset()
	})

	/**
	 * @param {object} [o] scene options; cut: the ids that show a cut text (default A)
	 * @return {object} harness
	 */
	function setup({ scene = {}, cut = [A], items = null } = {}) {
		h = setupScene(items ?? [note(A, { x: 100, y: 100 }), note(B, { x: 400, y: 100, z: 'a2' })], { scene })
		const set = new Set(cut)
		h.scene.renderer.cutTextOf = (id) => set.has(id)
		h.frame()
		h.log.length = 0
		return h
	}
	const whole = () => h.intents('wholeText')
	const tap = (x, y, type = 'touch', id = 2) => {
		h.pointer('pointerdown', x, y, { pointerType: type, pointerId: id })
		h.pointer('pointerup', x, y, { pointerType: type, pointerId: id })
	}

	for (const mode of ['edit', 'view', 'vote']) {
		test(`AK3 ${mode}: a resting mouse shows the hint after ${WHOLE_TEXT_REST_MS} ms; leaving the item hides it`, () => {
			mock.timers.enable({ apis: ['setTimeout'] })
			setup({ scene: { mode } })
			h.pointer('pointermove', 200, 200, { buttons: 0 })
			mock.timers.tick(WHOLE_TEXT_REST_MS - 1)
			assert.deepEqual(whole(), [])
			h.pointer('pointermove', 205, 202, { buttons: 0 })
			mock.timers.tick(1)
			assert.deepEqual(whole(), [{ type: 'wholeText', id: A, hold: false }], 'the same item: the wait goes on')
			h.pointer('pointermove', 700, 600, { buttons: 0 })
			assert.deepEqual(whole().at(-1), { type: 'wholeText', id: null })
		})
	}

	test('round 2: no hint of a resting mouse while a text editor is open', () => {
		mock.timers.enable({ apis: ['setTimeout'] })
		setup()
		h.scene.openTextEditor(B)
		h.frame()
		h.pointer('pointermove', 200, 200, { buttons: 0 })
		mock.timers.tick(WHOLE_TEXT_REST_MS * 2)
		assert.deepEqual(whole(), [])
	})

	test('AK3: no hint over an item without a cut text, with a button down, with another tool, after a press', () => {
		mock.timers.enable({ apis: ['setTimeout'] })
		setup()
		h.pointer('pointermove', 500, 200, { buttons: 0 })
		mock.timers.tick(WHOLE_TEXT_REST_MS * 2)
		assert.deepEqual(whole(), [], 'B shows its text whole')
		h.pointer('pointermove', 200, 200, { buttons: 1 })
		mock.timers.tick(WHOLE_TEXT_REST_MS * 2)
		assert.deepEqual(whole(), [], 'a button is down (a drag, a pan)')
		h.scene.setTool('sticky')
		h.pointer('pointermove', 210, 200, { buttons: 0 })
		mock.timers.tick(WHOLE_TEXT_REST_MS * 2)
		assert.deepEqual(whole(), [], 'a create tool')
		h.scene.setTool('select')
		h.pointer('pointermove', 220, 200, { buttons: 0 })
		h.pointer('pointerdown', 220, 200, { buttons: 1 })
		mock.timers.tick(WHOLE_TEXT_REST_MS * 2)
		assert.deepEqual(whole(), [], 'the press ended the wait')
		h.pointer('pointerup', 220, 200)
	})

	for (const mode of ['view', 'vote']) {
		test(`AK4 ${mode}: a finger's tap on an item with a cut text opens the hint (hold); on one without nothing`, () => {
			setup({ scene: { mode } })
			tap(200, 200)
			assert.deepEqual(whole(), [{ type: 'wholeText', id: A, hold: true }])
			tap(500, 200)
			assert.equal(whole().length, 1)
		})
	}

	test('AK4: in mode vote with a vote running the tap votes and opens the hint', () => {
		setup({ scene: { mode: 'vote' } })
		h.scene.setVoteState({ votable: () => true, scope: null, badges: new Map(), markVotable: false, color: '#c62828' })
		h.frame()
		h.log.length = 0
		tap(200, 200)
		assert.deepEqual(h.intents().map((i) => [i.type, i.id]), [['vote', A], ['wholeText', A]])
	})

	test('AK5: in mode edit a finger held on an item with a cut text opens the hint and moves nothing', () => {
		mock.timers.enable({ apis: ['setTimeout'] })
		setup()
		h.pointer('pointerdown', 200, 200, { pointerType: 'touch', pointerId: 2 })
		mock.timers.tick(LONG_PRESS_MS)
		assert.deepEqual(whole(), [{ type: 'wholeText', id: A, hold: true }])
		h.pointer('pointermove', 260, 260, { pointerType: 'touch', pointerId: 2 })
		h.pointer('pointerup', 260, 260, { pointerType: 'touch', pointerId: 2 })
		h.frame()
		assert.deepEqual([h.model.get(A).x, h.model.get(A).y], [100, 100], 'not dragged')
		assert.deepEqual(h.intents('contextMenu'), [])
	})

	test('AK5: a finger that moves before the hold drags as before; held on empty canvas it starts the touch marquee; on a locked item the hint', () => {
		mock.timers.enable({ apis: ['setTimeout'] })
		setup({ items: [note(A, { x: 100, y: 100 }), note(B, { x: 400, y: 100, z: 'a2', lock: { by: 'u1', at: 1 } })], cut: [A, B] })
		h.pointer('pointerdown', 200, 200, { pointerType: 'touch', pointerId: 2 })
		h.pointer('pointermove', 260, 260, { pointerType: 'touch', pointerId: 2 })
		mock.timers.tick(LONG_PRESS_MS)
		h.pointer('pointerup', 260, 260, { pointerType: 'touch', pointerId: 2 })
		assert.deepEqual(whole(), [], 'it moved: no hint')
		h.pointer('pointerdown', 800, 600, { pointerType: 'touch', pointerId: 3 })
		mock.timers.tick(LONG_PRESS_MS)
		assert.notEqual(h.scene.stats().holdRing, null, 'empty canvas: the hold ring of the touch marquee')
		h.pointer('pointerup', 800, 600, { pointerType: 'touch', pointerId: 3 })
		assert.deepEqual(whole(), [])
		h.pointer('pointerdown', 500, 200, { pointerType: 'touch', pointerId: 4 })
		mock.timers.tick(LONG_PRESS_MS)
		h.pointer('pointerup', 500, 200, { pointerType: 'touch', pointerId: 4 })
		assert.deepEqual(whole(), [{ type: 'wholeText', id: B, hold: true }], 'a locked item')
	})
})

describe('round 1: a frame shows the hint only on its cut title', () => {
	let h
	afterEach(() => {
		h?.restore()
		h = null
		mock.timers.reset()
	})
	const F = '01JW00000000000000000000F1'

	/**
	 * @param {object} [o] scene options, lock: the frame is locked
	 * @return {object} harness; the frame (100, 100, 600 × 400) shows its title cut in its top 30 px
	 */
	function setup({ scene = {}, lock = false } = {}) {
		h = setupScene([frameItem(F, { x: 100, y: 100, w: 600, h: 400, ...(lock ? { lock: { by: 'u1', at: 1 } } : {}) })], { scene })
		h.scene.renderer.cutTextOf = (id, w) => id === F && (w == null || (w.y >= 100 && w.y < 130))
		h.frame()
		h.log.length = 0
		return h
	}

	test('a resting mouse inside the frame shows nothing, on its title the hint', () => {
		mock.timers.enable({ apis: ['setTimeout'] })
		setup()
		h.pointer('pointermove', 400, 300, { buttons: 0 })
		mock.timers.tick(WHOLE_TEXT_REST_MS * 2)
		assert.deepEqual(h.intents('wholeText'), [], 'inside')
		h.pointer('pointermove', 150, 110, { buttons: 0 })
		mock.timers.tick(WHOLE_TEXT_REST_MS)
		assert.deepEqual(h.intents('wholeText'), [{ type: 'wholeText', id: F, hold: false }])
	})

	test('mode view: a finger\'s tap inside the frame shows nothing, on its title the hint', () => {
		setup({ scene: { mode: 'view' } })
		h.pointer('pointerdown', 400, 300, { pointerType: 'touch', pointerId: 2 })
		h.pointer('pointerup', 400, 300, { pointerType: 'touch', pointerId: 2 })
		assert.deepEqual(h.intents('wholeText'), [])
		h.pointer('pointerdown', 150, 110, { pointerType: 'touch', pointerId: 3 })
		h.pointer('pointerup', 150, 110, { pointerType: 'touch', pointerId: 3 })
		assert.deepEqual(h.intents('wholeText'), [{ type: 'wholeText', id: F, hold: true }])
	})

	test('a finger held inside a locked frame starts the touch marquee, on its title the hint', () => {
		mock.timers.enable({ apis: ['setTimeout'] })
		setup({ lock: true })
		h.pointer('pointerdown', 400, 300, { pointerType: 'touch', pointerId: 2 })
		mock.timers.tick(LONG_PRESS_MS)
		assert.notEqual(h.scene.stats().holdRing, null, 'the hold ring of the touch marquee')
		h.pointer('pointerup', 400, 300, { pointerType: 'touch', pointerId: 2 })
		assert.deepEqual(h.intents('wholeText'), [])
		h.pointer('pointerdown', 150, 110, { pointerType: 'touch', pointerId: 3 })
		mock.timers.tick(LONG_PRESS_MS)
		h.pointer('pointerup', 150, 110, { pointerType: 'touch', pointerId: 3 })
		assert.deepEqual(h.intents('wholeText'), [{ type: 'wholeText', id: F, hold: true }])
	})
})

test('round 1: the hint keeps off a selected item with its selection frame and handles', () => {
	let box = null
	const h = setupScene([note(A, { x: 100, y: 100 })], { on: { onSelectionBox: (b) => { box = b?.box ?? null } } })
	try {
		h.frame()
		assert.deepEqual(h.scene.wholeTextRect(A), h.scene.itemScreenRect(A), 'not selected: its box')
		h.scene.setSelection([A])
		h.frame()
		const r = h.scene.wholeTextRect(A)
		assert.ok(box, 'the selection box came')
		assert.ok(r.x <= box.x - 8 && r.y <= box.y - 8 && r.x + r.w >= box.x + box.w + 8 && r.y + r.h >= box.y + box.h + 8, JSON.stringify({ r, box }))
	} finally {
		h.restore()
	}
})

describe('handles before the hint', () => {
	let h
	afterEach(() => {
		h?.restore()
		h = null
		mock.timers.reset()
	})

	for (const scale of [0.5, 1, 2]) {
		test(`a finger held on the resize corner of the selected note at zoom ${scale} takes the handle, no hint`, () => {
			mock.timers.enable({ apis: ['setTimeout'] })
			h = setupScene([note(A, { x: 100, y: 100 })])
			h.scene.renderer.cutTextOf = (id) => id === A
			h.scene.setCamera({ x: 0, y: 0, scale })
			h.scene.setSelection([A])
			h.frame()
			h.log.length = 0
			// the bottom right corner of A (world 300, 300) on the screen
			const c = { x: 300 * scale, y: 300 * scale }
			h.pointer('pointerdown', c.x, c.y, { pointerType: 'touch', pointerId: 5 })
			mock.timers.tick(LONG_PRESS_MS)
			assert.deepEqual(h.intents('wholeText'), [], 'the corner is the handle\'s')
			h.pointer('pointermove', c.x + 40, c.y + 40, { pointerType: 'touch', pointerId: 5 })
			h.pointer('pointerup', c.x + 40, c.y + 40, { pointerType: 'touch', pointerId: 5 })
			h.frame()
			assert.ok(h.model.get(A).w > 200, 'the finger resized the note')
		})
	}
})

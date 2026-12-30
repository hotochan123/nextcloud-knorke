/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 588 (views and export of plans and chronologies for everyone
 * who sees them), the scene, on the fake DOM with the real SceneManager,
 * InputController and GestureController:
 * - AK7 outside mode edit a right click (both orders of contextmenu), a pen
 *   held still (its contextmenu) and a finger held LONG_PRESS_MS on a
 *   project plan, one of its bars or a chronology give the intent timeMenu
 *   {id, at}; empty canvas, a moved or early released finger and two fingers
 *   give none; a finger's own contextmenu gives no second one; the selection
 *   stays; mode edit never gives it
 * - the held finger is the scene's: no pan, no tap, no vote
 * - AK8 below 600 px a finger's tap on a plan gives planTable, on a
 *   chronology chronoView; after a hold none
 * - mode edit: a finger held in a row of a locked plan selects it and opens
 *   its menu; of an unlocked, unselected plan not
 */
import { test, describe, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { LONG_PRESS_MS } from '../../../src/scene/GestureController.js'
import { dispatch } from './fakeDom.mjs'
import { note, setupScene } from './sceneHarness.mjs'

const F = '01JA00000000000000000000F1'
const C = '01JA00000000000000000000C1'
const B = '01JA00000000000000000000B1'
const N = '01JA00000000000000000000N1'
const L1 = 'l00000001'
const L2 = 'l00000002'

/** A plan at (0, 100), 500 × 256: head 48, the axis 56, two rows of 100. */
const plan = (o = {}) => ({
	id: F, t: 'frame', x: 0, y: 100, w: 500, h: 256, r: 0, z: 'a0', parent: null,
	data: { title: 'Plan', lanes: { [L1]: { o: 'i0', h: 100, t: 'Design' }, [L2]: { o: 'i1', h: 100, t: 'Build' } }, tl: { start: '2026-11-02', unit: 'week' } },
	style: { fill: '#ffffff' }, ...o,
})
/** A bar in its first row. */
const bar = () => ({ id: B, t: 'shape', x: 130, y: 86, w: 160, h: 40, r: 0, z: 'i1', parent: F, data: { kind: 'tlBar', text: 'x' }, style: {} })
/** A chronology at (0, 400), 500 × 300. */
const chrono = () => ({ id: C, t: 'frame', x: 0, y: 400, w: 500, h: 300, r: 0, z: 'a1', parent: null, data: { title: 'Zeit', ch: { start: '2016', unit: 'year', scale: 'even' } }, style: { fill: '#ffffff' } })

let h = null
afterEach(() => {
	h?.restore()
	h = null
	mock.timers.reset()
})

function setup(mode = 'view', items = [plan(), bar(), chrono(), note(N, { x: 700, y: 100 })]) {
	h = setupScene(items)
	if (mode !== 'edit') h.scene.setMode(mode)
	h.frame()
	h.log.length = 0
	return h
}

const menus = () => h.intents('timeMenu')
const touch = (type, x, y, id = 7) => h.pointer(type, x, y, { pointerType: 'touch', pointerId: id })
const ctx = (x, y, props = {}) => dispatch(h.container, 'contextmenu', { clientX: x, clientY: y, button: 2, pointerId: 1, pointerType: 'mouse', ...props })

function rightClick(x, y, order = 'down') {
	h.pointer('pointerdown', x, y, { button: 2 })
	if (order === 'down') ctx(x, y)
	h.pointer('pointerup', x, y, { button: 2 })
	if (order === 'up') ctx(x, y)
}

describe('job 588 AK7: the menu of views outside mode edit', () => {
	for (const mode of ['view', 'vote']) {
		for (const order of ['down', 'up']) {
			test(`mode ${mode}: a right click on a plan, its bar, a chronology: timeMenu at the release point; elsewhere none (contextmenu at pointer${order})`, () => {
				setup(mode)
				rightClick(400, 300, order)
				assert.deepEqual(menus(), [{ type: 'timeMenu', id: F, at: [400, 300] }], 'an empty row of the plan')
				rightClick(200, 205, order)
				assert.deepEqual(menus().at(-1), { type: 'timeMenu', id: F, at: [200, 205] }, 'a bar: its plan')
				rightClick(20, 120, order)
				assert.deepEqual(menus().at(-1), { type: 'timeMenu', id: F, at: [20, 120] }, 'the head of the plan')
				rightClick(300, 600, order)
				assert.deepEqual(menus().at(-1), { type: 'timeMenu', id: C, at: [300, 600] })
				const n = menus().length
				rightClick(900, 700, order)
				rightClick(750, 150, order)
				assert.equal(menus().length, n, 'empty canvas and a note: no menu')
				assert.deepEqual(h.scene.getSelection(), [], 'nothing is selected')
				assert.equal(h.intents('contextMenu').length, 0, 'never the edit menu')
			})
		}
	}

	test('a right press that moved pans: no menu', () => {
		setup()
		h.pointer('pointerdown', 400, 300, { button: 2 })
		h.pointer('pointermove', 440, 330, { button: 2, buttons: 2 })
		ctx(440, 330)
		h.pointer('pointerup', 440, 330, { button: 2 })
		assert.equal(menus().length, 0)
	})

	test('a pen held still or macOS Ctrl+click (contextmenu after a button-0 press): the menu; a contextmenu without a press: none', () => {
		setup()
		h.pointer('pointerdown', 400, 300, { pointerType: 'pen', pointerId: 3 })
		ctx(400, 300, { pointerType: 'pen', pointerId: 3, button: 0 })
		assert.deepEqual(menus(), [{ type: 'timeMenu', id: F, at: [400, 300] }])
		h.pointer('pointerup', 400, 300, { pointerType: 'pen', pointerId: 3 })
		ctx(300, 600)
		assert.equal(menus().length, 1, 'a key\'s echo')
		h.pointer('pointerdown', 300, 600, { ctrlKey: true })
		ctx(300, 600, { button: 0, ctrlKey: true })
		h.pointer('pointerup', 300, 600, { ctrlKey: true })
		assert.deepEqual(menus().at(-1), { type: 'timeMenu', id: C, at: [300, 600] })
		assert.equal(menus().length, 2)
	})

	for (const mode of ['view', 'vote']) {
		test(`mode ${mode}: a finger held LONG_PRESS_MS: the menu once; no pan, no tap, no vote; its touchend is cancelled`, () => {
			mock.timers.enable({ apis: ['setTimeout'] })
			setup(mode)
			touch('pointerdown', 300, 600)
			mock.timers.tick(LONG_PRESS_MS - 1)
			assert.equal(menus().length, 0, 'not yet')
			mock.timers.tick(1)
			assert.deepEqual(menus(), [{ type: 'timeMenu', id: C, at: [300, 600] }])
			// Android's own contextmenu of the long press
			const e = ctx(300, 600, { pointerType: 'touch', pointerId: 7 })
			assert.equal(e.defaultPrevented, true, 'never the browser\'s menu')
			const cam = h.scene.getCamera()
			touch('pointermove', 360, 660)
			h.frame()
			assert.deepEqual(h.scene.getCamera(), cam, 'the finger is the scene\'s: no pan')
			touch('pointerup', 360, 660)
			const te = dispatch(h.container, 'touchend', { cancelable: true })
			assert.equal(te.defaultPrevented, true, 'no compatibility click on an entry')
			assert.equal(menus().length, 1)
			assert.deepEqual(h.log.filter((x) => x[0] === 'onIntent').map((x) => x[1].type), ['timeMenu'], 'no vote, no other intent')
		})
	}

	test('a finger released early, moved, on empty canvas, or with a second finger: no menu', () => {
		mock.timers.enable({ apis: ['setTimeout'] })
		setup()
		touch('pointerdown', 300, 600, 1)
		mock.timers.tick(LONG_PRESS_MS - 50)
		touch('pointerup', 300, 600, 1)
		mock.timers.tick(LONG_PRESS_MS)
		touch('pointerdown', 300, 600, 2)
		touch('pointermove', 340, 640, 2)
		mock.timers.tick(LONG_PRESS_MS)
		touch('pointerup', 340, 640, 2)
		touch('pointerdown', 900, 700, 3)
		mock.timers.tick(LONG_PRESS_MS)
		touch('pointerup', 900, 700, 3)
		touch('pointerdown', 300, 600, 4)
		touch('pointerdown', 400, 650, 5)
		mock.timers.tick(LONG_PRESS_MS)
		touch('pointerup', 300, 600, 4)
		touch('pointerup', 400, 650, 5)
		assert.equal(menus().length, 0)
	})

	test('mode edit: neither a right click nor a held finger gives timeMenu (the edit menu is the menu there)', () => {
		mock.timers.enable({ apis: ['setTimeout'] })
		setup('edit')
		rightClick(400, 300)
		assert.equal(h.intents('contextMenu').length, 1)
		touch('pointerdown', 300, 600)
		mock.timers.tick(LONG_PRESS_MS)
		touch('pointerup', 300, 600)
		assert.equal(menus().length, 0)
	})
})

describe('job 588: mode edit, a finger held in a row of a locked plan', () => {
	test('locked: it becomes the selection and its menu opens; unlocked and not selected: none (the marquee)', () => {
		mock.timers.enable({ apis: ['setTimeout'] })
		setup('edit', [plan({ lock: { by: 'x', at: 1 } })])
		touch('pointerdown', 400, 300)
		mock.timers.tick(LONG_PRESS_MS)
		touch('pointerup', 400, 300)
		assert.deepEqual(h.intents('contextMenu'), [{ type: 'contextMenu', id: F, at: [400, 300], cell: L2 }])
		assert.deepEqual(h.scene.getSelection(), [F])
		h.restore()
		setup('edit', [plan(), bar()])
		touch('pointerdown', 400, 300)
		mock.timers.tick(LONG_PRESS_MS)
		touch('pointerup', 400, 300)
		assert.equal(h.intents('contextMenu').length, 0)
	})
})

describe('job 588 AK8: below 600 px a tap on a project plan', () => {
	const narrow = (fn) => {
		const w = globalThis.window.innerWidth
		globalThis.window.innerWidth = 390
		try {
			fn()
		} finally {
			globalThis.window.innerWidth = w
		}
	}
	for (const mode of ['view', 'edit']) {
		test(`mode ${mode}: a finger's tap on a plan or its bar: planTable; on a chronology: chronoView; elsewhere none`, () => {
			setup(mode)
			narrow(() => {
				const tap = (x, y, id) => {
					touch('pointerdown', x, y, id)
					touch('pointerup', x, y, id)
				}
				tap(400, 300, 1)
				tap(200, 205, 2)
				tap(300, 600, 3)
				tap(900, 700, 4)
				const got = h.log.filter((x) => x[0] === 'onIntent' && (x[1].type === 'planTable' || x[1].type === 'chronoView')).map((x) => x[1])
				assert.deepEqual(got, [{ type: 'planTable', id: F }, { type: 'planTable', id: F }, { type: 'chronoView', id: C }])
			})
		})
	}

	test('a held finger opens the menu, its release no view', () => {
		mock.timers.enable({ apis: ['setTimeout'] })
		setup()
		narrow(() => {
			touch('pointerdown', 400, 300)
			mock.timers.tick(LONG_PRESS_MS)
			touch('pointerup', 400, 300)
			assert.equal(menus().length, 1)
			assert.equal(h.intents('planTable').length, 0)
		})
	})

	test('at 1000 px a tap opens nothing', () => {
		setup()
		touch('pointerdown', 400, 300)
		touch('pointerup', 400, 300)
		assert.equal(h.intents('planTable').length, 0)
	})
})

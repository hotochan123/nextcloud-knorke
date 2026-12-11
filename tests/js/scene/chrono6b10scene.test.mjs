/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 552 (design round 6b step 10), round 1: the list in the real scene (SceneManager, GestureController,
 * InputController on the fake DOM of sceneHarness.mjs; the renderer's chronoSpotAt answers a fixed target):
 * - AK5: a tap (mouse, pen, finger) on the target gives chSpot 'tap' and selects nothing; a drag beyond the threshold
 *   goes on as before (no list); a press on a period in the magnifier selects the period; a hovering mouse reports the
 *   target and null when it leaves it; the session closes the list when the camera moves
 * - AK6: Esc with "Back to overview" shown gives chBack and keeps the selection; without it Esc clears the selection
 */
import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { KonvaRenderer } from '../../../src/scene/KonvaRenderer.js'
import { BoardSession } from '../../../src/board/BoardSession.js'
import { ChronoListControl } from '../../../src/board/chronoList.js'
import { frameItem, note, setupScene } from './sceneHarness.mjs'

const F = '01JA0000000000000000000010'
const P = '01JA0000000000000000000011'
const E = '01JA0000000000000000000012'
const N = '01JA0000000000000000000013'

let h
let saved
afterEach(() => {
	h?.restore()
	h = null
	if (saved) KonvaRenderer.prototype.chronoSpotAt = saved
	saved = null
})

/** A frame (the chronology) 0..800 × 0..600; its target (a magnifier) x 200..500, y 0..600; a period child in it. */
function setup(mode = 'edit') {
	h = setupScene([
		frameItem(F),
		note(P, { x: 300, y: 450, w: 120, h: 40, z: 'a1', parent: F, data: { text: 'Kalter Krieg', kind: 'chPeriod' } }),
		note(E, { x: 300, y: 300, w: 40, h: 40, z: 'a2', parent: F, data: { text: 'Ereignis', kind: 'chEvent' } }),
		note(N, { x: 600, y: 100, w: 100, h: 100, z: 'a3' }),
	], { scene: { mode } })
	saved = KonvaRenderer.prototype.chronoSpotAt
	KonvaRenderer.prototype.chronoSpotAt = (wx, wy, s, tol) => (wx >= 200 - tol && wx <= 500 + tol && wy >= 0 && wy <= 600
		? { chrono: F, kind: 'lens', key: F + '|lens:1989', ids: [E], text: '1989–1990 · 1 events', entries: [{ id: E, colour: '#c43e45', title: 'Ereignis', date: '1989' }], rect: { x: 200, y: 0, w: 300, h: 600 } }
		: null)
	h.frame()
	h.log.length = 0
	return h
}

function tap(x, y, { type = 'mouse', moves = [] } = {}) {
	h.pointer('pointerdown', x, y, { pointerType: type })
	for (const [mx, my] of moves) h.pointer('pointermove', mx, my, { pointerType: type, buttons: 1 })
	h.dom.clock.t += 50
	const end = moves.length > 0 ? moves.at(-1) : [x, y]
	h.pointer('pointerup', end[0], end[1], { pointerType: type })
}

for (const type of ['mouse', 'pen', 'touch']) {
	test(`job 552 AK5: a ${type} tap on a magnifier opens its list and selects nothing`, () => {
		setup()
		h.scene.setSelection([N])
		tap(250, 100, { type })
		const t = h.intents('chSpot')
		assert.equal(t.length, 1, JSON.stringify(h.intents()))
		assert.equal(t[0].how, 'tap')
		assert.equal(t[0].spot.chrono, F)
		assert.deepEqual(t[0].spot.entries.map((e) => e.id), [E])
		assert.deepEqual(t[0].spot.rect, { x: 200, y: 0, w: 300, h: 600 }, 'container px at scale 1')
		assert.deepEqual(h.scene.getSelection(), [N], 'the selection stays')
	})
}

test('job 552 AK5: a tap on an event in the magnifier opens the list too; in mode view as well', () => {
	setup('view')
	tap(320, 320)
	assert.equal(h.intents('chSpot').length, 1)
})

test('job 552 round 1: a press on a period in the magnifier selects the period, no list', () => {
	setup()
	tap(360, 470)
	assert.equal(h.intents('chSpot').filter((i) => i.how === 'tap').length, 0)
	assert.deepEqual(h.scene.getSelection(), [P])
})

test('job 552 AK5: a mouse drag from the magnifier goes on as before, no list', () => {
	setup()
	tap(250, 100, { moves: [[260, 100], [300, 140], [340, 180]] })
	assert.equal(h.intents('chSpot').filter((i) => i.how === 'tap').length, 0)
})

test('job 552 AK5: a hovering mouse reports the target once, and null when it leaves', () => {
	setup()
	h.pointer('pointermove', 250, 100, { buttons: 0 })
	h.pointer('pointermove', 260, 110, { buttons: 0 })
	h.pointer('pointermove', 100, 100, { buttons: 0 })
	const hv = h.intents('chSpot').filter((i) => i.how === 'hover')
	assert.deepEqual(hv.map((i) => i.spot?.key ?? null), [F + '|lens:1989', null])
	// over the note beside it: nothing
	h.pointer('pointermove', 650, 150, { buttons: 0 })
	assert.equal(h.intents('chSpot').length, 2)
})

test('job 552 AK6: Esc with "Back to overview" gives chBack and keeps the selection; without it Esc clears it', () => {
	setup()
	h.focusCanvas()
	h.scene.setSelection([E])
	h.scene.setChronoBack(true)
	h.key('Escape')
	assert.equal(h.intents('chBack').length, 1)
	assert.deepEqual(h.scene.getSelection(), [E])
	h.scene.setChronoBack(false)
	h.key('Escape')
	assert.equal(h.intents('chBack').length, 1)
	assert.deepEqual(h.scene.getSelection(), [])
})

test('job 552 AK5: the session closes the list when the camera moves (a zoom to 50 %), not without a move', () => {
	const shown = []
	const S = Object.create(BoardSession.prototype)
	Object.assign(S, {
		ui: {}, stepper: null, reactPicker: null, reactPopup: null, tagPanel: null, follower: null, clientMode: 'view', camTimer: 1, camPokeAt: 0,
		scene: { getCamera: () => ({ x: 0, y: 0, scale: 0.3 }) },
	})
	S.now = () => 0
	S.emitSlideRect = () => {}
	S.chronoList = new ChronoListControl({ show: (s) => { S.chronoListCam = s ? { x: 0, y: 0, scale: 0.3 } : null; shown.push(s?.key ?? null) } })
	S.chronoList.tap({ key: 'k' })
	S.onCamera({ x: 0, y: 0, scale: 0.3 })
	assert.equal(S.chronoList.spot?.key, 'k')
	S.onCamera({ x: 0, y: 0, scale: 0.5 })
	assert.equal(S.chronoList.spot, null)
	assert.deepEqual(shown, ['k', null])
})

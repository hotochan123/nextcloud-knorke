/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 623 (a dropped picture file never opens a new tab), the scene
 * (SceneManager, ChronoController; the renderer is a stub):
 * - AK1 the picture field of the selected event takes a file over its whole
 *   area, also where it sticks out of the chronology's frame (above it, or
 *   below it for a card under the line); beside it outside the frame nothing
 * - AK2 dragover there is allowed with the effect "copy", the drop asks for
 *   the event's picture (intent chDrop with event); inside the frame as before
 */
import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { setupScene } from './sceneHarness.mjs'

const F = '01JA00000000000000000000F1'
const A = '01JA00000000000000000000E1'
const TOP = 100

/** A chronology at (100, 100): 12 years of 80 from 2016, 360 high. */
const chrono = (o = {}) => ({ id: F, t: 'frame', x: 100, y: TOP, w: 960, h: 360, r: 0, z: 'a0', parent: null, data: { title: 'History', ch: { start: '2016', unit: 'year', scale: 'even' } }, style: { fill: '#ffffff' }, ...o })
/** An event whose card sits at the frame's top (y 0 in the frame). */
const event = (o = {}, data = {}) => ({ id: A, t: 'shape', x: 240, y: 0, w: 160, h: 120, r: 0, z: 'i1', parent: F, data: { kind: 'chEvent', at: '2020', side: 'above', text: 'x', ...data }, style: {}, ...o })
const PNG = { type: 'image/png', name: 'a.png' }
const dt = (files = [PNG]) => ({ types: ['Files'], files, dropEffect: 'move' })

let h = null
afterEach(() => {
	h?.restore()
	h = null
})

function setup(items, sel = [A]) {
	h = setupScene(items)
	h.frame()
	h.scene.setSelection(sel)
	h.frame()
	return h.scene.stats().chronoUi?.field ?? null
}
const over = (x, y, d = dt()) => h.pointer('dragover', x, y, { dataTransfer: d })
const drop = (x, y, d = dt()) => h.pointer('drop', x, y, { dataTransfer: d })

test('AK1/AK2: the part of the picture field above the frame takes the file as the event\'s picture; beside it nothing', () => {
	const f = setup([chrono(), event()])
	assert.ok(f && f.y < TOP, 'the field sticks out above the frame: ' + JSON.stringify(f))
	const x = f.x + f.w / 2
	const y = f.y + 4
	assert.deepEqual(h.scene.chronoDragOver({ x, y }), { id: F, at: null, event: A })
	const e = over(x, y)
	assert.equal(e.defaultPrevented, true, 'the drop is allowed')
	assert.equal(e.dataTransfer.dropEffect, 'copy')
	assert.equal(h.scene.stats().chronoUi?.plus ?? null, null, 'no "+" on the line: the picture goes to the event')
	const d = drop(x, y)
	assert.equal(d.defaultPrevented, true)
	assert.deepEqual(h.intents('chDrop'), [{ type: 'chDrop', id: F, event: A, file: PNG }])
	// beside the field, still outside the frame: the scene takes nothing (the session's guard refuses it)
	h.log.length = 0
	for (const [px, py] of [[f.x - 6, y], [f.x + f.w + 6, y], [x, f.y - 6]]) {
		assert.equal(h.scene.chronoDragOver({ x: px, y: py }), null)
		assert.equal(over(px, py).defaultPrevented, false)
		assert.equal(drop(px, py).defaultPrevented, false)
	}
	assert.deepEqual(h.intents('chDrop'), [])
})

test('AK1: inside the frame as before: the line a picture card at the date, the field and the box of the selected event its picture', () => {
	const f = setup([chrono(), event({ y: 100 })])
	assert.ok(f && f.y >= TOP, 'the whole field lies in the frame')
	assert.deepEqual(h.scene.chronoDragOver({ x: 100 + 6 * 80 + 10, y: 300 }), { id: F, at: '2022' })
	drop(100 + 6 * 80 + 10, 300)
	drop(f.x + f.w / 2, f.y + f.h / 2)
	assert.deepEqual(h.intents('chDrop'), [{ type: 'chDrop', id: F, at: '2022', file: PNG }, { type: 'chDrop', id: F, event: A, file: PNG }])
})

test('AK1: a card under the line at the frame\'s bottom: its field sticks out below and takes the file too', () => {
	const f = setup([chrono(), event({ y: 240 }, { side: 'below' })])
	assert.ok(f, 'the field shows')
	const x = f.x + f.w / 2
	const y = f.y + f.h - 2
	assert.ok(y > TOP + 360)
	assert.equal(over(x, y).defaultPrevented, true)
	drop(x, y)
	assert.deepEqual(h.intents('chDrop'), [{ type: 'chDrop', id: F, event: A, file: PNG }])
})

test('risks: no field, no drop outside the frame: an event with a picture, a locked event, a locked chronology, mode view, no selection', () => {
	const f = setup([chrono(), event()])
	const at = { x: f.x + f.w / 2, y: f.y + 4 }
	const none = (items, sel, why, prep = () => {}) => {
		h.restore()
		setup(items, sel)
		prep()
		assert.equal(h.scene.chronoDragOver(at), null, why)
		assert.equal(over(at.x, at.y).defaultPrevented, false, why)
		drop(at.x, at.y)
		assert.deepEqual(h.intents('chDrop'), [], why)
	}
	none([chrono(), event({}, { evKind: 'image', img: ['data:image/png;base64,AAAA'] })], [A], 'it has a picture')
	none([chrono(), event({ lock: { by: 'u1', at: 1 } })], [A], 'a locked event')
	none([chrono({ lock: { by: 'u1', at: 1 } }), event()], [A], 'a locked chronology')
	none([chrono(), event()], [], 'nothing selected')
	none([chrono(), event()], [A], 'mode view', () => {
		h.scene.setMode('view')
		h.frame()
	})
})

test('a drag without files is not the scene\'s', () => {
	const f = setup([chrono(), event()])
	const e = h.pointer('dragover', f.x + f.w / 2, f.y + 4, { dataTransfer: { types: ['text/plain'], dropEffect: 'move' } })
	assert.equal(e.defaultPrevented, false)
	assert.equal(e.dataTransfer.dropEffect, 'move')
})

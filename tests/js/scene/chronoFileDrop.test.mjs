/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 623 (a dropped picture file never opens a new tab) and job 645
 * (the picture field only while a file is dragged, on the card), the scene
 * (SceneManager, ChronoController; the renderer is a stub):
 * - 645 AK1 a selected event without a picture shows no field without a drag
 * - 645 AK2 while a file is dragged over the board its card is the field,
 *   wherever the pointer is; on the card the file goes to the event (no "+"),
 *   also where the card sticks out of the frame (job 623)
 * - 645 AK3 the field goes on drop, dragleave, Esc and FILE_DRAG_IDLE_MS
 *   after the last dragover
 * - 645 AK4 the line beside the card as before; no field, no drop for an
 *   event with a picture, locked, a locked chronology, mode view, no selection
 */
import { test, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { setupScene } from './sceneHarness.mjs'
import { FILE_DRAG_IDLE_MS } from '../../../src/scene/ChronoController.js'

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
	mock.timers.reset()
})

const field = () => h.scene.stats().chronoUi?.field ?? null
const over = (x, y, d = dt()) => h.pointer('dragover', x, y, { dataTransfer: d })
const drop = (x, y, d = dt()) => h.pointer('drop', x, y, { dataTransfer: d })
/** The empty canvas far right of the chronology. */
const EMPTY = { x: 1200, y: 700 }

/** @return {object|null} the field while a file is dragged over the empty canvas */
function setup(items, sel = [A]) {
	h = setupScene(items)
	h.frame()
	h.scene.setSelection(sel)
	h.frame()
	assert.equal(field(), null, 'no field without a drag')
	over(EMPTY.x, EMPTY.y)
	h.frame()
	return field()
}

test('645 AK1: no field on a selected event without a drag, for a card, a key event without a picture, a compact card', () => {
	for (const evKind of ['card', 'key', 'compact']) {
		h = setupScene([chrono(), event({}, { evKind })])
		h.frame()
		h.scene.setSelection([A])
		h.frame()
		assert.equal(field(), null, evKind)
		h.restore()
		h = null
	}
})

test('645 AK2: while a file is dragged the card is the field, wherever the pointer is; on it the file goes to the event', () => {
	const f = setup([chrono(), event()])
	assert.ok(f, 'the field shows while the pointer is on the empty canvas')
	// the card as drawn: as wide as the event, inside the frame, no box above or below it
	assert.deepEqual([f.x, f.w], [100 + 240, 160], JSON.stringify(f))
	assert.ok(f.y >= TOP && f.y + f.h <= TOP + 360 && f.h < 120, JSON.stringify(f))
	const x = f.x + f.w / 2
	const y = f.y + f.h / 2
	assert.deepEqual(h.scene.chronoDragOver({ x, y }), { id: F, at: null, event: A })
	const e = over(x, y)
	assert.equal(e.defaultPrevented, true, 'the drop is allowed')
	assert.equal(e.dataTransfer.dropEffect, 'copy')
	h.frame()
	assert.equal(h.scene.stats().chronoUi?.plus ?? null, null, 'no "+" on the line: the picture goes to the event')
	assert.equal(drop(x, y).defaultPrevented, true)
	assert.deepEqual(h.intents('chDrop'), [{ type: 'chDrop', id: F, event: A, file: PNG }])
})

test('645 AK2 (job 623): beside the card outside the frame nothing; nothing covers the frame above the card', () => {
	const f = setup([chrono(), event()])
	const x = f.x + f.w / 2
	for (const [px, py] of [[x, TOP - 6], [x, TOP - 60], [f.x - 30, TOP - 6]]) {
		assert.equal(h.scene.chronoDragOver({ x: px, y: py }), null, JSON.stringify([px, py]))
		assert.equal(over(px, py).defaultPrevented, false)
		assert.equal(drop(px, py).defaultPrevented, false)
	}
	assert.deepEqual(h.intents('chDrop'), [])
})

test('645 AK3: the field goes on drop, dragleave, Esc and after the idle time', () => {
	mock.timers.enable({ apis: ['setTimeout'] })
	setup([chrono(), event()])
	drop(EMPTY.x, EMPTY.y)
	h.frame()
	assert.equal(field(), null, 'drop')
	over(EMPTY.x, EMPTY.y)
	h.frame()
	assert.ok(field())
	h.pointer('dragleave', EMPTY.x, EMPTY.y, { dataTransfer: dt() })
	h.frame()
	assert.equal(field(), null, 'dragleave')
	over(EMPTY.x, EMPTY.y)
	h.frame()
	assert.ok(field())
	h.key('Escape')
	h.frame()
	assert.equal(field(), null, 'Esc')
	h.scene.setSelection([A])
	h.frame()
	over(EMPTY.x, EMPTY.y)
	mock.timers.tick(FILE_DRAG_IDLE_MS - 100)
	over(EMPTY.x, EMPTY.y)
	mock.timers.tick(FILE_DRAG_IDLE_MS - 100)
	h.frame()
	assert.ok(field(), 'a dragover keeps it')
	mock.timers.tick(200)
	h.frame()
	assert.equal(field(), null, 'idle: gone')
})

test('645 AK4: the line beside the card as before: a picture card at the date', () => {
	const f = setup([chrono({ h: 600 }), event({ y: 180 })])
	assert.ok(f)
	assert.deepEqual(h.scene.chronoDragOver({ x: 100 + 6 * 80 + 10, y: 400 }), { id: F, at: '2022' })
	drop(100 + 6 * 80 + 10, 400)
	over(EMPTY.x, EMPTY.y)
	drop(f.x + f.w / 2, f.y + f.h / 2)
	assert.deepEqual(h.intents('chDrop'), [{ type: 'chDrop', id: F, at: '2022', file: PNG }, { type: 'chDrop', id: F, event: A, file: PNG }])
})

test('645 AK4 (round 1): the stem between the card and the line shows "+" and a drop there makes a picture card at the date', () => {
	const f = setup([chrono(), event()])
	const x = f.x + 20
	const y = f.y + f.h + 12
	const ab = h.model.abs(A)
	assert.ok(y > f.y + f.h && y < ab.y + ab.h, 'inside the event box, below its card: ' + JSON.stringify({ ab, f }))
	const o = h.scene.chronoDragOver({ x, y })
	assert.ok(o && typeof o.at === 'string' && o.event === undefined, JSON.stringify(o))
	h.frame()
	assert.ok(h.scene.stats().chronoUi?.plus, 'the "+" shows')
	drop(x, y)
	assert.deepEqual(h.intents('chDrop'), [{ type: 'chDrop', id: F, at: o.at, file: PNG }])
})

test('645 AK4: a card under the line: the field is the card below the line and takes the file', () => {
	const f = setup([chrono(), event({ y: 240 }, { side: 'below' })])
	assert.ok(f, 'the field shows')
	const x = f.x + f.w / 2
	const y = f.y + f.h - 2
	assert.equal(over(x, y).defaultPrevented, true)
	drop(x, y)
	assert.deepEqual(h.intents('chDrop'), [{ type: 'chDrop', id: F, event: A, file: PNG }])
})

test('645 AK4 risks: no field, the card does not take the file, the drop never gives the event a picture: a picture, a locked event, a locked chronology, mode view, no selection', () => {
	const f = setup([chrono(), event()])
	const at = { x: f.x + f.w / 2, y: f.y + 4 }
	const none = (items, sel, why, prep = () => {}) => {
		h.restore()
		h = setupScene(items)
		h.frame()
		h.scene.setSelection(sel)
		prep()
		h.frame()
		over(EMPTY.x, EMPTY.y)
		h.frame()
		assert.equal(field(), null, why)
		const o = h.scene.chronoDragOver(at)
		assert.equal(o?.event, undefined, why)
		assert.equal(h.scene.stats().chronoUi?.field ?? null, null, why)
		// (round 1) the drop does what the drag showed: never the event's picture (a picture stays, a locked event too)
		drop(at.x, at.y)
		assert.deepEqual(h.intents('chDrop').filter((i) => 'event' in i), [], why)
	}
	none([chrono(), event({}, { evKind: 'image', img: ['data:image/png;base64,AAAA'] })], [A], 'it has a picture')
	none([chrono(), event({ lock: { by: 'u1', at: 1 } })], [A], 'a locked event')
	none([chrono({ lock: { by: 'u1', at: 1 } }), event()], [A], 'a locked chronology')
	none([chrono(), event()], [], 'nothing selected')
	none([chrono(), event()], [A], 'mode view', () => h.scene.setMode('view'))
})

test('a drag without files is not the scene\'s and shows no field', () => {
	h = setupScene([chrono(), event()])
	h.frame()
	h.scene.setSelection([A])
	h.frame()
	const e = h.pointer('dragover', 340, 110, { dataTransfer: { types: ['text/plain'], dropEffect: 'move' } })
	h.frame()
	assert.equal(e.defaultPrevented, false)
	assert.equal(e.dataTransfer.dropEffect, 'move')
	assert.equal(field(), null)
})

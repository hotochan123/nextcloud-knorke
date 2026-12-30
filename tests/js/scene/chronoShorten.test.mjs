/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 631 AK5: the button "shorten" outside of "‹ earlier" and "later ›" (SceneManager, InputController,
 * ChronoController; the renderer is a stub): only at an end that reaches past its content; a click, a pen's and a
 * finger's tap ask for it once (intent chFit); a finger's drag pans; a release beside it does nothing; what lies
 * beside it is hit as before.
 */
import { test, describe, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { note, setupScene } from './sceneHarness.mjs'
import { paintChronoUi } from '../../../src/scene/nodes/chronoControls.js'

const F = '01JA00000000000000000000F1'
const A = '01JA00000000000000000000E1'
const B = '01JA00000000000000000000E2'
const N = '01JA00000000000000000000N1'
const chrono = (o = {}, ch = {}) => ({ id: F, t: 'frame', x: 400, y: 100, w: 960, h: 360, r: 0, z: 'a0', parent: null, data: { title: 'History', ch: { start: '2016', unit: 'year', scale: 'even', ...ch } }, style: { fill: '#ffffff' }, ...o })
const event = (id, at) => ({ id, t: 'shape', x: (Number(at) - 2016) * 80 - 80, y: 60, w: 160, h: 120, r: 0, z: 'i1', parent: F, data: { kind: 'chEvent', at, side: 'above', text: 'x' }, style: {} })
/** 2016 to 2028; content 2019 to 2024: both ends reach past it. */
const LOOSE = () => [event(A, '2019'), event(B, '2024')]
const ZOOMS = [0.5, 1, 2]

let h = null
afterEach(() => {
	h?.restore()
	h = null
})
function show(items, scale = 1, sel = [F]) {
	h?.restore()
	h = setupScene(items)
	h.scene.setCamera({ x: 0, y: 0, scale })
	h.scene.setSelection(sel)
	h.frame()
	h.log.length = 0
}
const ends = () => h.scene.stats().chronoUi?.ends ?? null
const mid = (b, scale = 1) => [(b.x + b.w / 2) * scale, (b.y + b.h / 2) * scale]
function press(x, y, type = 'mouse', to = null) {
	const o = { pointerType: type, pointerId: type === 'mouse' ? 1 : 7 }
	h.pointer('pointerdown', x, y, o)
	for (const [tx, ty] of to ?? []) h.pointer('pointermove', tx, ty, o)
	const [ux, uy] = to?.at(-1) ?? [x, y]
	h.pointer('pointerup', ux, uy, o)
	h.frame()
}

describe('job 631 AK5: "shorten" beside the ends', () => {
	test('only at an end that reaches past its content, outside of its pill; with an event selected too', () => {
		show([chrono(), ...LOOSE()])
		for (const sel of [[F], [A]]) {
			h.scene.setSelection(sel)
			h.frame()
			const e = ends()
			assert.equal(e.fitLeft.label, 'shorten')
			assert.ok(e.fitLeft.x + e.fitLeft.w < e.left.x && e.fitRight.x > e.right.x + e.right.w)
			assert.ok(e.fitLeft.w >= 44 && e.left.w >= 44 && e.right.w >= 44, 'a finger\'s width each')
		}
		show([chrono(), event(A, '2016'), event(B, '2024')])
		assert.deepEqual([ends().fitLeft, !!ends().fitRight], [undefined, true])
		show([chrono(), event(A, '2019'), event(B, '2027')])
		assert.deepEqual([!!ends().fitLeft, ends().fitRight], [true, undefined])
		show([chrono()])
		assert.deepEqual([ends().fitLeft, ends().fitRight], [undefined, undefined], 'an empty one')
		show([chrono({}, { scale: 'log', start: '1900', v: 2 }), event(A, '2019')])
		assert.deepEqual([!!ends().fitLeft, ends().fitRight, ends().right], [true, undefined, null], 'logarithmic')
		show([chrono({ lock: { by: 'u1', at: 1 } }), ...LOOSE()])
		assert.equal(ends(), null)
		show([chrono(), ...LOOSE()])
		h.scene.setMode('view')
		h.frame()
		assert.equal(ends(), null, 'view')
	})

	for (const scale of ZOOMS) {
		test(`zoom ${scale}: mouse, pen and finger ask once for their end; the pill beside it still steps`, () => {
			for (const type of ['mouse', 'pen', 'touch']) {
				show([chrono(), ...LOOSE()], scale)
				const e = ends()
				press(...mid(e.fitLeft, scale), type)
				press(...mid(e.fitRight, scale), type)
				assert.deepEqual(h.intents(), [{ type: 'chFit', id: F, side: 'left' }, { type: 'chFit', id: F, side: 'right' }], type)
				h.log.length = 0
				press(...mid(e.left, scale), type)
				press(...mid(e.right, scale), type)
				assert.deepEqual(h.intents(), [{ type: 'chExtend', id: F, side: 'left', k: 1 }, { type: 'chExtend', id: F, side: 'right', k: 1 }], type)
				assert.deepEqual(h.scene.getSelection(), [F])
			}
		})

		test(`zoom ${scale}: a finger beside the button on a note hits the note; within 44 px on empty canvas the button`, () => {
			for (const part of ['fitLeft', 'fitRight']) {
				show([chrono(), ...LOOSE()], scale)
				const b = ends()[part]
				const [x] = mid(b, scale)
				const y = (b.y + b.h) * scale + 5
				press(x, y, 'touch')
				assert.equal(h.intents('chFit').length, 1, part + ' alone')
				show([chrono(), ...LOOSE(), note(N, { x: x / scale - 50 / scale, y: (y - 3) / scale, w: 100 / scale, h: 60 / scale, z: 'a9' })], scale)
				press(x, y, 'touch')
				assert.deepEqual(h.intents('chFit'), [], part)
				assert.deepEqual(h.scene.getSelection(), [N], part)
			}
		})
	}

	test('released beside it, Esc: nothing; a finger\'s drag pans; moved off and back it counts', () => {
		show([chrono(), ...LOOSE()])
		const [x, y] = mid(ends().fitLeft)
		for (const type of ['mouse', 'pen']) {
			press(x, y, type, [[x, y + 30], [x, y + 80]])
			assert.deepEqual(h.intents(), [], type)
		}
		press(x, y, 'mouse', [[x, y + 80], [x + 2, y + 2]])
		assert.equal(h.intents('chFit').length, 1)
		h.log.length = 0
		h.pointer('pointerdown', x, y)
		h.frame()
		assert.equal(ends().pressed, 'fitLeft')
		h.key('Escape')
		h.pointer('pointerup', x, y)
		h.frame()
		assert.deepEqual(h.intents('chFit'), [])
		h.scene.setSelection([F])
		h.frame()
		press(x, y, 'touch', [[x + 60, y], [x + 140, y]])
		assert.deepEqual(h.intents(), [])
		assert.notDeepEqual(h.scene.getCamera(), { x: 0, y: 0, scale: 1 }, 'panned')
	})

	test('the mouse over it: marked, its button painted with its text', () => {
		show([chrono(), ...LOOSE()])
		const [x, y] = mid(ends().fitRight)
		h.pointer('pointermove', x, y)
		h.frame()
		assert.equal(ends().hover, 'fitRight')
		const texts = []
		const c = new Proxy({}, { get: (o, k) => (k === 'fillText' ? (s) => texts.push(s) : k in o ? o[k] : () => ({ width: 10 })), set: (o, k, v) => { o[k] = v; return true } })
		paintChronoUi(c, h.scene.stats().chronoUi, 1, '#0082c9')
		assert.equal(texts.filter((s) => s === 'shorten').length, 2)
	})

	test('while an event dragged to an end shows "Extend line": none; afterwards back', () => {
		show([chrono(), ...LOOSE()], 1, [B])
		const bx = 400 + (2024 - 2016) * 80
		h.pointer('pointerdown', bx, 200)
		for (let x = bx; x <= bx + 420; x += 30) h.pointer('pointermove', x, 200)
		h.frame()
		assert.equal(ends()?.fitRight, undefined)
		assert.equal(ends()?.fitLeft, undefined)
		h.key('Escape')
		h.pointer('pointerup', bx + 420, 200)
		h.frame()
		assert.ok(ends().fitRight && ends().fitLeft)
	})
})

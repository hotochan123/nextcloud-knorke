/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 530 (chronology, step 4: use), the scene (SceneManager,
 * InputController, ChronoController; the renderer is a stub):
 * - AK1 the plus and the date over the line; none off it, with a pen, in mode
 *   view, on a locked chronology, zoomed far out; a click asks for an event
 *   (intent chCreate), a drag for a period, Esc drops it, Shift keeps the marquee
 * - AK4 the pills "earlier" and "later" of the selected chronology: a click
 *   one step (intent chExtend), a drag whole steps
 * - AK5 the keys E, R, ← →, Tab
 * - AK9 the hint, the plus and the pills are UI (setChronoUi), never items
 */
import { test, describe, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { FRAME_TITLE_BAND } from '../../../src/model/tokens.js'
import { callsOf, setupScene } from './sceneHarness.mjs'

const F = '01JA00000000000000000000F1'
const A = '01JA00000000000000000000E1'
const P = '01JA00000000000000000000P1'

/** A chronology at (100, 100): 12 years of 80 from 2016, 360 high (the line at world y 280). */
const chrono = (o = {}, ch = { start: '2016', unit: 'year', scale: 'even' }) => ({ id: F, t: 'frame', x: 100, y: 100, w: 960, h: 360, r: 0, z: 'a0', parent: null, data: { title: 'History', ch }, style: { fill: '#ffffff' }, ...o })
const event = (id, at, o = {}) => ({ id, t: 'shape', x: (Number(at) - 2016) * 80 - 80, y: 60, w: 160, h: 120, r: 0, z: 'i1', parent: F, data: { kind: 'chEvent', at, side: 'above', text: 'x' }, style: {}, ...o })
const LINE = 280
/** The world x of a year. */
const yx = (y) => 100 + (y - 2016) * 80

let h = null
afterEach(() => {
	h?.restore()
	h = null
})

function setup(items) {
	h = setupScene(items)
	h.frame()
	return h
}
const ui = () => h.scene.stats().chronoUi
const select = (ids) => {
	h.scene.setSelection(ids)
	h.frame()
}

describe('job 530 AK1: the zone of the line', () => {
	test('a mouse on the line: the plus at the snapped year, its date above, the hint below; gone off the line and over an event\'s point', () => {
		setup([chrono(), event(A, '2024')])
		h.pointer('pointermove', yx(2020) + 20, LINE + 10)
		h.frame()
		const s = ui()
		assert.deepEqual(s.plus, { x: yx(2020), y: LINE })
		assert.equal(s.badges[0].text, '2020')
		assert.equal(s.badges[0].above, true)
		assert.equal(s.badges[1].above, false, 'the hint below')
		assert.ok(callsOf('setChronoUi').some((c) => c[0]?.plus?.x === yx(2020)), 'handed to the renderer')
		h.pointer('pointermove', yx(2020), LINE + 20)
		h.frame()
		assert.equal(ui(), null, 'off the line')
		h.pointer('pointermove', yx(2024) + 3, LINE)
		h.frame()
		assert.equal(ui(), null, 'on the event\'s point')
	})

	test('none with a pen, in mode view, on a locked chronology, below a scale of 0.4', () => {
		setup([chrono()])
		h.pointer('pointermove', yx(2020), LINE, { pointerType: 'pen' })
		h.frame()
		assert.equal(ui(), null, 'a pen')
		h.restore()
		setup([chrono({ lock: { by: 'u1', at: 1 } })])
		h.pointer('pointermove', yx(2020), LINE)
		h.frame()
		assert.equal(ui(), null, 'locked')
		h.restore()
		setup([chrono()])
		h.scene.setMode('view')
		h.pointer('pointermove', yx(2020), LINE)
		h.frame()
		assert.equal(ui(), null, 'view')
		h.restore()
		setup([chrono()])
		h.scene.setCamera({ x: 0, y: 0, scale: 0.3 })
		h.frame()
		h.pointer('pointermove', yx(2020) * 0.3, LINE * 0.3)
		h.frame()
		assert.equal(ui(), null, 'zoomed out')
	})

	test('a click asks for an event at the year; a drag from 2022 back to 2018 for a period 2018–2022 with its ghost', () => {
		setup([chrono()])
		h.pointer('pointerdown', yx(2020) + 10, LINE + 5)
		h.pointer('pointerup', yx(2020) + 10, LINE + 5)
		h.frame()
		assert.deepEqual(h.intents('chCreate'), [{ type: 'chCreate', id: F, kind: 'chEvent', at: '2020' }])
		h.log.length = 0
		h.pointer('pointerdown', yx(2022), LINE)
		h.pointer('pointermove', yx(2021), LINE)
		h.pointer('pointermove', yx(2018), LINE)
		h.frame()
		assert.deepEqual(ui().ghost, { x: yx(2018), y: LINE + 60, w: 320 })
		assert.equal(ui().badges[0].text, '2018 – 2022 · 4 years')
		h.pointer('pointerup', yx(2018), LINE)
		h.frame()
		assert.deepEqual(h.intents('chCreate'), [{ type: 'chCreate', id: F, kind: 'chPeriod', from: '2018', to: '2022' }])
	})

	test('Esc drops a drawing; Shift on the line keeps the marquee', () => {
		setup([chrono()])
		h.pointer('pointerdown', yx(2018), LINE)
		h.pointer('pointermove', yx(2021), LINE)
		h.key('Escape')
		h.pointer('pointerup', yx(2021), LINE)
		h.frame()
		assert.equal(h.intents('chCreate').length, 0)
		h.pointer('pointerdown', yx(2018), LINE, { shiftKey: true })
		h.pointer('pointermove', yx(2021), LINE + 40, { shiftKey: true })
		h.pointer('pointerup', yx(2021), LINE + 40, { shiftKey: true })
		h.frame()
		assert.equal(h.intents('chCreate').length, 0, 'Shift: no period')
	})
})

describe('job 530 AK4: the ends', () => {
	test('the selected chronology shows its pills; a click on "earlier" asks for one step, a drag on "later" for whole steps', () => {
		setup([chrono()])
		assert.equal(ui(), null)
		select([F])
		const e = ui().ends
		assert.equal(e.id, F)
		assert.ok(e.left.x + e.left.w < 100 && e.right.x > 1060)
		const lx = e.left.x + e.left.w / 2
		h.pointer('pointerdown', lx, LINE)
		h.pointer('pointerup', lx, LINE)
		h.frame()
		assert.deepEqual(h.intents('chExtend'), [{ type: 'chExtend', id: F, side: 'left', k: 1 }])
		h.log.length = 0
		const rx = e.right.x + 10
		h.pointer('pointerdown', rx, LINE)
		h.pointer('pointermove', rx + 100, LINE)
		h.pointer('pointermove', rx + 245, LINE)
		h.frame()
		assert.ok(ui().badges.some((b) => b.text.includes('2031')), 'the end it would get: ' + JSON.stringify(ui().badges))
		h.pointer('pointerup', rx + 245, LINE)
		h.frame()
		assert.deepEqual(h.intents('chExtend'), [{ type: 'chExtend', id: F, side: 'right', k: 3 }])
	})

	test('a logarithmic chronology has only "earlier"; a locked one none', () => {
		setup([chrono({}, { start: '2016', unit: 'year', scale: 'log' })])
		select([F])
		assert.equal(ui().ends.right, null)
		h.restore()
		setup([chrono({ lock: { by: 'u1', at: 1 } })])
		select([F])
		assert.equal(ui()?.ends ?? null, null)
	})
})

describe('job 530 AK5: the keys', () => {
	test('E and R on a selected chronology ((job 648) on an event they write into it); ← → on an event; Tab walks the children by date', () => {
		setup([chrono(), event(A, '2024'), { ...event(P, '2018'), x: 160, y: 170, w: 160, h: 20, data: { kind: 'chPeriod', from: '2018', to: '2020', text: '' } }])
		select([F])
		h.focusCanvas()
		h.key('e')
		h.key('r')
		assert.deepEqual(h.intents('chAdd'), [{ type: 'chAdd', id: F, kind: 'chEvent', hint: null }, { type: 'chAdd', id: F, kind: 'chPeriod', hint: null }])
		h.log.length = 0
		h.key('Tab')
		h.frame()
		assert.deepEqual(h.scene.getSelection(), [P], 'the earliest first')
		h.key('Tab')
		h.frame()
		assert.deepEqual(h.scene.getSelection(), [A])
		h.key('ArrowRight')
		h.key('ArrowLeft', { shiftKey: true })
		assert.deepEqual(h.intents('chStep'), [{ type: 'chStep', id: A, dir: 1, shift: false }, { type: 'chStep', id: A, dir: -1, shift: true }])
		assert.equal(h.intents('nudge').length, 0, 'no nudge')
		// (job 648) E on a selected event writes into it: no new event
		assert.equal(h.key('e').defaultPrevented, true)
		assert.deepEqual(h.intents('chAdd'), [])
		const ta = h.container.descendants().find((el) => el.tagName === 'TEXTAREA' && el.hasAttribute('data-knorke-editor'))
		assert.ok(ta?.value.endsWith('e'), 'the letter is in its editor')
	})
})

describe('job 583 AK8: arrow keys on events and periods of a chronology', () => {
	const N = '01JA00000000000000000000N1'
	const B = '01JA00000000000000000000E2'
	const note = { id: N, t: 'sticky', x: 3000, y: 0, w: 200, h: 200, r: 0, z: 'z1', parent: null, data: { text: 'n' }, style: {} }
	const sent = () => h.intents('chNudge').map((i) => [[...i.ids].sort(), i.ux, i.uy, i.shift, [...i.origin.keys()].sort()])

	test('one event of a logarithmic line: ← → are chStep, ↑ ↓ chNudge; several, or an event with a note: chNudge, never a move by pixels', () => {
		setup([chrono({}, { start: '2016', unit: 'year', scale: 'log' }), event(A, '2019'), event(B, '2021'), note])
		select([A])
		h.focusCanvas()
		h.key('ArrowRight')
		h.key('ArrowLeft', { shiftKey: true })
		assert.deepEqual(h.intents('chStep'), [{ type: 'chStep', id: A, dir: 1, shift: false }, { type: 'chStep', id: A, dir: -1, shift: true }])
		h.key('ArrowUp')
		h.key('ArrowDown', { shiftKey: true })
		assert.deepEqual(sent(), [[[A], 0, -1, false, [A]], [[A], 0, 1, true, [A]]])
		h.log.length = 0
		select([A, B])
		h.key('ArrowRight')
		h.key('ArrowLeft', { shiftKey: true })
		assert.deepEqual(sent(), [[[A, B].sort(), 1, 0, false, [A, B].sort()], [[A, B].sort(), -1, 0, true, [A, B].sort()]])
		h.log.length = 0
		select([A, N])
		h.key('ArrowRight')
		assert.deepEqual(sent(), [[[A, N].sort(), 1, 0, false, [A, N].sort()]])
		assert.equal(h.intents('move').length + h.intents('chStep').length, 0)
	})

	test('without an event the move by 1 and 10; an event whose chronology is selected too moves with it; mode view: nothing', () => {
		setup([chrono(), event(A, '2019'), note])
		select([N])
		h.focusCanvas()
		h.key('ArrowDown')
		h.key('ArrowRight', { shiftKey: true })
		assert.deepEqual(h.intents('move').map((i) => [i.dx, i.dy, i.nudge]), [[0, 1, true], [10, 0, true]])
		h.log.length = 0
		select([F, A])
		h.key('ArrowRight')
		assert.deepEqual(h.intents('move').map((i) => [i.ids, i.dx]), [[[F], 1]])
		assert.equal(h.intents('chNudge').length, 0)
		h.log.length = 0
		select([A, N])
		h.scene.setMode('view')
		h.key('ArrowRight')
		assert.equal(h.intents('chNudge').length + h.intents('move').length + h.intents('chStep').length, 0)
	})
})

describe('job 530 AK3, AK9: more', () => {
	test('a drag from 1990 back to 1949 (a line from 1940): the badge "1949 – 1990 · 41 years", a period 1949–1990', () => {
		setup([chrono({ w: 60 * 80 }, { start: '1940', unit: 'year', scale: 'even' })])
		h.scene.setCamera({ x: 0, y: 0, scale: 0.5 })
		h.frame()
		const sx = (y) => (100 + (y - 1940) * 80) * 0.5
		h.pointer('pointerdown', sx(1990), LINE * 0.5)
		h.pointer('pointermove', sx(1980), LINE * 0.5)
		h.pointer('pointermove', sx(1949), LINE * 0.5)
		h.frame()
		assert.equal(ui().badges[0].text, '1949 – 1990 · 41 years')
		h.pointer('pointerup', sx(1949), LINE * 0.5)
		assert.deepEqual(h.intents('chCreate'), [{ type: 'chCreate', id: F, kind: 'chPeriod', from: '1949', to: '1990' }])
	})

	test('E without a chronology selected: no chAdd (the key does what it did before)', () => {
		setup([chrono()])
		h.focusCanvas()
		h.key('e')
		assert.equal(h.intents('chAdd').length, 0)
		select([F])
		h.scene.setMode('view')
		h.key('e')
		assert.equal(h.intents('chAdd').length, 0, 'view: nothing')
	})
})

describe('job 530 round 2: a finger on the ends; (job 645) the bar keeps no picture field free', () => {
	test('a finger tap on "‹ earlier" asks for one step; (job 533) a finger drag on "later ›" pans, it changes nothing', () => {
		setup([chrono()])
		select([F])
		const e = ui().ends
		const lx = e.left.x + e.left.w / 2
		h.pointer('pointerdown', lx, LINE, { pointerType: 'touch', pointerId: 9 })
		h.pointer('pointerup', lx, LINE, { pointerType: 'touch', pointerId: 9 })
		h.frame()
		assert.deepEqual(h.intents('chExtend'), [{ type: 'chExtend', id: F, side: 'left', k: 1 }])
		h.log.length = 0
		const rx = e.right.x + 10
		h.pointer('pointerdown', rx, LINE + 20, { pointerType: 'touch', pointerId: 9 })
		h.pointer('pointermove', rx + 100, LINE + 20, { pointerType: 'touch', pointerId: 9 })
		h.pointer('pointermove', rx + 245, LINE + 20, { pointerType: 'touch', pointerId: 9 })
		h.pointer('pointerup', rx + 245, LINE + 20, { pointerType: 'touch', pointerId: 9 })
		h.frame()
		assert.deepEqual(h.intents('chExtend'), [], 'job 533: the finger only pans')
		assert.notDeepEqual(h.scene.getCamera(), { x: 0, y: 0, scale: 1 }, 'it panned')
	})

	test('(job 645) an event without a picture: no picture field without a drag, the selection box keeps no room for one (a card under the line)', () => {
		const boxes = []
		h = setupScene([chrono(), event(A, '2020', { y: 240, data: { kind: 'chEvent', at: '2020', side: 'below', text: 'x' } })], { on: { onSelectionBox: (b) => boxes.push(b) } })
		h.frame()
		select([A])
		assert.equal(ui()?.field ?? null, null, 'no field')
		const b = boxes.at(-1).box
		const ab = h.model.abs(A)
		// the box ends at the event (its gap frame), not 80 above or below it
		assert.ok(b.y >= ab.y - 20 && b.y + b.h <= ab.y + ab.h + 20, JSON.stringify({ b, ab }))
	})

	test('(job 645) an event near the top of its chronology: the bar keeps the chronology\'s tab free', () => {
		const boxes = []
		h = setupScene([chrono(), event(A, '2020', { y: 10 })], { on: { onSelectionBox: (b) => boxes.push(b) } })
		h.frame()
		select([A])
		const b = boxes.at(-1).box
		assert.ok(b.y <= 100 - FRAME_TITLE_BAND, 'the box reaches over the tab: ' + JSON.stringify(b))
	})
})

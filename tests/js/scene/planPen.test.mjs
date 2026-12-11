/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 533 (project plan and chronology, step 6: tablet with pen, A7),
 * the scene (SceneManager, InputController, PlanController, ChronoController;
 * the renderer is a stub):
 * - AK1 a pen tap in an empty row offers "Bar here" (44 screen px high at
 *   every zoom); a tap on it asks for the bar, any other press or Esc drops it
 * - AK2 a pen drag in an empty row draws the bar like the mouse
 * - AK3 a pen tap on the line offers "Event · date" and "Period from here";
 *   the period mode ends the period at the next tap on the line (in order),
 *   the same date or Esc: nothing
 * - AK4 a finger on a bar, a milestone, an event, a period or their handles
 *   pans and never changes them; its tap selects; it never takes an offer
 *   (job 562: only once a pen was seen; before that the finger drags them,
 *   its own describe block)
 * - AK6 the handles of a bar under the pen have the pen's look (16)
 * - risks: the spot taken by another client before the tap, the plan locked
 *   while offered
 */
import { test, describe, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { OFFER_H_PX, planOfferPill } from '../../../src/scene/nodes/planControls.js'
import { offerChronoPills } from '../../../src/scene/nodes/chronoControls.js'
import { TRANSFORM_HANDLE_TOUCH_PX } from '../../../src/model/tokens.js'
import { callsOf, setupScene } from './sceneHarness.mjs'

const F = '01JA00000000000000000000F1'
const C = '01JA00000000000000000000C1'
const B1 = '01JA00000000000000000000B1'
const B2 = '01JA00000000000000000000B2'
const E1 = '01JA00000000000000000000E1'
const L = ['l00000001', 'l00000002', 'l00000003']

/** A Z1 plan at (100, 100): head 176 (x0 = 276), axis 64, rows of 80 (y 164, 244, 324), twelve weeks of 80. */
const plan = (o = {}) => ({
	id: F, t: 'frame', x: 100, y: 100, w: 176 + 12 * 80, h: 64 + 3 * 80, r: 0, z: 'a0', parent: null,
	data: { title: 'Plan', lanes: Object.fromEntries(L.map((k, i) => [k, { o: 'i' + i, h: 80, t: 'Row ' + (i + 1) }])), tl: { start: '2027-01-04', unit: 'week', v: 2 } },
	style: { fill: '#ffffff' }, ...o,
})
const bar = (id, x, y, w = 160) => ({ id, t: 'shape', x, y, w, h: 48, r: 0, z: 'b' + id.at(-1), parent: F, data: { kind: 'tlBar', text: id }, style: {} })
/** A chronology at (100, 600): 12 years of 80 from 2016, 360 high (the line at world y 780). */
const chrono = (o = {}) => ({ id: C, t: 'frame', x: 100, y: 600, w: 960, h: 360, r: 0, z: 'a1', parent: null, data: { title: 'History', ch: { start: '2016', unit: 'year', scale: 'even' } }, style: { fill: '#ffffff' }, ...o })
const event = (id, at) => ({ id, t: 'shape', x: (Number(at) - 2016) * 80 - 80, y: 60, w: 160, h: 120, r: 0, z: 'i1', parent: C, data: { kind: 'chEvent', at, side: 'above', text: 'x' }, style: {} })
const LINE = 780
const yx = (y) => 100 + (y - 2016) * 80
/** The middle of row 2 of the plan, and of unit u. */
const ROW2 = 284
const ux = (u) => 276 + u * 80 + 40
const BOX3 = { x: 516, y: 260, w: 80, h: 48 }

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
const pen = (type, x, y, props = {}) => h.pointer(type, x, y, { pointerType: 'pen', pointerId: 3, ...props })
const penTap = (x, y) => {
	pen('pointerdown', x, y)
	pen('pointerup', x, y)
	h.frame()
}
/** (job 562) a pen hovers over empty canvas: from now on the page has seen a pen */
const penSeen = () => {
	pen('pointermove', 40, 40)
	h.frame()
}
const finger = (type, x, y, id = 9) => h.pointer(type, x, y, { pointerType: 'touch', pointerId: id })
const ghost = () => h.scene.stats().planGhost
const ui = () => h.scene.stats().chronoUi
const centre = (b) => [b.x + b.w / 2, b.y + b.h / 2]
/** world → screen with the camera */
const toScreen = ([x, y]) => {
	const c = h.scene.getCamera()
	return [(x - c.x) * c.scale, (y - c.y) * c.scale]
}

describe('job 533 AK1: a pen tap in an empty row offers "Bar here"', () => {
	for (const scale of [0.25, 1, 2]) {
		test('at ' + scale * 100 + ' %: the ghost with the button, 44 screen px high; a tap on it asks for that bar', () => {
			setup([plan()])
			h.scene.setCamera({ x: 0, y: 0, scale })
			h.frame()
			penTap(ux(3) * scale, ROW2 * scale)
			assert.deepEqual(ghost(), { kind: 'bar', box: BOX3, offer: 'Bar here' })
			assert.equal(h.intents('tlCreate').length, 0, 'a tap only offers')
			const g = callsOf('setPlanGhost').at(-1)[0]
			assert.equal(g.pen, true, 'the pen\'s "+" circle')
			const pill = planOfferPill(BOX3, 'Bar here', scale)
			assert.equal(Math.round(pill.h * scale), OFFER_H_PX)
			assert.ok(pill.y + pill.h < BOX3.y, 'above the ghost')
			const [sx, sy] = toScreen(centre(pill))
			penTap(sx, sy)
			assert.deepEqual(h.intents('tlCreate'), [{ type: 'tlCreate', id: F, kind: 'tlBar', rect: BOX3 }])
			assert.equal(ghost(), null, 'the offer ends')
		})
	}

	test('a press elsewhere or Esc drops the offer without a bar; a new tap moves it', () => {
		setup([plan()])
		penTap(ux(3), ROW2)
		assert.ok(ghost()?.offer)
		penTap(ux(6), ROW2 + 80)
		assert.deepEqual(ghost().box, { x: 756, y: 340, w: 80, h: 48 }, 'a new tap moves it')
		h.pointer('pointerdown', 40, 40)
		h.pointer('pointerup', 40, 40)
		h.frame()
		assert.equal(ghost(), null, 'a mouse press off the plan')
		penTap(ux(3), ROW2)
		h.key('Escape')
		h.frame()
		assert.equal(ghost(), null, 'Esc')
		assert.equal(h.intents('tlCreate').length, 0)
	})

	test('a mouse click still makes the bar at once', () => {
		setup([plan()])
		h.pointer('pointerdown', ux(3), ROW2)
		h.pointer('pointerup', ux(3), ROW2)
		h.frame()
		assert.deepEqual(h.intents('tlCreate'), [{ type: 'tlCreate', id: F, kind: 'tlBar', rect: BOX3 }])
	})

	test('risk: another client put a bar there before the tap: nothing; a locked plan drops the offer', () => {
		setup([plan()])
		penTap(ux(3), ROW2)
		h.scene.update(h.model.apply({ upserts: [bar(B2, 176 + 3 * 80, 64 + 80 + 16, 80)] }))
		h.frame()
		const [sx, sy] = centre(planOfferPill(BOX3, 'Bar here', 1))
		penTap(sx, sy)
		assert.equal(h.intents('tlCreate').length, 0)
		h.restore()
		setup([plan()])
		penTap(ux(3), ROW2)
		h.scene.update(h.model.apply({ upserts: [{ ...structuredClone(h.model.get(F)), lock: { by: 'u1', at: 1 } }] }))
		h.frame()
		penTap(sx, sy)
		assert.equal(h.intents('tlCreate').length, 0)
		assert.equal(ghost(), null)
	})
})

describe('job 533 round 1: the offer right after a bar, a plan locked elsewhere', () => {
	test('a bar ending where the offered unit starts: "Bar here" still makes the bar', () => {
		setup([plan(), bar(B1, 176 + 80, 64 + 80 + 16, 160)])
		penTap(ux(3), ROW2)
		assert.deepEqual(ghost()?.box, BOX3)
		penTap(...centre(planOfferPill(BOX3, 'Bar here', 1)))
		assert.deepEqual(h.intents('tlCreate'), [{ type: 'tlCreate', id: F, kind: 'tlBar', rect: BOX3 }])
	})

	test('the plan locked by someone else ends the offer at once, without a press', () => {
		setup([plan()])
		penTap(ux(3), ROW2)
		assert.ok(ghost()?.offer)
		h.scene.update(h.model.apply({ upserts: [{ ...structuredClone(h.model.get(F)), lock: { by: 'u1', at: 1 } }] }))
		h.frame()
		assert.equal(ghost(), null)
	})
})

describe('job 533 AK2: a pen drag in an empty row', () => {
	test('draws a bar over the dragged weeks like the mouse', () => {
		setup([plan()])
		pen('pointerdown', ux(3), ROW2)
		pen('pointermove', ux(4), ROW2)
		pen('pointermove', ux(5), ROW2)
		pen('pointerup', ux(5), ROW2)
		h.frame()
		assert.deepEqual(h.intents('tlCreate'), [{ type: 'tlCreate', id: F, kind: 'tlBar', rect: { x: 516, y: 260, w: 240, h: 48 } }])
		assert.equal(ghost(), null, 'no offer after a drag')
	})

	test('a shaky tap (within 10 px) still offers', () => {
		setup([plan()])
		pen('pointerdown', ux(3), ROW2)
		pen('pointermove', ux(3) + 6, ROW2 + 3)
		pen('pointerup', ux(3) + 6, ROW2 + 3)
		h.frame()
		assert.equal(h.intents('tlCreate').length, 0)
		assert.equal(ghost()?.offer, 'Bar here')
	})
})

describe('job 533 AK3: a pen tap on the line of a chronology', () => {
	test('offers "Event · 2020" and "Period from here" with a dot; "Event" asks for the event', () => {
		setup([chrono()])
		penTap(yx(2020) + 10, LINE + 18)
		const s = ui()
		assert.deepEqual(s.dot, { x: yx(2020), y: LINE })
		assert.deepEqual(s.offer, { x: yx(2020), lineY: LINE, event: 'Event · 2020', period: 'Period from here' })
		assert.equal(h.intents('chCreate').length, 0, 'a tap only offers (within the pen\'s 22 px)')
		const p = offerChronoPills(s.offer, 1)
		assert.equal(p.event.h, OFFER_H_PX)
		assert.ok(p.event.y + p.event.h < LINE && p.period.y > LINE, 'above and below the line')
		penTap(...centre(p.event))
		assert.deepEqual(h.intents('chCreate'), [{ type: 'chCreate', id: C, kind: 'chEvent', at: '2020' }])
		assert.equal(ui(), null)
	})

	test('"Period from here", then a tap on 2017: a period 2017–2020; the hovering pen shows it first', () => {
		setup([chrono()])
		penTap(yx(2020), LINE)
		penTap(...centre(offerChronoPills(ui().offer, 1).period))
		assert.deepEqual(ui().dot, { x: yx(2020), y: LINE })
		assert.equal(ui().badges[0].text, 'Tap the end')
		pen('pointermove', yx(2017), LINE + 5)
		h.frame()
		assert.deepEqual(ui().ghost, { x: yx(2017), y: LINE - 14, w: 240, h: 28 })
		assert.equal(ui().badges[0].text, '2017 – 2020 · 3 years')
		penTap(yx(2017), LINE + 5)
		assert.deepEqual(h.intents('chCreate'), [{ type: 'chCreate', id: C, kind: 'chPeriod', from: '2017', to: '2020' }])
		assert.equal(ui(), null, 'the mode ends')
	})

	test('the same date, a tap off the line or Esc end the period mode without a period', () => {
		setup([chrono()])
		const startPeriod = () => {
			penTap(yx(2020), LINE)
			penTap(...centre(offerChronoPills(ui().offer, 1).period))
		}
		startPeriod()
		penTap(yx(2020) + 5, LINE)
		assert.equal(ui(), null)
		startPeriod()
		penTap(yx(2023), LINE + 120)
		assert.equal(ui(), null)
		startPeriod()
		h.key('Escape')
		h.frame()
		assert.equal(ui(), null)
		assert.equal(h.intents('chCreate').length, 0)
	})

	test('a pen drag along the line makes a period like the mouse', () => {
		setup([chrono()])
		pen('pointerdown', yx(2022), LINE)
		pen('pointermove', yx(2021), LINE)
		pen('pointermove', yx(2018), LINE)
		pen('pointerup', yx(2018), LINE)
		h.frame()
		assert.deepEqual(h.intents('chCreate'), [{ type: 'chCreate', id: C, kind: 'chPeriod', from: '2018', to: '2022' }])
	})
})

describe('job 533 AK4 (job 562 AK4: once a pen was seen): the finger only pans and zooms', () => {
	test('a finger drag on a bar pans and moves nothing; its tap selects the bar', () => {
		setup([plan(), bar(B1, 176 + 80, 64 + 16)])
		penSeen()
		finger('pointerdown', 380, 204)
		finger('pointermove', 400, 204)
		finger('pointermove', 480, 204)
		finger('pointerup', 480, 204)
		h.frame()
		assert.deepEqual(h.intents('move'), [])
		assert.notDeepEqual(h.scene.getCamera(), { x: 0, y: 0, scale: 1 }, 'it panned')
		h.scene.setCamera({ x: 0, y: 0, scale: 1 })
		h.frame()
		finger('pointerdown', 380, 204, 10)
		finger('pointerup', 380, 204, 10)
		h.frame()
		assert.deepEqual(h.scene.getSelection(), [B1])
	})

	test('a finger on the handle of the selected bar pans, no transform; on an event it pans', () => {
		setup([plan(), bar(B1, 176 + 80, 64 + 16), chrono(), event(E1, '2020')])
		penSeen()
		h.scene.setSelection([B1])
		h.frame()
		const right = h.scene.handles().find((x) => x.name === 'mr' || x.name === 'r' || x.name === 'e')
		assert.ok(right, 'a side handle: ' + JSON.stringify(h.scene.handles().map((x) => x.name)))
		finger('pointerdown', right.x, right.y)
		finger('pointermove', right.x + 30, right.y)
		finger('pointermove', right.x + 120, right.y)
		finger('pointerup', right.x + 120, right.y)
		h.frame()
		assert.deepEqual(h.intents('transform'), [])
		assert.deepEqual(h.intents('move'), [])
		h.scene.setCamera({ x: 0, y: 0, scale: 1 })
		h.scene.setSelection([])
		h.frame()
		const ev = h.model.abs(E1)
		finger('pointerdown', ev.x + 40, ev.y + 40, 11)
		finger('pointermove', ev.x + 60, ev.y + 40, 11)
		finger('pointermove', ev.x + 160, ev.y + 40, 11)
		finger('pointerup', ev.x + 160, ev.y + 40, 11)
		h.frame()
		assert.deepEqual(h.intents('move'), [])
		assert.notDeepEqual(h.scene.getCamera(), { x: 0, y: 0, scale: 1 })
	})

	test('a finger tap on "Bar here" makes nothing, the offer stays', () => {
		setup([plan()])
		penTap(ux(3), ROW2)
		const [sx, sy] = centre(planOfferPill(BOX3, 'Bar here', 1))
		finger('pointerdown', sx, sy)
		finger('pointerup', sx, sy)
		h.frame()
		assert.equal(h.intents('tlCreate').length, 0)
		assert.equal(ghost()?.offer, 'Bar here')
	})

	test('a finger drag in an empty row pans and offers nothing', () => {
		setup([plan()])
		penSeen()
		finger('pointerdown', ux(3), ROW2)
		finger('pointermove', ux(3) + 30, ROW2)
		finger('pointermove', ux(5), ROW2)
		finger('pointerup', ux(5), ROW2)
		h.frame()
		assert.equal(h.intents('tlCreate').length, 0)
		assert.equal(ghost(), null)
	})
})

describe('job 562: no pen seen yet (phone, tablet without pen), the finger drags', () => {
	const START = { x: 0, y: 0, scale: 1 }

	test('AK1 a finger drag on a bar moves the bar, not the board; its tap selects it', () => {
		setup([plan(), bar(B1, 176 + 80, 64 + 16)])
		finger('pointerdown', 380, 204)
		finger('pointermove', 400, 204)
		finger('pointermove', 460, 204)
		finger('pointerup', 460, 204)
		h.frame()
		const moves = h.intents('move')
		assert.equal(moves.length, 1, JSON.stringify(h.intents()))
		assert.ok(JSON.stringify(moves[0]).includes(B1), 'the bar moves')
		assert.deepEqual(h.scene.getCamera(), START, 'no pan')
		h.scene.setSelection([])
		h.frame()
		// the bar may already sit at its new place: tap its middle
		const [tx, ty] = centre(h.model.abs(B1))
		finger('pointerdown', tx, ty, 10)
		finger('pointerup', tx, ty, 10)
		h.frame()
		assert.deepEqual(h.scene.getSelection(), [B1])
	})

	test('AK2 a finger on the side handle of the selected bar changes it, no pan', () => {
		setup([plan(), bar(B1, 176 + 80, 64 + 16)])
		h.scene.setSelection([B1])
		h.frame()
		const right = h.scene.handles().find((x) => x.name === 'mr' || x.name === 'r' || x.name === 'e')
		assert.ok(right, 'a side handle: ' + JSON.stringify(h.scene.handles().map((x) => x.name)))
		finger('pointerdown', right.x, right.y)
		finger('pointermove', right.x + 30, right.y)
		finger('pointermove', right.x + 120, right.y)
		finger('pointerup', right.x + 120, right.y)
		h.frame()
		assert.equal(h.intents('transform').length, 1, JSON.stringify(h.intents()))
		assert.deepEqual(h.scene.getCamera(), START, 'no pan')
	})

	test('AK3 a finger drag on an event of a chronology moves the event', () => {
		setup([chrono(), event(E1, '2020')])
		const ev = h.model.abs(E1)
		finger('pointerdown', ev.x + 40, ev.y + 40)
		finger('pointermove', ev.x + 60, ev.y + 40)
		finger('pointermove', ev.x + 160, ev.y + 40)
		finger('pointerup', ev.x + 160, ev.y + 40)
		h.frame()
		assert.ok(h.intents('move').some((m) => JSON.stringify(m).includes(E1)), JSON.stringify(h.intents()))
		assert.deepEqual(h.scene.getCamera(), START, 'no pan')
	})

	test('AK5 a finger drag in an empty row still pans and draws nothing', () => {
		setup([plan()])
		finger('pointerdown', ux(3), ROW2)
		finger('pointermove', ux(3) + 30, ROW2)
		finger('pointermove', ux(5), ROW2)
		finger('pointerup', ux(5), ROW2)
		h.frame()
		assert.equal(h.intents('tlCreate').length, 0)
		assert.equal(ghost(), null)
		assert.notDeepEqual(h.scene.getCamera(), START, 'it panned')
	})

	test('risk: a locked bar is background, the finger pans', () => {
		setup([plan(), { ...bar(B1, 176 + 80, 64 + 16), lock: { by: 'u1', at: 1 } }])
		finger('pointerdown', 380, 204)
		finger('pointermove', 400, 204)
		finger('pointermove', 480, 204)
		finger('pointerup', 480, 204)
		h.frame()
		assert.deepEqual(h.intents('move'), [])
		assert.notDeepEqual(h.scene.getCamera(), START, 'it panned')
	})

	test('risk: two fingers on a bar still pan and zoom, the bar stays', () => {
		setup([plan(), bar(B1, 176 + 80, 64 + 16)])
		finger('pointerdown', 380, 204, 21)
		finger('pointerdown', 600, 400, 22)
		finger('pointermove', 360, 190, 21)
		finger('pointermove', 660, 440, 22)
		finger('pointermove', 340, 180, 21)
		finger('pointermove', 700, 480, 22)
		finger('pointerup', 340, 180, 21)
		finger('pointerup', 700, 480, 22)
		h.frame()
		assert.deepEqual(h.intents('move'), [])
		assert.deepEqual(h.intents('transform'), [])
		assert.notDeepEqual(h.scene.getCamera(), START, 'pan and zoom')
	})

	test('a pen seen later: from then on the finger pans over the same bar', () => {
		setup([plan(), bar(B1, 176 + 80, 64 + 16)])
		penSeen()
		finger('pointerdown', 380, 204)
		finger('pointermove', 400, 204)
		finger('pointermove', 480, 204)
		finger('pointerup', 480, 204)
		h.frame()
		assert.deepEqual(h.intents('move'), [])
		assert.notDeepEqual(h.scene.getCamera(), START, 'it panned')
	})
})

describe('job 533 AK6: the pen\'s handles', () => {
	test('a pen over the selected bar: its handles take the pen\'s look, 16 px', () => {
		setup([plan(), bar(B1, 176 + 80, 64 + 16)])
		h.scene.setSelection([B1])
		h.frame()
		pen('pointermove', 380, 204)
		h.frame()
		const last = callsOf('setHandles').filter((c) => c[0] !== null).at(-1)?.[0]
		assert.equal(last?.touch, true)
		assert.equal(TRANSFORM_HANDLE_TOUCH_PX, 16)
	})
})

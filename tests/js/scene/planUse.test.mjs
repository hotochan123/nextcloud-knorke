/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 526 (project plan, step 2: using it), the scene (SceneManager,
 * InputController, PlanController; the renderer is a stub):
 * - AK1 the ghost of a bar over an empty row spot; none over a bar, with a pen,
 *   in mode view, on a locked plan, when zoomed far out
 * - AK2 a click or a drag in a row asks for a bar (intent tlCreate), Alt on days;
 *   Shift keeps the marquee, Esc drops the drawing
 * - AK4 a selected bar of a plan has only its side handles
 * - AK6 "+ Row" asks for a row (laneAdd), the unit button for its list (spotMenu tl-unit)
 * - AK7 the milestone mode: M, its ghost, a click places, Enter at the keys' spot, Esc ends
 * - AK9 the keys B, M, ←/→ (Shift), Tab on a selected plan
 */
import { test, describe, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { planControls } from '../../../src/scene/nodes/planControls.js'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { TransformController } from '../../../src/scene/TransformController.js'
import { dispatch } from './fakeDom.mjs'
import { callsOf, setStubLod, setupScene } from './sceneHarness.mjs'

const F = '01JA00000000000000000000F1'
const B1 = '01JA00000000000000000000B1'
const B2 = '01JA00000000000000000000B2'
const M1 = '01JA00000000000000000000M1'
const N = '01JA00000000000000000000N1'
const L = ['l00000001', 'l00000002', 'l00000003']

/** A Z1 plan at (100, 100): head 176 (x0 = 276), axis 64, rows of 80 (y 164, 244, 324), twelve weeks of 80. */
const plan = (o = {}) => ({
	id: F, t: 'frame', x: 100, y: 100, w: 176 + 12 * 80, h: 64 + 3 * 80, r: 0, z: 'a0', parent: null,
	data: { title: 'Plan', lanes: Object.fromEntries(L.map((k, i) => [k, { o: 'i' + i, h: 80, t: 'Row ' + (i + 1) }])), tl: { start: '2027-01-04', unit: 'week', v: 2 } },
	style: { fill: '#ffffff' }, ...o,
})
/** A bar at relative (x, y), 48 high. */
const bar = (id, x, y, w = 160) => ({ id, t: 'shape', x, y, w, h: 48, r: 0, z: 'b' + id.at(-1), parent: F, data: { kind: 'tlBar', text: id }, style: {} })
const ms = (id, x, y, o = {}) => ({ id, t: 'shape', x, y, w: 22, h: 22, r: 0, z: 'm' + id.at(-1), parent: F, data: { kind: 'tlMilestone', text: 'Go' }, style: {}, ...o })

/** The middle of row 2 (world = screen: camera at the origin, scale 1). */
const ROW2 = 284
/** x of the middle of unit u. */
const ux = (u) => 276 + u * 80 + 40

let h = null
afterEach(() => {
	setStubLod(0)
	h?.restore()
	h = null
})

function setup(items, opts) {
	h = setupScene(items, opts)
	h.frame()
	return h
}
const ghost = () => h.scene.stats().planGhost
const select = (ids) => {
	h.scene.setSelection(ids)
	h.frame()
}

describe('job 526 AK1: the ghost of a bar', () => {
	test('a mouse over an empty spot in a row: one unit there with the plus; gone over a bar and off the plan', () => {
		setup([plan(), bar(B1, 176 + 6 * 80, 64 + 16)])
		h.pointer('pointermove', ux(3), ROW2)
		h.frame()
		assert.deepEqual(ghost(), { kind: 'bar', box: { x: 516, y: 260, w: 80, h: 48 } })
		assert.ok(callsOf('setPlanGhost').some((c) => c[0]?.box?.x === 516), 'handed to the renderer')
		h.pointer('pointermove', ux(6) + 10, 204)
		h.frame()
		assert.equal(ghost(), null, 'over the bar')
		h.pointer('pointermove', 60, 60)
		h.frame()
		assert.equal(ghost(), null, 'off the plan')
	})

	test('none with a pen, in mode view, on a locked plan, below a scale of 5/22', () => {
		setup([plan()])
		h.pointer('pointermove', ux(3), ROW2, { pointerType: 'pen' })
		h.frame()
		assert.equal(ghost(), null, 'a pen')
		h.restore()
		setup([plan({ lock: { by: 'u1', at: 1 } })])
		h.pointer('pointermove', ux(3), ROW2)
		h.frame()
		assert.equal(ghost(), null, 'locked')
		h.restore()
		setup([plan()])
		h.scene.setMode('view')
		h.pointer('pointermove', ux(3), ROW2)
		h.frame()
		assert.equal(ghost(), null, 'view')
		h.restore()
		setup([plan()])
		h.scene.setCamera({ x: 0, y: 0, scale: 0.2 })
		h.frame()
		h.pointer('pointermove', ux(3) * 0.2, ROW2 * 0.2)
		h.frame()
		assert.equal(ghost(), null, 'zoomed out')
	})
})

describe('job 526 AK2: drawing a bar', () => {
	test('a click asks for one unit; a drag from unit 5 back to 2 for four', () => {
		setup([plan()])
		h.pointer('pointerdown', ux(3), ROW2)
		h.pointer('pointerup', ux(3), ROW2)
		h.frame()
		assert.deepEqual(h.intents('tlCreate'), [{ type: 'tlCreate', id: F, kind: 'tlBar', rect: { x: 516, y: 260, w: 80, h: 48 } }])
		h.log.length = 0
		h.pointer('pointerdown', ux(5), ROW2)
		h.pointer('pointermove', ux(4), ROW2)
		h.pointer('pointermove', ux(2), ROW2)
		h.frame()
		assert.deepEqual(ghost(), { kind: 'bar', box: { x: 436, y: 260, w: 320, h: 48 } }, 'the ghost follows')
		h.pointer('pointerup', ux(2), ROW2)
		h.frame()
		assert.deepEqual(h.intents('tlCreate').map((i) => i.rect), [{ x: 436, y: 260, w: 320, h: 48 }])
		assert.equal(ghost(), null)
	})

	test('Alt draws whole days; Shift keeps the marquee; Esc drops the drawing', () => {
		setup([plan()])
		const d = 80 / 7
		h.pointer('pointerdown', 276 + 3 * d + 1, ROW2, { altKey: true })
		h.pointer('pointermove', 276 + 6 * d + 1, ROW2, { altKey: true })
		h.pointer('pointerup', 276 + 6 * d + 1, ROW2, { altKey: true })
		h.frame()
		const r = h.intents('tlCreate')[0].rect
		assert.ok(Math.abs(r.x - (276 + 3 * d)) < 0.01 && Math.abs(r.w - 4 * d) < 0.01, 'days 3 to 6: ' + JSON.stringify(r))
		h.log.length = 0
		h.pointer('pointerdown', ux(3), ROW2, { shiftKey: true })
		h.pointer('pointermove', ux(5), ROW2 + 30, { shiftKey: true })
		h.pointer('pointerup', ux(5), ROW2 + 30, { shiftKey: true })
		h.frame()
		assert.equal(h.intents('tlCreate').length, 0, 'Shift: no bar')
		h.pointer('pointerdown', ux(3), ROW2)
		h.pointer('pointermove', ux(5), ROW2)
		h.key('Escape')
		h.pointer('pointerup', ux(5), ROW2)
		h.frame()
		assert.equal(h.intents('tlCreate').length, 0, 'Esc: no bar')
		assert.equal(ghost(), null)
	})
})

describe('job 526 AK4: the handles of a bar', () => {
	test('a selected bar of a plan: of the size handles only l and r (the "+" of connecting above and below stay)', () => {
		setup([plan(), bar(B1, 176 + 80, 64 + 16)])
		select([B1])
		assert.deepEqual(h.scene.handles().map((x) => x.name).filter((n) => !n.startsWith('plus-')).sort(), ['l', 'r'])
		const plan0 = h.scene.handles().find((x) => x.name === 'l')
		assert.equal(plan0.y, h.scene.handles().find((x) => x.name === 'r').y, 'both in the middle')
	})
})

describe('job 605: a selected milestone of a plan has no size and no rotation handles', () => {
	const S = '01JA00000000000000000000S1'
	const names = () => h.scene.handles().map((x) => x.name).sort()
	const sizeNames = () => names().filter((n) => !n.startsWith('plus-'))
	/** A milestone outside a plan: an ordinary shape with all its handles. */
	const free = (o = {}) => ({ ...ms(S, 2000, 100), parent: null, ...o })

	test('AK1, AK2: only its four "+" points, with a finger and a pen too; its selection frame stays', () => {
		setup([plan(), ms(M1, 176 + 160, 64 + 13)])
		select([M1])
		assert.deepEqual(names(), ['plus-b', 'plus-l', 'plus-r', 'plus-t'])
		assert.ok(h.scene.stats().handles === 4)
		assert.deepEqual(callsOf('setSelection').at(-1)[0], [M1], 'the renderer still draws its selection')
		for (const pointerType of ['touch', 'pen']) {
			h.scene.setSelection([])
			h.frame()
			h.pointer('pointerdown', 100 + 176 + 160 + 11, 100 + 64 + 13 + 11, { pointerType, pointerId: 5 })
			h.pointer('pointerup', 100 + 176 + 160 + 11, 100 + 64 + 13 + 11, { pointerType, pointerId: 5 })
			h.frame()
			assert.deepEqual(h.scene.getSelection(), [M1], pointerType)
			assert.deepEqual(sizeNames(), [], pointerType)
			assert.ok(h.scene.handles().every((x) => x.shown), pointerType + ': the "+" points all drawn')
		}
	})

	test('AK3: a press and drag where the corner and the rotation handle were changes neither size nor angle', () => {
		setup([plan(), ms(M1, 176 + 160, 64 + 13), free()])
		select([S])
		const off = Object.fromEntries(h.scene.handles().map((x) => [x.name, { x: x.x - 2000, y: x.y - 100 }]))
		assert.ok(off.br && off.rot, 'the twin outside a plan has them')
		select([M1])
		const before = { ...h.model.get(M1) }
		for (const n of ['br', 'rot']) {
			const x = 100 + 176 + 160 + off[n].x
			const y = 100 + 64 + 13 + off[n].y
			h.pointer('pointermove', x, y)
			h.pointer('pointerdown', x, y)
			h.pointer('pointermove', x + 30, y + 20)
			h.pointer('pointermove', x + 60, y + 40)
			h.frame()
			assert.equal(h.scene.stats().transform ?? null, null, n + ': no transform runs')
			h.pointer('pointerup', x + 60, y + 40)
			h.frame()
			assert.deepEqual(h.intents('transform'), [], n)
			select([M1])
		}
		const now = h.model.get(M1)
		assert.deepEqual([now.w, now.h, now.r], [before.w, before.h, before.r])
	})

	test('AK4: a rotated milestone, a milestone outside a plan and a shape keep corners and rotation; a bar l and r', () => {
		setup([plan(), bar(B1, 176 + 80, 64 + 16), ms(M1, 176 + 160, 64 + 13, { r: 30 }), free()])
		const all = ['bl', 'br', 'rot', 'tl', 'tr']
		select([M1])
		assert.deepEqual(sizeNames(), all, 'rotated (an old board): it can be turned back')
		select([S])
		assert.deepEqual(sizeNames(), all, 'outside a plan')
		select([B1])
		assert.deepEqual(sizeNames(), ['l', 'r'])
	})

	test('risk: far out (LOD 2, no "+" points) the milestone is still selected, without any handle', () => {
		setup([plan(), ms(M1, 176 + 160, 64 + 13)])
		setStubLod(2)
		h.scene.setCamera({ x: 0, y: 0, scale: 0.05 })
		select([M1])
		assert.deepEqual(names(), [])
		assert.deepEqual(h.scene.getSelection(), [M1])
		assert.deepEqual(callsOf('setSelection').at(-1)[0], [M1])
	})
})

describe('job 526 AK4: dragging a side handle (TransformController)', () => {
	test('r one unit more: +80; with Alt whole days; l never below one unit; y and height stay', () => {
		const m = new SceneModel()
		m.load([plan(), bar(B1, 176 + 80, 64 + 16)])
		const xf = new TransformController(m)
		assert.ok(xf.begin([B1], 'r', { x: 516, y: 204 }))
		let r = xf.step({ x: 516 + 78, y: 240 })
		assert.deepEqual(r.boxes.get(B1), { ...r.boxes.get(B1), x: 356, y: 180, w: 240, h: 48 })
		r = xf.step({ x: 516 + 23, y: 204 }, { alt: true })
		assert.ok(Math.abs(r.boxes.get(B1).w - (160 + 2 * 80 / 7)) < 0.01, 'two days: ' + r.boxes.get(B1).w)
		xf.end()
		assert.ok(xf.begin([B1], 'l', { x: 356, y: 204 }))
		r = xf.step({ x: 356 + 200, y: 150 })
		assert.deepEqual(r.boxes.get(B1), { ...r.boxes.get(B1), x: 436, y: 180, w: 80, h: 48 }, 'one unit at least')
		xf.end()
	})
})

describe('job 526 AK6: the controls of a plan', () => {
	test('"+ Row" asks for a row; the unit button selects the plan and asks for its list', () => {
		setup([plan()])
		const c = planControls(h.model, [F], 1)[0]
		assert.ok(c.foot && c.chip, 'both shown at scale 1')
		h.pointer('pointerdown', c.foot.x + 20, c.foot.y + c.foot.h / 2)
		h.pointer('pointerup', c.foot.x + 20, c.foot.y + c.foot.h / 2)
		h.frame()
		assert.deepEqual(h.intents('laneAdd'), [{ type: 'laneAdd', id: F }])
		const at = { x: c.chip.x + c.chip.w / 2, y: c.chip.y + c.chip.h / 2 }
		h.pointer('pointerdown', at.x, at.y)
		h.pointer('pointerup', at.x, at.y)
		h.frame()
		assert.deepEqual(h.scene.getSelection(), [F])
		const m = h.intents('spotMenu')
		assert.equal(m.length, 1)
		assert.equal(m[0].kind, 'tl-unit')
		assert.equal(m[0].id, F)
		assert.equal(h.intents('tlCreate').length, 0, 'no bar under the controls')
	})

	test('round 2: a finger or pen taps "+ Row" and the unit button too, within 44 screen px', () => {
		setup([plan()])
		h.scene.setCamera({ x: 0, y: 0, scale: 0.8 })
		h.frame()
		const c = planControls(h.model, [F], 0.8)[0]
		assert.ok(c.foot && c.chip)
		const tap = (wx, wy, pointerType) => {
			h.pointer('pointerdown', wx * 0.8, wy * 0.8, { pointerType, pointerId: 7 })
			h.pointer('pointerup', wx * 0.8, wy * 0.8, { pointerType, pointerId: 7 })
			h.frame()
		}
		// the footer is 44 world units high = 35.2 px at 0.8: a finger 3.2 px below it still hits (44 px about its middle)
		tap(c.foot.x + 30, c.foot.y + c.foot.h + 4, 'touch')
		assert.deepEqual(h.intents('laneAdd'), [{ type: 'laneAdd', id: F }], 'a finger just below the 35 px footer')
		tap(c.foot.x + 30, c.foot.y + c.foot.h / 2, 'pen')
		assert.equal(h.intents('laneAdd').length, 2, 'a pen')
		tap(c.foot.x + 30, c.foot.y + c.foot.h + 4, 'mouse')
		assert.equal(h.intents('laneAdd').length, 2, 'a mouse keeps the drawn box')
		tap(c.chip.x + c.chip.w / 2, c.chip.y + c.chip.h / 2, 'touch')
		assert.equal(h.intents('spotMenu').at(-1)?.kind, 'tl-unit', 'the unit button by a finger')
	})

	test('round 3: a note right below the plan wins over "+ Row": no footer there, its click selects the note', () => {
		const below = { id: N, t: 'sticky', x: 110, y: 100 + 304 + 4, w: 200, h: 200, r: 0, z: 'z1', parent: null, data: { text: 'n' }, style: { fill: '#a8d8f8' } }
		setup([plan(), below])
		const c = planControls(h.model, [F], 1)[0]
		assert.equal(c.foot, null, 'no footer over the note')
		assert.ok(c.chip, 'the unit button stays')
		for (const pointerType of ['mouse', 'touch']) {
			h.pointer('pointerdown', 115, 100 + 304 + 10, { pointerType, pointerId: 9 })
			h.pointer('pointerup', 115, 100 + 304 + 10, { pointerType, pointerId: 9 })
			h.frame()
			assert.equal(h.intents('laneAdd').length, 0, pointerType + ': no row')
		}
		assert.deepEqual(h.scene.getSelection(), [N], 'the note is selected')
		h.restore()
		// a note beside the footer, inside a finger's 44 px: the note wins there too
		setup([plan(), { ...below, x: 100 + 140 + 2, y: 100 + 304 }])
		const d = planControls(h.model, [F], 1)[0]
		assert.ok(d.foot, 'the footer is free')
		h.pointer('pointerdown', 100 + 140 + 4, 100 + 304 + 20, { pointerType: 'touch', pointerId: 9 })
		h.pointer('pointerup', 100 + 140 + 4, 100 + 304 + 20, { pointerType: 'touch', pointerId: 9 })
		h.frame()
		assert.equal(h.intents('laneAdd').length, 0, 'the note beside it wins')
	})

	test('round 5: a plan inside a frame keeps "+ Row" and the unit button; a frame only around the footer too', () => {
		const W = '01JA00000000000000000000W1'
		const outer = { id: W, t: 'frame', x: 0, y: 0, w: 1400, h: 600, r: 0, z: 'a', parent: null, data: { title: 'Workshop' }, style: { fill: '#ffffff' } }
		setup([outer, plan({ x: 100, y: 100, parent: W, z: 'a0' })])
		const c = planControls(h.model, [F], 1)[0]
		assert.ok(c?.foot && c?.chip, 'both shown inside the frame')
		h.pointer('pointerdown', c.foot.x + 20, c.foot.y + c.foot.h / 2)
		h.pointer('pointerup', c.foot.x + 20, c.foot.y + c.foot.h / 2)
		h.frame()
		assert.deepEqual(h.intents('laneAdd'), [{ type: 'laneAdd', id: F }], '"+ Row" adds a row inside the frame')
		h.restore()
		// a frame that is no ancestor but encloses the footer; a note inside it still wins
		const note = { id: N, t: 'sticky', x: 110, y: 100 + 304 + 4, w: 100, h: 30, r: 0, z: 'z1', parent: null, data: { text: 'n' }, style: { fill: '#a8d8f8' } }
		// (job 658) below the plan by its key ('a' < 'a0'); a newer frame ('b') covers the plan's foot: no footer
		setup([plan(), { ...outer, y: 380, h: 200, z: 'a' }])
		assert.ok(planControls(h.model, [F], 1)[0]?.foot, 'a frame below only encloses the footer')
		h.restore()
		setup([plan(), { ...outer, y: 380, h: 200, z: 'b' }])
		assert.equal(planControls(h.model, [F], 1)[0]?.foot ?? null, null, 'a newer frame over the footer hides it')
		h.restore()
		setup([plan(), { ...outer, y: 380, h: 200, z: 'a' }, note])
		assert.equal(planControls(h.model, [F], 1)[0]?.foot, null, 'a note there still wins')
	})

	test('none for a locked plan', () => {
		setup([plan({ lock: { by: 'u1', at: 1 } })])
		assert.deepEqual(planControls(h.model, [F], 1), [])
	})
})

describe('job 526 AK7: the milestone mode', () => {
	test('M on a selected plan starts it; its ghost on the day; a click places; the mode ends', () => {
		setup([plan()])
		select([F])
		h.key('m')
		h.frame()
		assert.equal(h.scene.stats().msMode, F)
		assert.deepEqual(h.intents('tlMode'), [{ type: 'tlMode', id: F }])
		h.pointer('pointermove', ux(3), ROW2)
		h.frame()
		assert.equal(ghost()?.kind, 'ms')
		h.pointer('pointerdown', ux(3), ROW2)
		h.pointer('pointerup', ux(3), ROW2)
		h.frame()
		const c = h.intents('tlCreate')
		assert.equal(c.length, 1)
		assert.equal(c[0].kind, 'tlMilestone')
		assert.equal(h.scene.stats().msMode, null)
		assert.deepEqual(h.intents('tlMode').at(-1), { type: 'tlMode', id: null })
	})

	test('Enter places at the spot of the keys; Esc ends without one', () => {
		setup([plan(), bar(B1, 176 + 80, 64 + 16)])
		select([B1])
		h.scene.startMilestoneMode(F)
		h.key('Enter')
		h.frame()
		assert.deepEqual(h.intents('tlAdd'), [{ type: 'tlAdd', id: F, kind: 'tlMilestone', hint: B1 }])
		assert.equal(h.scene.stats().msMode, null)
		h.scene.startMilestoneMode(F)
		h.key('Escape')
		h.frame()
		assert.equal(h.scene.stats().msMode, null)
		assert.equal(h.intents('tlCreate').length, 0)
	})
})

describe('job 526 Risiken: what stays as it was', () => {
	test('a note on a plan row stays clickable: a press on it selects it, no bar', () => {
		setup([plan(), { id: N, t: 'sticky', x: 176 + 160, y: 64 + 80 + 10, w: 60, h: 60, r: 0, z: 'z1', parent: F, data: { text: 'n' }, style: { fill: '#a8d8f8' } }])
		h.pointer('pointerdown', 276 + 190, 254 + 30)
		h.pointer('pointerup', 276 + 190, 254 + 30)
		h.frame()
		assert.equal(h.intents('tlCreate').length, 0)
		assert.deepEqual(h.scene.getSelection(), [N])
	})

	test('a press on the head column or the axis: no bar', () => {
		setup([plan()])
		for (const [x, y] of [[150, ROW2], [ux(3), 130]]) {
			h.pointer('pointerdown', x, y)
			h.pointer('pointerup', x, y)
		}
		h.frame()
		assert.equal(h.intents('tlCreate').length, 0)
	})
})

describe('job 526 AK9: the keys', () => {
	test('B on a selected plan asks for a bar; without a plan B stays the table tool', () => {
		setup([plan(), { id: N, t: 'sticky', x: 2000, y: 0, w: 200, h: 200, r: 0, z: 'z1', parent: null, data: { text: 'n' }, style: {} }])
		select([F])
		h.key('b')
		assert.deepEqual(h.intents('tlAdd'), [{ type: 'tlAdd', id: F, kind: 'tlBar', hint: null }])
		select([N])
		h.key('b')
		assert.equal(h.intents('tlAdd').length, 1)
	})

	test('←/→ step a selected bar (Shift: a unit); Tab walks the bars and milestones by row, then x', () => {
		setup([plan(), bar(B1, 176 + 80, 64 + 16), bar(B2, 176 + 320, 144 + 16), ms(M1, 176 + 160, 64 + 13)])
		select([B1])
		h.key('ArrowRight')
		h.key('ArrowLeft', { shiftKey: true })
		assert.deepEqual(h.intents('tlStep'), [
			{ type: 'tlStep', id: B1, dir: 1, shift: false },
			{ type: 'tlStep', id: B1, dir: -1, shift: true },
		])
		const seen = [B1]
		for (let i = 0; i < 2; i++) {
			h.key('Tab')
			h.frame()
			seen.push(h.scene.getSelection()[0])
		}
		assert.deepEqual(seen, [B1, M1, B2], 'by row, then x')
		h.key('Tab', { shiftKey: true })
		assert.deepEqual(h.scene.getSelection(), [M1], 'Shift+Tab: back')
		select([F])
		h.key('Tab')
		assert.deepEqual(h.scene.getSelection(), [B1], 'from the plan: its first child')
	})
})

describe('job 578 AK6: arrow keys on a selection with bars or milestones of a plan', () => {
	const note = { id: N, t: 'sticky', x: 2000, y: 0, w: 200, h: 200, r: 0, z: 'z1', parent: null, data: { text: 'n' }, style: {} }
	const sent = () => h.intents('planNudge').map((i) => ({ ids: i.ids, ux: i.ux, uy: i.uy, origin: [...i.origin.keys()] }))

	test('↑ ↓ on one bar, every arrow (Shift too) on several: planNudge with the direction, never a move by pixels', () => {
		setup([plan(), bar(B1, 176 + 80, 64 + 16), bar(B2, 176 + 320, 144 + 16), ms(M1, 176 + 160, 64 + 13), note])
		select([B1])
		h.key('ArrowDown')
		h.key('ArrowUp', { shiftKey: true })
		assert.deepEqual(sent(), [{ ids: [B1], ux: 0, uy: 1, origin: [B1] }, { ids: [B1], ux: 0, uy: -1, origin: [B1] }])
		h.log.length = 0
		select([B1, B2, M1])
		h.key('ArrowRight')
		h.key('ArrowLeft', { shiftKey: true })
		h.key('ArrowDown')
		assert.deepEqual(sent().map((i) => [i.ux, i.uy]), [[1, 0], [-1, 0], [0, 1]])
		assert.deepEqual([...sent()[0].ids].sort(), [B1, B2, M1].sort())
		h.log.length = 0
		select([B1, N])
		h.key('ArrowRight')
		assert.deepEqual([...sent()[0].ids].sort(), [B1, N].sort(), 'a bar with a note')
		assert.equal(h.intents('move').length, 0)
	})

	test('one bar with ← → stays tlStep; without a bar the move by 1 and 10; a bar whose plan is selected too moves with it', () => {
		setup([plan(), bar(B1, 176 + 80, 64 + 16), note])
		select([B1])
		h.key('ArrowRight')
		assert.equal(h.intents('tlStep').length, 1)
		assert.equal(h.intents('planNudge').length, 0)
		select([N])
		h.key('ArrowDown')
		h.key('ArrowRight', { shiftKey: true })
		assert.deepEqual(h.intents('move').map((i) => [i.dx, i.dy, i.nudge]), [[0, 1, true], [10, 0, true]])
		h.log.length = 0
		select([F, B1])
		h.key('ArrowDown')
		assert.deepEqual(h.intents('move').map((i) => [i.ids, i.dy]), [[[F], 1]])
		assert.equal(h.intents('planNudge').length, 0)
	})

	test('in mode view nothing is sent', () => {
		setup([plan(), bar(B1, 176 + 80, 64 + 16)])
		select([B1])
		h.scene.setMode('view')
		h.key('ArrowDown')
		assert.equal(h.intents('planNudge').length + h.intents('move').length, 0)
	})
})

describe('job 582 AK11: the "+" of a bar of a plan previews no neighbour 20 aside', () => {
	const hover = (name) => {
		const p = h.scene.handles().find((x) => x.name === name)
		h.pointer('pointermove', p.x, p.y, {})
		h.frame()
	}

	test('the mouse over plus-b of a bar in a plan: no preview; the same bar free on the board: the neighbour box', () => {
		setup([plan(), bar(B1, 176 + 80, 64 + 16)])
		select([B1])
		hover('plus-b')
		assert.equal(h.scene.stats().plusPreview, null)
		h.restore()
		setup([{ ...bar(B1, 2000, 2000), parent: null }])
		select([B1])
		hover('plus-b')
		assert.equal(h.scene.stats().plusPreview?.kind, 'neighbour', 'outside a plan: as before')
	})
})

describe('job 774 F43: the editor of a row\'s name', () => {
	test('stands level on the drawn name, as wide as the head column leaves it, and gets higher with its lines', () => {
		setup([plan()])
		assert.equal(h.scene.openTextEditor(F, { cell: L[1] }), true)
		const ta = () => h.container.descendants().find((el) => el.tagName === 'TEXTAREA' && el.hasAttribute('data-knorke-editor'))
		const box = () => {
			const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(ta().style.getPropertyValue('transform'))
			return { x: +m[1], y: +m[2], w: parseFloat(ta().style.getPropertyValue('width')), h: parseFloat(ta().style.getPropertyValue('height')) }
		}
		assert.doesNotMatch(ta().style.getPropertyValue('transform'), /rotate/)
		// the name: x 34 of the plan, 176 - 46 wide, one line of 18 in the middle of row 2; 8 around it
		assert.deepEqual(box(), { x: 126, y: ROW2 - 17, w: 146, h: 34 })
		ta().value = 'Kundenservice und Vertrieb'
		dispatch(ta(), 'input')
		h.frame()
		assert.deepEqual(box(), { x: 126, y: ROW2 - 26, w: 146, h: 52 })
	})
})

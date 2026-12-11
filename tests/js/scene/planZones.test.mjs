/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 540 (design round 6b step 2, R3: zones at the edge of a project plan), the scene:
 * - AK3 a bar dragged to the end shows the right zone; the pointer on it makes it hot, the badge "Release: plan +1 week",
 *   a bar of three weeks further in "Release: plan +2 weeks"; the release gives the intent planZone, 1 px beside the
 *   zone the intent move of step 1
 * - AK4 to the left the zone "Before" and "Release: plan starts …", down the zone "New row: drop here" and "Release: new
 *   row · …", a milestone to the right the right zone; Esc: no intent, the zones go; a plan's zones need it unlocked
 */
import { test, describe, afterEach, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { callsOf, setupScene } from './sceneHarness.mjs'
import { dateLanguage, formatDay, formatRange, setDateLanguage } from '../../../src/model/timeFormat.js'

const F = '01JA00000000000000000000F1'
const A = '01JA00000000000000000000B1'
const M = '01JA00000000000000000000M1'
const L = ['l00000001', 'l00000002', 'l00000003']
const ROWS = ['Plan', 'Build', 'Launch']

/** A Z1 plan at (100, 100): head 176 (x0 276), axis 64, three rows of 80 (y 164–404), eight weeks from 2027-01-04 (end 916). */
const plan = (o = {}) => ({
	id: F, t: 'frame', x: 100, y: 100, w: 176 + 8 * 80, h: 64 + 3 * 80, r: 0, z: 'a0', parent: null,
	data: { title: 'Plan', lanes: Object.fromEntries(L.map((k, i) => [k, { o: 'i' + i, h: 80, t: ROWS[i] }])), tl: { start: '2027-01-04', unit: 'week', v: 2 } },
	style: { fill: '#ffffff' }, ...o,
})
/** A bar of three weeks in row 1 from unit 5: world (676, 180) 240 × 48, its right edge on the end (916). */
const bar = (o = {}) => ({ id: A, t: 'shape', x: 176 + 5 * 80, y: 64 + 16, w: 240, h: 48, r: 0, z: 'b1', parent: F, data: { kind: 'tlBar', text: 'Tests', progress: 40 }, style: {}, ...o })
/** A milestone in the middle of unit 7 of row 2: its centre (876, 284). */
const ms = () => ({ id: M, t: 'shape', x: 176 + 7 * 80 + 29, y: 64 + 80 + 29, w: 22, h: 22, r: 0, z: 'm1', parent: F, data: { kind: 'tlMilestone', text: 'Go-live' }, style: {} })

let h = null
let lang
beforeEach(() => {
	lang = dateLanguage()
	setDateLanguage('en')
})
afterEach(() => {
	h?.restore()
	h = null
	setDateLanguage(lang)
})

function setup(items) {
	h = setupScene(items)
	h.frame()
	return h
}
/** Presses at (x, y) and moves through the points; reads the zones and the badge. */
function drag(x, y, ...pts) {
	h.pointer('pointerdown', x, y)
	for (const [px, py] of [[x + 10, y], ...pts]) h.pointer('pointermove', px, py)
	h.frame()
	const st = h.scene.stats()
	return { zones: st.planZones, badge: st.timeBadge }
}
const up = (x, y) => h.pointer('pointerup', x, y)
const lastZones = () => callsOf('setPlanZones').at(-1)?.[0] ?? null

describe('job 540: zones at the edge of a plan while a bar or milestone is dragged', () => {
	test('AK3 at the end the right zone shows; on it the badge names the result; the release gives planZone', () => {
		setup([plan(), bar()])
		// the bar already touches the end: a move to the right keeps it there and shows the zone; pressed near its right end
		let r = drag(900, 204, [910, 204])
		assert.deepEqual(r.zones, { sides: ['end'], hot: null, n: 0 })
		const z = lastZones()
		assert.equal(z.zones.length, 1)
		assert.deepEqual([z.zones[0].side, z.zones[0].x, z.zones[0].w, z.zones[0].hot, z.zones[0].label], ['end', 928, 64, false, 'Add 1 week'])
		assert.match(r.badge, /^End of plan · /, 'beside the zone the badge of step 1')
		h.pointer('pointermove', 940, 204)
		h.frame()
		r = { zones: h.scene.stats().planZones, badge: h.scene.stats().timeBadge }
		assert.deepEqual(r.zones, { sides: ['end'], hot: 'end', n: 1 })
		assert.equal(lastZones().zones[0].hot, true)
		assert.equal(r.badge, 'Release: plan +1 week')
		assert.equal(h.model.abs(A).x + 240, 916, 'the bar stays at the end while the pointer is on the zone')
		h.pointer('pointermove', 956 + 70, 204)
		h.frame()
		assert.equal(h.scene.stats().planZones.hot, null, 'right of the zone')
		h.pointer('pointermove', 940, 204)
		up(940, 204)
		assert.equal(h.intents('move').length, 0, 'no move')
		const i = h.intents('planZone').at(-1)
		assert.deepEqual([i.id, i.plan, i.side, i.kind, i.days], [A, F, 'end', 'tlBar', false])
		assert.deepEqual(i.box, { x: 756, y: 180, w: 240, h: 48 }, 'where the pointer put it, on the units')
		assert.deepEqual(i.origin, { x: 576, y: 80, parent: F })
		assert.equal(lastZones(), null, 'the zones go with the drag')
		assert.equal(h.scene.stats().planZones, null)
	})

	test('AK3 a bar of three weeks pressed in its middle: on the zone it needs two more weeks, the badge says so', () => {
		setup([plan(), bar()])
		const r = drag(796, 204, [856, 204], [990, 204])
		// the raw bar 676 + 194 = 870, on the units 836: its right edge 1076, two units past the end
		assert.deepEqual(r.zones, { sides: ['end'], hot: 'end', n: 2 })
		assert.equal(r.badge, 'Release: plan +2 weeks')
		up(990, 204)
		assert.deepEqual(h.intents('planZone').at(-1).box, { x: 836, y: 180, w: 240, h: 48 })
	})

	test('AK3 1 px beside the zone: the move of step 1 (the bar at the end), the plan does not grow', () => {
		setup([plan(), bar()])
		drag(796, 204, [856, 204], [927, 204])
		assert.equal(h.scene.stats().planZones.hot, null)
		up(927, 204)
		assert.equal(h.intents('planZone').length, 0)
		assert.equal(h.intents('move').length, 0, 'the bar did not move at all (it was at the end already)')
		drag(796, 204, [700, 204], [927, 204])
		up(927, 204)
		assert.equal(h.intents('planZone').length, 0)
	})

	test('AK4 to the left: the zone "Before" over the head column, the badge names the new start', () => {
		setup([plan(), bar({ x: 176, w: 160 })])
		const r = drag(356, 204, [300, 204], [200, 204])
		assert.deepEqual(r.zones, { sides: ['start'], hot: 'start', n: 0 })
		const z = lastZones().zones[0]
		assert.deepEqual([z.side, z.x, z.w, z.label], ['start', 100, 176, 'Before'])
		assert.equal(r.badge, 'Release: plan starts ' + formatDay('2026-12-28', 'en', false))
		up(200, 204)
		const i = h.intents('planZone').at(-1)
		assert.equal(i.side, 'start')
		assert.deepEqual(i.box, { x: 276, y: 180, w: 160, h: 48 })
	})

	test('AK4 down: the zone "New row: drop here" below the last row, the badge "Release: new row · <range>"', () => {
		setup([plan(), bar({ x: 176 + 80, w: 160 })])
		const r = drag(436, 204, [436, 400], [436, 440])
		assert.deepEqual(r.zones, { sides: ['row'], hot: 'row', n: 0 })
		const z = lastZones().zones[0]
		assert.deepEqual([z.side, z.y, z.h, z.label], ['row', 408, 72, 'New row: drop here'])
		assert.equal(r.badge, 'Release: new row · ' + formatRange('2027-01-11', '2027-01-22'))
		up(436, 440)
		const i = h.intents('planZone').at(-1)
		assert.equal(i.side, 'row')
		assert.equal(i.box.y, 404 - 48, 'the kept box on the bottom of the rows')
	})

	test('AK4 a milestone to the right: the right zone like a bar', () => {
		setup([plan(), ms()])
		const r = drag(876, 284, [900, 284], [950, 284])
		assert.deepEqual(r.zones, { sides: ['end'], hot: 'end', n: 1 })
		assert.equal(r.badge, 'Release: plan +1 week')
		up(950, 284)
		assert.equal(h.intents('planZone').at(-1).kind, 'tlMilestone')
	})

	test('AK4 Esc ends the drag without an intent; the zones go', () => {
		setup([plan(), bar()])
		drag(796, 204, [856, 204], [950, 204])
		assert.equal(h.scene.stats().planZones.hot, 'end')
		h.key('Escape')
		h.frame()
		assert.equal(h.scene.stats().planZones, null)
		assert.equal(lastZones(), null)
		up(950, 204)
		assert.equal(h.intents('planZone').length, 0)
		assert.equal(h.intents('move').length, 0)
	})

	test('a locked plan shows no zone (step 1 stays)', () => {
		setup([plan({ lock: { by: 'u1' } }), bar()])
		const r = drag(796, 204, [856, 204], [950, 204])
		assert.equal(r.zones, null)
		up(950, 204)
		assert.equal(h.intents('planZone').length, 0)
	})

	test('zoomed to 50 %: the zone keeps its screen size (64 px wide, 12 px beside the frame)', () => {
		setup([plan(), bar()])
		h.scene.setCamera?.({ x: 0, y: 0, scale: 0.5 })
		h.frame()
		const s = h.scene.stats().camera?.scale ?? 0.5
		h.pointer('pointerdown', 796 * s, 204 * s)
		h.pointer('pointermove', 856 * s, 204 * s)
		h.pointer('pointermove', 900 * s, 204 * s)
		h.frame()
		const z = lastZones()
		assert.equal(z.scale, s)
		assert.equal(z.zones[0].w * s, 64)
		assert.equal((z.zones[0].x - 916) * s, 12)
		up(900 * s, 204 * s)
	})
})

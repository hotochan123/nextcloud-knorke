/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 540 (design round 6b step 2, R3: zones at the edge of a project plan), the pure part
 * (model/planZones.js):
 * - AK1 where the three zones lie at zoom 1 and 0.25 (right 64 wide 12 beside the frame, below 72 high, left at
 *   least 44 screen px), a hit inside and 1 px beside; the units the right zone adds for a bar of 3 weeks, a
 *   milestone and a cut last unit; FRAME_MAX, LANES_MAX and a locked child (no left zone)
 * - AK2 the ops of a release: right only the width and the bar, left the start one unit earlier with every other
 *   bar keeping its dates, below a new row "New row" with the bar in its middle; the inverse restores everything
 */
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { planGeo, setPlanEditTexts } from '../../../src/model/planEdit.js'
import {
	ZONE_END_W_PX, ZONE_GAP_PX, ZONE_MIN_PX, ZONE_ROW_H_PX, addLabel, growUnits, releaseText, touchedSides, zoneAt, zoneOps, zoneRects,
	zonesPossible,
} from '../../../src/model/planZones.js'
import { barDates, milestoneDate } from '../../../src/model/timeline.js'
import { FRAME_MAX, LANES_MAX, laneBands } from '../../../src/model/lanes.js'
import { applyPatch } from '../../../src/model/paths.js'

const F = '01JA00000000000000000000F1'
const B1 = '01JA00000000000000000000B1'
const B2 = '01JA00000000000000000000B2'
const M1 = '01JA00000000000000000000M1'
const L = ['l00000001', 'l00000002', 'l00000003']

/** A Z1 plan at (100, 100): head 176 (x0 276), axis 64, three rows of 80 (y 164–404), eight weeks from 2027-01-04 (end 916). */
const plan = (o = {}, extraW = 0) => ({
	id: F, t: 'frame', x: 100, y: 100, w: 176 + 8 * 80 + extraW, h: 64 + 3 * 80, r: 0, z: 'a0', parent: null,
	data: { title: 'Plan', lanes: Object.fromEntries(L.map((k, i) => [k, { o: 'i' + i, h: 80, t: 'Row ' + (i + 1) }])), tl: { start: '2027-01-04', unit: 'week', v: 2 } },
	style: { fill: '#ffffff' }, ...o,
})
/** A bar of three weeks in row 1 from unit 5 (x 676–916, at the end). */
const bar = (id = B1, x = 176 + 5 * 80, o = {}) => ({ id, t: 'shape', x, y: 64 + 16, w: 240, h: 48, r: 0, z: 'b' + id.at(-1), parent: F, data: { kind: 'tlBar', text: 'Tests', progress: 40 }, style: {}, ...o })
const ms = () => ({ id: M1, t: 'shape', x: 176 + 7 * 80 + 29, y: 64 + 80 + 29, w: 22, h: 22, r: 0, z: 'm1', parent: F, data: { kind: 'tlMilestone', text: 'Go' }, style: {} })

function load(items) {
	const m = new SceneModel()
	m.load(items)
	return m
}
/** A new model with the patches of ops applied to a copy of m's items. */
function applyOps(m, ops) {
	const items = new Map([...m.ids()].map((id) => [id, structuredClone(m.get(id))]))
	for (const op of ops) applyPatch(items.get(op.id), op.p)
	return load([...items.values()])
}

describe('job 540: zones at the edge of a plan (model/planZones.js)', () => {
	test('AK1 the zones at zoom 1: right 64 wide 12 beside the frame over the rows, left over the head column, below 72 high', () => {
		const g = planGeo(load([plan()]), F)
		const [end, start, row] = zoneRects(g, ['end', 'start', 'row'], 1)
		assert.deepEqual(end, { side: 'end', x: 916 + ZONE_GAP_PX, y: 164, w: ZONE_END_W_PX, h: 240 })
		assert.deepEqual(start, { side: 'start', x: 100, y: 164, w: 176, h: 240 })
		assert.deepEqual(row, { side: 'row', x: 100, y: 404 + 4, w: 816, h: ZONE_ROW_H_PX })
		assert.equal(ZONE_END_W_PX, 64)
		assert.equal(ZONE_GAP_PX, 12)
		assert.equal(ZONE_ROW_H_PX, 72)
	})

	test('AK1 at zoom 0.25 the zones keep their screen size; each is at least 44 screen px both ways', () => {
		const g = planGeo(load([plan({ data: { ...plan().data, tl: { start: '2027-01-04', unit: 'week' } } })]), F)
		const s = 0.25
		for (const r of zoneRects(g, ['end', 'start', 'row'], s)) {
			assert.ok(r.w * s >= ZONE_MIN_PX - 1e-9 && r.h * s >= ZONE_MIN_PX - 1e-9, r.side + ' ' + r.w * s + ' × ' + r.h * s)
		}
		const [end, start] = zoneRects(g, ['end', 'start'], s)
		assert.equal(end.x, g.end + 12 / s)
		assert.equal(end.w * s, 64)
		assert.equal(start.x + start.w, g.x0, 'the left zone ends at x0')
		assert.equal(start.w * s, ZONE_MIN_PX, 'a head column of 48 at 25 % is 12 px: the zone reaches further left')
	})

	test('AK1 a hit inside a zone and on its border; 1 px beside is no hit', () => {
		const g = planGeo(load([plan()]), F)
		const rects = zoneRects(g, ['end', 'row'], 1)
		assert.equal(zoneAt(rects, { x: 960, y: 300 }), 'end')
		assert.equal(zoneAt(rects, { x: 928, y: 300 }), 'end', 'its left border')
		assert.equal(zoneAt(rects, { x: 927, y: 300 }), null, '1 px beside')
		assert.equal(zoneAt(rects, { x: 993, y: 300 }), null, '1 px right of it')
		assert.equal(zoneAt(rects, { x: 500, y: 450 }), 'row')
		assert.equal(zoneAt(rects, { x: 500, y: 407 }), null, '1 px above the row zone')
		assert.equal(zoneAt(rects, null), null)
	})

	test('AK1 the units of the right zone: a bar of 3 weeks needs as many as its right edge passes, at least one', () => {
		const g = planGeo(load([plan()]), F)
		const b = (x) => ({ x, y: 180, w: 240, h: 48 })
		assert.equal(growUnits(g, 'tlBar', b(676)), 1, 'touching the end: one unit')
		assert.equal(growUnits(g, 'tlBar', b(676 + 80)), 1)
		assert.equal(growUnits(g, 'tlBar', b(676 + 160)), 2)
		assert.equal(growUnits(g, 'tlBar', b(676 + 240)), 3)
		assert.equal(growUnits(g, 'tlBar', b(676 + 250)), 4, 'a bar ending inside a unit needs it whole')
		assert.equal(growUnits(g, 'tlMilestone', { x: 916 + 40 - 11, w: 22 }), 1, 'a milestone in the first new unit')
		assert.equal(growUnits(g, 'tlMilestone', { x: 916 + 120 - 11, w: 22 }), 2)
	})

	test('AK1 a cut last unit is filled first and counts with them; FRAME_MAX caps the units', () => {
		const g = planGeo(load([plan({}, 30)]), F)
		assert.equal(growUnits(g, 'tlBar', { x: 676, w: 240 }), 1, 'the cut unit filled: the plan ends on the line after it')
		const r = zoneOps(load([plan({}, 30), bar()]), g, { id: B1, kind: 'tlBar', box: { x: 676, y: 180, w: 240, h: 48 }, origin: { x: 576, y: 80, parent: F } }, 'end')
		assert.equal(r.ops[0].p.w, 176 + 9 * 80)
		const wide = plan({ w: FRAME_MAX - 40 })
		const gw = planGeo(load([wide]), F)
		assert.equal(zonesPossible(load([wide]), gw).end, false, 'no whole unit fits below FRAME_MAX')
	})

	test('AK1 a locked plan has no zone; a locked bar keeps the left zone away; LANES_MAX keeps the row zone away', () => {
		const locked = load([plan({ lock: { by: 'u1' } })])
		assert.deepEqual(zonesPossible(locked, planGeo(locked, F)), { end: false, start: false, row: false })
		const m = load([plan(), bar(), bar(B2, 176, { lock: { by: 'u1' } })])
		assert.deepEqual(zonesPossible(m, planGeo(m, F)), { end: true, start: false, row: true })
		const lanes = Object.fromEntries(Array.from({ length: LANES_MAX }, (_, i) => ['l' + String(i).padStart(8, '0'), { o: 'i' + '123456789abcdefghijklmnopqrstuvwxyz'[i], h: 80 }]))
		const full = load([plan({ h: 64 + LANES_MAX * 80, data: { ...plan().data, lanes } })])
		assert.equal(zonesPossible(full, planGeo(full, F)).row, false)
	})

	test('AK1 touchedSides: the right edge on the end, x0, the bottom of the rows', () => {
		const g = planGeo(load([plan()]), F)
		assert.deepEqual(touchedSides(g, 'tlBar', { x: 676, y: 180, w: 240, h: 48 }, null), ['end'])
		assert.deepEqual(touchedSides(g, 'tlBar', { x: 596, y: 180, w: 240, h: 48 }, null), [])
		assert.deepEqual(touchedSides(g, 'tlBar', { x: 276, y: 356, w: 240, h: 48 }, 'start'), ['start', 'row'])
		assert.deepEqual(touchedSides(g, 'tlMilestone', { x: 916 - 40 - 11, y: 180, w: 22, h: 22 }, null), ['end'], 'a milestone in the last unit')
	})

	test('texts: "Add 1 week", "Release: plan +2 weeks", "Release: plan starts …", "Release: new row · …"', () => {
		const g = planGeo(load([plan()]), F)
		assert.equal(addLabel(g), 'Add 1 week')
		assert.equal(releaseText(g, 'end', { n: 2 }), 'Release: plan +2 weeks')
		assert.match(releaseText(g, 'start'), /^Release: plan starts Dec 28/)
		assert.equal(releaseText(g, 'row', { range: 'Mar 1–19' }), 'Release: new row · Mar 1–19')
		setPlanEditTexts({ addUnit: '{count} anhängen' })
		assert.equal(addLabel(g), '1 week anhängen')
		setPlanEditTexts({ addUnit: 'Add {count}' })
	})
})

describe('job 540: the ops of a release on a zone', () => {
	const it = (box, o = {}) => ({ id: B1, kind: 'tlBar', box, origin: { x: 576, y: 80, parent: F }, ...o })

	test('AK2 right: the plan grows by n units, the bar lies where the pointer put it; the inverse restores both', () => {
		const m = load([plan(), bar()])
		const g = planGeo(m, F)
		const r = zoneOps(m, g, it({ x: 676 + 160, y: 180, w: 240, h: 48 }), 'end')
		assert.equal(r.n, 2)
		assert.equal(r.date, '2027-03-14', 'the last day of the tenth week')
		assert.deepEqual(r.ops, [
			{ o: 'patch', id: F, p: { w: 176 + 10 * 80 } },
			{ o: 'patch', id: B1, p: { x: 176 + 7 * 80, y: 80, parent: F } },
		])
		assert.deepEqual(r.inverse, [
			{ o: 'patch', id: F, p: { w: 176 + 8 * 80 } },
			{ o: 'patch', id: B1, p: { x: 576, y: 80, parent: F } },
		])
	})

	test('AK2 left: the start one week earlier, the frame one unit wider, every other bar keeps its dates, the bar at the new start', () => {
		const m = load([plan(), bar(), bar(B2, 176 + 80, { w: 160 }), ms()])
		const g = planGeo(m, F)
		const before = (id) => {
			const a = m.get(id)
			return a.data.kind === 'tlMilestone' ? milestoneDate(m.get(F).data.tl, a, 176).date : barDates(m.get(F).data.tl, a, 176)
		}
		const d2 = before(B2)
		const dm = before(M1)
		const r = zoneOps(m, g, it({ x: 276, y: 180, w: 240, h: 48 }), 'start')
		assert.equal(r.date, '2026-12-28')
		const next = applyOps(m, r.ops)
		assert.equal(next.get(F).data.tl.start, '2026-12-28')
		assert.equal(next.get(F).w, 176 + 9 * 80)
		assert.equal(next.get(F).x, 100, 'the frame stays')
		assert.deepEqual(barDates(next.get(F).data.tl, next.get(B2), 176), d2)
		assert.equal(milestoneDate(next.get(F).data.tl, next.get(M1), 176).date, dm)
		assert.deepEqual(next.get(B1).x, 176, 'the dragged bar at the new start')
		assert.equal(barDates(next.get(F).data.tl, next.get(B1), 176).start, '2026-12-28')
		const back = applyOps(next, r.inverse)
		assert.equal(back.get(F).data.tl.start, '2027-01-04')
		assert.equal(back.get(F).w, 176 + 8 * 80)
		assert.equal(back.get(B2).x, 256)
		assert.equal(back.get(B1).x, 576)
	})

	test('AK2 left with a milestone and Alt: its centre on the first day of the new start', () => {
		const m = load([plan(), ms()])
		const g = planGeo(m, F)
		const r = zoneOps(m, g, { id: M1, kind: 'tlMilestone', box: { x: 265, y: 193, w: 22, h: 22 }, origin: { x: 765, y: 173, parent: F }, days: true }, 'start')
		const next = applyOps(m, r.ops)
		assert.equal(milestoneDate(next.get(F).data.tl, next.get(M1), 176).date, '2026-12-28')
	})

	test('AK2 below: a new row "New row" at the end, the bar in its middle; the inverse removes it', () => {
		const m = load([plan(), bar()])
		const g = planGeo(m, F)
		const r = zoneOps(m, g, it({ x: 676, y: 356, w: 240, h: 48 }), 'row', { rowName: 'New row', rand: () => 0.5 })
		const next = applyOps(m, r.ops)
		const bands = laneBands(next.get(F))
		assert.equal(bands.length, 4)
		assert.equal(bands[3].key, r.key)
		assert.equal(bands[3].title, 'New row')
		assert.equal(next.get(F).h, 64 + 4 * 80)
		assert.equal(next.get(B1).y, 64 + 3 * 80 + 16, 'its middle in the new row')
		assert.equal(next.get(B1).x, 576)
		assert.equal(next.get(B1).parent, F)
		const back = applyOps(next, r.inverse)
		assert.equal(laneBands(back.get(F)).length, 3)
		assert.equal(back.get(F).h, 64 + 3 * 80)
	})

	test('a refused side gives an error and no ops', () => {
		const m = load([plan({ lock: { by: 'u1' } }), bar()])
		assert.deepEqual(zoneOps(m, planGeo(m, F), it({ x: 676, y: 180, w: 240, h: 48 }), 'end'), { error: 'refused' })
	})
})

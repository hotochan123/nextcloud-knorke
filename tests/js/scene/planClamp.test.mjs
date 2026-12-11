/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 539 (design round 6b, step 1: nothing falls out of a project plan), the scene:
 * - AK2 a bar dragged far below the last row stops in it; the badge "Last row · <row>"; the drop keeps it in the plan
 * - AK3 far right: it ends at the plan's end on a unit line, "End of plan · <range>"; far left: it starts at x0,
 *   "Start of plan · <range>"; Ctrl/⌘ clamps too; Alt (days) never 1 px past the end; a cut last unit
 * - AK4 a milestone far right: its centre in the last unit, "End of plan · <day>"
 * - AK5 a bar outside any plan is not clamped (job 563: a drag of two bars is, see below)
 * - AK7 the right side handle of a bar dragged far past the end stops at the end
 */
import { test, describe, afterEach, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { callsOf, setupScene } from './sceneHarness.mjs'
import { dateLanguage, formatDay, formatRange, setDateLanguage } from '../../../src/model/timeFormat.js'
import { TL_UNIT_W, milestoneDate } from '../../../src/model/timeline.js'

const F = '01JA00000000000000000000F1'
const A = '01JA00000000000000000000B1'
const B = '01JA00000000000000000000B2'
const M = '01JA00000000000000000000M1'
const L = ['l00000001', 'l00000002', 'l00000003']
const ROWS = ['Plan', 'Build', 'Launch']

/** A Z1 plan at (100, 100): head 176 (x0 = 276), axis 64, three rows of 80 (world y 164–404), eight weeks from Monday 2027-01-04 (end 916). */
const plan = (extraW = 0) => ({
	id: F, t: 'frame', x: 100, y: 100, w: 176 + 8 * 80 + extraW, h: 64 + 3 * 80, r: 0, z: 'a0', parent: null,
	data: { title: 'Plan', lanes: Object.fromEntries(L.map((k, i) => [k, { o: 'i' + i, h: 80, t: ROWS[i] }])), tl: { start: '2027-01-04', unit: 'week', v: 2 } },
	style: { fill: '#ffffff' },
})
const X0 = 276
const END = 916
/** A bar of two weeks in row 1 from unit 1: world (356, 180) 160 × 48, its centre (436, 204). */
const bar = (id = A, o = {}) => ({ id, t: 'shape', x: 176 + 80, y: 64 + 16, w: 160, h: 48, r: 0, z: 'b' + id.at(-1), parent: F, data: { kind: 'tlBar', text: 'Tests', progress: 40 }, style: {}, ...o })
/** A milestone in the middle of unit 1 of row 1: its centre (396, 204). */
const ms = () => ({ id: M, t: 'shape', x: 176 + 120 - 11, y: 64 + 29, w: 22, h: 22, r: 0, z: 'm1', parent: F, data: { kind: 'tlMilestone', text: 'Go-live' }, style: {} })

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
/** Drags from (x, y) by (dx, dy) and reads the box and the badge before the release. */
function drag(x, y, dx, dy, props = {}) {
	h.pointer('pointerdown', x, y, props)
	h.pointer('pointermove', x + dx / 2, y + dy / 2, props)
	h.pointer('pointermove', x + dx, y + dy, props)
	h.frame()
	return { badge: h.scene.stats().timeBadge }
}
const up = (x, y, props = {}) => h.pointer('pointerup', x, y, props)

describe('job 539: a bar or milestone stays in its plan while dragged', () => {
	test('AK2 far below the last row: it stops in "Launch", the badge says so; the drop keeps it a bar of the plan', () => {
		setup([plan(), bar()])
		const { badge } = drag(436, 204, 0, 600)
		const a = h.model.abs(A)
		assert.equal(a.y + a.h, 404, 'its bottom on the frame\'s bottom')
		assert.ok(a.y + a.h / 2 > 324 && a.y + a.h / 2 < 404, 'its centre in the last row')
		assert.equal(badge, 'Last row · Launch')
		assert.equal(callsOf('setDropTarget').at(-1)?.[0], F, 'the plan stays its target')
		up(436, 804)
		const mv = h.intents('move').at(-1)
		assert.deepEqual([mv.dx, mv.dy], [0, 356 - 180])
		assert.equal(h.model.get(A).parent, F)
		assert.deepEqual(h.model.get(A).data, { kind: 'tlBar', text: 'Tests', progress: 40 }, 'its data untouched')
	})

	test('AK3 far right: it ends at the end of the plan on a unit line; far left: it starts at x0', () => {
		setup([plan(), bar()])
		let r = drag(436, 204, 900, 0)
		let a = h.model.abs(A)
		assert.equal(a.x + a.w, END)
		assert.equal(r.badge, 'End of plan · ' + formatRange('2027-02-15', '2027-02-26'), 'never dates outside the plan; a work week ends on Friday')
		up(436 + 900, 204)
		assert.equal(h.intents('move').at(-1).dx, END - 160 - 356)
		r = drag(436 + 400, 204, -1200, 0)
		a = h.model.abs(A)
		assert.equal(a.x, X0)
		assert.equal(r.badge, 'Start of plan · ' + formatRange('2027-01-04', '2027-01-15'))
		up(436 - 800, 204)
	})

	test('AK3 right and below at once: the end wins the badge, the box stops at both', () => {
		setup([plan(), bar()])
		const r = drag(436, 204, 900, 600)
		const a = h.model.abs(A)
		assert.deepEqual([a.x + a.w, a.y + a.h], [END, 404])
		assert.match(r.badge, /^End of plan · /)
		up(436 + 900, 804)
	})

	test('AK3 Ctrl (free, no snap) clamps too; above the axis it stops in the first row without an edge text', () => {
		setup([plan(), bar()])
		let r = drag(436, 204, 937, 0, { ctrlKey: true })
		assert.equal(h.model.abs(A).x + 160, END)
		assert.match(r.badge, /^End of plan · /)
		up(436 + 937, 204, { ctrlKey: true })
		r = drag(436 + 400, 204, 0, -300)
		assert.equal(h.model.abs(A).y, 164, 'its top on the top of the rows')
		assert.doesNotMatch(r.badge, /plan|row/)
		up(436 + 400, -96)
	})

	test('Risk: Alt (days) and a cut last unit: the bar never ends past the end, its left edge on a day', () => {
		setup([plan(30), bar()])
		const r = drag(436, 204, 900, 0, { altKey: true })
		const a = h.model.abs(A)
		assert.ok(a.x + a.w <= END + 30 + 0.01, 'not past the cut end')
		const days = (a.x - X0) / (TL_UNIT_W / 7)
		assert.ok(Math.abs(days - Math.round(days)) < 1e-6, 'on the beginning of a day')
		assert.match(r.badge, /^End of plan · /)
		up(436 + 900, 204, { altKey: true })
		const k = setup([plan(30), bar()])
		drag(436, 204, 900, 0)
		assert.equal(k.model.abs(A).x + 160, END, 'units: on the last unit line before the cut end')
		up(436 + 900, 204)
	})

	test('AK4 a milestone far right: its centre in the last unit, the badge names the end', () => {
		setup([plan(), ms()])
		const r = drag(396, 204, 900, 0)
		const a = h.model.abs(M)
		assert.equal(a.x + a.w / 2, X0 + 7.5 * 80)
		assert.equal(r.badge, 'End of plan · ' + formatDay('2027-02-25'))
		up(396 + 900, 204)
		assert.equal(h.model.get(M).parent, F)
	})

	test('AK5 a bar outside any plan is not clamped', () => {
		setup([plan(), bar(A, { parent: null, x: 100, y: 500 })])
		drag(180, 524, 900, 0)
		assert.equal(h.model.abs(A).x, 100 + 900)
		up(180 + 900, 524)
	})

	test('AK7 the right side handle dragged far past the end stops at the end', () => {
		setup([plan(), bar()])
		h.scene.setSelection([A])
		h.frame()
		// bar at world (356, 180) 160 × 48: its right handle in the middle, 4 px outside
		h.pointer('pointerdown', 520, 204)
		h.pointer('pointermove', 520 + 300, 204)
		h.pointer('pointermove', 520 + 900, 204)
		h.frame()
		const year = new Date().getFullYear() !== 2027
		assert.match(h.scene.stats().timeBadge, new RegExp('^to ' + formatDay('2027-02-26', undefined, year) + ' · 7 weeks'))
		h.pointer('pointerup', 520 + 900, 204)
		const tr = h.intents('transform').at(-1)
		const after = tr.after.get(A)
		assert.deepEqual([after.x, after.x + after.w, after.y, after.h], [356, END, 180, 48], 'its end on the end of the plan, height and y kept')
	})
})

/*
 * Factory job 563: several selected bars and milestones of a plan dragged together stop as a group as soon as the
 * first of them reaches the plan's start, end or last row; the group keeps its shape and stays in the plan.
 */
describe('job 563: several bars and milestones stop at the plan\'s edges together', () => {
	/** A at world (356, 180) 160 × 48 in row 1, B at (436, 260) 160 × 48 in row 2 (its right edge 596). */
	const two = () => {
		setup([plan(), bar(A), bar(B, { x: 176 + 160, y: 64 + 80 + 16 })])
		h.scene.setSelection([A, B])
		h.frame()
	}
	const shape = () => {
		const a = h.model.abs(A)
		const b = h.model.abs(B)
		return [b.x - a.x, b.y - a.y]
	}

	test('AK1 far right: B ends at the end of the plan, A keeps its distance; the drop keeps both in the plan', () => {
		two()
		drag(436, 204, 900, 0)
		assert.equal(h.model.abs(B).x + 160, END)
		assert.deepEqual(shape(), [80, 80], 'the group keeps its shape')
		assert.equal(callsOf('setDropTarget').at(-1)?.[0], F, 'the plan stays the target')
		up(436 + 900, 204)
		const mv = h.intents('move').at(-1)
		assert.equal(mv.dx, END - 596)
		assert.deepEqual(mv.ids.slice().sort(), [A, B])
		for (const id of [A, B]) {
			assert.equal(h.model.get(id).parent, F)
			assert.deepEqual(h.model.get(id).data, { kind: 'tlBar', text: 'Tests', progress: 40 }, 'data untouched')
		}
	})

	test('AK2 far left: A starts at x0; far below: B in the last row, its bottom on the plan\'s bottom; up: A in the first row', () => {
		two()
		drag(436, 204, -900, 0)
		assert.equal(h.model.abs(A).x, X0)
		assert.deepEqual(shape(), [80, 80])
		up(436 - 900, 204)
		assert.equal(h.intents('move').at(-1).dx, X0 - 356)
		two()
		drag(436, 204, 0, 600)
		assert.equal(h.model.abs(B).y + 48, 404)
		assert.equal(h.model.abs(A).y, 180 + 96)
		up(436, 804)
		assert.deepEqual([h.intents('move').at(-1).dx, h.intents('move').at(-1).dy], [0, 96])
		two()
		drag(436, 204, 0, -600)
		assert.equal(h.model.abs(A).y, 164, 'A on the top of the rows')
		assert.deepEqual(shape(), [80, 80])
		up(436, -396)
	})

	test('AK3 a bar and a milestone far right: the milestone stops first, its date the last day of the plan', () => {
		// the milestone's centre at 796 (unit 6), A's right edge at 516
		setup([plan(), bar(A), { ...ms(), x: 176 + 520 - 11 }])
		h.scene.setSelection([A, M])
		h.frame()
		drag(436, 204, 900, 0)
		const m = h.model.abs(M)
		const c = m.x + m.w / 2
		assert.ok(c < END && c > END - TL_UNIT_W / 7, 'its centre in the last day')
		assert.equal(milestoneDate(plan().data.tl, m, X0).date, '2027-02-28')
		assert.ok(Math.abs(h.model.abs(A).x - (356 + c - 796)) < 1e-9, 'A by the same shift')
		up(436 + 900, 204)
		assert.equal(h.model.get(M).parent, F)
		assert.equal(h.model.get(A).parent, F)
	})

	test('AK4 Ctrl clamps too (up to the end itself); a cut last unit: no bar past the end', () => {
		two()
		drag(436, 204, 937, 0, { ctrlKey: true })
		assert.equal(h.model.abs(B).x + 160, END)
		assert.deepEqual(shape(), [80, 80])
		up(436 + 937, 204, { ctrlKey: true })
		setup([plan(30), bar(A), bar(B, { x: 176 + 160, y: 64 + 80 + 16 })])
		h.scene.setSelection([A, B])
		h.frame()
		drag(436, 204, 900, 0)
		assert.equal(h.model.abs(B).x + 160, END, 'on the last unit line before the cut end')
		up(436 + 900, 204)
		setup([plan(30), bar(A), bar(B, { x: 176 + 160, y: 64 + 80 + 16 })])
		h.scene.setSelection([A, B])
		h.frame()
		drag(436, 204, 900, 0, { ctrlKey: true })
		assert.equal(h.model.abs(B).x + 160, END + 30, 'Ctrl: on the cut end itself')
		up(436 + 900, 204, { ctrlKey: true })
	})

	test('AK5 a bar and a note outside the plan stop together; without bars of a plan a selection moves freely', () => {
		const N = '01JA00000000000000000000N1'
		setup([plan(), bar(A), { id: N, t: 'sticky', x: 100, y: 500, w: 100, h: 100, r: 0, z: 'n1', parent: null, data: { text: 'n' }, style: {} }])
		h.scene.setSelection([A, N])
		h.frame()
		drag(436, 204, 900, 0)
		assert.equal(h.model.abs(A).x + 160, END)
		assert.equal(h.model.abs(N).x, 100 + END - 516, 'the note by the same shift')
		up(436 + 900, 204)
		setup([plan(), bar(A, { parent: null, x: 100, y: 500 }), bar(B, { parent: null, x: 100, y: 600 })])
		h.scene.setSelection([A, B])
		h.frame()
		drag(180, 524, 900, 0)
		assert.equal(h.model.abs(A).x, 100 + 900, 'bars outside any plan move freely')
		up(180 + 900, 524)
	})

	test('Risk: bars of two plans dragged together leave neither', () => {
		const G = '01JA00000000000000000000F2'
		const C = '01JA00000000000000000000B3'
		// the second plan 1000 below the first, its bar further right (its right edge 676)
		const p2 = { ...plan(), id: G, y: 1100, z: 'a1' }
		setup([plan(), p2, bar(A), bar(C, { parent: G, x: 176 + 240 })])
		h.scene.setSelection([A, C])
		h.frame()
		drag(436, 204, 900, 0)
		assert.equal(h.model.abs(C).x + 160, END, 'the bar of the second plan stops first')
		assert.equal(h.model.abs(A).x, 356 + END - 676)
		up(436 + 900, 204)
		assert.equal(h.model.get(A).parent, F)
		assert.equal(h.model.get(C).parent, G)
	})

	test('Risk: a bar already past the end does not block the group, it only cannot go further out', () => {
		setup([plan(), bar(A), bar(B, { x: 176 + 600, y: 64 + 80 + 16 })])
		h.scene.setSelection([A, B])
		h.frame()
		drag(436, 204, -40, 0)
		assert.equal(h.model.abs(A).x, 356 - 40, 'left still moves')
		up(436 - 40, 204)
		drag(436 - 40, 204, 200, 0)
		assert.equal(h.model.abs(A).x, 356 - 40, 'right: no further out, the group stays')
		up(436 + 160, 204)
	})
})

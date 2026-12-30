/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 542 (design round 6b step 4: detach on purpose, milestone flag), the model:
 * - AK2 detachOps: one patch on the bar's id (rounded rectangle below the plan, "name · range with year", the row's
 *   colours, no progress, the plan's parent); its inverse restores every field it touched
 * - AK4 planViews: a milestone across all rows gets a flag "name · date" at the top of the axis (centred, at the
 *   right edge flush right, not left of the axis), no text beside the diamond; a bar left of it gets room up to
 *   its centre less MS_KEEP
 */
import { test, describe, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { DETACH_GAP, DETACH_H, DETACH_W, detachOps } from '../../../src/model/planDetach.js'
import { BESIDE_GAP, FLAG_EDGE, FLAG_H, FLAG_PAD, FLAG_SIZE, MS_KEEP, NEXT_GAP, planViews, rowColor } from '../../../src/model/planView.js'
import { boldLineWidth } from '../../../src/model/text.js'
import { dateLanguage, setDateLanguage } from '../../../src/model/timeFormat.js'
import { TL_UNIT_W, dayOf, unitsAt } from '../../../src/model/timeline.js'

const F = '01JPD0000000000000000000F1'
const G = '01JPD0000000000000000000G1'
const id = (n) => '01JPD00000000000000000' + String(n).padStart(4, '0')
const L = (i) => 'l0000000' + i
const tl = { start: '2027-01-04', unit: 'week', v: 2 }
const xOf = (iso) => 176 + TL_UNIT_W * unitsAt(tl, dayOf(iso))
const ROWS = ['Konzept', 'Design', 'Entwicklung', 'Inhalte', 'Test', 'Launch']

function plan(p = {}) {
	const lanes = {}
	ROWS.forEach((t, i) => { lanes[L(i + 1)] = { o: 'i' + i, h: 80, t } })
	return {
		id: F, t: 'frame', x: 1000, y: 500, w: 176 + 16 * TL_UNIT_W, h: 64 + 80 * ROWS.length, r: 0, z: 'a0', parent: null,
		data: { title: 'Website-Relaunch', lanes, tl }, style: { fill: '#ffffff' }, ...p,
	}
}
/** A bar from start (Monday) to the Friday end in row i. */
function bar(n, text, start, end, row, p = {}) {
	const x = xOf(start)
	return { id: id(n), t: 'shape', x, y: 64 + 80 * row + 16, w: xOf(end) + TL_UNIT_W * 3 / 7 - x, h: 48, r: 0, z: 'b' + n, parent: F, data: { kind: 'tlBar', text, ...p.data }, style: p.style ?? {}, ...(p.lock ? { lock: p.lock } : {}) }
}
function ms(n, text, day, row, data = {}) {
	const c = 176 + TL_UNIT_W * unitsAt(tl, dayOf(day) + 0.5)
	return { id: id(n), t: 'shape', x: c - 11, y: 64 + 80 * row + 29, w: 22, h: 22, r: 0, z: 'm' + n, parent: F, data: { kind: 'tlMilestone', text, ...data }, style: {} }
}
function model(items) {
	const m = new SceneModel()
	m.load(items)
	return m
}

const lang = dateLanguage()
afterEach(() => setDateLanguage(lang))

describe('job 542 AK2: detachOps', () => {
	test('"Nutzertests" 8.–19. März 2027 with progress 40 in row "Test": one patch on its id, the inverse restores every field', () => {
		setDateLanguage('de')
		const b = bar(1, 'Nutzertests', '2027-03-08', '2027-03-19', 4, { data: { progress: 40 } })
		const m = model([plan(), b])
		const r = detachOps(m, b.id)
		assert.equal(r.ops.length, 1)
		const op = r.ops[0]
		assert.equal(op.o, 'patch')
		assert.equal(op.id, b.id)
		const tone = rowColor(4)
		assert.deepEqual(op.p, {
			parent: null, x: 1000 + b.x, y: 500 + 64 + 480 + DETACH_GAP, w: DETACH_W, h: DETACH_H,
			'data.kind': 'roundRect', 'data.text': 'Nutzertests · 8.–19. März 2027', 'data.progress': null,
			'style.fill': tone.light, 'style.stroke': tone.strong, 'style.strokeWidth': 2, 'style.fontSize': 15, 'style.textColor': '#191b1d',
		})
		assert.deepEqual(r.inverse, [{ o: 'patch', id: b.id, p: {
			parent: F, x: b.x, y: b.y, w: b.w, h: b.h, 'data.kind': 'tlBar', 'data.text': 'Nutzertests', 'data.progress': 40,
			'style.fill': null, 'style.stroke': null, 'style.strokeWidth': null, 'style.fontSize': null, 'style.textColor': null,
		} }])
		assert.equal(r.name, 'Nutzertests')
		setDateLanguage('en')
		assert.equal(detachOps(m, b.id).text, 'Nutzertests · Mar 8–19, 2027')
	})

	test('a plan inside a frame: the shape goes to that frame, relative to it; an own colour stays; a rich name is plain text', () => {
		setDateLanguage('en')
		const outer = { id: G, t: 'frame', x: 100, y: 50, w: 5000, h: 3000, r: 0, z: 'a', parent: null, data: { title: 'Outer' }, style: { fill: '#ffffff' } }
		const b = bar(2, '**Build** 🚀', '2027-01-04', '2027-01-15', 0, { style: { fill: '#ffcc00' } })
		const m = model([outer, plan({ parent: G, x: 200, y: 100, z: 'b' }), b])
		const r = detachOps(m, b.id)
		assert.equal(r.ops[0].p.parent, G)
		assert.deepEqual([r.ops[0].p.x, r.ops[0].p.y], [200 + b.x, 100 + 64 + 480 + DETACH_GAP])
		const v = planViews(m, F).items.get(b.id)
		assert.deepEqual([r.ops[0].p['style.fill'], r.ops[0].p['style.stroke']], [v.light, v.strong])
		assert.equal(r.ops[0].p['data.text'], v.name + ' · Jan 4–15, 2027')
		assert.equal(v.name, 'Build 🚀')
	})

	test('no bar of a plan, a locked bar or plan, a milestone: null', () => {
		const b = bar(3, 'X', '2027-01-04', '2027-01-15', 0)
		assert.equal(detachOps(model([plan(), ms(4, 'Go', '2027-01-20', 0)]), id(4)), null)
		assert.equal(detachOps(model([plan(), { ...b, lock: { by: 'p', at: 1 } }]), b.id), null)
		assert.equal(detachOps(model([plan({ lock: { by: 'p', at: 1 } }), b]), b.id), null)
		assert.equal(detachOps(model([{ ...b, parent: null }]), b.id), null)
		assert.equal(detachOps(model([plan()]), 'nope'), null)
	})
})

describe('job 542 AK4: the flag of a milestone across all rows', () => {
	const O = { lang: 'en', thisYear: 2027 }
	test('near the right edge: flush right 6 inside the plan; "Go-live · Mar 25"; no room beside; the line below the flag', () => {
		const go = ms(5, 'Go-live', '2027-04-23', 5, { allRows: 'on' })
		const v = planViews(model([plan(), go]), F, O).items.get(go.id)
		const text = 'Go-live · Apr 23'
		const w = boldLineWidth(text, FLAG_SIZE) + 2 * FLAG_PAD
		assert.deepEqual(v.flag, { x: 1000 + 176 + 16 * TL_UNIT_W - FLAG_EDGE - w, y: 500 + 5, w, h: FLAG_H, text })
		assert.equal(v.room, 0)
		assert.deepEqual([v.line.top, v.line.bottom], [500 + 26, 500 + 64 + 480])
		const mid = ms(6, 'Go-live', '2027-03-25', 5, { allRows: 'on' })
		const vm = planViews(model([plan(), mid]), F, O).items.get(mid.id)
		assert.equal(vm.flag.text, 'Go-live · Mar 25')
		assert.equal(vm.flag.x, 1000 + mid.x + 11 - vm.flag.w / 2, 'centred over its line')
	})

	test('at the start of the axis: not left of it; without allRows no flag; a bar left of it has room up to its centre', () => {
		const early = ms(7, 'Kick-off with a long name', '2027-01-04', 0, { allRows: 'on' })
		const ve = planViews(model([plan(), early]), F, O).items.get(early.id)
		assert.equal(ve.flag.x, 1000 + 176)
		const plain = ms(8, 'Go', '2027-03-25', 0)
		assert.equal(planViews(model([plan(), plain]), F, O).items.get(plain.id).flag, undefined)
		const go = ms(9, 'Go-live', '2027-03-25', 2, { allRows: 'on' })
		const b = bar(10, 'A rather long name of a bar', '2027-03-08', '2027-03-12', 2)
		const vb = planViews(model([plan(), go, b]), F, O).items.get(b.id)
		const c = 1000 + go.x + 11
		assert.equal(vb.mode, 'beside')
		assert.equal(vb.room, (c - MS_KEEP) - (1000 + b.x + b.w + BESIDE_GAP) - NEXT_GAP)
	})
})

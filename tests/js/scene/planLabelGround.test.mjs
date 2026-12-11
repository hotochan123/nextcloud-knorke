/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Job 619 AK10: a label of a project plan that a dependency's line runs
 * through (view.ground, model/planView.js) is drawn on a ground in the
 * plan's fill: a rectangle in the label group under the texts, which goes
 * with them (zoom rule, open editor).
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'

import { GROUND_RADIUS, applyPlanLevel, buildPlanParts } from '../../../src/scene/nodes/planParts.js'
import { zoomLevel } from '../../../src/model/timeFormat.js'

class Node {
	constructor(a = {}) {
		this.attrs = { visible: true, ...a }
		this.kids = []
	}

	setAttrs(a) { Object.assign(this.attrs, a) }
	getAttr(k) { return this.attrs[k] }
	visible(v) { this.attrs.visible = v }
	add(...k) { this.kids.push(...k) }
}
class Rect extends Node {}
class Text extends Node {}
const ctx = { Group: class extends Node {}, Rect, Text, Shape: class extends Node {} }

const ABS = { x: 400, y: 300, w: 80, h: 48, r: 0 }
const barView = (o = {}) => ({ plan: 'p', kind: 'tlBar', name: 'Ein langer Name', dates: '4. – 10. Jan.', progress: 0, mode: 'beside', room: 150, light: '#a2d9fe', strong: '#0275a9', ...o })
const msView = (o = {}) => ({ plan: 'p', kind: 'tlMilestone', name: 'Abnahme', date: '5. März', side: 'right', room: 0, ...o })
function build(view, o = {}) {
	const entry = { root: new Node(), labels: new Node(), parts: {}, lod: 0, textHidden: false, view, ...o }
	buildPlanParts(ctx, entry, ABS, view)
	return entry
}

describe('job 619 AK10: the ground under a label a dependency runs through', () => {
	test('a bar with its text beside it: a rectangle of the ground\'s place and fill before the texts of the label group', () => {
		const e = build(barView({ ground: { x: 488, y: 307, w: 124, h: 34, fill: '#fff2b3' } }))
		const kids = e.labels.kids
		assert.ok(kids[0] instanceof Rect)
		assert.deepEqual(
			{ x: kids[0].attrs.x, y: kids[0].attrs.y, width: kids[0].attrs.width, height: kids[0].attrs.height, fill: kids[0].attrs.fill, cornerRadius: kids[0].attrs.cornerRadius, listening: kids[0].attrs.listening },
			{ x: 88, y: 7, width: 124, height: 34, fill: '#fff2b3', cornerRadius: GROUND_RADIUS, listening: false },
		)
		assert.deepEqual(kids.slice(1).map((k) => k.attrs.text), ['Ein langer Name', '4. – 10. Jan.'])
		assert.equal(e.parts.plan.ground, kids[0])
		assert.equal(e.root.kids.includes(kids[0]), false)
	})

	test('a milestone with its line under the bar', () => {
		const e = build(msView({ under: { x: 380, y: 349, w: 110, h: 15, text: 'Abnahme · 5. März' }, ground: { x: 378, y: 349, w: 114, h: 15, fill: '#ffffff' } }))
		const kids = e.labels.kids
		assert.ok(kids[0] instanceof Rect)
		assert.deepEqual([kids[0].attrs.x, kids[0].attrs.y, kids[0].attrs.width, kids[0].attrs.height], [-22, 49, 114, 15])
		assert.equal(kids[1].attrs.text, 'Abnahme · 5. März')
	})

	test('without a ground no rectangle', () => {
		assert.equal(build(barView()).labels.kids.some((k) => k instanceof Rect), false)
		assert.equal(build(barView()).parts.plan.ground, null)
		assert.equal(build(msView({ room: 90 })).labels.kids.some((k) => k instanceof Rect), false)
	})

	test('the ground goes with its texts: zoomed far out, and while the editor is open', () => {
		const view = barView({ ground: { x: 488, y: 307, w: 124, h: 34, fill: '#ffffff' } })
		const e = build(view)
		const g = e.parts.plan.ground
		assert.equal(g.attrs.visible, true)
		e.lod = zoomLevel(0.05)
		applyPlanLevel(e)
		assert.equal(e.parts.plan.texts.some((t) => t.attrs.visible), false)
		assert.equal(g.attrs.visible, false)
		e.lod = 0
		applyPlanLevel(e)
		assert.equal(g.attrs.visible, true)
		e.textHidden = true
		applyPlanLevel(e)
		assert.equal(g.attrs.visible, false)
		assert.equal(build(view, { lod: 1 }).parts.plan.ground.attrs.visible, false)
	})
})

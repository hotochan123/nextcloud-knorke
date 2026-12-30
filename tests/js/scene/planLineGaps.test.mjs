/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Job 781 AK7: the dashed line of a milestone across all rows (scene/nodes/planParts.js) is not drawn over the texts
 * its view names (view.line.gaps); a text too small to show at the zoom level leaves no gap.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'

import { applyPlanLevel, buildPlanParts } from '../../../src/scene/nodes/planParts.js'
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
const ctx = { Group: class extends Node {}, Rect: class extends Node {}, Text: class extends Node {}, Shape: class extends Node {} }
const ABS = { x: 400, y: 300, w: 28, h: 28, r: 0 }

function build(gaps) {
	const view = { plan: 'p', kind: 'tlMilestone', name: 'Go-live', date: '5. März', side: 'right', room: 0, line: { top: 126, bottom: 600, gaps } }
	const entry = { root: new Node(), labels: new Node(), parts: {}, lod: 0, textHidden: false, view }
	buildPlanParts(ctx, entry, ABS, view)
	return entry
}
/** The strokes the line's sceneFunc draws, in the plan's y. */
function strokes(entry) {
	const out = []
	let from = 0
	const c = { beginPath() {}, moveTo(x, y) { from = y }, lineTo(x, y) { out.push([from + ABS.y, y + ABS.y]) }, strokeShape() {} }
	entry.parts.plan.line.attrs.sceneFunc(c, entry.parts.plan.line)
	return out
}

test('the line breaks at each text, also where two overlap or one reaches past its end', () => {
	assert.deepEqual(strokes(build([])), [[126, 600]])
	assert.deepEqual(strokes(build([{ y0: 136, y1: 156, size: 11 }, { y0: 200, y1: 240, size: 14 }, { y0: 230, y1: 260, size: 12 }])), [[126, 136], [156, 200], [260, 600]])
	assert.deepEqual(strokes(build([{ y0: 120, y1: 140, size: 12 }, { y0: 590, y1: 610, size: 12 }])), [[140, 590]])
})

test('a text hidden at the zoom level leaves no gap', () => {
	const e = build([{ y0: 136, y1: 156, size: 11 }, { y0: 200, y1: 240, size: 14 }])
	const at = (s) => { e.lod = zoomLevel(s); applyPlanLevel(e); return strokes(e).length }
	assert.equal(at(1), 3)
	const counts = [0.9, 0.8, 0.7, 0.6, 0.5, 0.45, 0.4].map(at)
	assert.ok(counts.includes(2), 'the smaller text goes first: ' + counts)
	assert.equal(at(0.3), 1)
})

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 523 (project plan and chronology, step 0: building blocks), the scene:
 * - AK6 the date badge: dragging a bar or milestone of a timeline, an event of a chronology,
 *   and resizing a bar or a period show the dates they would store (renderer.setTimeBadge,
 *   stats().timeBadge), live with every snap; a resize of one shows no size label; the release
 *   and Esc take it away; a note, two bars and a bar off the timeline show none
 * - AK7 the ghost: its border, dash and "+" in screen px at zoom 0.25, 1 and 2
 * - AK8 the zoom rule in the builders: a timeline's axis labels, a chronology's labels, an
 *   event's date and text only while readable; the title from 5 px
 * - AK2 an event stored with the old yellow and amber is drawn white and gray
 */
import { test, describe, afterEach, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { callsOf, setupScene } from './sceneHarness.mjs'
import { dispatch } from './fakeDom.mjs'
import { frame as frameSpec } from '../../../src/scene/nodes/frame.js'
import { bodyAttrs, shape as shapeSpec } from '../../../src/scene/nodes/shape.js'
import { buildGhost, timeBadgePos, TIME_BADGE_OFFSET_PX } from '../../../src/scene/nodes/timeBadge.js'
import { dateLanguage, formatDay, formatRange, setDateLanguage, zoomLevel } from '../../../src/model/timeFormat.js'
import { localToday } from '../../../src/model/timeline.js'
import { TIME_BADGE_H_PX, TIME_BADGE_PAD_X_PX } from '../../../src/model/tokens.js'

const F = '01JA00000000000000000000F1'
const A = '01JA00000000000000000000B1'
const B = '01JA00000000000000000000B2'
const N = '01JA00000000000000000000N1'
const P = '01JA00000000000000000000P1'
const L1 = 'l00000001'
const L2 = 'l00000002'

/** A timeline at (100, 100): head 48, 12 weeks of 80 from 2026-11-02 (x0 = 148), the axis 56, rows of 100. */
const tl = (tlData = { start: '2026-11-02', unit: 'week' }) => ({
	id: F, t: 'frame', x: 100, y: 100, w: 1008, h: 256, r: 0, z: 'a0', parent: null,
	data: { title: 'Plan', lanes: { [L1]: { o: 'i0', h: 100, t: 'Design' }, [L2]: { o: 'i1', h: 100, t: 'Build' } }, tl: tlData },
	style: { fill: '#ffffff' },
})
/** A bar (or milestone) in the timeline at relative (x, y). */
function bar(id, x, y, kind = 'tlBar', o = {}) {
	const s = kind === 'tlBar' ? { w: 160, h: 40 } : { w: 32, h: 32 }
	return { id, t: 'shape', x, y, ...s, r: 0, z: 'i' + id.at(-1), parent: F, data: { kind, text: 'x' }, style: {}, ...o }
}
/** A chronology at (100, 100): 12 years of 80 from 2016, the line at world y 280. */
const chrono = () => ({ id: F, t: 'frame', x: 100, y: 100, w: 960, h: 360, r: 0, z: 'a0', parent: null, data: { title: 'History', ch: { start: '2016', unit: 'year', scale: 'even' } }, style: { fill: '#ffffff' } })
const event = (id, o = {}) => ({ id, t: 'shape', x: 80, y: 60, w: 160, h: 120, r: 0, z: 'i1', parent: F, data: { kind: 'chEvent', at: '2018', side: 'above', text: 'x' }, style: {}, ...o })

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
const badges = () => callsOf('setTimeBadge').map((c) => c[0])

describe('job 523 AK6: the date badge', () => {
	test('a bar dragged: its range above it, live with the snap; gone at the release', () => {
		setup([tl(), bar(A, 48 + 80, 86)])
		h.pointer('pointerdown', 300, 200)
		h.pointer('pointermove', 300 + 30, 200 + 7)
		h.frame()
		assert.equal(h.scene.stats().timeBadge, formatRange('2026-11-09', '2026-11-20'), 'not yet past the next unit; (job 524, F4) a work week ends on Friday')
		h.pointer('pointermove', 300 + 115, 200 + 7)
		h.frame()
		const text = formatRange('2026-11-16', '2026-11-27')
		assert.match(text, /^Nov 16–27/)
		const y = h.model.abs(A).y
		assert.deepEqual(badges().at(-1), { text, x: 148 + 2 * 80 + 80, top: y, bottom: y + 40 }, 'centred over the dragged box')
		assert.equal(h.scene.stats().timeBadge, text)
		h.pointer('pointerup', 300 + 115, 200 + 7)
		assert.equal(badges().at(-1), null)
		assert.equal(h.scene.stats().timeBadge, null)
		assert.equal(h.intents('move')[0].dx, 80, 'the move as before')
	})

	test('Esc ends it too', () => {
		setup([tl(), bar(A, 48 + 80, 86)])
		h.pointer('pointerdown', 300, 200)
		h.pointer('pointermove', 300 + 115, 200)
		h.frame()
		assert.ok(h.scene.stats().timeBadge)
		dispatch(h.container, 'keydown', { key: 'Escape', code: 'Escape', repeat: false, isComposing: false })
		assert.equal(h.scene.stats().timeBadge, null)
		assert.equal(badges().at(-1), null)
	})

	test('a milestone: the day under its centre', () => {
		setup([tl(), bar(A, 48 + 40 - 16, 120, 'tlMilestone')])
		h.pointer('pointerdown', 148 + 40, 100 + 136)
		h.pointer('pointermove', 148 + 40 + 95, 100 + 136)
		h.frame()
		assert.equal(h.scene.stats().timeBadge, formatDay('2026-11-12'))
		h.pointer('pointerup', 148 + 40 + 95, 100 + 136)
	})

	test('a bar\'s handle: the range instead of the size label', () => {
		setup([tl(), bar(A, 48 + 80, 86)])
		h.scene.setSelection([A])
		h.frame()
		// bar at world (228, 186) 160 × 40: (job 526) its right handle in the middle, 4 px outside
		h.pointer('pointerdown', 392, 206)
		h.pointer('pointermove', 392 + 50, 206)
		h.frame()
		const year = new Date().getFullYear() !== 2026
		assert.equal(h.scene.stats().timeBadge, 'to ' + formatDay('2026-11-27', undefined, year) + ' · 3 weeks (+1)', '(job 524, F4) to Friday; (job 526) the duration and its change')
		assert.equal(h.scene.stats().sizeLabel, null, 'no "W × H"')
		h.pointer('pointerup', 392 + 50, 206)
		assert.equal(h.scene.stats().timeBadge, null)
	})

	test('(job 528) a point event: the badge and the live place follow its point, not the middle of its box', () => {
		// a point on 2018 (x 160 of the line), its box 9 left of it, 160 wide: the middle 71 right of the point
		setup([chrono(), event(A, { x: 151, y: 90, w: 160, h: 90, data: { kind: 'chEvent', at: '2018', side: 'above', text: 'x', evKind: 'point' } })])
		h.pointer('pointerdown', 301, 200)
		h.pointer('pointermove', 301 + 80, 200)
		h.frame()
		assert.equal(h.scene.stats().timeBadge, '2019', 'one unit: one year (the middle of the box would say 2020)')
		h.pointer('pointermove', 301 + 85, 200)
		h.frame()
		assert.equal(h.scene.stats().timeBadge, '2019', 'still 2019 on the next move, with the model holding the moved item')
		h.pointer('pointerup', 301 + 85, 200)
	})

	test('a chronology: an event shows its year, a period\'s handle both ends', () => {
		setup([chrono(), event(A)])
		h.pointer('pointerdown', 260, 200)
		h.pointer('pointermove', 260 + 115, 200 + 40)
		h.frame()
		assert.equal(h.scene.stats().timeBadge, '2019')
		h.pointer('pointerup', 260 + 115, 200 + 40)
		assert.equal(h.scene.stats().timeBadge, null)
		h.restore()
		setup([chrono(), { id: P, t: 'shape', x: 80, y: 170, w: 160, h: 20, r: 0, z: 'i1', parent: F, data: { kind: 'chPeriod', from: '2017', to: '2019' }, style: {} }])
		h.scene.setSelection([P])
		h.frame()
		h.pointer('pointerdown', 344, 294)
		h.pointer('pointermove', 344 + 100, 294)
		h.frame()
		assert.equal(h.scene.stats().timeBadge, '2017 – 2020')
		h.pointer('pointerup', 344 + 100, 294)
	})

	test('a note and two bars show none; (job 539) a bar dragged below the plan stops in its last row', () => {
		setup([tl(), bar(A, 48 + 80, 86), bar(B, 48 + 80, 150), { id: N, t: 'sticky', x: 600, y: 70, w: 60, h: 60, r: 0, z: 'i9', parent: F, data: { text: 'n' }, style: {} }])
		h.scene.setSelection([A, B])
		h.frame()
		h.pointer('pointerdown', 300, 200)
		h.pointer('pointermove', 300 + 113, 200)
		h.frame()
		assert.equal(h.scene.stats().timeBadge, null, 'two bars')
		h.pointer('pointerup', 300 + 113, 200)
		h.scene.setSelection([])
		h.frame()
		h.pointer('pointerdown', 730, 200)
		h.pointer('pointermove', 730 + 113, 200)
		h.frame()
		assert.equal(h.scene.stats().timeBadge, null, 'a note')
		h.pointer('pointerup', 730 + 113, 200)
		// (job 526) bar A lies one unit further right now (the press at 300 would draw a new bar)
		h.pointer('pointerdown', 400, 200)
		h.pointer('pointermove', 400, 200 + 600)
		h.frame()
		assert.equal(h.scene.stats().timeBadge, 'Last row · Build', '(job 539) it stops in the last row')
		h.pointer('pointerup', 400, 200 + 600)
		assert.equal(h.model.get(A).parent, F, 'still a bar of the plan')
	})

	for (const scale of [0.25, 1, 2]) {
		test(`zoom ${scale}: the badge keeps its screen size and distance; below its object at the top of the view`, () => {
			const b = { text: 'Nov 16–29', x: 400, top: 300, bottom: 340 }
			const p = timeBadgePos(b, 60, scale)
			assert.deepEqual([p.w, p.h], [60 + 2 * TIME_BADGE_PAD_X_PX, TIME_BADGE_H_PX])
			assert.ok(Math.abs((300 - (p.y + p.h / scale)) * scale - TIME_BADGE_OFFSET_PX) < 1e-9, 'its bottom 14 screen px above the top')
			assert.ok(Math.abs((400 - p.x) * scale - p.w / 2) < 1e-9, 'centred')
			assert.equal(TIME_BADGE_OFFSET_PX, 4 + 2 + 8, 'outside the selection outline')
			const q = timeBadgePos(b, 60, scale, 299)
			assert.ok(Math.abs((q.y - 340) * scale - TIME_BADGE_OFFSET_PX) < 1e-9, 'below')
		})
	}
})

class Node {
	constructor(a = {}) {
		this.attrs = { ...a }
		this.kids = []
	}

	setAttrs(a) { Object.assign(this.attrs, a) }
	getAttr(k) { return this.attrs[k] }
	visible(v) { this.attrs.visible = v }
	transformsEnabled() {}
	add(...k) { this.kids.push(...k) }
	destroy() {}
	text(v) { if (v !== undefined) this.attrs.text = v; return this.attrs.text }
	fontSize() { return this.attrs.fontSize }
}
const ctx = { Group: class extends Node {}, Rect: class extends Node {}, Text: class extends Node {}, Shape: class extends Node {} }
const all = (n) => [n, ...n.kids.flatMap(all)]
const texts = (n) => all(n).filter((k) => typeof k.attrs.text === 'string')

describe('job 523 AK7: the ghost', () => {
	for (const scale of [0.25, 1, 2]) {
		test(`zoom ${scale}: border 1.5, dash 5/4, "+" circle 24 (pen 32) screen px; fill 7 % of the main colour`, () => {
			const g = buildGhost(ctx, { x: 10, y: 20, w: 160, h: 48, scale, color: '#0082c9' })
			assert.equal(g.attrs.name, 'knorke-time-ghost')
			const [fill, border, circle] = g.kids
			assert.deepEqual([fill.attrs.fill, fill.attrs.opacity, fill.attrs.width, fill.attrs.height], ['#0082c9', 0.07, 160, 48])
			assert.equal(border.attrs.strokeWidth * scale, 1.5)
			assert.deepEqual(border.attrs.dash.map((v) => v * scale), [5, 4])
			assert.equal(circle.attrs.radius * 2 * scale, 24)
			const pen = buildGhost(ctx, { w: 160, h: 48, scale, pen: true })
			assert.equal(pen.kids[2].attrs.radius * 2 * scale, 32)
			assert.equal(pen.kids[0].attrs.fill, '#0082c9', 'the fallback main colour')
		})
	}
})

describe('job 523 AK8: the zoom rule in the builders', () => {
	const abs = { x: 100, y: 100, w: 1008, h: 256, r: 0 }
	test('a timeline: everything at level 0; at 50 % no axis labels, the names and the title stay; at 20 % no title', () => {
		const at = (level) => frameSpec.build(ctx, tl({ start: localToday(), unit: 'week' }), abs, level, false)
		const shown = (e) => texts(e.parts.lanes).filter((t) => t.attrs.visible !== false).map((t) => t.attrs.text)
		const e0 = at(0)
		assert.ok(shown(e0).length >= 12 + 2, 'axis labels and row names')
		assert.notEqual(e0.parts.text.attrs.visible, false)
		const e5 = at(zoomLevel(0.5))
		assert.deepEqual(shown(e5).sort(), ['Build', 'Design'], 'axis labels (13) hidden, row names (bold, larger) stay')
		assert.notEqual(e5.parts.text.attrs.visible, false, 'the title (22) at 11 px')
		assert.equal(at(zoomLevel(0.2)).parts.text.attrs.visible, false, 'the title at 4.4 px')
		// setLod switches without a rebuild
		frameSpec.setLod(ctx, e5, null, abs, 0)
		assert.ok(shown(e5).length >= 14)
		assert.equal(frameSpec.levelOf(tl(), 0, 0.6), 0)
		assert.equal(frameSpec.levelOf(tl(), 0, 0.5), zoomLevel(0.5))
		assert.equal(frameSpec.levelOf({ ...tl(), data: { title: 'x' } }, 0, 0.5), 0, 'a plain frame keeps its LOD')
		assert.equal(frameSpec.scaleSensitiveFor(tl()), true)
		assert.equal(frameSpec.scaleSensitiveFor({ ...tl(), data: { title: 'x' } }), false)
	})

	test('a chronology: its labels at 12 px only from 58 % (job 528: a decade\'s at 13 from 54 %); its ticks 1 screen px', () => {
		const e = frameSpec.build(ctx, chrono(), { x: 100, y: 100, w: 960, h: 360, r: 0 }, zoomLevel(0.62), false)
		// (job 545) each label of the years a group of its white ground and its text in the frame's label group
		const labels = e.labels.kids.filter((g) => texts(g).length === 1)
		assert.ok(labels.length > 5)
		assert.ok(labels.every((t) => t.attrs.visible === true), '12 · 0.62 ≥ 7')
		assert.ok(labels.some((t) => t.attrs.fontSize === 13))
		// (job 551) below 60 % the labels of the card step give way to the axis in screen size (the zoom part)
		frameSpec.setLod(ctx, e, null, null, zoomLevel(0.55))
		assert.ok(labels.every((t) => t.attrs.visible === false))
		assert.equal(e.parts.chronoOut.zoom.attrs.visible, true)
		frameSpec.setLod(ctx, e, null, null, zoomLevel(0.6))
		assert.ok(labels.every((t) => t.attrs.visible === true))
		assert.equal(e.parts.chronoOut.zoom.attrs.visible, false)
	})

	test('an event: the date (12) hides before the text (14); a bar\'s text by its size', () => {
		const ev = { ...event(A), style: { fontSize: 14 } }
		const box = { x: 180, y: 160, w: 160, h: 120, r: 0 }
		const e = shapeSpec.build(ctx, ev, box, zoomLevel(0.55), false)
		assert.equal(e.parts.date.attrs.visible, false)
		assert.ok(e.parts.text, 'the text at 7.7 px')
		shapeSpec.setLod(ctx, e, ev, box, zoomLevel(0.45))
		assert.equal(e.parts.text.attrs.visible, false)
		shapeSpec.setLod(ctx, e, ev, box, 0)
		assert.deepEqual([e.parts.text.attrs.visible, e.parts.date.attrs.visible], [true, true])
		// (job 545) an event of a chronology always has its zoom level (its anchor's mark by the scale)
		assert.equal(shapeSpec.levelOf(ev, 0, 0.6), zoomLevel(0.6))
		assert.equal(shapeSpec.levelOf(bar(B, 0, 0), 0, 1), 0, 'a bar keeps level 0 while readable')
		assert.equal(shapeSpec.levelOf(ev, 0, 0.55), zoomLevel(0.55))
		assert.equal(shapeSpec.levelOf({ ...ev, data: { kind: 'rect' } }, 0, 0.2), 0, 'other shapes keep their LOD')
		assert.equal(shapeSpec.scaleSensitiveFor(bar(B, 0, 0)), true)
		assert.equal(shapeSpec.scaleSensitiveFor({ ...ev, data: { kind: 'rect' } }), false)
	})
})

test('job 523 AK2: an event stored in the old yellow and amber is drawn white and gray', () => {
	const a = bodyAttrs(event(A, { style: { fill: '#fff3bf', stroke: '#b35c00' } }), { x: 0, y: 0, w: 160, h: 120 })
	assert.match(a.fill, /^#ffffff/i)
	assert.equal(a.stroke.toLowerCase(), '#6f6f6d')
})

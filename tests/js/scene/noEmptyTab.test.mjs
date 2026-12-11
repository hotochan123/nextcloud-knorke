/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 598: no empty title tab. The title of a project plan or chronology is drawn only
 * from TITLE_MIN_SCREEN_PX (5 px) on the screen (job 523); its tab now goes with it.
 * - AK1 a plan at 20 %: no tab (tabW 0, nothing drawn above y 0), at 25 % and level 0 the tab
 * - AK2 the same for a chronology
 * - AK3 setLod takes the tab away and brings it back in its width
 * - AK4 the open title editor keeps the wide tab at 20 %
 * - AK5 an ordinary frame keeps its tab at LOD 1
 * - AK6 (spec change) the text zone of the title: a second press where the tab would be opens the
 *   title editor of the selected plan at 30 %, not at 20 % (no text there); the plan is still
 *   selected by a press there (its border's tolerance); drawing and zone agree round the threshold;
 *   (round 1) a double click there opens the title editor at 30 %, nothing at 20 %; Enter on the
 *   selected plan opens it at 20 %
 */
import { test, describe, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { drawFrame, frame as frameSpec, titleTabShown } from '../../../src/scene/nodes/frame.js'
import { TL_UNIT_W } from '../../../src/model/timeline.js'
import { zoomLevel } from '../../../src/model/timeFormat.js'
import { FRAME_TAB_PAD } from '../../../src/model/tokens.js'
import { dispatch } from './fakeDom.mjs'
import { setStubLod, setupScene } from './sceneHarness.mjs'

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
	hasChildren() { return this.kids.length > 0 }
	text(v) { if (v !== undefined) this.attrs.text = v; return this.attrs.text }
	fontSize() { return this.attrs.fontSize }
	position(p) { if (p) Object.assign(this.attrs, p) }
	rotation(r) { if (r !== undefined) this.attrs.rotation = r }
	offset(o) { if (o) this.attrs.offset = o }
	x(v) { if (v !== undefined) this.attrs.x = v; return this.attrs.x }
	y(v) { if (v !== undefined) this.attrs.y = v; return this.attrs.y }
}
const ctx = { Group: class extends Node {}, Rect: class extends Node {}, Text: class extends Node {}, Shape: class extends Node {}, Line: class extends Node {}, measureTitle: (t) => 12 * String(t).length }

const F = '01JPN00000000000000000000F'
const L = (i) => 'l0000000' + i
const TITLE = 'Website-Relaunch'
/** The tab of TITLE: 16 glyphs of 12 and the padding on both sides. */
const TAB_W = 12 * TITLE.length + 2 * FRAME_TAB_PAD

/** A Z1 plan at (100, 100): head 176, 16 weeks from 2027-01-04, the axis 64, two rows of 80. */
const plan = (o = {}) => ({
	id: F, t: 'frame', x: 100, y: 100, w: 176 + 16 * TL_UNIT_W, h: 64 + 160, r: 0, z: 'a0', parent: null,
	data: { title: TITLE, lanes: { [L(1)]: { o: 'i0', h: 80, t: 'Konzept' }, [L(2)]: { o: 'i1', h: 80, t: 'Design' } }, tl: { start: '2027-01-04', unit: 'week', v: 2 } },
	style: { fill: '#ffffff' },
	...o,
})
const chrono = () => ({
	id: F, t: 'frame', x: 100, y: 100, w: 2000, h: 420, r: 0, z: 'a0', parent: null,
	data: { title: TITLE, ch: { start: '1940', unit: 'year', scale: 'even', v: 2 } }, style: { fill: '#ffffff' },
})
const plain = () => ({
	id: F, t: 'frame', x: 100, y: 100, w: 800, h: 300, r: 0, z: 'a0', parent: null, data: { title: TITLE }, style: { fill: '#ffffff' },
})
const absOf = (it) => ({ x: it.x, y: it.y, w: it.w, h: it.h, r: 0 })
const build = (it, level, hidden = false) => frameSpec.build(ctx, it, absOf(it), level, hidden)

/** @return {number} the smallest y the frame's body draws at (0: nothing above its top edge) */
function topOf(entry) {
	let top = Infinity
	const see = (y) => { top = Math.min(top, y) }
	const c = new Proxy({}, {
		get: (t, name) => {
			if (name === 'moveTo' || name === 'lineTo') return (x, y) => see(y)
			if (name === 'arc') return (x, y, r) => see(y - r)
			if (name === 'arcTo') return (x1, y1, x2, y2) => see(Math.min(y1, y2))
			if (name === 'quadraticCurveTo') return (cx, cy, x, y) => see(Math.min(cy, y))
			if (name === 'rect' || name === 'roundRect') return (x, y) => see(y)
			return () => {}
		},
	})
	drawFrame(c, entry.parts.body, entry.tab)
	return Math.round(top * 1e6) / 1e6
}

for (const [name, make] of [['AK1 a project plan', plan], ['AK2 a chronology', chrono]]) {
	describe(name + ': the tab goes with the title', () => {
		test('at 20 % (title 4.4 px): no tab, no title, nothing drawn above the top edge', () => {
			const e = build(make(), zoomLevel(0.2))
			assert.equal(e.tab.tabW, 0)
			assert.equal(e.parts.text.attrs.visible, false)
			assert.equal(topOf(e), 0)
		})

		test('at 25 % (title 5.5 px) and at level 0: the tab with its title', () => {
			for (const level of [zoomLevel(0.25), 0]) {
				const e = build(make(), level)
				assert.equal(e.tab.tabW, TAB_W, 'level ' + level)
				assert.equal(e.parts.text.attrs.visible, true)
				assert.equal(topOf(e), -40, 'the outline runs round the tab')
			}
		})
	})
}

describe('AK3 setLod', () => {
	test('a plan from level 0 to 20 % loses its tab, back at 30 % it has its width again', () => {
		const it = plan()
		const e = build(it, 0)
		assert.equal(e.tab.tabW, TAB_W)
		frameSpec.setLod(ctx, e, it, absOf(it), zoomLevel(0.2))
		assert.equal(e.tab.tabW, 0)
		assert.equal(topOf(e), 0)
		frameSpec.setLod(ctx, e, it, absOf(it), zoomLevel(0.3))
		assert.equal(e.tab.tabW, TAB_W)
		assert.equal(e.parts.text.attrs.visible, true)
	})
})

describe('AK4 the open title editor', () => {
	test('a plan at 20 % whose title is edited keeps the wide tab, without the text; closing the editor takes the tab away', () => {
		const it = plan()
		const e = build(it, zoomLevel(0.2))
		frameSpec.setTextHidden(e, true)
		assert.ok(e.tab.tabW > TAB_W, 'the widest tab: ' + e.tab.tabW)
		assert.equal(e.parts.text.attrs.visible, false)
		frameSpec.setTextHidden(e, false)
		assert.equal(e.tab.tabW, 0)
		const built = build(it, zoomLevel(0.2), true)
		assert.ok(built.tab.tabW > TAB_W, 'built while the editor is open')
	})
})

describe('AK5 an ordinary frame', () => {
	test('keeps its tab and title at LOD 1 and at any zoom', () => {
		const e = build(plain(), 1)
		assert.equal(e.tab.tabW, TAB_W)
		assert.equal(e.parts.text.attrs.visible, true)
		assert.equal(topOf(e), -40)
		assert.equal(titleTabShown(plain(), 1, 0.12), true)
	})
})

describe('AK6 the hit follows the drawn tab', () => {
	let h = null
	afterEach(() => {
		h?.restore()
		h = null
		setStubLod(0)
	})

	/**
	 * A press and release on a world point of a scene with the plan at LOD 1.
	 *
	 * @param {number} scale camera scale
	 * @param {string[]} sel the selection before the press
	 * @param {number} wx world x
	 * @param {number} wy world y
	 * @return {{sel: string[], editing: boolean}} the selection after it, and whether the title editor opened
	 */
	function clickAt(scale, sel, wx, wy) {
		h?.restore()
		h = setupScene([plan()])
		setStubLod(1)
		h.scene.setCamera({ x: 0, y: 0, scale })
		h.scene.setSelection(sel)
		h.frame()
		h.log.length = 0
		h.pointer('pointerdown', wx * scale, wy * scale)
		h.dom.clock.t += 50
		h.pointer('pointerup', wx * scale, wy * scale)
		h.frame()
		return { sel: h.scene.getSelection(), editing: h.log.some((e) => e[0] === 'onEditing' && e[1] === F) }
	}

	// the middle of the title band (40 high above y 100), 60 right of the left edge
	test('a second press where the tab would be: the title editor at 30 %, none at 20 % (no title drawn there)', () => {
		assert.deepEqual(clickAt(0.3, [F], 160, 80), { sel: [F], editing: true })
		assert.deepEqual(clickAt(0.2, [F], 160, 80), { sel: [F], editing: false })
	})

	test('a first press there or on the top edge still selects the plan at 20 % (the border with its tolerance)', () => {
		assert.deepEqual(clickAt(0.2, [], 160, 80), { sel: [F], editing: false })
		assert.deepEqual(clickAt(0.2, [], 160, 100), { sel: [F], editing: false })
	})

	/**
	 * A mouse double click on a world point of a scene with the unselected plan at LOD 1.
	 *
	 * @param {number} scale camera scale
	 * @return {boolean} the title editor of the plan opened
	 */
	function dblclickTab(scale) {
		h?.restore()
		h = setupScene([plan()])
		setStubLod(1)
		h.scene.setCamera({ x: 0, y: 0, scale })
		h.frame()
		h.log.length = 0
		const [x, y] = [160 * scale, 80 * scale]
		for (let i = 0; i < 2; i++) {
			h.pointer('pointerdown', x, y)
			h.pointer('pointerup', x, y)
			h.frame()
		}
		dispatch(h.container, 'dblclick', { clientX: x, clientY: y, button: 0 })
		h.frame()
		return h.log.some((e) => e[0] === 'onEditing' && e[1] === F)
	}

	test('(round 1) a double click where the tab would be: the title editor at 30 %, nothing at 20 %', () => {
		assert.equal(dblclickTab(0.3), true)
		assert.equal(dblclickTab(0.2), false)
		assert.deepEqual(h.scene.getSelection(), [F], 'the plan is selected all the same')
	})

	test('(round 1) Enter on the selected plan opens its title editor at 20 %', () => {
		h = setupScene([plan()])
		setStubLod(1)
		h.scene.setCamera({ x: 0, y: 0, scale: 0.2 })
		h.scene.setSelection([F])
		h.frame()
		h.log.length = 0
		h.key('Enter')
		h.frame()
		assert.ok(h.log.some((e) => e[0] === 'onEditing' && e[1] === F), JSON.stringify(h.log))
	})

	test('drawing and hit agree round the threshold (5 / 22)', () => {
		for (const scale of [0.2271, 0.2273, 0.2274, 0.2275, 0.228]) {
			const drawn = build(plan(), frameSpec.levelOf(plan(), 1, scale)).tab.tabW > 0
			assert.equal(titleTabShown(plan(), 1, scale), drawn, 'scale ' + scale)
		}
		assert.equal(titleTabShown(plan(), 1, 0.2), false)
		assert.equal(titleTabShown(plan(), 0, 1), true)
	})
})

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 664: a quick press of Space on a selection that takes typing
 * (job 648, 661) opens its editor with a space at the end of its text; a held
 * Space (auto-repeat, longer than SPACE_TAP_MS, or with a drag) only pans.
 * InputController #onKeyDown / #onKeyUp / #typeKey.
 */
import { test, describe, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { frameItem, note, setupScene, shapeItem, textItem } from './sceneHarness.mjs'
import { mindmapLayout } from '../../../src/model/mindmap.js'
import { MM_COLORS } from '../../../src/model/tokens.js'
import { SPACE_TAP_MS } from '../../../src/scene/InputController.js'

const A = '01JA0000000000000000000001'
const B = '01JA0000000000000000000002'
const F = '01JA00000000000000000000F1'
const E = '01JA00000000000000000000E1'
const P = '01JA00000000000000000000P1'
const T = '01JA00000000000000000000T1'
const M = '01JA00000000000000000000M1'
const ROOT = 'n00000000'
const NA = 'n10000000'
const C = ['c00000001', 'c00000002']
const R = ['r00000001', 'r00000002']
const LOCK = { lock: { by: 'u1', at: 1 } }
const MOUSE = { pointerType: 'mouse', isPrimary: true, buttons: 1 }

const chrono = () => ({ id: F, t: 'frame', x: 100, y: 100, w: 960, h: 360, r: 0, z: 'a0', parent: null, data: { title: 'History', ch: { start: '2016', unit: 'year', scale: 'even' } }, style: { fill: '#ffffff' } })
const event = () => ({ id: E, t: 'shape', x: 560, y: 60, w: 160, h: 120, r: 0, z: 'i1', parent: F, data: { kind: 'chEvent', at: '2024', side: 'above', text: 'Launch' }, style: {} })
const period = () => ({ id: P, t: 'shape', x: 160, y: 170, w: 160, h: 20, r: 0, z: 'i2', parent: F, data: { kind: 'chPeriod', from: '2018', to: '2020', text: 'Build' }, style: {} })
const table = () => ({
	id: T, t: 'table', x: 100, y: 100, w: 320, h: 72, r: 0, z: 'a5', parent: null,
	data: { cols: { [C[0]]: { o: 'i0', w: 160 }, [C[1]]: { o: 'i1', w: 160 } }, rows: { [R[0]]: { o: 'i0' }, [R[1]]: { o: 'i1' } }, cells: { [C[1]]: { [R[1]]: 'Q1' } } },
	style: {},
})
function mm() {
	const nodes = { b0: { [ROOT]: { o: 'i0' } }, b1: { [NA]: { o: 'i0', p: ROOT, c: MM_COLORS[0] } } }
	const texts = { b0: { [ROOT]: 'Thema' }, b1: { [NA]: 'Alpha' } }
	const it = { id: M, t: 'mindmap', x: 100, y: 100, w: 0, h: 0, r: 0, z: 'a6', parent: null, data: { nodes, texts }, style: {} }
	const l = mindmapLayout(it)
	return { ...it, w: l.w, h: l.h }
}

let h = null
afterEach(() => {
	h?.restore()
	h = null
})

const editor = () => h.container.descendants().find((el) => el.tagName === 'TEXTAREA' && el.hasAttribute('data-knorke-editor'))

function setup(items, sel, after = () => {}) {
	h = setupScene(items)
	h.frame()
	h.scene.setSelection(sel)
	h.frame()
	after()
	h.focusCanvas()
	h.log.length = 0
}

/** A quick Space: keydown at 0, keyup at ms. */
function tap(ms = 50) {
	const down = h.keyDown(' ', { code: 'Space', timeStamp: 1000 })
	const up = h.keyUp(' ', { code: 'Space', timeStamp: 1000 + ms })
	return { down, up }
}

const cases = () => [
	['note', [note(A, { data: { text: 'Mitarbeiterausweis' } })], [A], () => {}, 'Mitarbeiterausweis'],
	['text', [textItem(A)], [A], () => {}, 'Hello'],
	['rectangle', [shapeItem(A, { data: { kind: 'rect', text: 'Box' } })], [A], () => {}, 'Box'],
	['event', [chrono(), event()], [E], () => {}, 'Launch'],
	['period', [chrono(), period()], [P], () => {}, 'Build'],
	['mind map node', [mm()], [M], () => h.scene.focusNode(M, NA), 'Alpha'],
	['table cell', [table()], [T], () => h.scene.setCellFocus?.(T, C[1] + '.' + R[1]) ?? null, 'Q1'],
]

describe('job 664 AK1: a quick Space on every kind that takes typing: its editor with a space at the end', () => {
	for (const [what, items, sel, after, text] of cases()) {
		test(what, (t) => {
			setup(items, sel, after)
			if (what === 'table cell' && h.scene.stats().cellFocus === null) {
				// select the cell the way a user does: a click on it
				const p = h.scene.worldToScreen(100 + 160 + 80, 100 + 36 + 18)
				h.pointer('pointerdown', p.x, p.y)
				h.pointer('pointerup', p.x, p.y)
				h.frame()
				h.focusCanvas()
			}
			const { down, up } = tap()
			assert.equal(down.defaultPrevented, true)
			assert.equal(up.defaultPrevented, true)
			assert.equal(editor()?.value, text + ' ', 'the space at the end of its text')
			assert.equal(h.dom.doc.activeElement, editor(), 'the next keys ("und") land in the editor')
			assert.equal(h.scene.renderer.contentEl.style.cursor === 'grab', false, 'no pan mode left over')
		})
	}
})

describe('job 664 AK2: a held Space only pans', () => {
	test('with auto-repeat: no editor, the pan mode while held', () => {
		setup([note(A, { data: { text: 'Idea' } })], [A])
		h.keyDown(' ', { code: 'Space', timeStamp: 0 })
		assert.equal(h.scene.renderer.contentEl.style.cursor, 'grab', 'pan mode at once')
		h.keyDown(' ', { code: 'Space', timeStamp: 500, repeat: true })
		h.keyUp(' ', { code: 'Space', timeStamp: 650 })
		assert.equal(editor(), undefined)
		assert.equal(h.model.get(A).data.text, 'Idea')
	})

	test(`longer than ${SPACE_TAP_MS} ms without a repeat: no editor`, () => {
		setup([note(A, { data: { text: 'Idea' } })], [A])
		tap(SPACE_TAP_MS)
		assert.equal(editor(), undefined)
		tap(SPACE_TAP_MS - 1)
		assert.equal(editor()?.value, 'Idea ', 'just under it: typed')
	})
})

describe('job 664 AK3: Space + drag pans and types nothing, even when quick', () => {
	test('a note selected, Space down, a drag, Space up within 100 ms', () => {
		setup([note(A, { data: { text: 'Idea' } })], [A])
		const cam = h.scene.getCamera()
		h.keyDown(' ', { code: 'Space', timeStamp: 0 })
		h.pointer('pointerdown', 600, 500, MOUSE)
		h.pointer('pointermove', 550, 480, MOUSE)
		h.frame()
		h.pointer('pointerup', 550, 480, { ...MOUSE, buttons: 0 })
		h.keyUp(' ', { code: 'Space', timeStamp: 100 })
		h.frame()
		assert.notDeepEqual(h.scene.getCamera(), cam, 'the board moved')
		assert.equal(editor(), undefined)
		assert.equal(h.model.get(A).data.text, 'Idea')
		assert.deepEqual(h.scene.getSelection(), [A], 'the selection stays')
	})
})

describe('job 664 AK4: where nothing takes typing, Space types nothing and pans as before', () => {
	const conn = { id: B, t: 'connector', x: 0, y: 0, w: 0, h: 0, r: 0, z: 'b1', parent: null, data: { start: { x: 0, y: 0 }, end: { x: 100, y: 0 }, route: 'straight' }, style: { stroke: '#1a1a1a', strokeWidth: 2, endCap: 'arrow' } }
	const plan = { id: F, t: 'frame', x: 100, y: 100, w: 176 + 12 * 80, h: 64 + 80, r: 0, z: 'a0', parent: null, data: { title: 'Plan', lanes: { l1: { o: 'i0', h: 80, t: 'Row 1' } }, tl: { start: '2027-01-04', unit: 'week', v: 2 } }, style: { fill: '#ffffff' } }
	const bar = { id: E, t: 'shape', x: 256, y: 80, w: 160, h: 48, r: 0, z: 'b1', parent: F, data: { kind: 'tlBar', text: 'Bar' }, style: {} }
	const all = [
		['nothing selected', [note(A)], []],
		['two notes', [note(A), note(B, { x: 300 })], [A, B]],
		['a frame', [frameItem(A)], [A]],
		['a connector', [conn], [B]],
		['a table without a selected cell', [table()], [T]],
		['a mind map without a focused node', [mm()], [M]],
		['a plan bar', [plan, bar], [E]],
		['a locked note', [note(A, LOCK)], [A]],
	]
	for (const [what, items, sel] of all) {
		test(what, () => {
			setup(items, sel)
			const before = JSON.stringify(h.model.all?.() ?? items.map((i) => h.model.get(i.id)))
			const { down } = tap()
			assert.equal(down.defaultPrevented, true, 'still the pan key')
			assert.equal(editor(), undefined)
			assert.equal(JSON.stringify(h.model.all?.() ?? items.map((i) => h.model.get(i.id))), before)
		})
	}

	test('view mode: no editor', () => {
		setup([note(A)], [A])
		h.scene.setMode('view')
		h.focusCanvas()
		tap()
		assert.equal(editor(), undefined)
	})

	test('a selection changed while Space is down: nothing typed', () => {
		setup([note(A), note(B, { x: 300 })], [A])
		h.keyDown(' ', { code: 'Space', timeStamp: 0 })
		h.scene.setSelection([B])
		h.keyUp(' ', { code: 'Space', timeStamp: 50 })
		assert.equal(editor(), undefined)
	})

	test('Esc or a blur while Space is down: nothing typed', () => {
		setup([note(A)], [A])
		h.keyDown(' ', { code: 'Space', timeStamp: 0 })
		h.keyDown('Escape', { timeStamp: 10 })
		h.scene.setSelection([A])
		h.focusCanvas()
		h.keyUp(' ', { code: 'Space', timeStamp: 50 })
		assert.equal(editor(), undefined)
	})
})

describe('job 664 AK5: fast typing, keys overlapping: the space stays before the next letter', () => {
	test('Space down, u down, Space up: "Ausweis u", one space', () => {
		setup([note(A, { data: { text: 'Ausweis' } })], [A])
		h.keyDown(' ', { code: 'Space', timeStamp: 0 })
		const u = h.keyDown('u', { code: 'KeyU', timeStamp: 40 })
		assert.equal(u.defaultPrevented, true)
		assert.equal(editor()?.value, 'Ausweis u')
		// the Space's keyup lands in the open editor now: the scene types nothing more
		h.keyUp(' ', { code: 'Space', timeStamp: 70, target: editor() })
		h.keyUp('u', { code: 'KeyU', timeStamp: 90, target: editor() })
		assert.equal(editor()?.value, 'Ausweis u')
	})

	test('the same keyup still on the canvas: no second space', () => {
		setup([note(A, { data: { text: 'Ausweis' } })], [A])
		h.keyDown(' ', { code: 'Space', timeStamp: 0 })
		h.keyDown('u', { code: 'KeyU', timeStamp: 40 })
		h.keyUp(' ', { code: 'Space', timeStamp: 70 })
		assert.equal(editor()?.value, 'Ausweis u')
	})
})

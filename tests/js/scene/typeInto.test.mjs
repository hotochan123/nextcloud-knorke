/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 648: typing goes into the selected item (InputController
 * #typeKey, host typeInto, SceneManager openTextEditor {type}), and the
 * single letters (tools, G, C, Z) only without a selection; a tool letter
 * reports onTool(tool, true). (Job 661: a tool letter also at a selection
 * that takes no typing, typeCells.test.mjs.)
 */
import { test, describe, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { frameItem, note, setupScene, shapeItem, textItem } from './sceneHarness.mjs'

const A = '01JA0000000000000000000001'
const B = '01JA0000000000000000000002'
const F = '01JA00000000000000000000F1'
const E = '01JA00000000000000000000E1'
const P = '01JA00000000000000000000P1'
const T = '01JA00000000000000000000T1'
const LOCK = { lock: { by: 'u1', at: 1 } }

/** A chronology with one event and one period. */
const chrono = () => ({ id: F, t: 'frame', x: 100, y: 100, w: 960, h: 360, r: 0, z: 'a0', parent: null, data: { title: 'History', ch: { start: '2016', unit: 'year', scale: 'even' } }, style: { fill: '#ffffff' } })
const event = () => ({ id: E, t: 'shape', x: 560, y: 60, w: 160, h: 120, r: 0, z: 'i1', parent: F, data: { kind: 'chEvent', at: '2024', side: 'above', text: 'Launch' }, style: {} })
const period = () => ({ id: P, t: 'shape', x: 160, y: 170, w: 160, h: 20, r: 0, z: 'i2', parent: F, data: { kind: 'chPeriod', from: '2018', to: '2020', text: 'Build' }, style: {} })

let h = null
afterEach(() => {
	h?.restore()
	h = null
})

/** @return {object|undefined} the open editor's textarea */
const editor = () => h.container.descendants().find((el) => el.tagName === 'TEXTAREA' && el.hasAttribute('data-knorke-editor'))
const of = (name) => h.log.filter((e) => e[0] === name)

/**
 * @param {Array<object>} items items
 * @param {string[]} sel selection
 */
function setup(items, sel) {
	h = setupScene(items)
	h.frame()
	h.scene.setSelection(sel)
	h.frame()
	h.focusCanvas()
	h.log.length = 0
}

describe('job 648 AK1: a letter on one selected item with text goes into its editor, at the end', () => {
	const cases = [
		['note', note(A, { data: { text: 'Idea' } }), 'Idea'],
		['text', textItem(A), 'Hello'],
		['rectangle', shapeItem(A, { data: { kind: 'rect', text: 'Box' } }), 'Box'],
		['event', event(), 'Launch'],
		['period', period(), 'Build'],
	]
	for (const [what, item, text] of cases) {
		test(what, () => {
			setup(item.parent === F ? [chrono(), item] : [item], [item.id])
			const e = h.key('a', { code: 'KeyA' })
			assert.equal(e.defaultPrevented, true)
			const ta = editor()
			assert.ok(ta, 'the editor is open')
			assert.equal(ta.value, text + 'a', 'after its text')
			assert.equal(h.dom.doc.activeElement, ta, 'the editor has the focus: the next keys land there (AK5)')
			assert.equal(h.scene.getTool(), 'select')
			assert.equal(of('onTool').length, 0, 'no tool')
			assert.deepEqual(h.intents().filter((i) => i.type !== 'text'), [], 'no other intent')
		})
	}
})

describe('job 648 AK2: what is a typed character', () => {
	test('Shift, umlauts, digits, punctuation, AltGr (Ctrl+Alt) and Option (Alt) characters type', () => {
		for (const [key, props] of [['A', { shiftKey: true }], ['ä', {}], ['7', { code: 'Digit7' }], ['!', { shiftKey: true, code: 'Digit1x' }], ['@', { ctrlKey: true, altKey: true }], ['@', { altKey: true }], ['?', { shiftKey: true }], ['€', { ctrlKey: true, altKey: true }]]) {
			setup([note(A, { data: { text: '' } })], [A])
			assert.equal(h.key(key, props).defaultPrevented, true, key)
			assert.equal(editor()?.value, key, key + ' ' + JSON.stringify(props))
			h.restore()
			h = null
		}
	})

	test('the zoom keys, Shift+0/1/2, Ctrl/⌘ combinations, a dead key, auto-repeat and IME composition do not type ((job 664) a quick Space does: spaceType.test.mjs; a held one not)', () => {
		const keys = [[' ', { code: 'Space' }], ['+', {}], ['=', {}], ['-', {}], ['_', { shiftKey: true }], ['!', { shiftKey: true, code: 'Digit1' }], ['=', { shiftKey: true, code: 'Digit0' }], ['"', { shiftKey: true, code: 'Digit2' }],
			['a', { ctrlKey: true }], ['c', { metaKey: true }], ['a', { metaKey: true, altKey: true }], ['Dead', {}], ['a', { repeat: true }], ['a', { isComposing: true }], ['Enter', {}], ['F2', {}], ['Escape', {}]]
		for (const [key, props] of keys) {
			setup([note(A)], [A])
			if (key === ' ') {
				// (job 664) held Space: keydown, its auto-repeat, keyup
				h.keyDown(' ', { code: 'Space', timeStamp: 0 })
				h.keyDown(' ', { code: 'Space', timeStamp: 500, repeat: true })
				h.keyUp(' ', { code: 'Space', timeStamp: 600 })
			} else {
				h.key(key, props)
			}
			assert.equal(editor()?.value ?? null, key === 'Enter' ? A : null, key + ' ' + JSON.stringify(props))
			h.restore()
			h = null
		}
	})

	test('without the canvas focus, in a text field, during a press: nothing', () => {
		setup([note(A)], [A])
		const input = h.dom.doc.createElement('input')
		h.dom.doc.body.appendChild(input)
		assert.equal(h.key('a', { target: input }).defaultPrevented, false)
		assert.equal(h.key('a', { target: h.dom.doc.body }).defaultPrevented, false)
		h.pointer('pointerdown', 100, 100)
		h.key('a')
		h.pointer('pointerup', 100, 100)
		assert.equal(editor(), undefined)
	})
})

describe('job 648 AK3: a selection that takes no text: no editor, G C Z do nothing ((job 661) a tool letter switches: typeCells.test.mjs AK5)', () => {
	const conn = { id: B, t: 'connector', x: 0, y: 0, w: 0, h: 0, r: 0, z: 'b1', parent: null, data: { start: { x: 0, y: 0 }, end: { x: 100, y: 0 }, route: 'straight' }, style: { stroke: '#1a1a1a', strokeWidth: 2, endCap: 'arrow' } }
	const table = { id: T, t: 'table', x: 0, y: 400, w: 300, h: 120, r: 0, z: 'a5', parent: null, data: { rows: ['r1'], cols: ['c1'], cells: {} }, style: {} }
	const plan = { id: F, t: 'frame', x: 100, y: 100, w: 176 + 12 * 80, h: 64 + 80, r: 0, z: 'a0', parent: null, data: { title: 'Plan', lanes: { l1: { o: 'i0', h: 80, t: 'Row 1' } }, tl: { start: '2027-01-04', unit: 'week', v: 2 } }, style: { fill: '#ffffff' } }
	const bar = { id: E, t: 'shape', x: 256, y: 80, w: 160, h: 48, r: 0, z: 'b1', parent: F, data: { kind: 'tlBar', text: 'Bar' }, style: {} }
	const milestone = { id: P, t: 'shape', x: 600, y: 90, w: 22, h: 22, r: 0, z: 'm1', parent: F, data: { kind: 'tlMilestone', text: 'Go' }, style: {} }
	const cases = [
		['two notes', [note(A), note(B, { x: 300 })], [A, B]],
		['a locked note', [note(A, LOCK)], [A]],
		['a frame', [frameItem(A)], [A]],
		['a connector', [conn], [B]],
		['a table without a selected cell', [table], [T]],
		['a bar of a plan', [plan, bar], [E]],
		['a milestone of a plan', [plan, milestone], [P]],
	]
	for (const [what, items, sel] of cases) {
		test(what, () => {
			setup(items, sel)
			h.scene.setTool('select')
			for (const key of ['c', 'g', 'z', 'x']) h.key(key, { code: 'Key' + key.toUpperCase() })
			assert.equal(editor(), undefined, 'no editor')
			assert.equal(h.scene.getTool(), 'select')
			for (const cb of ['onTool', 'onCursors', 'onGrid', 'onInsert']) assert.equal(of(cb).length, 0, cb)
			assert.equal(h.scene.getGrid(), false)
			assert.deepEqual(h.scene.getSelection(), sel, 'the selection stays')
		})
	}

	test('mode view: a selected note takes no text, the letters do nothing', () => {
		setup([note(A)], [A])
		h.scene.setMode('view')
		h.focusCanvas()
		h.key('a')
		h.key('c')
		assert.equal(editor(), undefined)
		assert.equal(of('onCursors').length, 0)
	})

	test('nothing selected: the letters work as before, a tool letter reports onTool(tool, true)', () => {
		setup([note(A)], [])
		h.key('s')
		h.key('c')
		h.key('g')
		assert.equal(h.scene.getTool(), 'shape')
		assert.deepEqual(of('onTool'), [['onTool', 'shape', true]])
		assert.equal(of('onCursors').length, 1)
		assert.equal(h.scene.getGrid(), true)
		h.key('s')
		assert.equal(of('onTool').length, 1, 'the same tool again: no switch, no notice')
		h.key('Escape')
		h.scene.setTool('laser')
		h.log.length = 0
		h.key('Escape')
		assert.deepEqual(of('onTool'), [['onTool', 'select', false]], 'Esc back to select is no letter')
	})
})

describe('job 648 AK4: the keys of a chronology and a plan', () => {
	test('E and R on the selected chronology add as before; on an event or a period they write', () => {
		setup([chrono(), event(), period()], [F])
		h.key('e')
		h.key('r')
		assert.deepEqual(h.intents('chAdd').map((i) => i.kind), ['chEvent', 'chPeriod'])
		h.scene.setSelection([E])
		h.frame()
		h.log.length = 0
		h.key('e')
		h.key('r', { target: editor() })
		assert.deepEqual(h.intents('chAdd'), [], 'no new event')
		assert.equal(editor()?.value, 'Launche')
	})

	// B and M on one selected bar: planKeysHeld.test.mjs 'one unlocked bar' (unchanged)
})

describe('job 648 Risiken', () => {
	test('a letter right after selecting B opens the editor of B with it, the focus there', () => {
		setup([note(A, { data: { text: 'a' } }), note(B, { x: 300, data: { text: 'b' } })], [B])
		h.key('x')
		assert.equal(editor()?.value, 'bx')
		assert.equal(h.dom.doc.activeElement, editor())
	})
})

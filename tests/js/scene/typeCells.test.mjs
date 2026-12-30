/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 661: typing into a mind map's focused node and a table's
 * selected cell (InputController #typeKey, host typeInto), the selected cell
 * of a table (a click or tap on a cell, Esc, Enter, the arrows, Delete, its
 * outline through setMindmapUi), and a tool letter at a selection that takes
 * no typing (it switches the tool with its notice, G C Z stay off).
 */
import { test, describe, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { callsOf, frameItem, note, setupScene } from './sceneHarness.mjs'
import { dispatch } from './fakeDom.mjs'
import { mindmapLayout } from '../../../src/model/mindmap.js'
import { MM_COLORS } from '../../../src/model/tokens.js'
import { table as tableSpec, paintTableUi } from '../../../src/scene/nodes/table.js'

const T = '01JA00000000000000000000T1'
const M = '01JA00000000000000000000M1'
const A = '01JA0000000000000000000001'
const B = '01JA0000000000000000000002'
const C = ['c00000001', 'c00000002', 'c00000003']
const R = ['r00000001', 'r00000002', 'r00000003']
const cell = (c, r) => C[c] + '.' + R[r]
const ROOT = 'n00000000'
const NA = 'n10000000'
const LOCK = { lock: { by: 'u1', at: 1 } }

/** A 3 × 3 table at (100, 100), columns 160 wide, rows 36 high; B2 holds "Budget". */
function tableItem(o = {}) {
	return {
		id: T, t: 'table', x: 100, y: 100, w: 480, h: 108, r: 0, z: 'a5', parent: null,
		data: {
			cols: Object.fromEntries(C.map((k, i) => [k, { o: 'i' + i, w: 160 }])),
			rows: Object.fromEntries(R.map((k, i) => [k, { o: 'i' + i }])),
			cells: { [C[0]]: { [R[0]]: 'Name' }, [C[1]]: { [R[1]]: 'Budget' } },
		},
		style: {},
		...o,
	}
}

/** A mind map: root "Thema" with one child "Alpha". */
function mm(o = {}) {
	const nodes = { b0: { [ROOT]: { o: 'i0' } }, b1: { [NA]: { o: 'i0', p: ROOT, c: MM_COLORS[0] } } }
	const texts = { b0: { [ROOT]: 'Thema' }, b1: { [NA]: 'Alpha' } }
	const it = { id: M, t: 'mindmap', x: 100, y: 100, w: 0, h: 0, r: 0, z: 'a6', parent: null, data: { nodes, texts }, style: {}, ...o }
	const l = mindmapLayout(it)
	return { ...it, w: l.w, h: l.h }
}

let h = null
afterEach(() => {
	h?.restore()
	h = null
})

const editor = () => h.container.descendants().find((el) => el.tagName === 'TEXTAREA' && el.hasAttribute('data-knorke-editor'))
const of = (name) => h.log.filter((e) => e[0] === name)
const focus = () => h.scene.stats().cellFocus

function setup(items, sel = []) {
	h = setupScene(items)
	h.frame()
	h.scene.setSelection(sel)
	h.frame()
	h.focusCanvas()
	h.log.length = 0
}

/** A click (or tap) at a world point at the camera's scale. */
function click(wx, wy, props = {}) {
	const p = h.scene.worldToScreen(wx, wy)
	h.pointer('pointerdown', p.x, p.y, props)
	h.pointer('pointerup', p.x, p.y, props)
	h.frame()
	h.focusCanvas()
}

/** The world centre of cell (c, r) of the table above. */
const mid = (c, r) => [100 + 160 * c + 80, 100 + 36 * r + 18]

describe('job 661 AK1: a letter on the focused node of a mind map goes into it, at the end', () => {
	for (const [what, key, text] of [['a child', NA, 'Alpha'], ['the root', ROOT, 'Thema']]) {
		test(what, () => {
			setup([mm()], [M])
			assert.equal(h.scene.focusNode(M, key), true)
			h.log.length = 0
			const e = h.key('a', { code: 'KeyA' })
			assert.equal(e.defaultPrevented, true)
			assert.equal(editor()?.value, text + 'a')
			assert.deepEqual(h.scene.stats().nodeFocus, { id: M, key }, 'the editor of that node, still the focus')
			assert.equal(h.dom.doc.activeElement, editor(), 'the next keys land in the editor')
			assert.equal(h.scene.getTool(), 'select')
		})
	}

	test('a mind map without a focused node takes no typing: the letter is a tool', () => {
		setup([mm()], [M])
		assert.equal(h.scene.stats().nodeFocus, null)
		h.key('a')
		assert.equal(editor(), undefined)
		h.key('s')
		assert.equal(h.scene.getTool(), 'shape')
	})

	test('a locked mind map with a focus: no editor', () => {
		setup([mm(LOCK)], [M])
		h.scene.focusNode(M, NA)
		h.key('a')
		assert.equal(editor(), undefined)
	})
})

describe('job 661 AK2: a letter on the selected cell of a table goes into it, at the end', () => {
	test('B2 selected: ä opens its editor with "Budgetä"', () => {
		setup([tableItem()])
		click(...mid(1, 1))
		assert.deepEqual(focus(), { id: T, cell: cell(1, 1) })
		h.log.length = 0
		const e = h.key('ä')
		assert.equal(e.defaultPrevented, true)
		assert.equal(editor()?.value, 'Budgetä')
		assert.equal(editor()?.getAttribute('data-knorke-cell'), cell(1, 1))
		assert.equal(h.dom.doc.activeElement, editor())
		assert.equal(of('onTool').length, 0)
	})

	test('an empty cell: the letter alone; Esc keeps the cell selected, the next letter goes there again', () => {
		setup([tableItem()])
		click(...mid(2, 2))
		h.key('4')
		assert.equal(editor()?.value, '4')
		editor().value = '42'
		h.key('Escape', { target: editor() })
		h.frame()
		assert.equal(editor(), undefined)
		assert.deepEqual(focus(), { id: T, cell: cell(2, 2) }, 'the cell stays selected (N3)')
		h.focusCanvas()
		h.key('x')
		assert.equal(editor()?.getAttribute('data-knorke-cell'), cell(2, 2))
	})

	test('a table without a selected cell takes no typing (a marquee, Tab, setSelection)', () => {
		setup([tableItem()], [T])
		assert.equal(focus(), null)
		h.key('a')
		assert.equal(editor(), undefined)
	})

	test('a cell someone else holds: the letter opens nothing, the cell is not overwritten', () => {
		setup([tableItem()])
		click(...mid(1, 1))
		const bob = { key: 'pidbob:c1', pid: 'pidbob', name: 'Bob', color: '#1565c0', guest: false, cursor: null, selection: [], drag: [], editing: T, editingCell: cell(1, 1), editingHolder: true }
		h.scene.setRemoteSampler(() => [bob])
		h.frame()
		h.key('a')
		assert.equal(editor(), undefined)
		h.key('Delete')
		assert.deepEqual(h.intents('text'), [], 'Delete neither')
	})
})

describe('job 661 Risiken', () => {
	test('the editor of A1 open, a click on C3, at once "xy": both letters in C3', () => {
		setup([tableItem()])
		click(...mid(0, 0))
		h.key('Enter')
		assert.equal(editor()?.getAttribute('data-knorke-cell'), cell(0, 0))
		const p = h.scene.worldToScreen(...mid(2, 2))
		h.pointer('pointerdown', p.x, p.y)
		h.pointer('pointerup', p.x, p.y)
		h.focusCanvas()
		h.key('x')
		h.frame()
		const ta = editor()
		assert.equal(ta?.getAttribute('data-knorke-cell'), cell(2, 2))
		dispatch(ta, 'keydown', { key: 'y' })
		ta.value += 'y'
		assert.equal(ta.value, 'xy')
	})
})

describe('job 661 AK3: the selected cell', () => {
	for (const scale of [0.5, 1, 2]) {
		for (const pointerType of ['mouse', 'touch']) {
			test(`a ${pointerType} click at zoom ${scale} selects exactly the cell under it`, () => {
				setup([tableItem()])
				h.scene.setCamera({ x: 0, y: 0, scale })
				h.frame()
				click(...mid(1, 2), { pointerType })
				assert.deepEqual(h.scene.getSelection(), [T])
				assert.deepEqual(focus(), { id: T, cell: cell(1, 2) })
				click(...mid(2, 1), { pointerType })
				assert.deepEqual(focus(), { id: T, cell: cell(2, 1) }, 'a click on the neighbour hits the neighbour')
			})
		}
	}

	test('Shift and a drag select no cell', () => {
		setup([tableItem()])
		click(...mid(1, 1), { shiftKey: true })
		assert.equal(focus(), null, 'Shift')
		h.pointer('pointerdown', 340, 154)
		h.pointer('pointermove', 400, 200)
		h.pointer('pointermove', 420, 220)
		h.pointer('pointerup', 420, 220)
		h.frame()
		assert.equal(focus(), null, 'a drag')
	})

	test('its outline: setMindmapUi with the cell, null when it ends', () => {
		setup([tableItem()])
		click(...mid(1, 1))
		assert.deepEqual(callsOf('setMindmapUi').at(-1), [T, { focus: cell(1, 1), hover: null, dots: false }])
		h.key('Escape')
		h.frame()
		assert.deepEqual(callsOf('setMindmapUi').at(-1), [T, null])
	})

	test('Esc drops the cell first, then the selection', () => {
		setup([tableItem()])
		click(...mid(1, 1))
		h.key('Escape')
		assert.equal(focus(), null)
		assert.deepEqual(h.scene.getSelection(), [T])
		h.key('Escape')
		assert.deepEqual(h.scene.getSelection(), [])
	})

	test('Enter opens the selected cell (without one the top-left as before)', () => {
		setup([tableItem()])
		click(...mid(2, 1))
		h.key('Enter')
		assert.equal(editor()?.getAttribute('data-knorke-cell'), cell(2, 1))
	})

	test('the arrows move the cell, at the edge it stays; the table does not move', () => {
		setup([tableItem()])
		click(...mid(1, 1))
		h.key('ArrowRight')
		assert.deepEqual(focus(), { id: T, cell: cell(2, 1) })
		h.key('ArrowRight')
		assert.deepEqual(focus(), { id: T, cell: cell(2, 1) }, 'the edge')
		h.key('ArrowDown', { shiftKey: true })
		assert.deepEqual(focus(), { id: T, cell: cell(2, 2) })
		h.key('ArrowUp')
		h.key('ArrowLeft')
		assert.deepEqual(focus(), { id: T, cell: cell(1, 1) })
		assert.deepEqual(h.intents('nudge'), [], 'no nudge')
		assert.equal(h.model.get(T).x, 100)
		h.key('Escape')
		h.key('ArrowRight')
		assert.equal(focus(), null, 'without a cell the arrows move the table as before')
	})

	test('Delete empties the cell in one text intent; the table stays; an empty cell sends nothing', () => {
		setup([tableItem()])
		click(...mid(1, 1))
		const e = h.key('Delete')
		assert.equal(e.defaultPrevented, true)
		assert.deepEqual(h.intents('text'), [{ type: 'text', id: T, path: 'data.cells.' + C[1] + '.' + R[1], value: '', before: 'Budget', final: true, cell: cell(1, 1) }])
		assert.deepEqual(h.intents('delete'), [], 'the table stays')
		h.key('ArrowRight')
		h.key('Backspace')
		assert.equal(h.intents('text').length, 1, 'an empty cell: no step')
	})

	test('its row deleted (by anyone), another selection, a lock: the selected cell ends', () => {
		setup([tableItem(), note(A, { x: 800 })])
		click(...mid(1, 1))
		const it = h.model.get(T)
		const rows = { ...it.data.rows }
		delete rows[R[1]]
		h.model.apply({ upserts: [{ ...it, data: { ...it.data, rows } }] })
		h.scene.update({ added: [], removed: [], updated: new Map([[T, new Set(['data'])]]), geometry: new Set([T]), reordered: false })
		h.frame()
		assert.equal(focus(), null, 'the row is gone')
		click(...mid(1, 0))
		assert.deepEqual(focus(), { id: T, cell: cell(1, 0) })
		h.scene.setSelection([T, A])
		h.frame()
		assert.equal(focus(), null, 'another selection')
		h.scene.setSelection([T])
		h.scene.openTextEditor(T, { cell: cell(2, 2) })
		h.key('Escape', { target: editor() })
		h.frame()
		assert.deepEqual(focus(), { id: T, cell: cell(2, 2) }, 'the cell of the editor')
		h.model.apply({ upserts: [{ ...h.model.get(T), ...LOCK }] })
		h.scene.update({ added: [], removed: [], updated: new Map([[T, new Set(['lock'])]]), geometry: new Set(), reordered: false })
		h.frame()
		assert.equal(focus(), null, 'locked')
	})

	test('mode view: no selected cell; a cell selected before a switch to view or vote ends with its outline', () => {
		setup([tableItem()])
		h.scene.setMode('view')
		h.frame()
		click(...mid(1, 1))
		assert.equal(focus(), null)
		for (const mode of ['view', 'vote']) {
			h.scene.setMode('edit')
			h.frame()
			click(...mid(1, 1))
			assert.deepEqual(focus(), { id: T, cell: cell(1, 1) })
			h.scene.setMode(mode)
			h.frame()
			assert.equal(focus(), null, mode)
			assert.deepEqual(callsOf('setMindmapUi').filter((c) => c[0] === T).at(-1), [T, null], mode + ': no outline')
			h.scene.setMode('edit')
			h.frame()
			assert.equal(focus(), null, 'back in edit no old cell without a click')
		}
	})

	test('the node draws the outline inside the cell, 2 screen px in the selection colour', () => {
		const calls = []
		const c = { beginPath: () => calls.push(['beginPath']), rect: (...a) => calls.push(['rect', ...a]), stroke: () => calls.push(['stroke']) }
		const entry = tableSpec.build(fakeCtx(), tableItem(), { x: 100, y: 100, w: 480, h: 108, r: 0 }, 0, false)
		paintTableUi(c, entry, 2)
		assert.deepEqual(calls, [], 'nothing without a cell')
		tableSpec.setUi(entry, { focus: cell(1, 1) })
		paintTableUi(c, entry, 2)
		assert.deepEqual(calls.find((x) => x[0] === 'rect'), ['rect', 160.5, 36.5, 159, 35])
		assert.equal(c.lineWidth, 1)
		assert.equal(c.strokeStyle, '#0082c9')
	})
})

// B and M on one selected bar or milestone: planKeysHeld.test.mjs 'one unlocked bar' (unchanged, green)
describe('job 661 AK4: bars, milestones and frame titles stay out', () => {
	test('a frame: no editor of its title, the letter is a tool', () => {
		setup([frameItem(A)], [A])
		h.key('a')
		assert.equal(editor(), undefined)
	})
})

describe('job 661 AK5: a tool letter at a selection that takes no typing switches the tool with its notice', () => {
	const cases = [
		['two notes', [note(A), note(B, { x: 300 })], [A, B]],
		['a frame', [frameItem(A)], [A]],
		['a table without a selected cell', [tableItem()], [T]],
		['a locked note', [note(A, LOCK)], [A]],
	]
	for (const [what, items, sel] of cases) {
		test(what, () => {
			setup(items, sel)
			for (const key of ['g', 'c', 'z']) h.key(key, { code: 'Key' + key.toUpperCase() })
			for (const cb of ['onTool', 'onCursors', 'onGrid', 'onInsert']) assert.equal(of(cb).length, 0, cb + ': G C Z only without a selection')
			h.key('s', { code: 'KeyS' })
			assert.equal(editor(), undefined)
			assert.equal(h.scene.getTool(), 'shape')
			assert.deepEqual(of('onTool'), [['onTool', 'shape', true]], 'byKey: the notice and the flash')
			assert.deepEqual(h.scene.getSelection(), sel, 'the selection stays, as with a click in the toolbar')
		})
	}
})

/** A minimal fake Konva context for the node builder. */
function fakeCtx() {
	class Node {
		constructor(attrs = {}) {
			this.attrs = { ...attrs }
			this.kids = []
		}

		add(...n) { this.kids.push(...n) }
		setAttrs(a) { Object.assign(this.attrs, a) }
		setAttr(k, v) { this.attrs[k] = v }
		getAttr(k) { return this.attrs[k] }
		visible(v) { this.attrs.visible = v }
		transformsEnabled() {}
		destroy() {}
		getParent() { return null }
		zIndex() { return 0 }
		position(p) { Object.assign(this.attrs, p) }
		rotation(r) { this.attrs.rotation = r }
	}
	return { Group: Node, Rect: Node, Shape: Node, Text: Node, Line: Node }
}

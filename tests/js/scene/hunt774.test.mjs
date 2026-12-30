/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Bughunt job 774, scene part: each test names its find (F<n>) and fails without its fix.
 */
import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { mindmapLayout } from '../../../src/model/mindmap.js'
import { note, setupScene, shapeItem, textItem } from './sceneHarness.mjs'

const A = '01JA0000000000000000000001'
const B = '01JA0000000000000000000002'

let h
let camX = 0
afterEach(() => {
	h?.restore()
	h = null
})

/** @return {object|null} the open textarea */
const editorEl = () => {
	const ta = h.dom.doc.activeElement
	return ta && ta.tagName === 'TEXTAREA' ? ta : null
}
const px = (ta, k) => Number.parseFloat(ta.style.getPropertyValue(k))

/**
 * A text of `lines` px in the open editor, laid out anew.
 *
 * @param {number} lines height of the text without its padding
 * @return {object} the textarea
 */
function textOf(lines) {
	const ta = editorEl()
	Object.defineProperty(ta, 'scrollHeight', { configurable: true, get: () => Math.max(px(ta, 'height') || 0, lines + (px(ta, 'padding-top') || 0) + (Number.parseFloat(ta.style.getPropertyValue('padding').split(' ')[0]) || 0)) })
	h.scene.setCamera({ x: (camX += 1), y: 0, scale: 1 })
	h.frame()
	return ta
}

test('F20 the text of a note and of a shape stays in the middle while it is edited; a shape with its text at the top or bottom keeps that', () => {
	h = setupScene([note(A), shapeItem(B, { x: 400, h: 200, style: { valign: 'bottom' } })])
	h.scene.openTextEditor(A)
	let ta = textOf(40)
	const above = px(ta, 'padding-top')
	const box = px(ta, 'height')
	assert.ok(box > 100, 'the height of the note comes back after measuring')
	assert.ok(Math.abs(above + 20 - box / 2) <= 1, `the middle of the text (${above} + 20) on the middle of the note's box (${box} / 2)`)
	ta = textOf(5000)
	assert.ok(px(ta, 'padding-top') < 40, 'a text higher than the note starts at the top')
	h.key('Escape', { target: ta })
	h.scene.openTextEditor(B)
	ta = textOf(40)
	const pad = Number.parseFloat(ta.style.getPropertyValue('padding'))
	assert.ok(Math.abs(px(ta, 'padding-top') + 40 + pad - px(ta, 'height')) <= 1, 'at the bottom')
})

test('F23 a free text wraps in the board\'s own px, also zoomed out: the editor is laid out in full size and shown smaller', () => {
	h = setupScene([textItem(A, { x: 100, y: 100, w: 240, h: 60 })])
	h.scene.setCamera({ x: 0, y: 0, scale: 0.5 })
	h.scene.openTextEditor(A)
	h.frame()
	const ta = editorEl()
	assert.deepEqual([px(ta, 'width'), px(ta, 'font-size')], [240, 24])
	const m = /translate\((.+)px, (.+)px\) scale\((.+)\)/.exec(ta.style.getPropertyValue('transform'))
	assert.equal(Number(m[3]), 0.5)
	// its centre: origin 50 % 50 %
	assert.equal(Number(m[1]) + 120, 50 + 60)
	h.scene.setCamera({ x: 0, y: 0, scale: 2 })
	h.frame()
	assert.deepEqual([px(ta, 'width'), px(ta, 'font-size')], [480, 48])
	assert.doesNotMatch(ta.style.getPropertyValue('transform'), /scale/)
})

const C = ['c00000001', 'c00000002']
const R = ['r00000001', 'r00000002']
const tableItem = (o = {}) => ({ id: A, t: 'table', x: 100, y: 100, w: 320, h: 72, r: 0, z: 'a1', parent: null, data: { cols: { [C[0]]: { o: 'i0', w: 160 }, [C[1]]: { o: 'i1', w: 160 } }, rows: { [R[0]]: { o: 'i0' }, [R[1]]: { o: 'i1' } }, cells: {} }, style: {}, ...o })

test('F11 writing on with Tab: the next cell comes out from under the bars and into the view; a cell in view moves nothing', () => {
	const bars = { top: 60, left: 60, bottom: 60, right: 0 }
	const seen = () => {
		const m = /translate\((.+)px, (.+)px\)/.exec(editorEl().style.getPropertyValue('transform'))
		return { x: Number(m[1]), y: Number(m[2]), w: px(editorEl(), 'width'), h: px(editorEl(), 'height') }
	}
	h = setupScene([tableItem()], { viewInsets: () => bars })
	h.scene.setCamera({ x: -100, y: -100, scale: 1 })
	h.frame()
	h.scene.openTextEditor(A, { cell: C[0] + '.' + R[0] })
	h.key('Tab', { target: editorEl() })
	assert.equal(h.scene.getCamera().x, -100, 'in view: the board stays')
	h.key('Tab', { target: editorEl() })
	h.key('Escape', { target: editorEl() })
	// the second row below the bars at the bottom, then the first column under the tool bar
	h.scene.setCamera({ x: -500, y: 100 + 36 - 740, scale: 1 })
	h.frame()
	h.scene.openTextEditor(A, { cell: C[1] + '.' + R[0] })
	h.key('Tab', { target: editorEl() })
	assert.ok(seen().y + seen().h <= 740 && seen().y >= 60, JSON.stringify(seen()))
	h.key('Escape', { target: editorEl() })
	h.scene.setCamera({ x: 200, y: 0, scale: 1 })
	h.frame()
	h.scene.openTextEditor(A, { cell: C[1] + '.' + R[0] })
	h.key('Tab', { target: editorEl() })
	assert.ok(seen().x >= 60, JSON.stringify(seen()))
})

test('F11 a note opened by the series key comes into the view', () => {
	h = setupScene([note(A, { x: 700 }), note(B, { x: 920 })], { on: { onIntent: (i) => { if (i.type === 'text' && i.next) h.scene.openTextEditor(B) } } })
	h.scene.openTextEditor(A)
	h.key('Tab', { target: editorEl() })
	assert.equal(h.scene.getCamera().x, 920 + 200 - (1000 - 8))
})

test('F11 the next note of a series opened after the key (the session opens it in a microtask) comes into the view too', async () => {
	h = setupScene([note(A, { x: 700 }), note(B, { x: 920 })], { on: { onIntent: (i) => { if (i.type === 'text' && i.next) queueMicrotask(() => h.scene.openTextEditor(B, { follow: true })) } } })
	h.scene.openTextEditor(A)
	h.key('Tab', { target: editorEl() })
	await Promise.resolve()
	assert.equal(h.scene.getCamera().x, 920 + 200 - (1000 - 8))
	h.key('Escape', { target: editorEl() })
	h.scene.setCamera({ x: 0, y: 0, scale: 1 })
	h.scene.openTextEditor(B)
	assert.equal(h.scene.getCamera().x, 0, 'opened by hand: the board stays')
})

test('F11 a node writing went on in stays in view while it grows; a pan of the user stays', () => {
	h = setupScene([mindmap({}, 'Topic')], {})
	h.scene.setCamera({ x: -560, y: 0, scale: 1 })
	h.scene.openTextEditor(A, { cell: N1, follow: true })
	h.frame()
	const right = () => {
		const m = /translate\((.+)px, (.+)px\)/.exec(editorEl().style.getPropertyValue('transform'))
		return Number(m[1]) + px(editorEl(), 'width')
	}
	h.scene.setCamera({ x: h.scene.getCamera().x + right() - 990, y: 0, scale: 1 })
	h.frame()
	const x = h.scene.getCamera().x
	h.frame()
	assert.equal(h.scene.getCamera().x, x, 'nothing typed: nothing moves')
	editorEl().value = 'A much longer topic of this board'
	editorEl().dispatchEvent({ type: 'input' })
	h.frame()
	h.frame()
	assert.ok(right() <= 1000 - 8 + 0.5, 'right ' + right())
	h.scene.setCamera({ x: h.scene.getCamera().x - 300, y: 0, scale: 1 })
	const own = h.scene.getCamera().x
	h.frame()
	assert.equal(h.scene.getCamera().x, own)
})

test('F14 Tab goes past a covered note of someone else', () => {
	h = setupScene([note(A), note(B, { x: 300, data: { covered: true } }), note('01JA0000000000000000000003', { x: 600 })])
	h.focusCanvas()
	h.key('Tab')
	h.key('Tab')
	assert.deepEqual(h.scene.getSelection(), ['01JA0000000000000000000003'])
})

const N1 = 'n00000001'
const mindmap = (style = {}, text = '') => {
	const it = { id: A, t: 'mindmap', x: 300, y: 300, w: 0, h: 0, r: 0, z: 'a1', parent: null, data: { nodes: { b0: { [N1]: { o: 'i0' } } }, texts: text === '' ? {} : { b0: { [N1]: text } } }, style }
	const l = mindmapLayout(it)
	return { ...it, w: l.w, h: l.h }
}

test('F37 the empty root of a new mind map asks for its topic in the editor, with the corners of its node', () => {
	h = setupScene([mindmap()])
	h.scene.openTextEditor(A, { cell: N1 })
	h.frame()
	assert.equal(editorEl().placeholder, 'Central topic')
	assert.ok(px(editorEl(), 'border-radius') > 0)
})

test('F35 "Role": the second line of the focused card, open or not; left empty nothing stays of it', () => {
	h = setupScene([mindmap({ layout: 'org' }, 'Ada')], { on: { onIntent: () => {} } })
	h.scene.setSelection([A])
	assert.equal(h.scene.editCardRole(), false, 'no card in focus')
	h.scene.openTextEditor(A, { cell: N1 })
	assert.equal(h.scene.editCardRole(), true)
	assert.equal(editorEl().value, 'Ada\n')
	h.key('Escape', { target: editorEl() })
	assert.equal(h.intents('text').filter((i) => i.final).every((i) => i.value === 'Ada'), true)
	assert.equal(h.scene.editCardRole(), true, 'the card keeps the focus: the editor opens again')
	assert.equal(editorEl().value, 'Ada\n')
})

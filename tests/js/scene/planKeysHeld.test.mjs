/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * Factory job 585: B and M never switch the tool inside a project plan.
 * While the selection holds a plan or a bar or milestone of one, B and M
 * stay the plan's keys: where they cannot work (a locked plan, a locked
 * bar, several bars, a bar with a note) they do nothing.
 */
import { test, describe, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { setupScene } from './sceneHarness.mjs'

const F = '01JA00000000000000000000F1'
const B1 = '01JA00000000000000000000B1'
const B2 = '01JA00000000000000000000B2'
const M1 = '01JA00000000000000000000M1'
const N = '01JA00000000000000000000N1'
const L = ['l00000001', 'l00000002', 'l00000003']
const LOCK = { lock: { by: 'u1', at: 1 } }

const plan = (o = {}) => ({
	id: F, t: 'frame', x: 100, y: 100, w: 176 + 12 * 80, h: 64 + 3 * 80, r: 0, z: 'a0', parent: null,
	data: { title: 'Plan', lanes: Object.fromEntries(L.map((k, i) => [k, { o: 'i' + i, h: 80, t: 'Row ' + (i + 1) }])), tl: { start: '2027-01-04', unit: 'week', v: 2 } },
	style: { fill: '#ffffff' }, ...o,
})
const bar = (id, x, y, o = {}) => ({ id, t: 'shape', x, y, w: 160, h: 48, r: 0, z: 'b' + id.at(-1), parent: F, data: { kind: 'tlBar', text: id }, style: {}, ...o })
const ms = (id, x, y) => ({ id, t: 'shape', x, y, w: 22, h: 22, r: 0, z: 'm' + id.at(-1), parent: F, data: { kind: 'tlMilestone', text: 'Go' }, style: {} })
const note = (o = {}) => ({ id: N, t: 'sticky', x: 2000, y: 0, w: 200, h: 200, r: 0, z: 'z1', parent: null, data: { text: 'n' }, style: {}, ...o })

let h = null
afterEach(() => {
	h?.restore()
	h = null
})

function setup(items) {
	h = setupScene(items)
	h.frame()
	return h
}
const select = (ids) => {
	h.scene.setSelection(ids)
	h.frame()
}
const tool = () => h.scene.stats().tool

/** B and M on the current selection do nothing: used up, the select tool, no intent, no milestone mode, the selection as it was. */
function assertHeld(what) {
	const before = h.scene.getSelection?.() ?? null
	h.log.length = 0
	for (const key of ['b', 'm', 'B', 'M']) {
		// 'B'/'M' without Shift: Caps Lock
		const e = h.key(key)
		h.frame()
		assert.equal(e.defaultPrevented, true, what + ': ' + key + ' is used up')
		assert.equal(tool(), 'select', what + ': ' + key + ' keeps the select tool')
		assert.equal(h.scene.stats().msMode, null, what + ': ' + key + ' starts no milestone mode')
	}
	assert.equal(h.intents().length, 0, what + ': no intent')
	assert.equal(h.log.filter((e) => e[0] === 'onTool').length, 0, what + ': no tool change reported')
	if (before !== null) assert.deepEqual(h.scene.getSelection(), before, what + ': the selection stays')
}

describe('job 585 AK1: a locked plan', () => {
	test('B and M on a selected locked plan do nothing', () => {
		setup([plan(LOCK), bar(B1, 176 + 80, 64 + 16)])
		select([F])
		assertHeld('locked plan')
	})
})

describe('job 585 AK2: several bars or milestones', () => {
	test('B and M on two bars, and on a bar with a milestone, do nothing', () => {
		setup([plan(), bar(B1, 176 + 80, 64 + 16), bar(B2, 176 + 320, 144 + 16), ms(M1, 176 + 160, 64 + 13)])
		select([B1, B2])
		assertHeld('two bars')
		select([B1, M1])
		assertHeld('bar and milestone')
	})
})

describe('job 585 AK3: a bar with other items', () => {
	test('B and M on a bar with a note, a plan with a note, a plan with its bar do nothing', () => {
		setup([plan(), bar(B1, 176 + 80, 64 + 16), note()])
		select([B1, N])
		assertHeld('bar and note')
		select([F, N])
		assertHeld('plan and note')
		select([F, B1])
		assertHeld('plan and its bar')
	})
})

describe('job 585 AK4: locked bars', () => {
	test('a locked bar in an unlocked plan', () => {
		setup([plan(), bar(B1, 176 + 80, 64 + 16, LOCK)])
		select([B1])
		assertHeld('locked bar')
	})

	test('a bar and a milestone in a locked plan', () => {
		setup([plan(LOCK), bar(B1, 176 + 80, 64 + 16), ms(M1, 176 + 160, 64 + 13)])
		select([B1])
		assertHeld('bar of a locked plan')
		select([M1])
		assertHeld('milestone of a locked plan')
	})
})

describe('job 585 AK5: where B and M work, they work as before', () => {
	test('one unlocked bar: B asks for a bar after it, M starts the milestone mode', () => {
		setup([plan(), bar(B1, 176 + 80, 64 + 16)])
		select([B1])
		h.key('b')
		assert.deepEqual(h.intents('tlAdd'), [{ type: 'tlAdd', id: F, kind: 'tlBar', hint: B1 }])
		h.key('m')
		h.frame()
		assert.equal(h.scene.stats().msMode, F)
		assert.equal(tool(), 'select')
	})

	test('the unlocked plan: B asks for a bar, M starts the milestone mode', () => {
		setup([plan()])
		select([F])
		h.key('b')
		assert.deepEqual(h.intents('tlAdd'), [{ type: 'tlAdd', id: F, kind: 'tlBar', hint: null }])
		h.key('m')
		h.frame()
		assert.equal(h.scene.stats().msMode, F)
	})
})

describe('job 585 AK6: outside a plan B and M stay the tool keys', () => {
	test('no selection: B the table tool, M the mind map tool', () => {
		setup([plan(), note()])
		h.key('b')
		assert.equal(tool(), 'table')
		h.scene.setTool('select')
		h.key('m')
		assert.equal(tool(), 'mindmap')
	})

	test('(job 648) a note alone, also one that lies in a plan: B and M write into it, never a tool', () => {
		setup([plan(), note(), { ...note({ parent: F, x: 300, y: 100 }), id: B2 }])
		select([B2])
		h.key('m')
		assert.equal(tool(), 'select', 'a note in a plan is no bar')
		const ta = h.container.descendants().find((el) => el.tagName === 'TEXTAREA' && el.hasAttribute('data-knorke-editor'))
		assert.equal(ta?.value, 'nm', 'the letter is in its editor, after its text')
	})

	test('(job 661) a free bar shape outside any plan: two selected take no typing, B is the table tool', () => {
		setup([bar(B1, 0, 0, { parent: null }), bar(B2, 300, 0, { parent: null })])
		select([B1, B2])
		h.key('b')
		assert.equal(tool(), 'table')
	})

	test('(job 661) two bars selected with another tool active: B and M change the tool as before job 648', () => {
		setup([plan(), bar(B1, 176 + 80, 64 + 16), bar(B2, 176 + 320, 144 + 16)])
		select([B1, B2])
		h.scene.setTool('sticky')
		select([B1, B2])
		h.key('b')
		assert.equal(tool(), 'table')
		h.key('m')
		assert.equal(tool(), 'mindmap')
	})
})

describe('job 585 Risiken', () => {
	test('Shift+B and Shift+M on two bars are not used up; (job 661) other tool keys switch with a selection that takes no typing', () => {
		setup([plan(), bar(B1, 176 + 80, 64 + 16), bar(B2, 176 + 320, 144 + 16)])
		select([B1, B2])
		assert.equal(h.key('B', { shiftKey: true }).defaultPrevented, false)
		assert.equal(h.key('M', { shiftKey: true }).defaultPrevented, false)
		assert.equal(tool(), 'select')
		h.key('n')
		assert.equal(tool(), 'sticky', 'N the note tool')
	})

	test('a running milestone mode and then two bars selected: M neither restarts it nor switches the tool; Esc ends it', () => {
		setup([plan(), bar(B1, 176 + 80, 64 + 16), bar(B2, 176 + 320, 144 + 16)])
		select([F])
		h.key('m')
		h.frame()
		h.scene.setSelection([B1, B2])
		h.frame()
		const mode = h.scene.stats().msMode
		h.log.length = 0
		const e = h.key('m')
		h.frame()
		assert.equal(e.defaultPrevented, true)
		assert.equal(tool(), 'select')
		assert.equal(h.scene.stats().msMode, mode, 'the mode is as it was')
		assert.equal(h.intents().length, 0)
		h.key('Escape')
		h.frame()
		assert.equal(h.scene.stats().msMode, null)
	})

	test('in mode view, two bars: nothing changes for B and M (not used up, no tool)', () => {
		setup([plan(), bar(B1, 176 + 80, 64 + 16), bar(B2, 176 + 320, 144 + 16)])
		select([B1, B2])
		h.scene.setMode('view')
		h.frame()
		const e = h.key('b')
		assert.equal(e.defaultPrevented, false)
		assert.equal(h.intents().length, 0)
	})
})

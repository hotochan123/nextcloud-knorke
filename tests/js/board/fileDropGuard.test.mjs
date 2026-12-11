/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/**
 * Factory job 623 (a dropped picture file never opens a new tab):
 * - AK3 the guard (board/fileDropGuard.js) on a fake document
 * - AK4 the session attaches it with its listeners and takes it off when it
 *   ends; who may not edit is protected, but hears nothing
 */
import { afterEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { BoardSession } from '../../../src/board/BoardSession.js'
import { attachFileDropGuard } from '../../../src/board/fileDropGuard.js'
import { FakeClock } from '../sync/fakeClock.mjs'
import { FakeScene, ID, RoutedModel, memoryStorage } from './fakes.mjs'

/** A document that keeps its listeners: fire(type, props) runs them, capture first, and returns the event. */
function fakeDoc() {
	const ls = []
	return {
		visibilityState: 'visible',
		addEventListener: (type, fn, capture = false) => ls.push({ type, fn, capture: capture === true }),
		removeEventListener: (type, fn, capture = false) => {
			const i = ls.findIndex((l) => l.type === type && l.fn === fn && l.capture === (capture === true))
			if (i >= 0) ls.splice(i, 1)
		},
		count: (type) => ls.filter((l) => l.type === type).length,
		fire(type, props = {}) {
			const e = { type, target: { tagName: 'DIV' }, defaultPrevented: false, preventDefault() { this.defaultPrevented = true }, ...props }
			for (const l of [...ls].sort((a, b) => Number(b.capture) - Number(a.capture))) if (l.type === type) l.fn(e)
			return e
		},
	}
}
const files = () => ({ types: ['Files'], dropEffect: 'unset', files: [{ type: 'image/png' }] })
const text = () => ({ types: ['text/plain'], dropEffect: 'unset' })

function guard() {
	const doc = fakeDoc()
	const g = { doc, hints: 0 }
	g.off = attachFileDropGuard(doc, { hint: () => { g.hints += 1 } })
	return g
}

test('AK3 a–d: a dragover with files nobody allowed gets the effect "copy" (with "none" Chrome sends no drop and opens the file); an allowed one, one without files and a file input stay as they are', () => {
	const g = guard()
	const a = g.doc.fire('dragover', { dataTransfer: files() })
	assert.equal(a.defaultPrevented, true, 'the browser opens nothing')
	assert.equal(a.dataTransfer.dropEffect, 'copy', 'not "none": the drop must reach the page')
	const b = g.doc.fire('dragover', { dataTransfer: files(), defaultPrevented: true })
	assert.equal(b.dataTransfer.dropEffect, 'unset', 'the scene allowed it: untouched')
	const c = g.doc.fire('dragover', { dataTransfer: text() })
	assert.equal(c.defaultPrevented, false, 'dragged text is not the guard\'s')
	assert.equal(c.dataTransfer.dropEffect, 'unset')
	const d = g.doc.fire('dragover', { dataTransfer: files(), target: { tagName: 'INPUT', type: 'file' } })
	assert.equal(d.defaultPrevented, false, 'a file input keeps its own drop')
	const e = g.doc.fire('dragover', { dataTransfer: files(), target: { tagName: 'INPUT', type: 'text' } })
	assert.equal(e.defaultPrevented, true, 'a text field would open the file too')
	assert.equal(g.doc.fire('dragover', {}).defaultPrevented, false, 'no dataTransfer at all')
	assert.equal(g.hints, 0, 'dragging alone says nothing')
})

test('AK3 e: a drop nobody took is cancelled with one hint; a taken one, one without files and one on a file input are left alone', () => {
	const g = guard()
	const a = g.doc.fire('drop', { dataTransfer: files() })
	assert.equal(a.defaultPrevented, true)
	assert.equal(g.hints, 1)
	g.doc.fire('drop', { dataTransfer: files(), defaultPrevented: true })
	assert.equal(g.doc.fire('drop', { dataTransfer: text() }).defaultPrevented, false)
	assert.equal(g.doc.fire('drop', { dataTransfer: files(), target: { tagName: 'input', type: 'FILE' } }).defaultPrevented, false)
	assert.equal(g.hints, 1)
})

test('AK3 h: detached, the guard answers nothing', () => {
	const g = guard()
	g.doc.fire('dragover', { dataTransfer: files() })
	g.off()
	for (const type of ['dragover', 'drop']) assert.equal(g.doc.count(type), 0, type)
	assert.equal(g.doc.fire('dragover', { dataTransfer: files() }).defaultPrevented, false)
	assert.equal(g.doc.fire('drop', { dataTransfer: files() }).defaultPrevented, false)
	assert.equal(g.hints, 0)
})

// ---------------------------------------------------------------- AK4: the session

const T0 = 1760100000000
const F = ID('F1')

async function open(role = 'owner') {
	const clock = new FakeClock(10000)
	const doc = fakeDoc()
	const win = { document: doc, addEventListener() {}, removeEventListener() {} }
	const infos = []
	const me = { pid: 'pidalice00000001', name: 'Alice Adler', role, guest: false, mod: role === 'owner', source: 'own' }
	const tr = {
		kind: 'user',
		async snapshot() {
			return { proto: 2, epoch: 'k3x9a0b2', now: T0, rev: 5, minRev: 0, board: { id: 7, title: 'B', role, metaRev: 3, meta: {} }, me, items: [{ id: F, t: 'frame', x: 0, y: 0, w: 960, h: 360, r: 0, z: 'a0', parent: null, data: { title: 'History' }, style: { fill: '#ffffff' }, group: null, lock: null }] }
		},
		async sync() {
			return { rev: 5, items: [], removed: [], presence: {} }
		},
	}
	const s = new BoardSession({
		container: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }) },
		mode: 'user',
		boardId: 7,
		ui: {},
		deps: { SceneModel: RoutedModel, SceneManager: FakeScene, transport: tr, storage: memoryStorage(), now: clock.now, sleep: clock.sleep, rand: () => 0.5, win, toast: () => {}, info: (text, o) => infos.push(o?.hook ?? text), wall: () => T0 - 10000 + clock.now() },
	})
	await s.open()
	await clock.advance(0)
	return { s, clock, doc, infos }
}

let h = null
afterEach(() => {
	h?.s.destroy()
	h = null
})

test('AK4: an open board refuses a file anywhere on the page and says where pictures go; a closed one listens no more', async () => {
	h = await open()
	assert.equal(h.s.clientMode, 'edit')
	const over = h.doc.fire('dragover', { dataTransfer: files() })
	assert.equal(over.defaultPrevented, true)
	assert.equal(over.dataTransfer.dropEffect, 'copy')
	assert.deepEqual(h.infos, [])
	assert.equal(h.doc.fire('drop', { dataTransfer: files() }).defaultPrevented, true)
	assert.deepEqual(h.infos, ['file-drop-nowhere'])
	h.s.destroy()
	for (const type of ['dragover', 'drop']) assert.equal(h.doc.count(type), 0, type)
	assert.equal(h.doc.fire('drop', { dataTransfer: files() }).defaultPrevented, false)
})

test('AK4: who may not edit (a viewer, a frozen board) is protected the same way and hears nothing', async () => {
	h = await open('view')
	assert.notEqual(h.s.clientMode, 'edit')
	assert.equal(h.doc.fire('dragover', { dataTransfer: files() }).defaultPrevented, true)
	assert.equal(h.doc.fire('drop', { dataTransfer: files() }).defaultPrevented, true)
	assert.deepEqual(h.infos, [])
	h.s.destroy()
	h = await open()
	h.s.frozen = true
	assert.equal(h.doc.fire('drop', { dataTransfer: files() }).defaultPrevented, true)
	assert.deepEqual(h.infos, [])
})

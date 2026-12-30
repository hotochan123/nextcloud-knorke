/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 636, read cut texts without editing: the hint in BoardSession
 * (fake scene with cutTextOf and wholeTextOf injected per test):
 * - the intent wholeText opens ui.onWholeText({id, head, text, rect, hold});
 *   one without a cut text, or id null after a hold, does not
 * - a resting mouse's hint closes with id null; any hint closes with the
 *   camera, the client mode, its item gone or no longer cut
 * - the context menu of an item with a cut text has "Show whole text"
 *   (whole-text), which opens the hint as a popover; without one it has not
 * - AK7 no op, no undo step, the live model unchanged
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BoardSession } from '../../../src/board/BoardSession.js'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { menuGroups, menuLabel } from '../../../src/components/contextbar.js'
import { FakeClock } from '../sync/fakeClock.mjs'
import { FakeScene, ID, frame, memoryStorage, sticky } from './fakes.mjs'

const T0 = 1760100000000
const WALL = new Date(2026, 9, 27, 9, 15).getTime()
const ALICE = { pid: 'pidalice00000001', name: 'Alice Adler', role: 'owner', guest: false, mod: true, source: 'own' }
const F = ID(1)
const C = ID(2)
const N = ID(3)

async function open({ ui = {}, storage = memoryStorage() } = {}) {
	const items = [frame(F, { w: 600, h: 400 }), sticky(C, { x: 40, y: 60, parent: F, z: 'i1' }), sticky(N, { x: 900, y: 0, z: 'i2' })]
	const clock = new FakeClock(10000)
	const log = []
	const tr = {
		kind: 'user',
		calls: [],
		async snapshot() {
			return { proto: 2, epoch: 'k3x9a0b2', now: T0, rev: 5, minRev: 0, board: { id: 7, title: 'Retro', role: 'owner', metaRev: 3, meta: {} }, me: ALICE, items: structuredClone(items) }
		},
		async sync(body) {
			tr.calls.push(structuredClone(body))
			return { rev: body.since, presence: {} }
		},
	}
	const s = new BoardSession({
		container: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }) },
		mode: 'user',
		boardId: 7,
		ui,
		deps: {
			SceneModel,
			SceneManager: FakeScene,
			transport: tr,
			storage,
			now: clock.now,
			sleep: clock.sleep,
			rand: () => 0.5,
			win: null,
			toast: (m, o) => log.push(['toast', m, o?.hook ?? null]),
			info: (m, o) => log.push(['info', m, o?.hook ?? null]),
			wall: () => WALL,
			downloadBlob: (name, blob) => {
				log.push(['download', name, blob])
				return true
			},
		},
	})
	await s.open()
	await clock.advance(0)
	const ops = () => tr.calls.flatMap((b) => b.ops ?? [])
	return { s, clock, log, ops, storage, scene: s.scene, model: s.model }
}


/**
 * @param {object} [o] ui
 * @return {Promise<object>} harness whose scene shows N's text cut
 */
async function cut(o = {}) {
	const shown = []
	const h = await open({ ui: { ...o, onWholeText: (x) => shown.push(x) } })
	h.cut = new Set([N])
	h.scene.cutTextOf = (id) => h.cut.has(id)
	h.scene.wholeTextOf = (id) => (h.model.has(id) ? { head: '', text: h.model.get(id).data.text } : null)
	h.shown = shown
	h.intent = (i) => h.scene.callbacks.onIntent(i)
	return h
}

test('the intent opens the hint with the item\'s text and screen box; an item without a cut text opens none', async () => {
	const h = await cut()
	h.intent({ type: 'wholeText', id: C, hold: false })
	assert.deepEqual(h.shown, [])
	h.intent({ type: 'wholeText', id: N, hold: false })
	assert.deepEqual(h.shown, [{ id: N, head: '', text: h.model.get(N).data.text, rect: { x: 10, y: 20, w: 30, h: 40 }, hold: false }])
	h.intent({ type: 'wholeText', id: null })
	assert.equal(h.shown.at(-1), null, 'the mouse left: it closes')
})

test('a held hint stays when a mouse leaves; the camera, the mode and a text no longer cut close it', async () => {
	const h = await cut()
	h.intent({ type: 'wholeText', id: N, hold: true })
	h.intent({ type: 'wholeText', id: null })
	assert.equal(h.shown.at(-1).hold, true, 'still open')
	h.scene.callbacks.onCamera({ x: 300, y: 0, scale: 1 })
	assert.equal(h.shown.at(-1), null, 'the camera moved')
	h.intent({ type: 'wholeText', id: N, hold: true })
	h.cut.delete(N)
	h.s.wholeText.check([N])
	assert.equal(h.shown.at(-1), null, 'no longer cut')
	h.cut.add(N)
	h.intent({ type: 'wholeText', id: N, hold: true })
	h.s.wholeText.state.mode = 'view'
	h.s.wholeText.check([])
	assert.equal(h.shown.at(-1), null, 'another mode')
})

test('the context menu: "Show whole text" only on an item with a cut text; it opens the hint as a popover', async () => {
	const h = await cut()
	let menu = null
	h.s.ui.onContextMenu = (m) => {
		menu = m
	}
	h.intent({ type: 'contextMenu', id: C, at: [1, 1] })
	assert.equal(menu.wholeText, undefined)
	h.s.closeMenu()
	h.intent({ type: 'contextMenu', id: N, at: [1, 1] })
	assert.equal(menu.wholeText, true)
	assert.equal(h.s.menuAction('whole-text'), true)
	assert.equal(h.shown.at(-1).id, N)
	assert.equal(h.shown.at(-1).hold, true)
	assert.ok(menuGroups(null, N, { wholeText: true }).flat().includes('whole-text'))
	assert.ok(!menuGroups(null, N, {}).flat().includes('whole-text'))
	assert.equal(menuLabel('whole-text'), 'Show whole text')
})

test('round 2: while a menu is open a resting mouse shows no hint; the menu\'s entry does', async () => {
	const h = await cut()
	h.s.ui.onContextMenu = () => {}
	h.intent({ type: 'contextMenu', id: C, at: [1, 1] })
	h.intent({ type: 'wholeText', id: N, hold: false })
	assert.deepEqual(h.shown, [])
	h.intent({ type: 'wholeText', id: N, hold: true })
	assert.equal(h.shown.at(-1)?.id, N)
	h.s.closeMenu()
	h.s.wholeText.close()
	h.intent({ type: 'wholeText', id: N, hold: false })
	assert.equal(h.shown.at(-1)?.hold, false, 'the menu closed: the tooltip shows')
})

test('AK7: no op, no undo step, the model unchanged', async () => {
	const h = await cut()
	const before = JSON.stringify([...h.model.ids()].sort().map((k) => h.model.stored(k)))
	const undo = h.s.undoStack?.length ?? null
	h.intent({ type: 'wholeText', id: N, hold: true })
	h.s.wholeText.close()
	await h.clock.advance(5000)
	assert.deepEqual(h.ops(), [])
	assert.equal(JSON.stringify([...h.model.ids()].sort().map((k) => h.model.stored(k))), before)
	assert.equal(h.s.undoStack?.length ?? null, undo)
})

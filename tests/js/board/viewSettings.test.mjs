/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 521 (canvas settings visible, U1), the session part:
 * - AK4: setWheel(stage) sets 'auto', 'zoom' or 'pan' in the scene, stores
 *   'zoom' / 'pan' or removes knorke.wheel, shows the toast wheel (hiding the
 *   previous one), also for the stage that already holds; an unknown stage
 *   changes nothing and returns false; no op, no undo step, no poke
 * - AK5: viewSettings() is {grid, gridSnap, cursors, wheel} as it is now:
 *   after toggleGrid, the key G (the scene's onGrid), toggleGridSnap,
 *   toggleCursors and setWheel; null without a scene
 */
import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { BoardSession } from '../../../src/board/BoardSession.js'
import { FakeClock } from '../sync/fakeClock.mjs'
import { FakeModel, FakeScene, ID, memoryStorage, sticky } from './fakes.mjs'

const A = ID(1)
const T0 = 1760100000000
const ALICE = { pid: 'pidalice00000001', name: 'Alice Adler', role: 'owner', guest: false, mod: true, source: 'own' }

class ModeScene extends FakeScene {
	setMode() {}
	setVoteState() {}
	presenceChanged() { this.presenceChangedCount++ }
	getViewport() { return { x: 0, y: 0, w: 1280, h: 800 } }
}

const sessions = []
afterEach(() => {
	for (const s of sessions.splice(0)) s.destroy()
})

/**
 * @param {object} [o] options
 * @return {Promise<object>} harness
 */
async function open({ storage = memoryStorage() } = {}) {
	const clock = new FakeClock(10000)
	const infos = []
	const tr = {
		kind: 'user',
		calls: [],
		async snapshot() {
			return { proto: 2, epoch: 'k3x9a0b2', now: T0, rev: 5, minRev: 0, board: { id: 7, title: 'Board', role: 'owner', metaRev: 3, meta: {} }, me: ALICE, items: [sticky(A, { x: 0, y: 0 })] }
		},
		async sync(body, opts = {}) {
			if (opts.keepalive) return {}
			tr.calls.push(structuredClone(body))
			return { rev: body.since, presence: {} }
		},
	}
	const s = new BoardSession({
		container: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }) },
		mode: 'user',
		boardId: 7,
		ui: {},
		deps: {
			SceneModel: FakeModel,
			SceneManager: ModeScene,
			transport: tr,
			storage,
			now: clock.now,
			sleep: clock.sleep,
			rand: () => 0.5,
			toast: () => {},
			info: (text, o) => {
				const rec = { text, o, hidden: 0 }
				infos.push(rec)
				return { hideToast: () => { rec.hidden++ } }
			},
			wall: () => T0 - 10000 + clock.now(),
		},
	})
	sessions.push(s)
	await s.open()
	await clock.advance(1000)
	let pokes = 0
	const poke = s.sync.poke.bind(s.sync)
	s.sync.poke = () => { pokes++; poke() }
	return { s, clock, tr, storage, scene: s.scene, infos, pokes: () => pokes }
}

test('job 521 AK4: setWheel sets each stage, stores it or removes the key, toasts (the stage that holds too) and hides the previous toast; no op, undo step or poke', async () => {
	const h = await open()
	const sent = h.tr.calls.length
	const steps = [
		['pan', 'pan', 'Mouse wheel: pan. Ctrl + wheel zooms.'],
		['pan', 'pan', 'Mouse wheel: pan. Ctrl + wheel zooms.'],
		['zoom', 'zoom', 'Mouse wheel: zoom. Scrolling zooms, also on a trackpad.'],
		['auto', undefined, 'Mouse wheel: automatic. A wheel zooms, a trackpad pans.'],
	]
	for (const [i, [stage, key, text]] of steps.entries()) {
		assert.equal(h.s.setWheel(stage), true, stage)
		assert.equal(h.scene.getWheel(), stage)
		assert.equal(h.storage.data.local.get('knorke.wheel'), key, stage + ': stored')
		assert.equal(h.storage.data.local.has('knorke.wheel'), key !== undefined)
		assert.equal(h.infos.length, i + 1)
		assert.equal(h.infos[i].text, text)
		assert.deepEqual(h.infos[i].o, { hook: 'wheel' })
		if (i > 0) assert.equal(h.infos[i - 1].hidden, 1, stage + ': previous toast hidden')
	}
	for (const bad of ['x', '', null, undefined, 'Zoom']) {
		const calls = h.scene.calls.length
		assert.equal(h.s.setWheel(bad), false, String(bad))
		assert.equal(h.scene.calls.length, calls, String(bad) + ': no scene call')
	}
	assert.equal(h.scene.getWheel(), 'auto')
	assert.equal(h.infos.length, steps.length, 'no toast for an unknown stage')
	assert.equal(h.pokes(), 0)
	await h.clock.advance(200)
	assert.deepEqual(h.tr.calls.slice(sent).flatMap((b) => b.ops ?? []), [], 'no op')
	assert.equal(h.s.undoStack.canUndo(), false)
})

test('job 521 AK5: viewSettings follows toggleGrid, the key G, toggleGridSnap, toggleCursors and setWheel', async () => {
	const h = await open()
	assert.deepEqual(h.s.viewSettings(), { grid: false, gridSnap: true, cursors: true, wheel: 'auto' })
	h.s.toggleGrid()
	assert.equal(h.s.viewSettings().grid, true)
	h.scene.setGrid(false)
	h.scene.callbacks.onGrid(false)
	assert.equal(h.s.viewSettings().grid, false, 'the key G')
	h.s.toggleGridSnap()
	assert.equal(h.s.viewSettings().gridSnap, false)
	h.s.toggleCursors()
	assert.equal(h.s.viewSettings().cursors, false)
	h.s.setWheel('pan')
	assert.deepEqual(h.s.viewSettings(), { grid: false, gridSnap: false, cursors: false, wheel: 'pan' })
})

test('job 521 AK5: viewSettings reads the stored switches when the board opens', async () => {
	const storage = memoryStorage()
	for (const [k, v] of [['knorke.grid', '1'], ['knorke.gridSnap', '0'], ['knorke.cursors', '0'], ['knorke.wheel', 'zoom']]) storage.data.local.set(k, v)
	const h = await open({ storage })
	assert.deepEqual(h.s.viewSettings(), { grid: true, gridSnap: false, cursors: false, wheel: 'zoom' })
})

test('job 521 AK4, AK5: without a scene setWheel is false and viewSettings null', () => {
	const s = Object.create(BoardSession.prototype)
	s.scene = null
	assert.equal(s.setWheel('zoom'), false)
	assert.equal(s.viewSettings(), null)
})

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 635 (AK1, AK4): the dialog for cut texts in BoardSession,
 * with the real SceneModel, the fake scene (exportCuts and exportUncut
 * injected per test) and an injected download:
 * - no text cut (or a scene without exportCuts): no dialog, the file as before
 * - a PNG or SVG with n items cut: ui.onExportCut({scope, format, count, texts})
 *   and no file; the first time 'seen', then the last choice; "Save" (the
 *   call with {texts}) stores it and saves; 'uncut' draws from the scene's own
 *   model ({model, uncut: true}), the bounds the union with its rects
 * - a PDF: the PDF dialog gets {cut, texts} with the page; the context menu's
 *   export-png gives the focus to the dialog
 * - no op, no undo step, the live model unchanged
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BoardSession } from '../../../src/board/BoardSession.js'
import { SceneModel } from '../../../src/model/SceneModel.js'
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
 * @param {object} h harness
 * @param {number} n items with a cut text
 * @return {object} the own model exportUncut gives (a note grown to 900)
 */
function cutScene(h, n) {
	const own = new SceneModel()
	own.load([...h.model.ids()].map((k) => ({ ...structuredClone(h.model.stored(k)), ...(k === N ? { h: 900 } : {}) })))
	h.scene.exportCuts = (ids) => {
		h.scene.log('exportCuts', ids)
		return n
	}
	h.scene.exportUncut = (ids) => {
		h.scene.log('exportUncut', ids)
		return { model: own, rects: [{ x: 900, y: -300, w: 10, h: 10 }], cut: n }
	}
	return own
}

const asks = []
const ui = () => {
	asks.length = 0
	return { onExportCut: (x) => asks.push(['cut', x]), onExportPdf: (x) => asks.push(['pdf', x]) }
}
const live = (h) => JSON.stringify([...h.model.ids()].sort().map((k) => h.model.stored(k)))

test('AK1: no text cut, or a scene without exportCuts: no dialog, the file at once as before', async () => {
	const h = await open({ ui: ui() })
	assert.equal(await h.s.exportPng('board'), true, 'the fake scene has no exportCuts')
	cutScene(h, 0)
	assert.equal(await h.s.exportPng('board'), true)
	assert.equal(await h.s.exportVector('board', 'svg'), true)
	assert.deepEqual(asks, [])
	const png = h.scene.callsOf('exportImage').map((c) => c[1])
	assert.deepEqual(Object.keys(png[1]).sort(), Object.keys(png[0]).sort(), 'the same job as before')
	assert.equal(h.scene.callsOf('exportUncut').length, 0)
	assert.equal(h.s.lastExport.uncut, undefined)
})

for (const format of ['png', 'svg']) {
	test(`AK1 ${format}: cut texts open the dialog (count, first 'seen'), no file; Save with the choice stores it and saves; next time it is preselected`, async () => {
		const h = await open({ ui: ui() })
		cutScene(h, 3)
		const run = (o) => (format === 'png' ? h.s.exportPng('board', o) : h.s.exportVector('board', 'svg', o))
		assert.equal(await run(), false)
		assert.deepEqual(asks, [['cut', { scope: 'board', format, count: 3, texts: 'seen' }]])
		assert.equal(h.log.length, 0, 'no file yet')
		assert.equal(await run({ texts: 'uncut' }), true)
		assert.equal(h.storage.data.local.get('knorke.exportUncut'), 'uncut')
		assert.equal(h.log.filter((l) => l[0] === 'download').length, 1)
		assert.deepEqual([h.s.lastExport.cut, h.s.lastExport.uncut], [3, true])
		asks.length = 0
		await run()
		assert.equal(asks[0][1].texts, 'uncut', 'the last choice is preselected')
		assert.equal(await run({ texts: 'seen' }), true)
		assert.equal(h.storage.data.local.get('knorke.exportUncut'), 'seen')
		assert.equal(h.s.lastExport.uncut, false)
	})
}

test('AK1 + AK4: "Uncut" draws from the scene\'s own model; the bounds take its grown note and rects; "As seen" the job as before; no op, no undo, the live model the same', async () => {
	const h = await open({ ui: ui() })
	const own = cutScene(h, 1)
	const before = live(h)
	const ops = h.ops().length
	await h.s.exportPng('board', { texts: 'seen' })
	await h.s.exportPng('board', { texts: 'uncut' })
	const [seen, uncut] = h.scene.callsOf('exportImage').map((c) => c[1])
	assert.equal(seen.model, undefined)
	assert.equal(seen.uncut, undefined)
	assert.equal(uncut.model, own)
	assert.equal(uncut.uncut, true)
	assert.ok(uncut.frame.y < seen.frame.y - 250, 'the rect above')
	assert.ok(uncut.frame.y + uncut.frame.h > seen.frame.y + seen.frame.h + 450, 'the note grown to 900 (the frame of 400 was the lowest)')
	await h.s.exportVector('board', 'svg', { texts: 'uncut' })
	const v = h.scene.callsOf('exportVector').at(-1)[1]
	assert.equal(v.model, own)
	assert.equal(v.uncut, true)
	await h.clock.advance(5000)
	assert.equal(h.ops().length, ops, 'no op')
	assert.equal(h.s.undoStack.canUndo(), false)
	assert.equal(live(h), before)
})

test('AK1 pdf: the PDF dialog gets the count and the choice with the page; without cut texts the page alone; Save with texts saves uncut', async () => {
	const h = await open({ ui: ui() })
	cutScene(h, 2)
	h.storage.setItem('local', 'knorke.exportUncut', 'uncut')
	assert.equal(h.s.openPdfExport('board'), true)
	assert.deepEqual(asks, [['pdf', { scope: 'board', page: 'content', cut: 2, texts: 'uncut' }]])
	assert.equal(await h.s.exportVector('board', 'pdf', { page: 'a4', texts: 'uncut' }), true)
	const job = h.scene.callsOf('exportVector').at(-1)[1]
	assert.equal(job.uncut, true)
	assert.equal(job.page, 'a4')
	asks.length = 0
	cutScene(h, 0)
	h.s.openPdfExport('board')
	assert.deepEqual(asks, [['pdf', { scope: 'board', page: 'a4' }]])
	assert.equal(await h.s.exportVector('board', 'pdf', { page: 'a4' }), true, 'a PDF never asks by itself')
	assert.equal(asks.length, 1)
})

test('AK1: the context menu\'s export-png and export-svg leave the focus to the dialog when it opens', async () => {
	const h = await open({ ui: ui() })
	cutScene(h, 1)
	h.s.select([N])
	assert.equal(h.s.files.asked, false)
	h.s.exportPng('selection')
	assert.equal(h.s.files.asked, true)
	assert.equal(asks[0][1].scope, 'selection')
	cutScene(h, 0)
	h.s.exportPng('selection')
	assert.equal(h.s.files.asked, false)
})

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 534 (views of a project plan and a chronology), the session:
 * - AK2 planRename: the name typed in the table, one undo step; unchanged,
 *   locked, view-only: nothing; timeViewSource: the frame's title, editable
 * - AK5 the scene's intent chronoView opens the vertical view (every mode)
 * - AK7 looking sends no op
 * Factory job 588 (views and export for everyone who sees them):
 * - AK3 the intent timeMenu opens the menu of views in every mode and role
 *   and on a frozen board; not for another kind of item; the selection stays
 * - AK4 its entries open the views read-only and save the plan or
 *   chronology itself; any other entry does nothing
 * - AK5 in mode edit tl-table, ch-lanes and ch-vertical of the usual menu
 *   open the views as the context bar does
 * - AK8 the intent planTable opens the table read-only
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { register, unregister } from '@nextcloud/l10n'
import { BoardSession } from '../../../src/board/BoardSession.js'
import { FakeClock } from '../sync/fakeClock.mjs'
import { FakeScene, ID, RoutedModel, memoryStorage } from './fakes.mjs'

const DE = JSON.parse(readFileSync(new URL('../../../l10n/de.json', import.meta.url), 'utf8')).translations
const T0 = 1760100000000
const ALICE = { pid: 'pidalice00000001', name: 'Alice Adler', role: 'owner', guest: false, mod: true, source: 'own' }
const F = ID('F1')
const B1 = ID('B1')
const M1 = ID('M1')
const L = ['l00000001', 'l00000002', 'l00000003']

/** A Z1 plan at (0, 0): head 176 (x0 = 176), axis 64, rows of 80, 12 weeks from Monday 2030-01-07 (never today's week). */
const plan = (extra = {}) => ({
	id: F, t: 'frame', x: 0, y: 0, w: 176 + 12 * 80, h: 64 + 240, r: 0, z: 'a0', parent: null,
	data: { title: 'Plan', lanes: Object.fromEntries(L.map((k, i) => [k, { o: 'i' + i, h: 80, t: 'Row ' + (i + 1) }])), tl: { start: '2030-01-07', unit: 'week', v: 2 } },
	style: { fill: '#ffffff' }, group: null, lock: null, ...extra,
})
/** A bar of two weeks in row 1 from unit 1 (2030-01-14 to 2030-01-27). */
const bar = (extra = {}) => ({ id: B1, t: 'shape', x: 176 + 80, y: 80, w: 160, h: 48, r: 0, z: 'b1', parent: F, data: { kind: 'tlBar', text: 'Build' }, style: {}, group: null, lock: null, ...extra })
const ms = (extra = {}) => ({ id: M1, t: 'shape', x: 176 + 40 - 11, y: 64 + 80 + 29, w: 22, h: 22, r: 0, z: 'm1', parent: F, data: { kind: 'tlMilestone', text: 'Go' }, style: {}, group: null, lock: null, ...extra })

function server(items) {
	const srv = { live: new Map(items.map((it) => [it.id, structuredClone(it)])), rev: 5, changed: [] }
	srv.apply = (ops) => ops.map((op) => {
		if (op.o === 'put') {
			srv.live.set(op.id, { id: op.id, t: op.t, ...structuredClone(op.p) })
		} else if (op.o === 'patch') {
			const it = srv.live.get(op.id)
			if (!it) return 'gone'
			for (const [k, v] of Object.entries(op.p)) {
				const path = k.split('.')
				let o = it
				while (path.length > 1) o = o[path.shift()] ??= {}
				if (v === null) delete o[path[0]]
				else o[path[0]] = structuredClone(v)
			}
		} else if (op.o === 'remove') {
			srv.live.delete(op.id)
		}
		srv.rev++
		srv.changed.push([srv.rev, op.id])
		return 'ok'
	})
	srv.since = (rev) => {
		const ids = new Set(srv.changed.filter(([r]) => r > rev).map(([, id]) => id))
		return { items: [...ids].filter((id) => srv.live.has(id)).map((id) => structuredClone(srv.live.get(id))), removed: [...ids].filter((id) => !srv.live.has(id)) }
	}
	return srv
}

async function open(items, o = {}) {
	const clock = new FakeClock(10000)
	const infos = []
	const menus = []
	const sels = []
	const views = []
	const files = []
	const srv = server(items)
	const tr = {
		kind: 'user',
		calls: [],
		async snapshot() {
			return { proto: 2, epoch: 'k3x9a0b2', now: T0, rev: srv.rev, minRev: 0, board: { id: 7, title: 'Q1', role: 'owner', metaRev: 3, meta: {} }, me: o.me ?? ALICE, items: [...srv.live.values()].map((it) => structuredClone(it)) }
		},
		async sync(body) {
			tr.calls.push(structuredClone(body))
			const res = body.ops ? srv.apply(body.ops) : null
			const out = { rev: srv.rev, ...srv.since(body.since), presence: {} }
			if (res) out.acks = { seq: body.seq, rev: srv.rev, res }
			return out
		},
	}
	const s = new BoardSession({
		container: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }) },
		mode: 'user',
		boardId: 7,
		ui: { onContextMenu: (m) => menus.push(m), onSelection: (x) => sels.push(x), onTimeView: (x) => views.push(x) },
		viewOnly: o.viewOnly === true,
		deps: {
			SceneModel: RoutedModel, SceneManager: FakeScene, transport: tr, storage: memoryStorage(), now: clock.now, sleep: clock.sleep, rand: () => 0.5,
			win: null, toast: () => {}, info: (m, o) => infos.push(o?.hook ? [m, o.hook] : m), wall: () => T0 - 10000 + clock.now(), download: (name, text) => { files.push([name, text]); return true },
		},
	})
	await s.open()
	await clock.advance(0)
	return { s, clock, tr, srv, infos, menus, sels, views, files, scene: s.scene }
}

const cb = (h) => h.scene.callbacks
const live = (h, id) => h.srv.live.get(id)
async function opsAfter(h, n) {
	await h.clock.advance(200)
	return h.tr.calls.slice(n).flatMap((b) => b.ops ?? [])
}

const CH = ID('C1')
const chrono = () => ({ id: CH, t: 'frame', x: 2000, y: 0, w: 960, h: 420, r: 0, z: 'a1', parent: null, data: { title: 'Zeit', ch: { start: '1945', unit: 'year', scale: 'even', v: 2 } }, style: {}, group: null, lock: null })

test('AK2 planRename: the typed name, one undo step; unchanged, locked or view-only: nothing', async () => {
	const h = await open([plan(), bar(), ms()])
	assert.equal(h.s.planRename(B1, '  Bauen  '), true)
	await opsAfter(h, 0)
	assert.equal(live(h, B1).data.text, 'Bauen')
	assert.equal(h.s.planRename(M1, 'Start'), true)
	await opsAfter(h, 0)
	assert.equal(live(h, M1).data.text, 'Start')
	assert.equal(h.s.undoStack.done.length, 2)
	h.s.undo()
	await opsAfter(h, 0)
	assert.equal(live(h, M1).data.text, 'Go', 'one step back')
	const n = h.tr.calls.length
	assert.equal(h.s.planRename(B1, 'Bauen'), false, 'unchanged')
	assert.equal(h.s.planRename(F, 'x'), false, 'the plan itself is no bar')
	assert.equal(h.s.planRename(B1, 'x'.repeat(1200)), true)
	await opsAfter(h, n)
	assert.equal([...live(h, B1).data.text].length, 1000, 'at most 1000')
	const k = await open([plan(), bar({ lock: { by: 'x', at: 1 } })])
	assert.equal(k.s.planRename(B1, 'Neu'), false, 'locked')
	const lp = await open([plan({ lock: { by: 'x', at: 1 } }), bar()])
	assert.equal(lp.s.planRename(B1, 'Neu'), false, 'the plan locked')
	const v = await open([plan(), bar()], { viewOnly: true })
	assert.equal(v.s.planRename(B1, 'Neu'), false, 'view only')
	assert.equal(v.s.setPlanField(B1, 'duration', '3'), false, 'view only: no field either')
	assert.deepEqual(await opsAfter(v, 0), [])
})

test('AK2 timeViewSource: the shown title and editable; gone or another kind: null; never an op', async () => {
	const h = await open([plan(), bar(), chrono()])
	const n = h.tr.calls.length
	const a = h.s.timeViewSource(F)
	assert.equal(a.title, 'Plan')
	assert.equal(a.editable, true)
	assert.equal(a.model, h.s.model)
	assert.equal(h.s.timeViewSource(CH).title, 'Zeit')
	assert.equal(h.s.timeViewSource(B1), null)
	assert.equal(h.s.timeViewSource('nope'), null)
	assert.deepEqual(await opsAfter(h, n), [], 'AK7: looking sends nothing')
	const v = await open([plan()], { viewOnly: true })
	assert.equal(v.s.timeViewSource(F).editable, false)
})

test('AK5 the intent chronoView opens the vertical view, also when only viewing; an unknown id nothing', async () => {
	const h = await open([plan(), chrono()], { viewOnly: true })
	cb(h).onIntent({ type: 'chronoView', id: CH })
	assert.deepEqual(h.views, [{ view: 'vertical', id: CH }])
	cb(h).onIntent({ type: 'chronoView', id: 'nope' })
	assert.equal(h.views.length, 1)
	assert.deepEqual(await opsAfter(h, 0), [])
})

// ---- job 588 ----------------------------------------------------------------

/** The session as a viewer, in mode vote (a participant), in mode view (the owner looking), and frozen. */
const READERS = {
	viewer: (items) => open(items, { viewOnly: true }),
	vote: (items) => open(items, { me: { ...ALICE, role: 'vote', mod: false } }),
	frozen: async (items) => {
		const h = await open(items)
		h.s.onStatus('gone')
		return h
	},
}

for (const [who, make] of Object.entries(READERS)) {
	test('job 588 AK3 (' + who + '): timeMenu opens the menu of views; the selection stays, nothing is sent', async () => {
		const h = await make([plan(), bar(), chrono()])
		const n = h.tr.calls.length
		assert.equal(h.s.openMenu({ type: 'contextMenu', id: F, at: [100, 100] }), false, 'the edit menu stays closed')
		cb(h).onIntent({ type: 'timeMenu', id: F, at: [300, 200] })
		assert.equal(h.menus.at(-1).id, F)
		assert.equal(h.menus.at(-1).spot, 'tl-read')
		assert.deepEqual(h.menus.at(-1).at, [300, 200])
		cb(h).onIntent({ type: 'timeMenu', id: CH, at: [10, 20] })
		assert.equal(h.menus.at(-1).spot, 'ch-read')
		const k = h.menus.length
		cb(h).onIntent({ type: 'timeMenu', id: B1, at: [10, 20] })
		cb(h).onIntent({ type: 'timeMenu', id: 'nope', at: [10, 20] })
		cb(h).onIntent({ type: 'timeMenu', id: F, at: [NaN, 20] })
		cb(h).onIntent({ type: 'timeMenu', id: F })
		assert.equal(h.menus.length, k, 'a bar, an unknown id, no place: no menu')
		assert.deepEqual(h.s.selection, [])
		assert.deepEqual(await opsAfter(h, n), [])
	})

	test('job 588 AK4 (' + who + '): the entries show read-only and save this plan or chronology; others do nothing', async () => {
		const h = await make([plan(), bar(), chrono()])
		const n = h.tr.calls.length
		const saved = []
		h.s.exportPng = (x) => saved.push(['png', x])
		h.s.exportVector = (x, f) => saved.push([f, x])
		h.s.openPdfExport = (x) => saved.push(['pdf', x])
		const run = (id, name) => {
			cb(h).onIntent({ type: 'timeMenu', id, at: [50, 50] })
			const r = h.s.menuAction(name)
			assert.equal(h.s.menu, null, 'the menu closed')
			return r
		}
		assert.equal(run(F, 'tl-table'), true)
		assert.equal(run(CH, 'ch-lanes'), true)
		assert.equal(run(CH, 'ch-vertical'), true)
		assert.deepEqual(h.views, [{ view: 'table', id: F, readOnly: true }, { view: 'lanes', id: CH, readOnly: true }, { view: 'vertical', id: CH, readOnly: true }])
		assert.equal(run(F, 'tl-csv'), true)
		assert.equal(run(CH, 'ch-csv'), true)
		assert.deepEqual(h.files.map((f) => f[0]), ['Q1 - Project plan.csv', 'Q1 - Chronology.csv'])
		run(F, 'export-png')
		run(CH, 'export-svg')
		run(F, 'export-pdf')
		assert.deepEqual(saved, [['png', [F]], ['svg', [CH]], ['pdf', [F]]], 'the object itself, not the (empty) selection')
		const before = [h.views.length, h.files.length, saved.length]
		for (const name of ['delete', 'cut', 'duplicate', 'lock', 'unlock', 'tl-bar', 'tl-milestone', 'ch-event', 'ch-even', 'lane-delete', 'front', 'export-bpmn', 'save-template', 'edit-text', 'tags']) {
			assert.equal(run(F, name), false, name)
			assert.equal(run(CH, name), false, name)
		}
		assert.equal(run(F, 'ch-lanes'), false, 'a chronology\'s view on a plan')
		assert.equal(run(CH, 'tl-table'), false)
		assert.equal(run(CH, 'tl-csv'), false)
		assert.equal(run(F, 'ch-csv'), false)
		assert.deepEqual([h.views.length, h.files.length, saved.length], before)
		assert.ok(h.srv.live.has(F) && h.srv.live.has(CH) && h.srv.live.get(F).lock === null)
		assert.deepEqual(await opsAfter(h, n), [], 'never an op')
	})
}

test('job 588 AK4: the menu of views closes when its plan goes', async () => {
	const h = await open([plan(), chrono()], { viewOnly: true })
	cb(h).onIntent({ type: 'timeMenu', id: F, at: [50, 50] })
	assert.notEqual(h.s.menu, null)
	h.srv.apply([{ o: 'remove', id: F }])
	h.s.sync.poke()
	await h.clock.advance(5000)
	assert.equal(h.s.model.has(F), false)
	assert.equal(h.s.menu, null)
})

test('job 588 AK5: in mode edit the usual menu opens the views as the context bar does (not read-only)', async () => {
	const h = await open([plan(), bar(), chrono()])
	h.s.select([F])
	h.s.openMenu({ type: 'contextMenu', id: F, at: [100, 100] })
	assert.equal(h.menus.at(-1).spot, undefined)
	assert.equal(h.s.menuAction('tl-table'), true)
	h.s.select([CH])
	h.s.openMenu({ type: 'contextMenu', id: CH, at: [100, 100] })
	h.s.menuAction('ch-lanes')
	h.s.openMenu({ type: 'contextMenu', id: CH, at: [100, 100] })
	h.s.menuAction('ch-vertical')
	h.s.openMenu({ type: 'contextMenu', id: CH, at: [100, 100] })
	h.s.menuAction('tl-table')
	assert.deepEqual(h.views, [{ view: 'table', id: F }, { view: 'lanes', id: CH }, { view: 'vertical', id: CH }], 'a plan\'s entry on a chronology: nothing')
	assert.deepEqual(await opsAfter(h, 0), [])
})

test('job 588 AK8: the intent planTable opens the table read-only, in mode edit too; a chronology or unknown id nothing', async () => {
	for (const o of [{}, { viewOnly: true }]) {
		const h = await open([plan(), bar(), chrono()], o)
		cb(h).onIntent({ type: 'planTable', id: F })
		cb(h).onIntent({ type: 'planTable', id: CH })
		cb(h).onIntent({ type: 'planTable', id: 'nope' })
		assert.deepEqual(h.views, [{ view: 'table', id: F, readOnly: true }])
		assert.deepEqual(h.s.selection, [])
		assert.deepEqual(await opsAfter(h, 0), [])
	}
})

// ---- job 590 ----------------------------------------------------------------

test('job 590 AK2: spotMenu ch-export opens the export list of the one selected chronology, and only of it', async () => {
	const h = await open([plan(), bar(), chrono()])
	h.s.select([CH])
	cb(h).onIntent({ type: 'spotMenu', id: CH, kind: 'ch-export', key: CH, at: [40, 60] })
	assert.equal(h.menus.at(-1).id, CH)
	assert.equal(h.menus.at(-1).spot, 'ch-export')
	assert.deepEqual(h.menus.at(-1).at, [40, 60])
	assert.deepEqual(h.s.selection, [CH], 'the selection stays')
	h.s.closeMenu()
	const k = h.menus.length
	const none = (i, why) => {
		assert.equal(h.s.openSpotMenu({ at: [40, 60], ...i }), false, why)
		assert.equal(h.s.menu, null, why)
	}
	none({ id: CH, kind: 'tl-export', key: CH }, 'a plan\'s list on a chronology')
	none({ id: CH, kind: 'ch-export', key: F }, 'another key')
	none({ id: F, kind: 'ch-export', key: F }, 'a plan that is not selected')
	h.s.select([F])
	none({ id: F, kind: 'ch-export', key: F }, 'a chronology\'s list on the selected plan')
	none({ id: CH, kind: 'ch-export', key: CH }, 'the chronology is not the selection')
	h.s.select([CH, B1])
	none({ id: CH, kind: 'ch-export', key: CH }, 'two items selected')
	assert.equal(h.menus.filter((m, j) => j >= k && m !== null).length, 0)
	assert.deepEqual(await opsAfter(h, 0), [])
})

for (const [who, make] of Object.entries(READERS)) {
	test('job 590 AK2 (' + who + '): no export list of the context bar outside editing', async () => {
		const h = await make([plan(), chrono()])
		h.s.select([CH])
		assert.equal(h.s.openSpotMenu({ id: CH, kind: 'ch-export', key: CH, at: [40, 60] }), false)
		assert.equal(h.s.menu, null)
	})
}

test('job 590 AK3: the list\'s entries save the chronology: its CSV, PNG, SVG and the PDF dialog', async () => {
	const h = await open([plan(), bar(), chrono()])
	const saved = []
	h.s.exportPng = (x) => saved.push(['png', x])
	h.s.exportVector = (x, f) => saved.push([f, x])
	h.s.openPdfExport = (x) => saved.push(['pdf', x])
	h.s.select([CH])
	const run = (name) => {
		cb(h).onIntent({ type: 'spotMenu', id: CH, kind: 'ch-export', key: CH, at: [40, 60] })
		const r = h.s.menuAction(name)
		assert.equal(h.s.menu, null, 'the menu closed')
		return r
	}
	assert.equal(run('ch-csv'), true)
	assert.deepEqual(h.files.map((f) => f[0]), ['Q1 - Chronology.csv'])
	run('export-png')
	run('export-svg')
	run('export-pdf')
	assert.deepEqual(saved, [['png', 'selection'], ['svg', 'selection'], ['pdf', 'selection']])
	assert.deepEqual(h.s.selection, [CH], 'the selection is the chronology')
	run('tl-csv')
	assert.equal(h.files.length, 1, 'a plan\'s CSV on a chronology: nothing')
	assert.deepEqual(await opsAfter(h, 0), [], 'never an op')
})

test('job 593 AK7: a Friday typed as the end in the plan\'s table fills the week; table and CSV name that Friday', async () => {
	const { planTableRows } = await import('../../../src/model/timeViews.js')
	const { timelineCsv } = await import('../../../src/model/timelineFrame.js')
	const h = await open([plan(), bar()])
	// what BoardView hands the table as set-field
	const setField = (id, f, v) => h.s?.setPlanField?.(id, f, v) === true
	assert.equal(setField(B1, 'end', '2030-02-08'), true)
	await opsAfter(h, 0)
	assert.equal(live(h, B1).w, 320, 'four whole weeks')
	const e = planTableRows(h.s.timeViewSource(F).model, F).groups[0].entries[0]
	assert.deepEqual([e.start, e.end, e.units], ['2030-01-14', '2030-02-08', 4])
	assert.equal(timelineCsv(h.s.model, F).split('\r\n')[1].split(',')[3], '2030-02-08')
	assert.equal(setField(B1, 'end', '2030-02-08'), false, 'typed again: nothing')
})

test('job 774 F89: the CSV files of a plan and a chronology carry a German name in the German interface', async () => {
	register('knorke', DE)
	try {
		const h = await open([plan(), bar(), chrono()])
		assert.equal(h.s.exportTimelineCsv(F), true)
		assert.equal(h.s.exportChronoCsv(CH), true)
		assert.deepEqual(h.files.map((f) => f[0]), ['Q1 - Projektplan.csv', 'Q1 - Zeitstrahl.csv'])
	} finally {
		unregister('knorke')
	}
})

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 366: "Check diagram" and "Process text" for people who do not
 * edit (viewers, guests of a view link, voters, a frozen board): two entries
 * of the board menu "⋯" for the whole board, as nobody selects there.
 * - AK1 boardMenuItems: check-board and process-text-board on the root after
 *   history, only with ready, without edit and with diagram; the TopBar of a
 *   viewer shows them wide and narrow
 * - AK2 the session in mode view: the window with the text of the board,
 *   edit false, account for accounts only; no new diagram, no note, no apply
 * - AK3 checkBoard: the check of every item; ui.onDiagram follows the model
 * - AK4 the window without edit: its hint, "Copy", no note, preview or apply
 * - AK5 the board view: the flag from ui.onDiagram to the TopBar, the actions to the session
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { BoardSession } from '../../../src/board/BoardSession.js'
import { boardCheckable } from '../../../src/board/checkOffer.js'
import { describeDiagram } from '../../../src/board/processText.js'
import { BOARD_ACTIONS, boardMenuItems } from '../../../src/components/boardMenu.js'
import { icons } from '../../../src/components/icons.js'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { t } from '../../../src/util/l10n.js'
import { FakeClock } from '../sync/fakeClock.mjs'
import { FakeScene, memoryStorage } from './fakes.mjs'
import { useSfc } from '../shell/sfc.mjs'

useSfc()
globalThis.window ??= { _oc_webroot: '' }

const { createSSRApp, h } = await import('vue')
const { renderToString } = await import('vue/server-renderer')
const TopBar = (await import('../../../src/components/TopBar.vue')).default
const ProcessTextDialog = (await import('../../../src/components/ProcessTextDialog.vue')).default

const read = (f) => readFileSync(new URL('../../../' + f, import.meta.url), 'utf8')
const keys = (o) => boardMenuItems(o).filter((e) => e.kind === 'action').map((e) => e.key)

const LEAVE = `Process "Leave request"
1. Start
2. Fill in the request
3. Decision "Enough days left?"
  yes → 4
  no → 5
4. End
5. Reject
  → 4
`
const FLOW_A = 'Flowchart\n1. Start\n2. Write\n3. End\n'
const FLOW_B = 'Flowchart\n1. Start\n2. Read\n3. End\n'
const FLOW_BAD = 'Flowchart\n1. Start\n2. Decision "Ok?"\n  yes → 3\n3. End\n'

test('AK1 the board menu: check-board and process-text-board on the root after history, only ready, without edit, with a diagram', () => {
	const i = BOARD_ACTIONS.indexOf('check-board')
	assert.ok(i > BOARD_ACTIONS.indexOf('history') && BOARD_ACTIONS[i + 1] === 'process-text-board' && i + 1 < BOARD_ACTIONS.indexOf('export-png'))
	const all = boardMenuItems({ ready: true, diagram: true, history: true })
	const k = all.map((e) => e.key)
	assert.deepEqual(k.slice(k.indexOf('history'), k.indexOf('history') + 3), ['history', 'check-board', 'process-text-board'])
	const c = all.find((e) => e.key === 'check-board')
	const p = all.find((e) => e.key === 'process-text-board')
	assert.deepEqual([c.group, c.label, c.icon], ['root', t('knorke', 'Check diagram'), icons.checkDiagram])
	assert.deepEqual([p.group, p.label, p.icon], ['root', t('knorke', 'Process text'), icons.processText])
	for (const o of [{ ready: true, diagram: true, edit: true }, { ready: true }, { ready: false, diagram: true }]) {
		assert.ok(!keys(o).includes('check-board') && !keys(o).includes('process-text-board'), JSON.stringify(o))
	}
	// the order of the menu follows BOARD_ACTIONS
	const got = keys({ ready: true, diagram: true, tags: true, history: true, canEdit: true, templateRight: 'save', shortcuts: true })
	assert.deepEqual(got, BOARD_ACTIONS.filter((x) => got.includes(x)))
})

/**
 * @param {object} props TopBar props
 * @return {Promise<string>} SSR HTML
 */
async function bar(props) {
	return renderToString(createSSRApp({ render: () => h(TopBar, props) }))
}

test('AK1 the TopBar of a viewer with a diagram: both entries wide and narrow; an editor in mode edit has none', async () => {
	const base = { title: 'B', ready: true, participants: [], legal: null }
	for (const narrow of [false, true]) {
		const html = await bar({ ...base, narrow, hasDiagram: true, edit: false })
		assert.match(html, /data-knorke-action="check-board"/, 'narrow ' + narrow)
		assert.match(html, /data-knorke-action="process-text-board"/, 'narrow ' + narrow)
		const edit = await bar({ ...base, narrow, hasDiagram: true, edit: true })
		assert.doesNotMatch(edit, /data-knorke-action="check-board"/)
	}
})

/**
 * A board session with a fake transport (like processText.test.mjs).
 *
 * @param {string} [mode] user | guest
 */
async function open(mode = 'user') {
	const clock = new FakeClock(10000)
	const views = []
	const checks = []
	const diagram = []
	const me = { pid: 'pidalice00000001', name: 'Alice Adler', role: 'owner', guest: mode === 'guest', mod: true, source: 'own' }
	const tr = {
		kind: mode,
		async snapshot() {
			return { proto: 2, epoch: 'k3x9a0b2', now: 1760100000000, rev: 5, minRev: 0, board: { id: 7, title: 'B', role: 'owner', metaRev: 3, meta: {} }, me, items: [] }
		},
		async sync(body) {
			return { rev: body.since, presence: {} }
		},
		async aiState() {
			return {}
		},
	}
	const s = new BoardSession({
		container: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }) },
		mode,
		boardId: 7,
		ui: { onProcessText: (v) => views.push(v), onCheck: (v) => checks.push(v), onDiagram: (x) => diagram.push(x) },
		deps: {
			SceneModel, SceneManager: FakeScene, transport: tr, storage: memoryStorage(), now: clock.now, sleep: clock.sleep, rand: () => 0.5, win: null,
			toast: () => {}, info: () => {},
			ai: { aiState: async () => ({}), startAi: async () => 1, forgetAi: async () => {} },
		},
	})
	await s.open()
	await clock.advance(0)
	return { s, views, checks, diagram }
}

/** Lays out the texts as new diagrams (mode edit), then makes the person a viewer (mode view). */
async function viewerWith(g, ...texts) {
	for (const x of texts) {
		assert.equal(await g.s.processTextOpen(true), true)
		assert.equal(await g.s.processTextApply(x), true)
		g.s.select([])
	}
	g.s.me = { ...g.s.me, role: 'viewer', mod: false }
	g.s.updateMode()
	assert.equal(g.s.clientMode, 'view')
}

test('AK2 a viewer: "Process text" of the whole board with Copy (and Save for accounts), no new diagram, no note, no apply', async () => {
	const g = await open()
	assert.deepEqual(g.diagram, [false], 'an empty board holds no diagram')
	await viewerWith(g, LEAVE)
	assert.equal(g.diagram.at(-1), true, 'ui.onDiagram follows the model')
	assert.equal(await g.s.processTextOpen(true), false, 'no new diagram from a text')
	assert.equal(await g.s.processTextBoard(), true)
	const v = g.views.at(-1)
	assert.deepEqual([v.edit, v.account], [false, true])
	assert.equal(v.start, describeDiagram(g.s.model, g.s.boardIds()))
	assert.match(v.start, /Fill in the request/)
	const n = g.s.model.size
	assert.equal(await g.s.processTextNote(v.start), false, 'no note')
	assert.equal(await g.s.processTextApply(v.start.replace('Reject', 'Deny')), false, 'no apply')
	assert.equal(g.s.model.size, n)
	assert.ok([...g.s.model.ids()].every((id) => g.s.model.get(id).data?.text !== 'Deny'), 'the model is unchanged')
	g.s.destroy()
	// a guest of a view link: no "Save in Files", and saving does nothing
	const q = await open()
	await viewerWith(q, LEAVE)
	// the guest page's session has mode guest (as in processText.test.mjs)
	q.s.mode = 'guest'
	assert.equal(await q.s.processTextBoard(), true)
	assert.equal(q.views.at(-1).account, false)
	assert.equal(await q.s.processTextSave('x'), false)
	q.s.destroy()
})

test('AK3 a viewer checks the whole board: two separate flowcharts without errors; a decision with one exit', async () => {
	const g = await open()
	await viewerWith(g, FLOW_A, FLOW_B)
	assert.equal(await g.s.checkBoard(), true)
	const v = g.checks.at(-1)
	assert.deepEqual(v.ids, g.s.boardIds())
	assert.equal(v.errors, 0, JSON.stringify(v.entries))
	g.s.destroy()
	const b = await open()
	await viewerWith(b, FLOW_A, FLOW_BAD)
	assert.equal(await b.s.checkBoard(), true)
	assert.ok(b.checks.at(-1).entries.some((e) => e.rule === 'decision-exits'), JSON.stringify(b.checks.at(-1).entries))
	b.s.destroy()
})

test('boardCheckable: a node anywhere on the board, notes alone are none', () => {
	const m = new SceneModel()
	m.load([{ id: 'n1', t: 'sticky', x: 0, y: 0, w: 10, h: 10, z: 'a0', data: { text: 'x' }, style: {} }])
	assert.equal(boardCheckable(m), false)
	m.load([
		{ id: 'f1', t: 'frame', x: 0, y: 0, w: 100, h: 100, z: 'a0', data: { title: '' }, style: {} },
		{ id: 's1', t: 'shape', parent: 'f1', x: 10, y: 10, w: 10, h: 10, z: 'a1', data: { kind: 'diamond', text: '' }, style: {} },
	])
	assert.equal(boardCheckable(m), true)
	assert.equal(boardCheckable(null), false)
})

test('AK4 the window without edit: its own hint, Copy, no note, preview or apply; Save only with an account', async () => {
	const html = async (view) => renderToString(createSSRApp({ render: () => h(ProcessTextDialog, { view }) }))
	const view = { open: true, ids: ['a'], start: 'Process\n1. Start\n', preview: null, kind: null, error: null, account: true, edit: false }
	const a = await html(view)
	assert.ok(a.includes(t('knorke', 'What the diagram says, step by step.') + '\n') || a.includes(t('knorke', 'What the diagram says, step by step.') + ' ') || a.includes(t('knorke', 'What the diagram says, step by step.') + '<'))
	assert.ok(!a.includes(t('knorke', 'Change the text and preview it to update the diagram.').slice(0, 20)))
	assert.match(a, /data-knorke-action="process-text-copy"/)
	assert.match(a, /data-knorke-action="process-text-save"/)
	assert.doesNotMatch(a, /data-knorke-action="process-text-(note|preview|apply)"/)
	const guest = await html({ ...view, account: false })
	assert.doesNotMatch(guest, /data-knorke-action="process-text-save"/)
	const edit = await html({ ...view, edit: true })
	assert.match(edit, /data-knorke-action="process-text-note"/)
})

test('AK5 the board view: ui.onDiagram to the TopBar, the two actions to the session', () => {
	const v = read('src/views/BoardView.vue')
	assert.match(v, /onDiagram: \(x\) => \{ boardDiagram\.value = x === true \}/)
	assert.match(v, /:has-diagram="boardDiagram"/)
	assert.match(v, /key === 'check-board'\) \{[^}]*s\.checkBoard\(\)/)
	assert.match(v, /key === 'process-text-board'\) \{\n\t\ts\.processTextBoard\(\)/)
	assert.match(read('src/components/TopBar.vue'), /diagram: props\.hasDiagram/)
})

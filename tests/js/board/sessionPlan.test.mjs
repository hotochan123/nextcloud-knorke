/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/**
 * Factory job 597 (the project plan out of BoardSession, board/sessionPlan.js):
 * nothing visible changes. Written before the move, green on the code of before
 * and after it.
 *
 * - AK1: "Undo" of the notices "Plan extended to …" and "“…” is now a shape"
 *   undoes its step only while that step is the newest own one.
 * - AK2: the ops and their inverse of the typed fields of a bar and a milestone
 *   (setPlanField, also beyond the axis, where the plan grows) and of a new unit
 *   with a locked bar (setTimeline) on the board websiteRelaunch are the ones
 *   of the snapshot beside this file (sessionPlan.snapshot.json, made by the
 *   code before the move; UPDATE_SNAPSHOT=1 writes it anew).
 * - AK3: every plan name the components, applyIntent and menuAction call on
 *   the session is a function of BoardSession, and so is each moved method.
 */
import { after, before, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { BoardSession } from '../../../src/board/BoardSession.js'
import { websiteRelaunch } from '../../../dev/e2e/fixtures/boards6b.mjs'
import { FakeClock } from '../sync/fakeClock.mjs'
import { FakeScene, RoutedModel, memoryStorage } from './fakes.mjs'

const DIR = path.dirname(fileURLToPath(import.meta.url))
const SRC = path.join(DIR, '../../../src')
const SNAPSHOT = path.join(DIR, 'sessionPlan.snapshot.json')
const T0 = 1760100000000
const ALICE = { pid: 'pidalice00000001', name: 'Alice Adler', role: 'owner', guest: false, mod: true, source: 'own' }

/** The methods of the project plan that job 597 moves, in the order of the old block, then the two from elsewhere. */
export const MOVED = Object.freeze([
	'menuTimeline', 'timelineAdd', 'timelineCreate', 'planZoneNow', 'planGrownNotice', 'planTypedGrow', 'planGrowSend', 'timelineKeyAdd',
	'timelineMilestoneMode', 'planHeld', 'planChild', 'planChildPatch', 'planBarInfo', 'planMsDate', 'timelineStep', 'planNudgeNow',
	'setPlanField', 'timeViewSource', 'planRename', 'exportTimelineCsv', 'setTimeline', 'regridTimeline',
	'milestoneAllRows', 'detachBar',
])

before(() => {
	// the same "today" on every run
	mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 10, 12, 0, 0) })
})
after(() => {
	mock.timers.reset()
})

/**
 * @param {string} dir a folder
 * @return {string[]} its .js and .vue files, deep
 */
function sources(dir) {
	return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
		const p = path.join(dir, e.name)
		return e.isDirectory() ? sources(p) : /\.(js|vue)$/.test(e.name) ? [p] : []
	})
}

const PLAN_NAME = '(\\w*(?:[pP]lan|[tT]imeline|[tT]imeView)\\w*|milestoneAllRows|detachBar)'

test('AK3: every plan name the components, applyIntent and menuAction call on the session is a function of BoardSession', () => {
	const names = new Set(MOVED)
	const session = readFileSync(path.join(SRC, 'board/BoardSession.js'), 'utf8')
	// the session's own calls (applyIntent, the move path, menuAction, selectionInfo, …)
	for (const m of session.matchAll(new RegExp('\\bthis\\.' + PLAN_NAME + '\\(', 'g'))) names.add(m[1])
	// the shell's calls
	let shell = 0
	for (const file of sources(SRC)) {
		if (!file.endsWith('.vue') && !file.includes(path.sep + 'shell' + path.sep)) continue
		for (const m of readFileSync(file, 'utf8').matchAll(new RegExp('\\b(?:session|s)\\.' + PLAN_NAME + '\\(', 'g'))) {
			names.add(m[1])
			shell++
		}
	}
	assert.ok(shell >= 2, `the shell's calls were found (${shell})`)
	for (const k of ['timeViewSource', 'setPlanField', 'setTimeline', 'planZoneNow', 'planHeld', 'detachBar']) assert.ok(names.has(k), k)
	for (const k of names) assert.equal(typeof BoardSession.prototype[k], 'function', k)
})

/**
 * @param {{lock?: string}} [o] lock: the text of a bar that someone locked
 * @return {Promise<object>} a session on the board websiteRelaunch; steps: what it committed, infos: what it said
 */
async function open({ lock = null } = {}) {
	const board = websiteRelaunch()
	const clock = new FakeClock(10000)
	const live = new Map(board.items.map((it) => [it.id, structuredClone({ group: null, lock: it.data?.text === lock ? { by: ALICE.pid, name: ALICE.name } : null, ...it })]))
	let rev = 5
	const tr = {
		kind: 'user',
		async snapshot() {
			return { proto: 2, epoch: 'k3x9a0b2', now: T0, rev, minRev: 0, board: { id: 7, title: 'B', role: 'owner', metaRev: 3, meta: {} }, me: ALICE, items: [...live.values()].map((it) => structuredClone(it)) }
		},
		async sync(body) {
			const out = { rev, items: [], removed: [], presence: {} }
			if (body.ops) out.acks = { seq: body.seq, rev: ++rev, res: body.ops.map(() => 'ok') }
			return out
		},
	}
	const infos = []
	const s = new BoardSession({
		container: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }) },
		mode: 'user',
		boardId: 7,
		ui: {},
		deps: { SceneModel: RoutedModel, SceneManager: FakeScene, transport: tr, storage: memoryStorage(), now: clock.now, sleep: clock.sleep, rand: () => 0.5, win: null, toast: () => {}, info: (text, o) => infos.push({ text, ...o }), wall: () => T0 - 10000 + clock.now() },
	})
	await s.open()
	await clock.advance(0)
	const steps = []
	const commit = s.commit
	// every step of the session, as it is sent
	s.commit = function (r, ...rest) {
		steps.push({ ops: structuredClone(r.ops), inverse: structuredClone(r.inverse) })
		return commit.call(this, r, ...rest)
	}
	return { s, clock, steps, infos, F: board.id, model: s.model }
}

/** @return {object} a bar or milestone of the plan by its text */
function child(h, text) {
	for (const id of h.model.childrenOf(h.F)) {
		if (h.model.get(id).data.text === text) return h.model.get(id)
	}
	throw new Error('no child ' + text)
}

/** @return {string} the items of the board as they are now */
const state = (h) => JSON.stringify([...h.model.items.values()].map((it) => structuredClone(it)).sort((a, b) => (a.id < b.id ? -1 : 1)))

/** The steps: [name, h → what the call returned, options of open()]. The axis: 2027-01-04 … 2027-03-28, weeks. */
const STEPS = [
	['setPlanField start', (h) => h.s.setPlanField(child(h, 'Visuelles Design').id, 'start', '2027-02-01')],
	['setPlanField start after the end (the bar moves)', (h) => h.s.setPlanField(child(h, 'Anforderungen').id, 'start', '2027-02-01')],
	['setPlanField end', (h) => h.s.setPlanField(child(h, 'Visuelles Design').id, 'end', '2027-02-26')],
	['setPlanField end the same', (h) => h.s.setPlanField(child(h, 'Visuelles Design').id, 'end', '2027-02-19')],
	['setPlanField duration', (h) => h.s.setPlanField(child(h, 'Wireframes').id, 'duration', '28')],
	['setPlanField duration invalid', (h) => h.s.setPlanField(child(h, 'Wireframes').id, 'duration', '0')],
	['setPlanField progress', (h) => h.s.setPlanField(child(h, 'Nutzertests').id, 'progress', '75')],
	['setPlanField progress emptied', (h) => h.s.setPlanField(child(h, 'Anforderungen').id, 'progress', '')],
	['setPlanField progress above 100', (h) => h.s.setPlanField(child(h, 'Anforderungen').id, 'progress', '101')],
	['setPlanField end beyond the axis (the plan grows)', (h) => h.s.setPlanField(child(h, 'Schulung Redaktion').id, 'end', '2027-04-16')],
	['setPlanField duration beyond the axis (the plan grows)', (h) => h.s.setPlanField(child(h, 'Schulung Redaktion').id, 'duration', '42')],
	['setPlanField start before the axis (the plan starts earlier)', (h) => h.s.setPlanField(child(h, 'Anforderungen').id, 'start', '2026-12-21')],
	['setPlanField end far beyond the axis', (h) => h.s.setPlanField(child(h, 'Schulung Redaktion').id, 'end', '2099-01-01')],
	['setPlanField date of a milestone', (h) => h.s.setPlanField(child(h, 'Design-Freigabe').id, 'date', '2027-02-24')],
	['setPlanField date of a milestone beyond the axis', (h) => h.s.setPlanField(child(h, 'Go-live').id, 'date', '2027-04-07')],
	['setPlanField of a locked bar', (h) => h.s.setPlanField(child(h, 'Wireframes').id, 'duration', '4'), { lock: 'Wireframes' }],
	['setTimeline unit', (h) => h.s.setTimeline(h.F, 'unit', 'month')],
	['setTimeline unit month with a locked bar', (h) => h.s.setTimeline(h.F, 'unit', 'month'), { lock: 'Wireframes' }],
	['setTimeline unit day with a locked bar', (h) => h.s.setTimeline(h.F, 'unit', 'day'), { lock: 'Wireframes' }],
	['setTimeline start with a locked bar', (h) => h.s.setTimeline(h.F, 'start', '2027-01-11'), { lock: 'Wireframes' }],
]

/** @return {Promise<object>} step → {result, steps, infos} */
async function record() {
	const out = {}
	for (const [step, run, o] of STEPS) {
		const h = await open(o)
		const result = run(h)
		await h.clock.advance(0)
		out[step] = JSON.parse(JSON.stringify({
			result,
			steps: h.steps,
			infos: h.infos.map((i) => ({ text: i.text, hook: i.hook ?? null, timeout: i.timeout ?? null, action: i.action?.label ?? null })),
		}))
		h.s.close?.()
	}
	return out
}

test('AK2: ops and inverse of the typed plan fields and of a new unit with a locked bar are the ones of before the move', async () => {
	const now = await record()
	if (process.env.UPDATE_SNAPSHOT === '1') writeFileSync(SNAPSHOT, JSON.stringify(now, null, '\t') + '\n')
	assert.ok(existsSync(SNAPSHOT), 'the snapshot exists')
	const was = JSON.parse(readFileSync(SNAPSHOT, 'utf8'))
	assert.deepEqual(Object.keys(now), Object.keys(was))
	for (const [step, s] of Object.entries(was)) assert.deepEqual(now[step], s, step)
	// the snapshot says something
	assert.equal(Object.keys(was).length, STEPS.length)
	const sent = Object.entries(was).filter(([, s]) => s.steps.length > 0)
	assert.ok(sent.length >= 12, `${sent.length} steps sent ops`)
	for (const [step, s] of Object.entries(was)) {
		assert.equal(s.result === true, s.steps.length === 1, step + ': sent means one step')
		for (const c of s.steps) assert.ok(c.ops.length > 0 && c.inverse.length > 0, step)
	}
	const hooks = (step) => was[step].infos.map((i) => i.hook)
	assert.deepEqual(hooks('setPlanField end beyond the axis (the plan grows)'), ['plan-grown'])
	assert.deepEqual(hooks('setPlanField duration beyond the axis (the plan grows)'), ['plan-grown'])
	assert.deepEqual(hooks('setPlanField start before the axis (the plan starts earlier)'), ['plan-earlier'])
	assert.deepEqual(hooks('setPlanField date of a milestone beyond the axis'), ['plan-grown'])
	assert.deepEqual(hooks('setPlanField end far beyond the axis'), ['tl-outside'])
	assert.ok(was['setPlanField end beyond the axis (the plan grows)'].steps[0].ops.length > 1, 'the plan and the bar in one step')
	assert.equal(was['setPlanField of a locked bar'].result, false)
	// a new unit with a locked bar in the way: a notice and nothing
	const locked = ['setTimeline unit month with a locked bar', 'setTimeline unit day with a locked bar', 'setTimeline start with a locked bar'].map((k) => was[k])
	assert.ok(locked.some((s) => s.result === false && s.steps.length === 0 && s.infos[0]?.hook === 'lane-locked'), 'a locked bar refuses')
	assert.equal(was['setTimeline unit'].result, true)
})

for (const [name, hook, act] of [
	['“Plan extended to …”', 'plan-grown', (h) => h.s.setPlanField(child(h, 'Schulung Redaktion').id, 'end', '2027-04-16')],
	['“Plan now starts on …”', 'plan-earlier', (h) => h.s.setPlanField(child(h, 'Anforderungen').id, 'start', '2026-12-21')],
	['“… is now a shape”', 'plan-detached', (h) => {
		h.s.select([child(h, 'Nutzertests').id])
		return h.s.detachBar()
	}],
]) {
	test(`AK1: "Undo" of ${name} undoes its step while it is the newest own one`, async () => {
		const h = await open()
		const before = state(h)
		assert.equal(act(h), true)
		await h.clock.advance(0)
		assert.notEqual(state(h), before)
		const note = h.infos.at(-1)
		assert.equal(note.hook, hook)
		assert.equal(note.timeout, 8000)
		assert.equal(note.action.label, 'Undo')
		assert.equal(typeof note.text, 'string')
		note.action.onClick()
		await h.clock.advance(0)
		assert.equal(state(h), before, 'the step is undone')
		assert.equal(h.s.undoStack.peek('undo'), null)
		// a second click finds another top of the stack: nothing
		note.action.onClick()
		await h.clock.advance(0)
		assert.equal(state(h), before)
		assert.notEqual(h.s.undoStack.peek('redo'), null, 'the step waits for redo')
		h.s.close?.()
	})

	test(`AK1: "Undo" of ${name} does nothing after a newer own step`, async () => {
		const h = await open()
		assert.equal(act(h), true)
		await h.clock.advance(0)
		const note = h.infos.at(-1)
		assert.equal(note.hook, hook)
		// a newer own step
		assert.equal(h.s.setPlanField(child(h, 'Wireframes').id, 'progress', '55'), true)
		await h.clock.advance(0)
		const after = state(h)
		const top = h.s.undoStack.peek('undo')
		const depth = h.s.undoStack.done.length
		note.action.onClick()
		await h.clock.advance(0)
		assert.equal(state(h), after, 'nothing is undone')
		assert.equal(h.s.undoStack.peek('undo'), top)
		assert.equal(h.s.undoStack.done.length, depth)
		assert.equal(h.s.undoStack.peek('redo'), null)
		h.s.close?.()
	})
}

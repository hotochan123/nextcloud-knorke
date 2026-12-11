/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/**
 * Factory job 597 (the project plan out of BoardSession, board/sessionPlan.js):
 * the host pattern of the new module. The ops of its steps and the notices
 * with "Undo": sessionPlan.test.mjs.
 *
 * - AK4: sessionPlan.js never imports BoardSession.js.
 * - AK5: every name of PLAN_STATE is a field and every name of PLAN_CALLS a
 *   method of the session, and the module uses no other; a method replaced on
 *   the instance after the constructor is the one called; newEdit stays a
 *   field of the session; the selection info, the menu entries, the texts and
 *   the source of the views are the ones of before.
 * - AK6: BoardSession.js keeps only thin methods for the moved ones and is at
 *   least 450 lines shorter.
 * - Risks: the rare paths through the host (a failing download, a refused
 *   zone, events of a chronology among nudged bars, a locked child at the new
 *   grid), one undo step for a series of arrow keys, the milestone mode read
 *   at the call.
 */
import { afterEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { BoardSession } from '../../../src/board/BoardSession.js'
import { PLAN_CALLS, PLAN_SETS, PLAN_STATE, SessionPlan } from '../../../src/board/sessionPlan.js'
import { planEditTexts } from '../../../src/model/planEdit.js'
import { FakeClock } from '../sync/fakeClock.mjs'
import { FakeScene, ID, RoutedModel, memoryStorage } from './fakes.mjs'

const SOURCE = readFileSync(new URL('../../../src/board/sessionPlan.js', import.meta.url), 'utf8')
const SESSION = readFileSync(new URL('../../../src/board/BoardSession.js', import.meta.url), 'utf8')
const T0 = 1760100000000
const ALICE = { pid: 'pidalice00000001', name: 'Alice Adler', role: 'owner', guest: false, mod: true, source: 'own' }
const F = ID('F1')
const B1 = ID('B1')
const B2 = ID('B2')
const M1 = ID('M1')
const C = ID('C1')
const E1 = ID('E1')
const LANES = { l00000001: { o: 'i0', h: 80, t: 'One' }, l00000002: { o: 'i1', h: 80, t: 'Two' } }

/**
 * @param {{lock?: string, old?: boolean}} [o] lock: the id of a locked item; old: the plan of the old grid
 * @return {object[]} a plan of eight weeks with two bars and a milestone, a chronology with an event beside it
 */
function items({ lock = null, old = false } = {}) {
	return [
		{ id: F, t: 'frame', x: 0, y: 0, w: 176 + 8 * 80, h: 64 + 160, r: 0, z: 'a0', parent: null, data: { title: 'Plan', lanes: structuredClone(LANES), tl: { start: '2027-01-04', unit: 'week', ...(old ? {} : { v: 2 }) } }, style: { fill: '#ffffff' } },
		{ id: B1, t: 'shape', x: 176, y: 80, w: 160, h: 48, r: 0, z: 'i1', parent: F, data: { kind: 'tlBar', text: 'B1' }, style: {} },
		{ id: B2, t: 'shape', x: 336, y: 160, w: 160, h: 48, r: 0, z: 'i2', parent: F, data: { kind: 'tlBar', text: 'B2' }, style: {} },
		{ id: M1, t: 'shape', x: 176 + 3.5 * 80 - 11, y: 93, w: 22, h: 22, r: 0, z: 'i3', parent: F, data: { kind: 'tlMilestone', text: 'M1' }, style: {} },
		{ id: C, t: 'frame', x: 0, y: 600, w: 960, h: 360, r: 0, z: 'a1', parent: null, data: { title: 'History', ch: { start: '2016', unit: 'year', scale: 'even' } }, style: { fill: '#ffffff' } },
		{ id: E1, t: 'shape', x: 80, y: 60, w: 184, h: 142, r: 0, z: 'i4', parent: C, data: { kind: 'chEvent', at: '2017', side: 'above', text: 'E1' }, style: {} },
	].map((it) => ({ group: null, lock: it.id === lock ? { by: ALICE.pid, name: ALICE.name } : null, ...it }))
}

async function open(o = {}, deps = {}) {
	const clock = new FakeClock(10000)
	const live = new Map(items(o).map((it) => [it.id, it]))
	let rev = 5
	const sent = []
	const tr = {
		kind: 'user',
		async snapshot() {
			return { proto: 2, epoch: 'k3x9a0b2', now: T0, rev, minRev: 0, board: { id: 7, title: 'B', role: 'owner', metaRev: 3, meta: {} }, me: ALICE, items: [...live.values()].map((it) => structuredClone(it)) }
		},
		async sync(body) {
			const out = { rev, items: [], removed: [], presence: {} }
			if (body.ops) {
				sent.push(...body.ops)
				out.acks = { seq: body.seq, rev: ++rev, res: body.ops.map(() => 'ok') }
			}
			return out
		},
	}
	const seen = []
	const s = new BoardSession({
		container: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }) },
		mode: 'user',
		boardId: 7,
		ui: {},
		deps: { SceneModel: RoutedModel, SceneManager: FakeScene, transport: tr, storage: memoryStorage(), now: clock.now, sleep: clock.sleep, rand: () => 0.5, win: null, toast: () => {}, info: (text, i) => seen.push(i?.hook ?? text), wall: () => T0 - 10000 + clock.now(), ...deps },
	})
	await s.open()
	await clock.advance(0)
	return { s, clock, sent, seen }
}

let h = null
afterEach(() => {
	h?.s.close?.()
	h = null
})

test('AK4: sessionPlan.js never imports BoardSession.js', () => {
	const froms = [...SOURCE.matchAll(/^import[^;]*?from '([^']+)'/gms)].map((m) => m[1])
	assert.ok(froms.length >= 10)
	assert.deepEqual(froms.filter((f) => /BoardSession/.test(f)), [])
	assert.doesNotMatch(SOURCE, /import\(/)
})

test('AK5: the lists name fields and methods of the session, and the module uses exactly these', async () => {
	h = await open()
	for (const k of PLAN_STATE) assert.ok(k in h.s && typeof h.s[k] !== 'function' || k === 'rand', `${k} is a field`)
	for (const k of PLAN_CALLS) assert.equal(typeof h.s[k], 'function', `${k} is a method`)
	for (const k of PLAN_SETS) assert.ok(k in h.s, `${k} is a field`)
	// every use of the host in the module
	const used = new Set([...SOURCE.matchAll(/\bh\.(\w+)\(/g)].map((m) => m[1]))
	used.delete('set')
	assert.deepEqual([...used].sort(), [...PLAN_STATE, ...PLAN_CALLS].sort())
	const code = SOURCE.split('\n').filter((l) => !/^\s*(\/\*\*|\*|\/\/)/.test(l)).join('\n')
	assert.equal([...code.matchAll(/\bh\.(\w+)/g)].length, [...code.matchAll(/\bh\.(\w+)\(/g)].length, 'the host is only ever called')
	const sets = new Set([...SOURCE.matchAll(/\bh\.set\('(\w+)'/g)].map((m) => m[1]))
	assert.deepEqual([...sets].sort(), [...PLAN_SETS].sort())
	assert.equal([...SOURCE.matchAll(/\bh\.set\(/g)].length, [...SOURCE.matchAll(/\bh\.set\('\w+'/g)].length, 'every h.set names its field')
	// a state name is never called with arguments
	for (const k of PLAN_STATE) assert.doesNotMatch(SOURCE, new RegExp('\\bh\\.' + k + '\\([^)]'), k)
	// the module keeps nothing of the session but its host
	assert.deepEqual(Object.keys(h.s.plan), ['h'])
	assert.ok(h.s.plan instanceof SessionPlan)
	// a session without its constructor has it too
	assert.ok(Object.create(BoardSession.prototype).plan instanceof SessionPlan)
})

test('AK5: a method replaced on the session after the constructor is the one the module calls, the model is the one of now', async () => {
	h = await open()
	const seen = []
	h.s.info = (text, o) => seen.push(o?.hook)
	assert.equal(h.s.setPlanField(B1, 'end', '2099-01-01'), false)
	assert.deepEqual(seen, ['tl-outside'])
	const model = h.s.model
	h.s.model = null
	assert.equal(h.s.setTimeline(F, 'unit', 'month'), false)
	assert.equal(h.s.timelineKeyAdd(F, 'tlBar'), null)
	assert.equal(h.s.timeViewSource(F), null)
	assert.equal(h.s.detachBar(), false)
	h.s.model = model
	assert.equal(h.s.setTimeline(F, 'unit', 'month'), true)
})

test('AK5: newEdit is a field of the session after timelineCreate; timeViewSource gives the model, the title and whether the table may be edited', async () => {
	h = await open()
	const nid = h.s.timelineKeyAdd(F, 'tlBar', B1)
	assert.equal(typeof nid, 'string')
	assert.equal(h.s.newEdit?.id, nid)
	assert.equal(h.s.newEdit.key, 'new:' + nid)
	assert.deepEqual(h.s.selection, [nid])
	const v = h.s.timeViewSource(F)
	assert.deepEqual(Object.keys(v), ['model', 'title', 'editable'])
	assert.equal(v.model, h.s.model)
	assert.equal(v.title, 'Plan')
	assert.equal(v.editable, true)
	assert.equal(h.s.timeViewSource(C).title, 'History', 'a chronology too')
	assert.equal(h.s.timeViewSource(B1), null)
	h.s.viewOnly = true
	assert.equal(h.s.timeViewSource(F).editable, false)
})

test('AK5: the selection info keeps its plan keys in their place, the menu entries hand over, the texts are the ones of the scene', async () => {
	h = await open()
	h.s.select([F])
	let info = h.s.selectionInfo()
	const keys = Object.keys(info)
	assert.equal(keys.indexOf('timeline'), keys.indexOf('chItem') + 1)
	assert.equal(keys.indexOf('tlBar'), keys.indexOf('timeline') + 1)
	assert.equal(keys.indexOf('tlMs'), keys.indexOf('tlBar') + 1)
	assert.deepEqual(info.timeline, { id: F, start: '2027-01-04', unit: 'week', locked: false, old: false, msMode: false })
	assert.equal(info.tlBar, null)
	assert.equal(info.tlMs, null)
	// the milestone mode is the session's field, read at the call
	h.s.tlMsMode = F
	assert.equal(h.s.selectionInfo().timeline.msMode, true)
	let ended = 0
	h.s.scene.endMilestoneMode = () => { ended++ }
	h.s.scene.startMilestoneMode = () => true
	assert.equal(h.s.timelineMilestoneMode(F), false, 'a second press ends it')
	assert.equal(ended, 1)
	h.s.tlMsMode = null
	assert.equal(h.s.timelineMilestoneMode(F), true)
	assert.equal(ended, 1)
	h.s.select([B1])
	info = h.s.selectionInfo()
	assert.deepEqual(info.tlBar, { id: B1, start: '2027-01-04', end: '2027-01-15', units: 2, unit: 'week', progress: null })
	assert.equal(info.timeline, null)
	h.s.select([M1])
	assert.deepEqual(h.s.selectionInfo().tlMs, { id: M1, allRows: false, locked: false, date: '2027-01-28' })
	assert.equal(h.s.milestoneAllRows(M1), true)
	assert.equal(h.s.selectionInfo().tlMs.allRows, true)
	// the menu
	h.s.select([F])
	assert.equal(h.s.plan.planMenuAction('tl-unit-month', { id: F }), false)
	assert.equal(h.s.model.get(F).data.tl.unit, 'month')
	assert.equal(h.s.plan.planMenuAction('tl-bar', { id: F, world: { x: 300, y: 100 }, cell: null }), true, 'the editor of the new bar takes the focus')
	assert.equal(h.s.model.get(h.s.selection[0]).data.kind, 'tlBar')
	assert.equal(h.s.plan.planMenuAction('ch-event', { id: F, world: null }), false)
	assert.deepEqual(h.s.menuTimeline({ id: F }), {})
	h.s.select([F])
	assert.deepEqual(h.s.menuTimeline({ id: F }), { timeline: { locked: false } })
	// the texts
	const T = h.s.plan.planTexts()
	assert.deepEqual(Object.keys(T), ['view', 'edit'])
	assert.deepEqual(Object.keys(T.view), ['today', 'week'])
	assert.equal(planEditTexts().grown, T.edit.grown)
	assert.equal(typeof planEditTexts().count('week', 2), 'string')
	assert.deepEqual(Object.keys(planEditTexts()).sort(), Object.keys(T.edit).sort())
})

test('risk: a failing download says so (actionFailed), a working one gets the file', async () => {
	const files = []
	h = await open({}, { download: (name, text) => { files.push([name, text.split('\n')[0]]) } })
	assert.equal(h.s.exportTimelineCsv(F), true)
	assert.equal(files.length, 1)
	assert.match(files[0][0], /Project plan\.csv$/)
	const failed = []
	h.s.actionFailed = (e) => failed.push(e.message)
	h.s.download = () => { throw new Error('no disk') }
	assert.equal(h.s.exportTimelineCsv(F), false)
	assert.deepEqual(failed, ['no disk'])
	assert.equal(h.s.exportTimelineCsv(B1), false)
})

test('risk: a refused zone shows the stored place again (flushVisible) and sends nothing', async () => {
	h = await open({ lock: F })
	const flushed = []
	h.s.flushVisible = (ids) => flushed.push([...ids])
	const c = h.s.model.get(B1)
	assert.equal(h.s.planZoneNow({ id: B1, plan: F, side: 'end', kind: 'tlBar', box: { x: 900, y: 80, w: 160, h: 48 }, origin: { x: c.x, y: c.y, parent: F } }), false)
	assert.deepEqual(flushed, [[B1]])
	await h.clock.advance(0)
	assert.deepEqual(h.sent, [])
})

test('risk: an arrow key on a bar together with an event of a chronology moves both in one step; a series is one undo step', async () => {
	h = await open()
	const before = JSON.stringify([h.s.model.get(B1), h.s.model.get(E1)])
	const origin = () => new Map([B1, E1].map((id) => [id, { x: h.s.model.get(id).x, y: h.s.model.get(id).y, parent: h.s.model.get(id).parent }]))
	h.s.select([B1, E1])
	for (let k = 0; k < 3; k++) assert.equal(h.s.planNudgeNow({ ids: [B1, E1], ux: 1, uy: 0, origin: origin() }), true)
	assert.equal(h.s.model.get(B1).x, 176 + 3 * 80)
	assert.equal(h.s.model.get(E1).data.at, '2020')
	assert.equal(h.s.undoStack.done.length, 1, 'one undo step for the series')
	await h.s.undo()
	await h.clock.advance(0)
	assert.equal(JSON.stringify([h.s.model.get(B1), h.s.model.get(E1)]), before)
	// ← → on one bar: three keys, one step (timelineStep sends each on its own)
	assert.equal(h.s.timelineStep(B1, 1, false), true)
	assert.equal(h.s.model.get(B1).x, 256)
})

test('risk: a bar of a locked plan refuses the keys with the notice of the chronology; a locked child refuses the new grid', async () => {
	h = await open({ lock: F })
	assert.deepEqual(h.s.planHeld([B1, E1]), [B1])
	assert.equal(h.s.planNudgeNow({ ids: [B1], ux: 1, uy: 0, origin: new Map() }), false)
	assert.deepEqual(h.seen, ['ch-locked'])
	h.s.close?.()
	h = await open({ lock: B2, old: true })
	assert.equal(h.s.regridTimeline(F), false)
	assert.deepEqual(h.seen, ['lane-locked'])
	await h.clock.advance(0)
	assert.deepEqual(h.sent, [])
})

test('AK6: BoardSession keeps one thin method per moved one and is at least 450 lines shorter than before', () => {
	const own = ['constructor', 'planTexts', 'planInfo', 'planMenuAction', 'undoNotice']
	const moved = [...SOURCE.matchAll(/^\t(?:async )?(\w+)\(.*\) \{$/gm)].map((m) => m[1]).filter((k) => !own.includes(k))
	assert.equal(moved.length, 24)
	// (job 609) and undoNotice, which the chronology's notice of a grown line calls through its host
	assert.equal([...SESSION.matchAll(/^\t\treturn this\.plan\.\w+\(.*\)$/gm)].length, 25)
	for (const k of moved) {
		const m = SESSION.match(new RegExp('^\\t' + k + '\\((.*)\\) \\{\\n\\t\\treturn this\\.plan\\.' + k + '\\((.*)\\)\\n\\t\\}$', 'm'))
		assert.ok(m, `${k} hands over`)
		// the same parameters with the same defaults as the method of the module
		assert.equal(m[1], SOURCE.match(new RegExp('^\\t(?:async )?' + k + '\\((.*)\\) \\{$', 'm'))[1], k)
		assert.equal(m[2], m[1].split(',').map((p) => p.split('=')[0].trim()).join(', '), k)
	}
	// 10780 lines before job 597
	assert.ok(SESSION.split('\n').length - 1 <= 10780 - 450, `${SESSION.split('\n').length - 1} lines`)
	// one notice with "Undo" for both
	assert.equal([...SOURCE.matchAll(/timeout: 8000/g)].length, 1)
	assert.equal([...SOURCE.matchAll(/this\.undoNotice\(/g)].length, 2)
})

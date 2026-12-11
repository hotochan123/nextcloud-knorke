/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 599 (the drag rules of project plan and chronology out of SceneManager, TimeDragRules.js):
 * - AK1 what stats() says (timeBadge, planZones, chronoZone, chronoStop, chronos) and the renderer calls
 *   setPlanZones / setTablePreview / setTimeBadge, in their order, while a bar is dropped on the end zone, a bar
 *   is dragged into a taken row, an event is dragged onto "Extend line", bars or events with a note stop at the
 *   edges, and Esc ends a drag, are the ones of the snapshot beside this file (timeDragRules.snapshot.json, made
 *   by the code before the move; UPDATE_SNAPSHOT=1 writes it anew)
 * - AK2 Tab and Shift+Tab through a plan and a chronology (in the same snapshot)
 * - AK4 a move at the same place tells the renderer no zone again
 */
import { test, describe, afterEach, beforeEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { callsOf, rcalls, setupScene } from './sceneHarness.mjs'
import { autumn1989 } from '../../../dev/e2e/fixtures/boards6b.mjs'
import { dateLanguage, setDateLanguage } from '../../../src/model/timeFormat.js'

const DIR = path.dirname(fileURLToPath(import.meta.url))
const SNAPSHOT = path.join(DIR, 'timeDragRules.snapshot.json')

const F = '01JA00000000000000000000F1'
const A = '01JA00000000000000000000B1'
const B = '01JA00000000000000000000B2'
const M = '01JA00000000000000000000M1'
const N = '01JA00000000000000000000N1'
const L = ['l00000001', 'l00000002', 'l00000003']
const ROWS = ['Plan', 'Build', 'Launch']

/** A Z1 plan at (100, 100): head 176 (x0 276), axis 64, three rows of 80 (y 164–404), eight weeks from 2027-01-04 (end 916). */
const plan = (o = {}) => ({
	id: F, t: 'frame', x: 100, y: 100, w: 176 + 8 * 80, h: 64 + 3 * 80, r: 0, z: 'a0', parent: null,
	data: { title: 'Plan', lanes: Object.fromEntries(L.map((k, i) => [k, { o: 'i' + i, h: 80, t: ROWS[i] }])), tl: { start: '2027-01-04', unit: 'week', v: 2 } },
	style: { fill: '#ffffff' }, ...o,
})
/** A bar of three weeks in row 1 from unit 5: world (676, 180) 240 × 48, its right edge on the end (916). */
const bar = (id = A, o = {}) => ({ id, t: 'shape', x: 176 + 5 * 80, y: 64 + 16, w: 240, h: 48, r: 0, z: id === A ? 'b1' : 'b2', parent: F, data: { kind: 'tlBar', text: 'Tests', progress: 40 }, style: {}, ...o })
/** A milestone in the middle of unit 7 of row 2: its centre (876, 284). */
const ms = () => ({ id: M, t: 'shape', x: 176 + 7 * 80 + 29, y: 64 + 80 + 29, w: 22, h: 22, r: 0, z: 'm1', parent: F, data: { kind: 'tlMilestone', text: 'Go-live' }, style: {} })
const sticky = (x, y) => ({ id: N, t: 'sticky', x, y, w: 100, h: 100, r: 0, z: 'n1', parent: null, data: { text: 'n' }, style: {} })

/** "Herbst 1989" at (100, 300) in the world: its frame and children. */
function autumnAt() {
	const a = autumn1989()
	return { id: a.id, items: structuredClone(a.items).map((i) => (i.id === a.id ? { ...i, x: 100, y: 300 } : i)) }
}

const WATCHED = ['setPlanZones', 'setTablePreview', 'setTimeBadge']

let h = null
let lang
let seen = 0
beforeEach(() => {
	lang = dateLanguage()
	setDateLanguage('en')
	// a fixed "today": the chronologies' today line and the dates of a zone
	mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-07T12:00:00') })
})
afterEach(() => {
	h?.restore()
	h = null
	setDateLanguage(lang)
	mock.timers.reset()
})

function setup(items) {
	h = setupScene(items)
	h.frame()
	seen = rcalls.length
	return h
}
const plain = (v) => JSON.parse(JSON.stringify(v ?? null))
/** One step of a trace: what stats() says after a frame, the watched renderer calls since the last step, and extra() read then. */
function step(name, extra = () => ({})) {
	h.frame()
	const st = h.scene.stats()
	const calls = rcalls.slice(seen).filter((c) => WATCHED.includes(c[0]))
	seen = rcalls.length
	return plain({ step: name, timeBadge: st.timeBadge, planZones: st.planZones, chronoZone: st.chronoZone, chronoStop: st.chronoStop, calls, ...extra() })
}
const move = (x, y, props) => h.pointer('pointermove', x, y, props)
const box = (id) => {
	const a = h.model.abs(id)
	return [a.x, a.y, a.w, a.h]
}
const byText = (text) => [...h.model.ids()].map((id) => h.model.get(id)).find((i) => i.data?.text === text)
const intents = () => h.intents().filter((i) => i.type !== 'select')

/** Scenario (a) up to the hot zone; returns the trace and the zone's centre. */
function barToEndZone() {
	setup([plan(), bar()])
	const out = []
	h.pointer('pointerdown', 900, 204)
	move(910, 204)
	move(920, 204)
	out.push(step('bar dragged past the end'))
	const z = callsOf('setPlanZones').at(-1)[0].zones[0]
	const at = [z.x + z.w / 2, z.y + z.h / 2]
	move(at[0], at[1])
	out.push(step('pointer on the end zone'))
	return { out, at }
}

const scenarios = {
	'a: a bar dropped on the end zone'() {
		const { out, at } = barToEndZone()
		h.pointer('pointerup', at[0], at[1])
		out.push(step('released on the zone', () => ({ intents: intents(), bar: box(A) })))
		return out
	},
	'b: a bar dragged into a taken row'() {
		setup([plan(), bar(A, { x: 176 + 80 }), bar(B, { x: 176 + 160, y: 64 + 80 + 16 })])
		const out = []
		h.pointer('pointerdown', 450, 284)
		move(460, 284)
		move(450, 204)
		out.push(step('B over A in row 1', () => ({ a: box(A), b: box(B) })))
		move(450, 204)
		out.push(step('the same place again'))
		move(450, 284)
		out.push(step('back in row 2', () => ({ a: box(A), b: box(B) })))
		move(450, 204)
		h.pointer('pointerup', 450, 204)
		out.push(step('released in row 1', () => ({ intents: intents() })))
		return out
	},
	'c: an event dragged onto "Extend line"'() {
		const b = autumnAt()
		setup(b.items)
		const bt = byText('Brandenburger Tor')
		const a0 = h.model.abs(bt.id)
		const x = a0.x + a0.w - 60
		const y = a0.y + a0.h - 30
		const out = []
		h.pointer('pointerdown', x, y)
		move(x + 10, y)
		move(x + 300, y + 200)
		out.push(step('stopped at the end of the line', () => ({ event: box(bt.id) })))
		const r = h.scene.stats().chronoZone.rect
		move(r.x + r.w / 2, r.y + r.h / 2)
		out.push(step('pointer on "Extend line"'))
		h.pointer('pointerup', r.x + r.w / 2, r.y + r.h / 2)
		out.push(step('released on the zone', () => ({ intents: intents().map((i) => ({ ...i, id: i.id === bt.id ? 'event' : i.id })) })))
		return out
	},
	'd: two bars and a note stop at the edges'() {
		setup([plan(), bar(A, { x: 176 + 80 }), bar(B, { x: 176 + 160, y: 64 + 80 + 16 }), sticky(100, 500)])
		h.scene.setSelection([A, B, N])
		h.frame()
		const out = []
		const all = () => ({ a: box(A), b: box(B), n: box(N) })
		h.pointer('pointerdown', 436, 204)
		move(446, 204)
		move(436 + 900, 204)
		out.push(step('far right', all))
		move(436 - 900, 204)
		out.push(step('far left', all))
		move(436, 204 + 900)
		out.push(step('far below', all))
		h.pointer('pointerup', 436, 204 + 900)
		out.push(step('released', () => ({ intents: intents() })))
		return out
	},
	'e: two events and a note stop at the end of the line'() {
		const b = autumnAt()
		setup([...b.items, sticky(100, 60)])
		const e1 = byText('Brandenburger Tor')
		const e2 = byText('Mauerfall') ?? [...h.model.ids()].map((id) => h.model.get(id)).find((i) => i.data?.kind === 'chEvent' && i.id !== e1.id)
		h.scene.setSelection([e1.id, e2.id, N])
		h.frame()
		const a0 = h.model.abs(e1.id)
		const x = a0.x + a0.w - 60
		const y = a0.y + a0.h - 30
		const out = []
		const all = () => ({ e1: box(e1.id), e2: box(e2.id), n: box(N) })
		out.push(step('before', all))
		h.pointer('pointerdown', x, y)
		move(x + 10, y)
		move(x + 700, y + 150)
		out.push(step('far right and below', all))
		move(x - 200, y)
		out.push(step('to the left', all))
		h.pointer('pointerup', x - 200, y)
		out.push(step('released', () => ({ moves: h.intents('move').length })))
		return out
	},
	'f: Esc while the end zone is hot'() {
		const { out } = barToEndZone()
		h.key('Escape')
		out.push(step('Esc', () => ({ intents: intents(), bar: box(A) })))
		return out
	},
	'g: Tab through a plan'() {
		setup([plan(), bar(A, { x: 176 + 80 }), bar(B, { x: 176 + 160, y: 64 + 80 + 16 }), ms()])
		h.scene.setSelection([F])
		h.focusCanvas()
		const out = []
		for (const shiftKey of [false, false, false, false, true, true, true, true]) {
			h.key('Tab', { shiftKey })
			h.frame()
			out.push({ key: shiftKey ? 'Shift+Tab' : 'Tab', selection: h.scene.getSelection() })
		}
		return out
	},
	'h: Tab through a chronology'() {
		const b = autumnAt()
		setup(b.items)
		h.scene.setSelection([b.id])
		h.focusCanvas()
		const name = (id) => (id === b.id ? 'chronology' : h.model.get(id)?.data?.text || h.model.get(id)?.data?.kind)
		const kids = h.model.childrenOf(b.id).length
		const out = []
		for (let i = 0; i < kids + 1; i++) {
			h.key('Tab')
			h.frame()
			out.push({ key: 'Tab', selection: h.scene.getSelection().map(name) })
		}
		h.scene.setSelection([b.id])
		for (let i = 0; i < 2; i++) {
			h.key('Tab', { shiftKey: true })
			h.frame()
			out.push({ key: 'Shift+Tab', selection: h.scene.getSelection().map(name) })
		}
		return out
	},
	'j: Tab from a locked plan goes on as usual'() {
		setup([plan({ lock: { by: 'u1', at: 1 } }), bar(), ms(), sticky(100, 500)])
		h.scene.setSelection([F])
		h.focusCanvas()
		const out = []
		for (let i = 0; i < 3; i++) {
			h.key('Tab')
			h.frame()
			out.push({ key: 'Tab', selection: h.scene.getSelection() })
		}
		return out
	},
	'i: stats().chronos'() {
		const b = autumnAt()
		setup(b.items)
		const names = new Map([...h.model.ids()].map((id, i) => [id, 'item' + i]))
		return plain(h.scene.stats().chronos.map((c) => ({ ...c, id: 'chronology', anchors: c.anchors.map((a) => ({ ...a, id: names.get(a.id) })) })))
	},
}

test('AK1, AK2: the traces of the drags and of Tab are the ones of before the move', () => {
	const now = {}
	for (const [name, run] of Object.entries(scenarios)) {
		now[name] = run()
		h?.restore()
		h = null
	}
	if (process.env.UPDATE_SNAPSHOT === '1') writeFileSync(SNAPSHOT, JSON.stringify(now, null, '\t') + '\n')
	assert.ok(existsSync(SNAPSHOT), 'the snapshot exists')
	assert.deepEqual(now, JSON.parse(readFileSync(SNAPSHOT, 'utf8')))
})

describe('job 599: the traces say something', () => {
	const snap = () => JSON.parse(readFileSync(SNAPSHOT, 'utf8'))
	const names = (steps) => steps.flatMap((s) => s.calls.map((c) => c[0]))

	test('AK1 the end zone gets hot, the release gives planZone; Esc gives nothing and takes zones and badge away', () => {
		const a = snap()['a: a bar dropped on the end zone']
		assert.deepEqual(a[0].planZones, { sides: ['end'], hot: null, n: 0 })
		assert.equal(a[1].planZones.hot, 'end')
		assert.equal(a[1].timeBadge, 'Release: plan +1 week')
		assert.deepEqual(a[2].intents.map((i) => i.type), ['planZone'])
		assert.equal(a[2].timeBadge, null)
		assert.deepEqual(a[2].calls.at(-1), ['setTimeBadge', null])
		const f = snap()['f: Esc while the end zone is hot'].at(-1)
		assert.deepEqual([f.intents, f.planZones, f.timeBadge], [[], null, null])
		assert.deepEqual(f.calls.map((c) => c[0]), ['setPlanZones', 'setTimeBadge'])
	})

	test('AK1 a taken row shows its lanes through setTablePreview, the badge names the lane', () => {
		const b = snap()['b: a bar dragged into a taken row']
		assert.ok(names([b[0]]).includes('setTablePreview'))
		assert.match(b[0].timeBadge, /lane 2/)
		assert.deepEqual(b[1].calls, [], 'AK4: the same place tells the renderer nothing')
		assert.deepEqual(b[2].calls.find((c) => c[0] === 'setTablePreview'), ['setTablePreview', F, null])
	})

	test('AK1 "Extend line" shows, gets hot and gives chronoZone', () => {
		const c = snap()['c: an event dragged onto "Extend line"']
		assert.equal(c[0].chronoStop, '1989-12-31')
		assert.equal(c[0].chronoZone.hot, false)
		assert.equal(c[1].chronoZone.hot, true)
		assert.equal(c[1].timeBadge, 'Release: line +1 month')
		assert.deepEqual(c[2].intents.map((i) => i.type), ['chronoZone'])
	})

	test('AK1 a selection with bars stops at the end, the start and the last row; one with events at the end of the line', () => {
		const d = snap()['d: two bars and a note stop at the edges']
		assert.equal(d[0].b[0] + d[0].b[2], 916, 'B ends at the end')
		assert.equal(d[1].a[0], 276, 'A starts at x0')
		assert.equal(d[2].b[1] + d[2].b[3], 404, 'B in the last row')
		assert.equal(d[2].n[0] - d[2].a[0], 100 - 356, 'the note by the same shift')
		const e = snap()['e: two events and a note stop at the end of the line']
		assert.equal(e[1].e1[1], e[0].e1[1], 'an event stays on its line')
		assert.equal(e[1].e1[0] - e[0].e1[0], e[1].e2[0] - e[0].e2[0], 'both by the same shift')
		assert.ok(e[1].e1[0] - e[0].e1[0] < 700, 'stopped before the pointer')
		assert.ok(e[1].n[0] - e[0].n[0] > 600 && e[1].n[1] > e[0].n[1], 'the note follows the pointer')
	})

	test('AK2 Tab walks the bars and milestones of a plan and stops after the last; a locked plan has the general order', () => {
		const g = snap()['g: Tab through a plan'].map((s) => s.selection)
		assert.deepEqual(g.slice(0, 3).map((s) => s.length), [1, 1, 1])
		assert.deepEqual(new Set(g.slice(0, 3).flat()), new Set([A, B, M]))
		assert.deepEqual(g[4], g[1], 'Shift+Tab goes back')
		const j = snap()['j: Tab from a locked plan goes on as usual'].map((x) => x.selection)
		assert.deepEqual(j.map((x) => x.length), [1, 1, 1], 'the general order of Tab')
	})

	test('AK4 a second move at the same place tells the renderer no zone again (plan and chronology)', () => {
		const { at } = barToEndZone()
		let n = callsOf('setPlanZones').length
		move(at[0], at[1])
		h.frame()
		assert.equal(callsOf('setPlanZones').length, n)
		h.restore()
		const b = autumnAt()
		setup(b.items)
		const a0 = h.model.abs(byText('Brandenburger Tor').id)
		h.pointer('pointerdown', a0.x + a0.w - 60, a0.y + a0.h - 30)
		move(a0.x + a0.w - 50, a0.y + a0.h - 30)
		move(a0.x + a0.w + 240, a0.y + a0.h - 30)
		h.frame()
		n = callsOf('setPlanZones').length
		assert.ok(n > 0)
		move(a0.x + a0.w + 240, a0.y + a0.h - 30)
		h.frame()
		assert.equal(callsOf('setPlanZones').length, n)
	})
})

describe('job 599 AK3: the rules live in TimeDragRules.js', () => {
	const SRC = path.join(DIR, '../../../src/scene')
	const MOVED = ['laneStep', 'setLanePrev', 'planZoneStep', 'chronoZoneStep', 'planKids', 'chronoKids', 'planOfSelection', 'planKeysHeld', 'planTab',
		'chronoOfSelection', 'chronoTab', 'isPlanBar', 'syncTimeBadge', 'hoverBadge', 'chronoStats']

	test('SceneManager has none of the moved private methods left; the module has each', async () => {
		const scene = readFileSync(path.join(SRC, 'SceneManager.js'), 'utf8')
		const { TimeDragRules } = await import('../../../src/scene/TimeDragRules.js')
		for (const name of MOVED) {
			assert.ok(!scene.includes('#' + name + '('), '#' + name + ' is gone from SceneManager')
			assert.equal(typeof TimeDragRules.prototype[name], 'function', name)
		}
		assert.equal(typeof TimeDragRules.prototype.dragShift, 'function')
	})

	test('TimeDragRules.js does not import SceneManager and tells the renderer of zones only after the one comparison', () => {
		const rules = readFileSync(path.join(SRC, 'TimeDragRules.js'), 'utf8')
		assert.ok(!/from '[^']*SceneManager(\.js)?'/.test(rules))
		const lines = rules.split('\n')
		const calls = lines.map((l, i) => (l.includes('renderer.setPlanZones(') ? i : -1)).filter((i) => i >= 0)
		assert.equal(calls.length, 2, 'one call per zone step')
		for (const i of calls) assert.match(lines[i - 1], /if \(!sameZones\(cur, next, /)
		assert.equal(rules.split('function sameZones(').length, 2)
	})

	test('Risk: after destroy() the badge is gone and a late ghost of the plan controller tells the renderer nothing', () => {
		barToEndZone()
		assert.equal(h.scene.stats().timeBadge, 'Release: plan +1 week')
		const n = callsOf('setTimeBadge').length
		h.scene.destroy()
		assert.equal(h.scene.stats().timeBadge, null)
		assert.equal(callsOf('setTimeBadge').length, n)
	})

	test('Risk: a loose bar over the rows of a plan snaps to its units (the other branch), a rotated bar of a plan moves freely', () => {
		setup([plan(), bar(A, { parent: null, x: 300, y: 500, w: 80 })])
		h.pointer('pointerdown', 340, 524)
		move(350, 524)
		move(340 + 131, 524 - 320)
		h.frame()
		assert.equal((h.model.abs(A).x - 276) % 80, 0, 'on a unit line of the plan')
		assert.equal(h.scene.stats().planZones, null, 'no zones for a bar that is not in the plan')
		h.pointer('pointerup', 340 + 131, 524 - 320)
		h.restore()
		setup([plan(), bar(A, { x: 176 + 80, r: 30 })])
		h.pointer('pointerdown', 476, 204)
		move(486, 204)
		move(476 + 2000, 204)
		h.frame()
		assert.ok(h.model.abs(A).x > 916, 'not stopped at the end')
		assert.equal(h.scene.stats().planZones, null)
	})
})

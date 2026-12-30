/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/**
 * Factory job 596 (the chronology out of BoardSession, board/sessionChrono.js):
 * the host pattern of the new module. The ops of its steps: sessionChrono.test.mjs.
 *
 * - AK4: sessionChrono.js never imports BoardSession.js.
 * - AK5: every name of CHRONO_STATE is a field and every name of CHRONO_CALLS a
 *   method of the session, and the module uses no other; a method replaced on
 *   the instance after the constructor is the one called; newEdit, chronoBack
 *   and the selection stay fields of the session; a session destroyed while a
 *   picture is read sends nothing and says nothing.
 * - AK6: BoardSession.js keeps only thin methods for the moved ones.
 */
import { afterEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { BoardSession } from '../../../src/board/BoardSession.js'
import { CHRONO_CALLS, CHRONO_SETS, CHRONO_STATE, SessionChrono } from '../../../src/board/sessionChrono.js'
import { FakeClock } from '../sync/fakeClock.mjs'
import { FakeScene, ID, RoutedModel, memoryStorage } from './fakes.mjs'

const SOURCE = readFileSync(new URL('../../../src/board/sessionChrono.js', import.meta.url), 'utf8')
const SESSION = readFileSync(new URL('../../../src/board/BoardSession.js', import.meta.url), 'utf8')
const T0 = 1760100000000
const ALICE = { pid: 'pidalice00000001', name: 'Alice Adler', role: 'owner', guest: false, mod: true, source: 'own' }
const F = ID('F1')
const E1 = ID('E1')

function items() {
	return [
		{ id: F, t: 'frame', x: 0, y: 0, w: 960, h: 360, r: 0, z: 'a0', parent: null, data: { title: 'History', ch: { start: '2016', unit: 'year', scale: 'even' } }, style: { fill: '#ffffff' }, group: null, lock: null },
		{ id: E1, t: 'shape', x: 80, y: 60, w: 184, h: 142, r: 0, z: 'i1', parent: F, data: { kind: 'chEvent', at: '2017', side: 'above', text: 'E1' }, style: {}, group: null, lock: null },
	]
}

async function open() {
	const clock = new FakeClock(10000)
	const live = new Map(items().map((it) => [it.id, it]))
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
	const s = new BoardSession({
		container: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }) },
		mode: 'user',
		boardId: 7,
		ui: {},
		deps: { SceneModel: RoutedModel, SceneManager: FakeScene, transport: tr, storage: memoryStorage(), now: clock.now, sleep: clock.sleep, rand: () => 0.5, win: null, toast: () => {}, info: () => {}, wall: () => T0 - 10000 + clock.now() },
	})
	await s.open()
	await clock.advance(0)
	return { s, clock, sent }
}

let h = null
afterEach(() => {
	h?.s.close?.()
	h = null
})

test('AK4: sessionChrono.js never imports BoardSession.js', () => {
	const froms = [...SOURCE.matchAll(/^import[^;]*?from '([^']+)'/gms)].map((m) => m[1])
	assert.ok(froms.length >= 10)
	assert.deepEqual(froms.filter((f) => /BoardSession/.test(f)), [])
	assert.doesNotMatch(SOURCE, /import\(/)
})

test('AK5: the lists name fields and methods of the session, and the module uses exactly these', async () => {
	h = await open()
	for (const k of CHRONO_STATE) assert.ok(k in h.s && typeof h.s[k] !== 'function' || k === 'rand', `${k} is a field`)
	assert.equal(typeof h.s.rand, 'function', 'rand is a field that holds a function')
	for (const k of CHRONO_CALLS) assert.equal(typeof h.s[k], 'function', `${k} is a method`)
	for (const k of CHRONO_SETS) assert.ok(k in h.s, `${k} is a field`)
	// every use of the host in the module
	const used = new Set([...SOURCE.matchAll(/\bh\.(\w+)\(/g)].map((m) => m[1]))
	used.delete('set')
	assert.deepEqual([...used].sort(), [...CHRONO_STATE, ...CHRONO_CALLS].sort())
	const sets = new Set([...SOURCE.matchAll(/\bh\.set\('(\w+)'/g)].map((m) => m[1]))
	assert.deepEqual([...sets].sort(), [...CHRONO_SETS].sort())
	assert.equal([...SOURCE.matchAll(/\bh\.set\(/g)].length, [...SOURCE.matchAll(/\bh\.set\('\w+'/g)].length, 'every h.set names its field')
	// a state name is never called with arguments, a method is never read as a field
	for (const k of CHRONO_STATE) assert.doesNotMatch(SOURCE, new RegExp('\\bh\\.' + k + '\\([^)]'), k)
	// the module keeps nothing of the session but its host
	assert.deepEqual(Object.keys(h.s.chrono), ['h'])
	assert.ok(h.s.chrono instanceof SessionChrono)
})

test('AK5: a method replaced on the session after the constructor is the one the module calls', async () => {
	h = await open()
	const seen = []
	h.s.info = (text, o) => seen.push(o?.hook)
	assert.equal(h.s.chronoRefused('long'), false)
	assert.equal(h.s.chronoEdit(E1, 'src', 'x'.repeat(5000)), false, 'too long: refused with a notice')
	assert.deepEqual(seen, ['ch-long', 'ch-src-long'])
	// and the model of the session now, not the one of the constructor
	const model = h.s.model
	h.s.model = null
	assert.equal(h.s.chronoFit(F), false)
	assert.equal(h.s.chronoCreate(F, 'chEvent', { at: '2020' }), null)
	h.s.model = model
	assert.equal(typeof h.s.chronoCreate(F, 'chEvent', { at: '2020' }), 'string')
})

test('AK5: newEdit, chronoBack and the selection stay fields of the session', async () => {
	h = await open()
	const nid = h.s.chronoCreate(F, 'chEvent', { at: '2020' })
	assert.equal(h.s.newEdit?.id, nid)
	assert.equal(h.s.newEdit.key, 'new:' + nid)
	await h.clock.advance(0)
	const sc = h.s.scene
	sc.getViewport = () => ({ x: 0, y: 0, w: 1280, h: 800 })
	sc.followTo = (c) => { sc.camera = { ...c } }
	assert.equal(h.s.chronoBack, null)
	assert.equal(h.s.chronoPick(E1), true)
	assert.equal(h.s.chronoBack?.id, E1)
	assert.deepEqual(h.s.selection, [E1])
	assert.equal(h.s.selectionInfo().chItem?.id, E1, 'the context bar shows the event of the jump')
	assert.equal(h.s.chronoBackNow(), true)
	assert.equal(h.s.chronoBack, null)
	assert.equal(h.s.chronoBackNow(), false)
})

test('AK5: the selection info keeps its chronology keys in their place, the menu entries hand over', async () => {
	h = await open()
	h.s.select([F])
	const info = h.s.selectionInfo()
	const keys = Object.keys(info)
	assert.equal(keys.indexOf('chItem'), keys.indexOf('chrono') + 1)
	assert.equal(keys.indexOf('timeline'), keys.indexOf('chItem') + 1)
	assert.equal(info.chrono.id, F)
	assert.equal(info.chrono.scale, 'even')
	assert.equal(info.chItem, null)
	assert.equal(h.s.chrono.chronoMenuAction('ch-log', { id: F, world: null }), false)
	assert.equal(h.s.model.get(F).data.ch.scale, 'log')
	assert.equal(h.s.chrono.chronoMenuAction('ch-event', { id: F, world: { x: 400, y: 100 } }), true, 'the editor of the new event takes the focus')
	assert.equal(h.s.chrono.chronoMenuAction('tl-bar', { id: F, world: null }), false)
	assert.equal(typeof h.s.chrono.chronoTexts().extendLine, 'string')
})

test('AK5: a session destroyed while a picture is read says and sends nothing', async () => {
	h = await open()
	const seen = []
	h.s.info = (text, o) => seen.push(o?.hook)
	const wrong = { type: 'image/svg+xml', size: 10 }
	assert.equal(await h.s.chronoPicture(E1, null, wrong), false)
	assert.deepEqual(seen, ['ch-img-type'], 'a live session says why')
	const p = h.s.chronoPicture(E1, null, wrong)
	h.s.destroyed = true
	assert.equal(await p, false)
	assert.deepEqual(seen, ['ch-img-type'], 'destroyed meanwhile: nothing')
	h.s.destroyed = false
	await h.clock.advance(0)
	assert.deepEqual(h.sent.filter((op) => op.id === E1), [])
})

test('AK6: BoardSession keeps one thin method per moved one', () => {
	const moved = [...SOURCE.matchAll(/^\t(?:async )?(\w+)\(.*\) \{$/gm)].map((m) => m[1]).filter((k) => !['constructor', 'chronoTexts', 'chronoInfo', 'chronoEventsInfo', 'chronoMenuAction', 'chronoGrown', 'logReachOf', 'chronoReached'].includes(k))
	// (job 638) and chronoCatSet
	assert.equal(moved.length, 34)
	for (const k of moved) {
		const m = SESSION.match(new RegExp('^\\t' + k + '\\((.*)\\) \\{\\n\\t\\treturn this\\.chrono\\.' + k + '\\((.*)\\)\\n\\t\\}$', 'm'))
		assert.ok(m, `${k} hands over`)
		// the same parameters with the same defaults as the method of the module
		const own = SOURCE.match(new RegExp('^\\t(?:async )?' + k + '\\((.*)\\) \\{$', 'm'))[1]
		assert.equal(m[1], own, k)
	}
})

test('job 774 F47: a picture "From Files" that does not load is said, a closed picker is not', async () => {
	h = await open()
	const seen = []
	h.s.info = (text, o) => seen.push([text, o?.hook])
	const keep = ['OC', 'document', 'fetch', 'window'].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)])
	const put = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true })
	try {
		put('OC', { dialogs: { filepicker: (title, cb) => cb('') } })
		put('document', { head: { dataset: { user: 'alice' } } })
		put('window', { location: { protocol: 'http:', host: 'x' }, OC: { webroot: '' } })
		put('fetch', async () => ({ ok: false, status: 503 }))
		assert.equal(await h.s.chronoFiles(E1), false)
		assert.deepEqual(seen, [])
		globalThis.OC.dialogs.filepicker = (title, cb) => cb('/a.png')
		assert.equal(await h.s.chronoFiles(E1), false)
		assert.deepEqual(seen, [['The picture could not be loaded.', 'ch-img-load']])
	} finally {
		for (const [k, d] of keep) d ? Object.defineProperty(globalThis, k, d) : delete globalThis[k]
	}
})

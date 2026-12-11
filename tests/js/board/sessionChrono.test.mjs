/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/**
 * Factory job 596 (the chronology out of BoardSession, board/sessionChrono.js):
 * nothing visible changes. Written before the move, green on the code of before
 * and after it.
 *
 * - AK1: every chronology name the components, applyIntent and menuAction call
 *   on the session is a function of BoardSession, and so is each moved method.
 * - AK2: the ops and their inverse of the chronology steps on the boards
 *   germanHistory and autumn1989 are the ones of the snapshot beside this file
 *   (sessionChrono.snapshot.json, made by the code before the move;
 *   UPDATE_SNAPSHOT=1 writes it anew): autumn1989 with every op, the long
 *   germanHistory with the count and the SHA-256 of each step's ops and inverse.
 * - AK3: a step that changes the unit width of an "Even" line moves the camera
 *   (chronoFollow) by the shift of the snapshot; any other step leaves it alone.
 */
import { after, before, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { BoardSession } from '../../../src/board/BoardSession.js'
import { autumn1989, germanHistory } from '../../../dev/e2e/fixtures/boards6b.mjs'
import { FakeClock } from '../sync/fakeClock.mjs'
import { FakeScene, RoutedModel, memoryStorage } from './fakes.mjs'

const DIR = path.dirname(fileURLToPath(import.meta.url))
const SRC = path.join(DIR, '../../../src')
const SNAPSHOT = path.join(DIR, 'sessionChrono.snapshot.json')
const T0 = 1760100000000
const ALICE = { pid: 'pidalice00000001', name: 'Alice Adler', role: 'owner', guest: false, mod: true, source: 'own' }

/** The methods of the chronology that job 596 moves, in the order of the old block, then the list of a dense spot. */
const MOVED = Object.freeze([
	'menuChrono', 'chronoEditable', 'chronoCommit', 'chronoAdd', 'chronoEnd', 'chronoFollow', 'chronoRefused', 'chronoCreate',
	'chronoKeyAdd', 'chronoExtend', 'chronoStep', 'chronoKeyOps', 'chNudgeNow', 'chronoEdit', 'chronoLineEdit', 'chronoFit',
	'setChronoTo', 'chronoPicture', 'chronoFiles', 'chronoCanFiles', 'chronoFlip', 'setChrono', 'setChronoDate', 'chronoMove',
	'chronoZoneNow', 'chronoTransform', 'exportChronoCsv',
	'chronoPick', 'chronoBackNow', 'dropChronoBack', 'checkChronoList', 'closeChronoList', 'chronoListPointer',
])

before(() => {
	// the same "today" on every run (chrono.js localToday)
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

test('AK1: every chronology name the components, applyIntent and menuAction call on the session is a function of BoardSession', () => {
	const names = new Set(MOVED)
	const session = readFileSync(path.join(SRC, 'board/BoardSession.js'), 'utf8')
	// the session's own calls (applyIntent, the move path, menuAction, selectionInfo, …)
	for (const m of session.matchAll(/\bthis\.(\w*[cC]hrono\w*|chNudgeNow)\(/g)) names.add(m[1])
	// the shell's calls
	let shell = 0
	for (const file of sources(SRC)) {
		if (!file.endsWith('.vue') && !file.includes(path.sep + 'shell' + path.sep)) continue
		for (const m of readFileSync(file, 'utf8').matchAll(/\b(?:session|s)\.(\w*[cC]hrono\w*|chNudgeNow)\(/g)) {
			names.add(m[1])
			shell++
		}
	}
	assert.ok(shell >= 5, `the shell's calls were found (${shell})`)
	for (const k of ['chronoPick', 'chronoEdit', 'chronoCreate', 'chronoZoneNow', 'chronoMove']) assert.ok(names.has(k), k)
	for (const k of names) assert.equal(typeof BoardSession.prototype[k], 'function', k)
})

/**
 * @param {{items: object[], id: string}} board a board of boards6b.mjs
 * @return {Promise<object>} a session on it; steps: what it committed
 */
async function open(board) {
	const clock = new FakeClock(10000)
	const live = new Map(board.items.map((it) => [it.id, structuredClone({ group: null, lock: null, ...it })]))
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
		deps: { SceneModel: RoutedModel, SceneManager: FakeScene, transport: tr, storage: memoryStorage(), now: clock.now, sleep: clock.sleep, rand: () => 0.5, win: null, toast: () => {}, info: (text, o) => infos.push(o?.hook ?? text), wall: () => T0 - 10000 + clock.now() },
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
	s.scene.setCamera({ x: 0, y: -200, scale: 1 })
	return { s, clock, steps, infos, F: board.id, known: new Set(board.items.map((it) => it.id)), model: s.model, scene: s.scene }
}

/** @return {object} a child of the chronology by its text */
function child(h, text) {
	for (const id of h.model.childrenOf(h.F)) {
		if (h.model.get(id).data.text === text) return h.model.get(id)
	}
	throw new Error('no child ' + text)
}

/** The steps: [name, (h, texts of the board) → what the call returned]. */
const STEPS = [
	['chronoCreate event', (h, b) => h.s.chronoCreate(h.F, 'chEvent', { at: b.newAt })],
	['chronoCreate period (dates swapped)', (h, b) => h.s.chronoCreate(h.F, 'chPeriod', { from: b.newTo, to: b.newFrom })],
	['chronoStep event later', (h, b) => h.s.chronoStep(child(h, b.event).id, 1, false)],
	['chronoStep period end earlier (Shift)', (h, b) => h.s.chronoStep(child(h, b.period).id, -1, true)],
	['setChrono unit', (h, b) => h.s.setChrono(h.F, 'unit', b.unit)],
	['setChronoDate period from past its end', (h, b) => h.s.setChronoDate(child(h, b.period).id, 'from', b.pastEnd)],
	['setChronoDate event into the dense spot', (h, b) => h.s.setChronoDate(child(h, b.event).id, 'at', b.newAt)],
	['chronoEdit cat-delete', (h) => h.s.chronoEdit(h.F, 'cat-delete', 'pol')],
	['chronoExtend then chronoFit', (h) => [h.s.chronoExtend(h.F, 'right', 3), h.s.chronoFit(h.F)]],
	['chronoMove past the end of the line', (h, b) => {
		const c = child(h, b.last)
		// the result of the move path, not sent here
		return h.s.chronoMove({ type: 'move', ids: [c.id], dx: 4000, dy: 0, origin: new Map([[c.id, { x: c.x, y: c.y, parent: h.F }]]) })
	}],
	['chronoZoneNow', (h, b) => {
		const c = child(h, b.last)
		return h.s.chronoZoneNow({ id: c.id, chrono: h.F, origin: { x: c.x, y: c.y, parent: h.F } })
	}],
]

const BOARDS = [
	['germanHistory', () => germanHistory({ widen: true }), { newAt: '1989-11-10', newFrom: '1989-10-01', newTo: '1989-12-31', event: 'Mauerbau', period: 'Wirtschaftswunder', unit: 'month', pastEnd: '1970', last: 'Erster Lockdown' }],
	['germanHistory as stored before job 569', () => germanHistory(), { newAt: '1989-11-10', newFrom: '1989-10-01', newTo: '1989-12-31', event: 'Mauerbau', period: 'Wirtschaftswunder', unit: 'month', pastEnd: '1970', last: 'Erster Lockdown' }],
	['autumn1989', () => autumn1989({ widen: true }), { newAt: '1989-11-09', newFrom: '1989-11-01', newTo: '1989-11-20', event: 'Genscher in Prag', period: 'Egon Krenz Generalsekretär', unit: 'week', pastEnd: '1989-12-20', last: 'Brandenburger Tor' }],
]

/**
 * @param {*} value what a step gave
 * @param {Set<string>} known the ids of the board
 * @return {*} the same with every new id as NEW1, NEW2, … (ulid draws them)
 */
function stable(value, known) {
	const fresh = new Map()
	const text = JSON.stringify(value, (k, v) => (v instanceof Map ? Object.fromEntries(v) : v === undefined ? null : v))
	return JSON.parse(text.replace(/[0-9A-HJKMNP-TV-Z]{26}/g, (id) => {
		if (known.has(id)) return id
		if (!fresh.has(id)) fresh.set(id, 'NEW' + (fresh.size + 1))
		return fresh.get(id)
	}))
}

/**
 * @param {*} v a result or a step with ops and inverse
 * @return {*} the same, its ops and inverse as their count and the SHA-256 of their JSON
 */
function short(v) {
	if (v === null || typeof v !== 'object' || !Array.isArray(v.ops)) return v
	return { ops: v.ops.length, inverse: v.inverse.length, sha256: createHash('sha256').update(JSON.stringify([v.ops, v.inverse])).digest('hex') }
}

/** @return {number} the ops of a list or its count */
const count = (v) => (Array.isArray(v) ? v.length : v)

/** @return {Promise<object>} board → step → {result, steps, unitW, camDx, infos} */
async function record() {
	const out = {}
	for (const [name, build, b] of BOARDS) {
		out[name] = {}
		for (const [step, run] of STEPS) {
			const h = await open(build())
			const u0 = h.model.get(h.F).data.chUnitW?.w ?? null
			const result = await run(h, b)
			await h.clock.advance(0)
			const u1 = h.model.get(h.F).data.chUnitW?.w ?? null
			const st = stable({ result, steps: h.steps, unitW: [u0, u1], camDx: h.scene.getCamera().x, camY: h.scene.getCamera().y, infos: h.infos }, h.known)
			out[name][step] = name === 'autumn1989' ? st : { ...st, result: short(st.result), steps: st.steps.map(short) }
			h.s.close?.()
		}
	}
	return out
}

let recorded = null
const recordOnce = () => (recorded ??= record())

test('AK2: ops and inverse of the chronology steps on germanHistory and autumn1989 are the ones of before the move', async () => {
	const now = await recordOnce()
	if (process.env.UPDATE_SNAPSHOT === '1') writeFileSync(SNAPSHOT, JSON.stringify(now, null, '\t') + '\n')
	assert.ok(existsSync(SNAPSHOT), 'the snapshot exists')
	const was = JSON.parse(readFileSync(SNAPSHOT, 'utf8'))
	assert.deepEqual(Object.keys(now), Object.keys(was))
	for (const [board, steps] of Object.entries(was)) {
		for (const [step, s] of Object.entries(steps)) assert.deepEqual(now[board][step], s, board + ': ' + step)
	}
	// the snapshot says something: every step but the refused ones sent ops, each with as many inverse entries as it needs
	const all = Object.values(was).flatMap((steps) => Object.entries(steps))
	assert.equal(all.length, BOARDS.length * STEPS.length)
	const sent = all.filter(([, s]) => s.steps.length > 0)
	assert.ok(sent.length >= all.length * 0.6, `${sent.length} of ${all.length} steps sent ops`)
	for (const [step, s] of all) {
		for (const c of s.steps) assert.ok(count(c.ops) > 0 && count(c.inverse) > 0, step)
	}
	for (const steps of Object.values(was)) {
		const mv = steps['chronoMove past the end of the line']
		assert.ok(count(mv.result.ops) > 0 && count(mv.result.inverse) > 0, 'chronoMove gave a change')
		assert.equal(mv.steps.length, 0, 'chronoMove sends nothing itself')
		assert.equal(steps['chronoZoneNow'].result, true)
		assert.equal(steps['chronoEdit cat-delete'].result, true)
	}
})

test('AK3: a step that changes the unit width of an "Even" line moves the camera by the shift of the snapshot, any other leaves it alone', async () => {
	const now = await recordOnce()
	let moved = 0
	for (const [board, steps] of Object.entries(now)) {
		for (const [step, s] of Object.entries(steps)) {
			assert.equal(s.camY, -200, board + ': ' + step)
			if (s.unitW[0] === s.unitW[1]) assert.equal(s.camDx, 0, `${board}: ${step}: the camera stays`)
			else if (s.camDx !== 0) moved++
		}
	}
	assert.ok(moved >= 2, `steps that widened the line and moved the camera: ${moved}`)
	// a new event in the dense spot of the widened "Even" line of autumn1989: the camera follows its date
	const widened = now.autumn1989['chronoCreate event']
	assert.notEqual(widened.unitW[0], widened.unitW[1])
	assert.ok(Math.abs(widened.camDx) > 0.5, `camera shift ${widened.camDx}`)
})

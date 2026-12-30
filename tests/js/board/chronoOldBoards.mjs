/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Chronologies as laid out before factory job 626 (helper, not a test file) and random sessions on them
 * (chronoOldRandom.test.mjs): the first period a band on the line, only overlapping ones brackets, the cards below
 * 60 under the line while nothing lies under the years, a frame at least 360 high with its line in the middle.
 */
import { BoardSession } from '../../../src/board/BoardSession.js'
import { checkChronoFrame, layoutOps, lineYOf } from '../../../src/model/chronoFrame.js'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { stackLevels, yearValue } from '../../../src/model/chrono.js'
import { PLACEMENT, applyPatch, itemFromPut } from '../../../src/model/paths.js'
import { boldLineWidth } from '../../../src/model/text.js'
import { FakeClock } from '../sync/fakeClock.mjs'
import { FakeScene, ID, memoryStorage } from './fakes.mjs'

const T0 = 1760100000000
export const F = ID('F1')
const TODAY = '2026-12-13'
export const ME = { pid: 'pidalice00000001', name: 'Alice Adler', role: 'owner', guest: false, mod: true, source: 'own' }
const OTHER = { pid: 'pidbob0000000001', name: 'Bob Bauer', role: 'edit', guest: false, mod: false, source: 'share' }
export const LOCK = { by: ME.pid, name: ME.name, at: T0 }

/** @param {number} seed @return {() => number} a random number 0 … 1, the same for a seed (mulberry32) */
export function rng(seed) {
	let a = seed >>> 0
	return () => {
		a = (a + 0x6d2b79f5) >>> 0
		let t = a
		t = Math.imul(t ^ (t >>> 15), t | 1)
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
}

/** Applies ops to a list of items. */
function applied(items, ops) {
	const by = new Map(items.map((it) => [it.id, structuredClone(it)]))
	for (const op of ops) applyPatch(by.get(op.id), structuredClone(op.p))
	return [...by.values()]
}

/**
 * The vertical places before job 626 (chronoFrame.js periodPlaces, chronoMetrics and layoutOps of then).
 *
 * @param {object[]} items a chronology laid out without brackets (its x, widths and cards above are the same), then its periods
 * @param {object[]} periods its periods with x and w
 * @return {object[]} the items as stored then
 */
function oldLook(items, periods) {
	const line = []
	const over = []
	for (const p of [...periods].sort((a, b) => (a.id < b.id ? -1 : 1))) {
		const [a, b] = [yearValue(p.data.from), yearValue(p.data.to)]
		if (line.some((q) => a < q.b && q.a < b)) over.push({ p, a, b })
		else line.push({ p, a, b })
	}
	// then one that starts where another ends took the next level
	const lv = new Map()
	const ends = []
	for (const { p, a, b } of over.sort((q, s) => q.a - s.a || (q.p.id < s.p.id ? -1 : 1))) {
		const free = ends.findIndex((e) => e < a)
		lv.set(p.id, free < 0 ? ends.length : free)
		ends[lv.get(p.id)] = b
	}
	const levels = ends.length
	const rows = levels > 0 || line.some(({ p }) => p.data.text && boldLineWidth(p.data.text, 14) + 24 > p.w)
	const start = rows ? 108 + 22 * Math.max(0, levels - 2) : 60
	const f = items.find((it) => it.id === F)
	const evs = items.filter((it) => it.data.kind === 'chEvent')
	let up = Math.max(0, ...evs.filter((e) => e.data.side !== 'below').map((e) => e.h)) + 16
	let down = Math.max(rows ? 70 + 22 * Math.max(0, levels - 1) : 46, ...evs.filter((e) => e.data.side === 'below').map((e) => e.h - 60 + start)) + 28
	for (const n of items.filter((it) => it.t === 'sticky')) {
		up = Math.max(up, lineYOf(f.data, f.h) - n.y)
		down = Math.max(down, n.y + n.h - lineYOf(f.data, f.h))
	}
	const h = Math.max(360, up + down)
	const y = Math.max(up, Math.min(h / 2, h - down))
	const { chLine, ...data } = f.data
	return [
		{ ...f, h, data: y === h / 2 ? data : { ...data, chLine: { y, h } } },
		...items.filter((it) => it.t === 'sticky').map((n) => ({ ...n, y: n.y - lineYOf(f.data, f.h) + y })),
		...evs.map((e) => (e.data.side === 'below' ? { ...e, y, h: e.h - 60 + start } : { ...e, y: y - e.h })),
		...periods.map((p) => (lv.has(p.id) ? { ...p, y: y + 50 + 22 * lv.get(p.id), h: 20 } : { ...p, y: y - 14, h: 28 })),
	]
}

/**
 * @param {() => number} r random numbers
 * @return {object[]} a chronology with some events and one to four periods, as stored before job 626
 */
export function oldBoard(r) {
	const int = (n) => Math.floor(r() * n)
	const year = () => String(2000 + int(20))
	const scale = ['even', 'even', 'lens', 'log'][int(4)]
	const ch = { start: '2000', unit: 'year', scale, ...(scale === 'log' ? { ref: '2012' } : {}) }
	const base = { t: 'shape', x: 0, y: 0, w: 184, h: 138, r: 0, parent: F, style: {}, group: null, lock: null }
	const items = [{ id: F, t: 'frame', x: 0, y: 0, w: 1056, h: 360, r: 0, z: 'a0', parent: null, data: { title: 'History', ch }, style: { fill: '#ffffff' }, group: null, lock: null }]
	const n = 1 + int(5)
	for (let i = 0; i < n; i++) {
		const kind = int(6)
		items.push({ ...base, id: ID('E' + i), z: 'i' + i, data: { kind: 'chEvent', at: year(), side: r() < 0.5 ? 'below' : 'above', text: 'E' + i, ...(kind === 0 ? { evKind: 'big' } : kind === 1 ? { evKind: 'point' } : {}) } })
	}
	const pn = 1 + int(4)
	for (let i = 0; i < pn; i++) {
		const a = int(19)
		items.push({ ...base, id: ID('P' + i), z: 'j' + i, data: { kind: 'chPeriod', from: String(2000 + a), to: String(2000 + a + 1 + int(8)), text: r() < 0.7 ? 'P' + i : 'A period with a long name ' + i } })
	}
	const lay = (list) => {
		const m = new SceneModel()
		m.load(structuredClone(list))
		return applied(list, layoutOps(m, F, { today: TODAY }).ops)
	}
	// a note beside the line
	if (r() < 0.2) items.push({ ...base, id: ID('N1'), t: 'sticky', x: 300, y: 190, w: 60, h: 60, z: 'k', data: { text: 'N' }, style: { fill: '#a8d8f8' } })
	// twice: the first layout moves the line and ends it by its content
	const all = lay(lay(items))
	const f = all[0]
	const pers = all.filter((it) => it.data.kind === 'chPeriod')
	// the heights of the cards as without brackets: 60 under the line
	const rows = Math.max(0, ...stackLevels(pers.map((p) => ({ id: p.id, from: p.data.from, to: p.data.to }))).values()) + 1
	const start = 108 + 22 * Math.max(0, rows - 2)
	return oldLook([f, ...all.filter((it) => it.t === 'sticky'), ...all.filter((it) => it.data.kind === 'chEvent').map((e) => (e.data.side === 'below' ? { ...e, h: e.h - start + 60 } : e))], pers)
}

/** A server: last writer wins, data.ch checked like Chrono::checkFrame, the placement group whole. */
function server(items) {
	const srv = { live: new Map(items.map((it) => [it.id, structuredClone(it)])), rev: 5, changed: [], bad: 0 }
	const put = (id, it) => {
		if (it.t === 'frame' && !checkChronoFrame(it.data ?? {})) return 'bad'
		srv.live.set(id, it)
		return 'ok'
	}
	const one = (op) => {
		const it = srv.live.get(op.id)
		if (op.o === 'put') return it ? 'dup' : put(op.id, itemFromPut(op))
		if (!it) return 'gone'
		if (op.o === 'remove') {
			srv.live.delete(op.id)
			return 'ok'
		}
		const placed = PLACEMENT.filter((k) => k in op.p).length
		if (placed !== 0 && placed !== PLACEMENT.length) return 'bad'
		const next = structuredClone(it)
		applyPatch(next, structuredClone(op.p))
		return put(op.id, next)
	}
	srv.apply = (ops) => ops.map((op) => {
		const res = one(op)
		if (res === 'bad') srv.bad++
		if (res === 'ok') srv.changed.push([++srv.rev, op.id])
		return res
	})
	srv.since = (rev) => {
		const ids = [...new Set(srv.changed.filter(([n]) => n > rev).map(([, id]) => id))]
		return { items: ids.filter((id) => srv.live.has(id)).map((id) => structuredClone(srv.live.get(id))), removed: ids.filter((id) => !srv.live.has(id)) }
	}
	return srv
}

/** A session of `me` on the server. */
async function session(srv, clock, me) {
	const said = []
	const s = new BoardSession({
		container: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }) },
		mode: 'user',
		boardId: 7,
		ui: {},
		deps: {
			SceneModel,
			SceneManager: FakeScene,
			transport: {
				kind: 'user',
				async snapshot() {
					return { proto: 2, epoch: 'k3x9a0b2', now: T0, rev: srv.rev, minRev: 0, board: { id: 7, title: 'B', role: me.role, metaRev: 3, meta: {} }, me, items: [...srv.live.values()].map((it) => structuredClone(it)) }
				},
				async sync(body) {
					const res = body.ops ? srv.apply(body.ops) : null
					const out = { rev: srv.rev, ...srv.since(body.since), presence: {} }
					if (res) out.acks = { seq: body.seq, rev: srv.rev, res }
					return out
				},
			},
			storage: memoryStorage(),
			now: clock.now,
			sleep: clock.sleep,
			rand: () => 0.5,
			win: null,
			toast: () => {},
			info: (m, o) => said.push(o?.hook ?? m),
			wall: () => T0 - 10000 + clock.now(),
		},
	})
	await s.open()
	await clock.advance(0)
	return { s, said }
}

/**
 * @param {object[]} items the board
 * @return {Promise<object>} two sessions on it (a: the user, b: somebody else) and do(step): runs one step, true when
 *   it was refused because of a locked item
 */
export async function play(items) {
	const clock = new FakeClock(10000)
	const srv = server(items)
	const a = await session(srv, clock, ME)
	const b = await session(srv, clock, OTHER)
	const run = {
		one(w, [what, x, ...o]) {
			const s = w.s
			switch (what) {
			case 'date': {
				const c = s.model.has(x) ? s.model.get(x) : null
				return c && s.setChronoDate(x, c.data.kind === 'chEvent' ? 'at' : o[1], o[0])
			}
			case 'event':
				return s.chrono.chronoCreate(F, 'chEvent', { at: x })
			case 'period':
				return s.chrono.chronoCreate(F, 'chPeriod', { from: x, to: o[0] })
			case 'band': {
				// an old client, not reloaded yet, lays a band again
				const f = srv.live.get(F)
				const c = srv.live.get(x)
				return f && c?.data.kind === 'chPeriod' && srv.apply([{ o: 'patch', id: x, p: { x: c.x, y: lineYOf(f.data, f.h) - 14, parent: F, h: 28 } }])
			}
			case 'frame': {
				const f = srv.live.get(F)
				return f && srv.apply([{ o: 'patch', id: F, p: { x: f.x + o[0], y: f.y + o[0], parent: f.parent } }])
			}
			case 'drag':
				// (a drag inside a drag: only the move)
				return run.drag(w, x, o[0], null)
			case 'scale':
				return s.model.has(F) && s.setChrono(F, 'scale', o[0])
			case 'flip':
				return s.model.has(x) && s.chronoFlip(x)
			case 'kind':
				return s.model.has(x) && s.chrono.chronoEdit(x, 'kind', o[0])
			case 'delete':
				return s.deleteIds([x])
			case 'lock':
				s.select([x])
				return s.model.get(x)?.lock ? s.unlockSelection() : s.lockSelection()
			default:
				return s[what]()
			}
		},
		/** A drag along the line, as the scene reports it; somebody else may do a step in the middle of it. */
		async drag({ s }, id, dx, other) {
			const c = s.model.has(id) ? s.model.get(id) : null
			if (!c || c.lock) return
			const origin = new Map([[id, { x: c.x, y: c.y, parent: c.parent }]])
			const cb = s.scene.callbacks
			cb.onActivity({ kind: 'drag', active: true, ids: [id] })
			s.scene.active.add(id)
			s.model.moveLocal([id], dx / 2, 3)
			if (other) {
				run.one(s === a.s ? b : a, other)
				await clock.advance(5000)
			}
			if (s.model.has(id)) {
				s.model.moveLocal([id], dx / 2, 3)
				cb.onIntent({ type: 'move', ids: [id], dx, dy: 6, origin })
			}
			s.scene.active.delete(id)
			cb.onActivity({ kind: 'drag', active: false, ids: [id] })
		},
		async do([who, ...step]) {
			const w = who === 'a' ? a : b
			a.said.length = 0
			b.said.length = 0
			if (step[0] === 'drag') await run.drag(w, ...step.slice(1))
			else run.one(w, step)
			await clock.advance(5000)
			return [...a.said, ...b.said].includes('ch-locked')
		},
	}
	return { srv, a, b, do: run.do, clock }
}

/**
 * @param {() => number} r random numbers
 * @param {string[]} ids the items of the board now (its events and periods)
 * @return {Array} a step for play().do
 */
export function randomStep(r, ids) {
	const int = (n) => Math.floor(r() * n)
	const who = r() < 0.75 ? 'a' : 'b'
	const year = () => String(1998 + int(24))
	const id = ids[int(ids.length)] ?? F
	const k = r()
	if (k < 0.28) return [who, 'date', id, year(), r() < 0.5 ? 'from' : 'to']
	if (k < 0.36) return [who, 'event', year()]
	if (k < 0.42) {
		const y = 2000 + int(18)
		return [who, 'period', String(y), String(y + 1 + int(6))]
	}
	if (k < 0.45) {
		const dx = int(400) - 200
		const other = r() < 0.6 ? randomStep(r, ids).slice(1) : null
		return [who, 'drag', id, dx, other]
	}
	if (k < 0.455) return [who, 'scale', F, ['even', 'lens', 'log'][int(3)]]
	if (k < 0.465) return [who, 'flip', id]
	if (k < 0.47) return ['b', 'frame', F, int(50)]
	if (k < 0.48) return ['b', 'band', id]
	if (k < 0.5) return [who, 'kind', id, ['point', 'card', 'big'][int(3)]]
	if (k < 0.57) return [who, 'delete', id]
	if (k < 0.575) return [who, 'delete', F]
	if (k < 0.64) return ['a', 'lock', id]
	return [who, r() < 0.68 ? 'undo' : 'redo']
}

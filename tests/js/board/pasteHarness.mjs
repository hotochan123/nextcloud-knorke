/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Factory job 581) A session over a last-write-wins server for the tests of
 * pasting and duplicating in chronologies and project plans.
 */
import { BoardSession } from '../../../src/board/BoardSession.js'
import { FakeClock } from '../sync/fakeClock.mjs'
import { FakeScene, RoutedModel, memoryStorage } from './fakes.mjs'

const T0 = 1760100000000
const ALICE = { pid: 'pidalice00000001', name: 'Alice Adler', role: 'owner', guest: false, mod: true, source: 'own' }

function server(items) {
	const srv = { live: new Map(items.map((it) => [it.id, structuredClone(it)])), rev: 5, changed: [] }
	srv.apply = (ops) => ops.map((op) => {
		if (op.o === 'put') {
			if (srv.live.has(op.id)) return 'dup'
			srv.live.set(op.id, { id: op.id, t: op.t, ...structuredClone(op.p), lock: null })
		} else if (op.o === 'patch') {
			const it = srv.live.get(op.id)
			if (!it) return 'gone'
			for (const [k, v] of Object.entries(op.p)) {
				const path = k.split('.')
				let o = it
				while (path.length > 1) o = o[path.shift()] ??= {}
				if (v === null && path[0] !== 'parent' && k.includes('.')) delete o[path[0]]
				else o[path[0]] = structuredClone(v)
			}
		} else if (op.o === 'remove') {
			if (!srv.live.has(op.id)) return 'gone'
			srv.live.delete(op.id)
		} else {
			return 'bad'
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

/**
 * @param {object[]} items the stored items
 * @return {Promise<object>} the open session s with its model, clock, transport tr, server srv and notices infos
 */
export async function open(items) {
	const clock = new FakeClock(10000)
	const infos = []
	const srv = server(items)
	const tr = {
		kind: 'user',
		calls: [],
		async snapshot() {
			return { proto: 2, epoch: 'k3x9a0b2', now: T0, rev: srv.rev, minRev: 0, board: { id: 7, title: 'Q1', role: 'owner', metaRev: 3, meta: {} }, me: ALICE, items: [...srv.live.values()].map((it) => structuredClone(it)) }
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
		ui: {},
		deps: {
			SceneModel: RoutedModel, SceneManager: FakeScene, transport: tr, storage: memoryStorage(), now: clock.now, sleep: clock.sleep, rand: () => 0.5,
			win: null, toast: () => {}, info: (m, o) => infos.push(o?.hook ? [m, o.hook] : m), wall: () => T0 - 10000 + clock.now(), download: () => true,
		},
	})
	await s.open()
	await clock.advance(0)
	return { s, clock, tr, srv, infos, scene: s.scene, model: s.model }
}

/** The ops sent after call n, and every answer to them (each must be 'ok'). */
export async function sent(h, n) {
	await h.clock.advance(200)
	return h.tr.calls.slice(n).flatMap((b) => b.ops ?? [])
}

/** The server's items as a plain sorted list (to compare two states). */
export const state = (h) => [...h.srv.live.values()].map((it) => structuredClone(it)).sort((a, b) => (a.id < b.id ? -1 : 1))

/** Do two boxes overlap by more than a hair? */
export const overlap = (a, b) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5

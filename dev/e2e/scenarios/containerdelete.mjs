/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Deleting a chronology or a project plan deletes its content (factory job 625).
 *
 * E122 one board of alice with a seeded chronology (an event, a period, a
 * connector between them) and a project plan (two bars); alice locks the
 * event and a bar through the API. bob (shared with "edit", no moderation)
 * selects each of the two by its title bar:
 *   (1) the chronology, Delete: nothing of it is left at alice and at the
 *       server, no notice about locked items;
 *   (2) Ctrl+Z: everything is back as it was, the event locked by alice;
 *   (3) the same with the project plan, then Ctrl+Shift+Z and Ctrl+Z again.
 * Own board, no instance setting: before E09, directly after E121. Flake
 * gate: --only E122 --repeat 3.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene,
 * [C] session and sync, [B] the server, [D] a harness precondition.
 */
import { K, api, openBoard, until, settle, itemMap, serverMap, seedOps, ulid, put } from '../lib/harness.mjs'

export const E122 = {
	id: 'E122',
	title: 'Zeitstrahl und Projektplan löschen (Job 625): bob löscht sie samt Inhalt, auch was alice gesperrt hat; Strg+Z bringt alles zurück, die Sperren gehören weiter alice; Wiederholen löscht wieder',
	async run(t, world) {
		const board = await world.board('E122 Löschen mit Inhalt')
		const shared = await api('alice', 'PUT', `/api/v1/boards/${board}/shares`, { shares: [{ kind: 'user', id: 'bob', role: 'edit' }] })
		const [F, EV, PE, CO, P, B1, B2] = Array.from({ length: 7 }, () => ulid())
		const lock = (id) => ({ o: 'patch', id, p: { lock: { by: 'e122', name: 'E122' } } })
		const res = await seedOps('alice', board, [
			put.frame(F, { x: 0, y: 0, w: 960, h: 360, data: { title: 'Zeitstrahl', ch: { start: '2016', unit: 'year', scale: 'even' } } }),
			put.shape(EV, { x: 200, y: 40, w: 160, h: 140, parent: F, data: { kind: 'chEvent', at: '2019', side: 'above', text: 'Ereignis' }, style: {} }),
			put.shape(PE, { x: 400, y: 170, w: 160, h: 20, parent: F, data: { kind: 'chPeriod', from: '2021', to: '2023', text: 'Zeitraum' }, style: {} }),
			put.connector(CO, { item: EV }, { item: PE }),
			put.frame(P, { x: 0, y: 420, w: 960, h: 300, data: { title: 'Plan', lanes: { l0000000a: { o: 'i1', h: 100, t: 'A' }, l0000000b: { o: 'i2', h: 100, t: 'B' } }, tl: { start: '2030-01-07', unit: 'week', v: 2 } } }),
			put.shape(B1, { x: 240, y: 110, w: 160, h: 40, parent: P, data: { kind: 'tlBar', text: 'Balken 1' } }),
			put.shape(B2, { x: 480, y: 210, w: 160, h: 40, parent: P, data: { kind: 'tlBar', text: 'Balken 2' } }),
			lock(EV), lock(B1),
		])
		t.must(shared.status === 200 && res.every((r) => r === 'ok'), '[D] Zeitstrahl und Plan gesät, je ein Objekt von alice gesperrt', res)
		const a = await world.actor('alice-containerdelete', { user: 'alice' })
		const b = await world.actor('bob-containerdelete', { user: 'bob' })
		const [pa, pb] = [a.page, b.page]
		try {
			for (const x of [a, b]) {
				await x.page.evaluate(([k, v]) => localStorage.setItem(k, v), [`knorke.cam.${board}`, JSON.stringify({ x: -200, y: -100, scale: 0.9 })])
				await openBoard(x, board)
			}
			await settle([pa, pb])
			const form = (it) => JSON.stringify(it && [it.t, it.x, it.y, it.w, it.h, it.z, it.parent, it.data, it.style, it.group, it.lock])
			const state = async (ids) => { const m = await serverMap('alice', board); return ids.map((id) => form(m.get(id))) }
			const gone = (ids) => until(async () => { const m = await itemMap(pa); return ids.every((id) => !m.has(id)) }, { timeout: 5000 })
			const back = (ids) => until(async () => { const m = await itemMap(pa); return ids.every((id) => m.has(id)) }, { timeout: 5000 })
			const was = await state([F, EV, PE, CO, P, B1, B2])
			t.must(was.every(Boolean) && /"by"/.test(was[1]) && /"by"/.test(was[5]), '[D] alles da, Ereignis und Balken gesperrt')
			const pick = async (id) => {
				const it = (await itemMap(pb)).get(id)
				const pt = await K.w2s(pb, it.x + 30, it.y + 10)
				await pb.mouse.click(pt.x, pt.y)
				return until(async () => JSON.stringify(await K.selection(pb)) === JSON.stringify([id]), { timeout: 3000 })
			}

			t.step('(1) bob löscht den Zeitstrahl')
			t.must(await pick(F), '[S] (1) der Zeitstrahl ist gewählt', await K.selection(pb))
			await pb.keyboard.press('Delete')
			t.check(await gone([F, EV, PE, CO]), '[C] (1) bei alice ist alles davon weg, auch der Verbinder')
			await settle([pa, pb])
			t.check((await state([F, EV, PE, CO])).every((x) => x === undefined), '[B] (1) beim Server auch')
			t.check((await state([P, B1, B2])).every((x, i) => x === was[4 + i]), '[B] (1) der Plan ist unverändert')
			t.check((await pb.locator('[data-knorke-toast^=lock-]').count()) === 0, '[C] (1) kein Hinweis auf gesperrte Objekte')

			t.step('(2) Strg+Z bringt alles zurück')
			await pb.keyboard.press('Control+z')
			t.check(await back([F, EV, PE, CO]), '[C] (2) alles ist bei alice wieder da')
			await settle([pa, pb])
			const now = await state([F, EV, PE, CO])
			t.check(now.every((x, i) => x === was[i]), '[B] (2) jedes Objekt wie vorher, das Ereignis von alice gesperrt', now)
			t.check((await itemMap(pb)).get(EV)?.lock?.name === 'Alice Adler', '[C] (2) bob sieht alices Sperre', (await itemMap(pb)).get(EV)?.lock)

			t.step('(3) dasselbe mit dem Projektplan, dann Wiederholen')
			t.must(await pick(P), '[S] (3) der Plan ist gewählt', await K.selection(pb))
			await pb.keyboard.press('Delete')
			t.check(await gone([P, B1, B2]), '[C] (3) der Plan ist samt Balken weg')
			await settle([pa, pb])
			await pb.keyboard.press('Control+z')
			t.check(await back([P, B1, B2]), '[C] (3) Strg+Z bringt ihn zurück')
			await settle([pa, pb])
			await pb.keyboard.press('Control+Shift+Z')
			t.check(await gone([P, B1, B2]), '[C] (3) Wiederholen löscht ihn wieder, auch den gesperrten Balken')
			await settle([pa, pb])
			await pb.keyboard.press('Control+z')
			t.check(await back([P, B1, B2]), '[C] (3) und Strg+Z bringt ihn noch einmal zurück')
			await settle([pa, pb])
			const end = await state([F, EV, PE, CO, P, B1, B2])
			t.check(end.every((x, i) => x === was[i]), '[B] (3) am Ende ist alles wie am Anfang', end)
		} finally {
			await world.drop(a)
			await world.drop(b)
		}
	},
}

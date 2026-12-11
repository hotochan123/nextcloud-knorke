/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Arrow keys in a chronology like in a project plan (factory job 583).
 *
 * E120 alice on a board of her own with a seeded logarithmic chronology
 * (reference 2026-06-01) and two events, "2019" and "1926":
 *   (1) the event "2019" selected, → twice: "2021", a year, no day date;
 *   (2) both events selected, →: "2022" and "1936" (each the step of its
 *       distance), both still children of the chronology;
 *   (3) ↑ and ↓ change nothing; Ctrl+Z then takes the → of (2) back: no
 *       empty undo step in between.
 * Own board, no instance setting: before E09, directly after E119. Flake
 * gate: --only E120 --repeat 3.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene
 * (keys), [C] session and sync, [B] the server, [D] a harness precondition.
 */
import { K, openBoard, until, settle, itemMap, serverMap, seedOps, centerOf, ulid, put } from '../lib/harness.mjs'

const mod = process.platform === 'darwin' ? 'Meta' : 'Control'

export const E120 = {
	id: 'E120',
	title: 'Pfeiltasten im Zeitstrahl (Job 583): logarithmische Linie, → rückt „2019“ auf „2021“, zwei Ereignisse gemeinsam, ↑ ↓ ohne Wirkung und ohne Undo-Schritt',
	async run(t, world) {
		const board = await world.board('E120 Pfeiltasten im Zeitstrahl')
		const [F, E1, E2] = [ulid(), ulid(), ulid()]
		const ev = (id, at, x) => put.shape(id, { x, y: 40, w: 160, h: 140, parent: F, data: { kind: 'chEvent', at, side: 'above', text: 'E ' + at }, style: {} })
		const res = await seedOps('alice', board, [
			put.frame(F, { x: 0, y: 0, w: 960, h: 360, data: { title: 'Log', ch: { start: '2016', unit: 'year', scale: 'log', ref: '2026-06-01', v: 2 } } }),
			ev(E1, '2019', 620),
			ev(E2, '1926', 300),
		])
		t.must(res.every((r) => r === 'ok'), '[D] Zeitstrahl und zwei Ereignisse gesät', res)
		const a = await world.actor('alice-chronokeys', { user: 'alice' })
		const pa = a.page
		try {
			await pa.evaluate(([k, v]) => localStorage.setItem(k, v), [`knorke.cam.${board}`, JSON.stringify({ x: -200, y: -200, scale: 1 })])
			await openBoard(a, board)
			const at = async (id) => (await itemMap(pa)).get(id)?.data?.at
			const selected = (ids) => until(async () => JSON.stringify([...(await K.selection(pa))].sort()) === JSON.stringify([...ids].sort()), { timeout: 3000 })

			t.step('(1) ein Ereignis „2019“, 2× →')
			const c1 = await centerOf(pa, E1)
			await pa.mouse.click(c1.x, c1.y - 30)
			t.must(await selected([E1]), '[S] (1) das Ereignis ist gewählt', await K.selection(pa))
			await pa.keyboard.press('ArrowRight')
			t.check(await until(async () => (await at(E1)) === '2020', { timeout: 3000 }), '[S] (1) → macht „2020“, kein Tagesdatum', await at(E1))
			await pa.keyboard.press('ArrowRight')
			t.check(await until(async () => (await at(E1)) === '2021', { timeout: 3000 }), '[S] (1) noch ein → macht „2021“', await at(E1))
			await settle([pa])

			t.step('(2) beide Ereignisse gewählt, →')
			const c2 = await centerOf(pa, E2)
			await pa.keyboard.down('Shift')
			await pa.mouse.click(c2.x, c2.y - 30)
			await pa.keyboard.up('Shift')
			t.must(await selected([E1, E2]), '[S] (2) beide Ereignisse sind gewählt', await K.selection(pa))
			await pa.keyboard.press('ArrowRight')
			t.check(await until(async () => (await at(E1)) === '2022' && (await at(E2)) === '1936', { timeout: 3000 }), '[S] (2) → rückt beide um ihren Schritt: „2022“ und „1936“', [await at(E1), await at(E2)])
			await settle([pa])
			const m2 = await itemMap(pa)
			t.check(m2.get(E1)?.parent === F && m2.get(E2)?.parent === F, '[C] (2) beide bleiben Kinder des Zeitstrahls', [m2.get(E1)?.parent, m2.get(E2)?.parent])

			t.step('(3) ↑ ↓ ändern nichts; Strg+Z nimmt den →-Schritt zurück')
			const box = (it) => JSON.stringify([it?.x, it?.y, it?.data?.at])
			const b0 = [box(m2.get(E1)), box(m2.get(E2))]
			await pa.keyboard.press('ArrowUp')
			await pa.keyboard.press('ArrowDown')
			await pa.keyboard.press('Shift+ArrowUp')
			await settle([pa])
			const m3 = await itemMap(pa)
			t.check(box(m3.get(E1)) === b0[0] && box(m3.get(E2)) === b0[1], '[S] (3) ↑ ↓ lassen beide, wo sie sind', [box(m3.get(E1)), box(m3.get(E2))])
			await pa.keyboard.press(`${mod}+z`)
			t.check(await until(async () => (await at(E1)) === '2021' && (await at(E2)) === '1926', { timeout: 3000 }), '[C] (3) ein Strg+Z nimmt den →-Schritt zurück (kein leerer Schritt)', [await at(E1), await at(E2)])
			await settle([pa])
			const srv = await serverMap('alice', board)
			t.check(srv.get(E1)?.data?.at === '2021' && srv.get(E2)?.data?.at === '1926' && srv.get(E1)?.parent === F, '[B] (3) beim Server auch', [srv.get(E1)?.data?.at, srv.get(E2)?.data?.at])
		} finally {
			await world.drop(a)
		}
	},
}

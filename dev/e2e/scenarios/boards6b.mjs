/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * The test boards of design round 6b (factory job 545, step 0 and step 5).
 *
 * E117 alice, Chromium 1440 × 900, 100 %, three boards of her own, seeded
 * from dev/e2e/fixtures/boards6b.json ("Deutsche Geschichte seit 1945",
 * "Herbst 1989", "Website-Relaunch"; the snapshot of fixtures/boards6b.mjs,
 * whose imports of src/ the container does not see), fresh ids per run:
 *   (1)–(3) each board opens with every item of the server in the scene;
 *   on both chronologies each anchor (scene().chronos[].anchors) lies on the
 *   edge towards its card (at least 3 from the middle of the line), and every
 *   period is a bracket below the line (job 626).
 *   (4) (job 626) "Deutsche Geschichte" as it was stored before job 626 (the
 *   first period a band on the line, the cards below 60 under it): a click at
 *   the place of its bracket in (1) selects the period, a click on the lower
 *   part of a card below where it lies in (1) the event; the server keeps
 *   what it has.
 * Later steps of round 6b check their "done when" on the same boards. Own
 * boards, no instance setting: before E09, directly after E116. Flake gate:
 * --only E117 --repeat 3.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene,
 * [C] session and sync, [B] the server, [D] a harness precondition. Waiting
 * polls from Node with until().
 */
import { K, DESKTOP, openBoard, until, itemMap, serverMap, seedOps, ulid } from '../lib/harness.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const SNAPSHOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'boards6b.json')

/**
 * @param {{id: string, ops: object[]}} b a board of the snapshot
 * @return {{id: string, ops: object[]}} the same with a fresh id for every item (parents and connector ends too)
 */
export function freshIds(b) {
	const ids = new Map(b.ops.map((o) => [o.id, ulid()]))
	const text = JSON.stringify(b.ops).replace(/"([0-9A-Z]{26})"/g, (m, id) => (ids.has(id) ? '"' + ids.get(id) + '"' : m))
	return { id: ids.get(b.id), ops: JSON.parse(text) }
}

/** Stores the camera the board opens with (BoardSession reads knorke.cam.<board> on open). */
async function storeCamera(page, board, cam) {
	await page.evaluate(([k, v]) => localStorage.setItem(k, v), [`knorke.cam.${board}`, JSON.stringify(cam)])
}

/** The scene's entry of a chronology in stats().chronos, or null. */
async function sceneCh(page, id) {
	const s = await K.scene(page).catch(() => null)
	return (s?.chronos ?? []).find((x) => x.id === id) ?? null
}

/**
 * @param {{id: string, ops: object[]}} b a board with a chronology
 * @return {{id: string, ops: object[]}} (job 626) the same as stored before job 626: its first period a band on the line,
 *   the cards below it and the frame's lower edge 48 higher
 */
export function bandBoard(b) {
	const ops = structuredClone(b.ops)
	const f = ops.find((o) => o.id === b.id).p
	const line = f.data.chLine.y
	f.h -= 48
	f.data.chLine.h = f.h
	for (const o of ops) if (o.p.parent === b.id && o.p.data?.kind === 'chEvent' && o.p.data.side === 'below') o.p.h -= 48
	const first = ops.filter((o) => o.p.parent === b.id && o.p.data?.kind === 'chPeriod').sort((p, q) => (p.id < q.id ? -1 : 1))[0]
	Object.assign(first.p, { y: line - 14, h: 28 })
	return { id: b.id, ops }
}

export const E117 = {
	id: 'E117',
	title: 'Testboards Runde 6b (Job 545): „Deutsche Geschichte seit 1945“, „Herbst 1989“, „Website-Relaunch“ gesät; jedes lädt vollständig, jeder Anker liegt auf der Kante, jede Epoche ist eine Klammer unter der Linie (Job 626), auch in einem alten Board; (Job 547) eine Kartenreihe je Seite; (Job 564) Linie außerhalb der Mitte, Frame-Höhe 521 bzw. ≤ 412',
	async run(t, world) {
		const a = await world.actor('alice-6b', { user: 'alice', viewport: DESKTOP })
		const pa = a.page
		try {
			let step = 0
			for (const spec of JSON.parse(fs.readFileSync(SNAPSHOT, 'utf8')).boards) {
				step++
				t.step(`(${step}) ${spec.title}`)
				const board = await world.board(`E117 ${spec.title}`)
				const built = freshIds(spec)
				const res = await seedOps('alice', board, built.ops)
				t.must(Array.isArray(res) && res.length === built.ops.length && res.every((r) => r === 'ok'), `[D] (${step}) gesät: ${built.ops.length} Ops`, (res ?? []).map((r, i) => r === 'ok' ? null : [i, built.ops[i].t, built.ops[i].p.data?.kind, r]).filter(Boolean))
				const srv = await serverMap('alice', board)
				const f = srv.get(built.id)
				await storeCamera(pa, board, { x: f.x - 40, y: f.y + f.h / 2 - 450, scale: 1 })
				await openBoard(a, board)
				const loaded = await until(async () => (await itemMap(pa)).size === srv.size, { timeout: 8000 })
				t.check(loaded, `[C] (${step}) alle ${srv.size} Items in der Szene`, (await itemMap(pa)).size)
				if (!f.data?.ch) continue
				const ch = await until(() => sceneCh(pa, built.id), { timeout: 5000 })
				t.must(ch, `[D] (${step}) der Zeitstrahl in scene().chronos`)
				const kids = [...srv.values()].filter((i) => i.parent === built.id)
				const evs = kids.filter((i) => i.data?.kind === 'chEvent').length
				const bad = (ch.anchors ?? []).filter((q) => Math.abs(q.y - ch.lineY) < 3 - 0.01)
				t.check((ch.anchors ?? []).length === evs && bad.length === 0, `[S] (${step}) jeder Anker auf der Kante (${evs} Ereignisse)`, bad)
				const pers = [...(await itemMap(pa)).values()].filter((i) => i.parent === built.id && i.data?.kind === 'chPeriod')
				t.check(pers.every((i) => i.h === 20 && f.y + i.y >= ch.lineY + 50 - 0.01), `[S] (${step}) jede Epoche eine Klammer unter der Linie (${pers.length})`, pers.map((i) => [i.y, i.h]))
				// (job 547, round 6b step 6) one row of cards on each side: the frame as high as the fixture says
				const seeded = built.ops.find((o) => o.id === built.id).p.h
				const shown = (await itemMap(pa)).get(built.id)?.h
				const target = spec.title.startsWith('Deutsche') ? seeded === 521 : seeded <= 412
				t.check(shown === seeded && f.h === seeded && target, `[S] (${step}) Frame-Höhe der Szene = Server = Fixture (${seeded})`, { shown, server: f.h, seeded })
				// (job 564) the line off the middle: where the fixture laid it (data.chLine), in the scene as on the server
				const line = built.ops.find((o) => o.id === built.id).p.data.chLine
				t.check(line && f.data.chLine?.y === line.y && Math.abs(ch.lineY - (f.y + line.y)) < 0.01, `[S] (${step}) Linie der Szene bei ${line?.y} = Server = Fixture`, { scene: ch.lineY - f.y, server: f.data.chLine, seeded: line })
			}
			t.step('(4) „Deutsche Geschichte“, gespeichert vor Job 626 (Band auf der Linie)')
			const now = JSON.parse(fs.readFileSync(SNAPSHOT, 'utf8')).boards.find((b) => b.title.startsWith('Deutsche'))
			const old = freshIds(bandBoard(now))
			const board = await world.board('E117 Altes Board')
			const res = await seedOps('alice', board, old.ops)
			t.must(Array.isArray(res) && res.every((r) => r === 'ok'), `[D] (4) gesät: ${old.ops.length} Ops`, res)
			const f = (await serverMap('alice', board)).get(old.id)
			await storeCamera(pa, board, { x: f.x - 40, y: f.y + f.h / 2 - 450, scale: 1 })
			await openBoard(a, board)
			await until(async () => (await itemMap(pa)).size === old.ops.length, { timeout: 8000 })
			// items() has the stored boxes: what shows is checked by what a click takes
			const at = async (name, i, x, y) => {
				const p = await K.w2s(pa, x, y)
				await pa.keyboard.press('Escape')
				await pa.mouse.click(p.x, p.y)
				const id = old.ops[i].id
				t.check(await until(async () => JSON.stringify(await K.selection(pa)) === JSON.stringify([id]), { timeout: 2000 }), `[S] (4) ${name}`, await K.selection(pa))
			}
			const boxOf = (i) => now.ops[i].p
			const first = old.ops.findIndex((o) => o.p.data?.kind === 'chPeriod' && o.p.h === 28)
			await at('die Klammer der ersten Epoche unter der Linie', first, f.x + boxOf(first).x + 300, f.y + boxOf(first).y + 10)
			const below = now.ops.findIndex((o) => o.p.data?.kind === 'chEvent' && o.p.data.side === 'below' && o.p.x < 1100)
			await at('die Karte unter den Klammern', below, f.x + boxOf(below).x + boxOf(below).w / 2, f.y + boxOf(below).y + boxOf(below).h - 12)
			await pa.keyboard.press('Escape')
			await new Promise((r) => setTimeout(r, 1500))
			const after = await serverMap('alice', board)
			const wrote = old.ops.filter((o) => after.get(o.id)?.y !== o.p.y || after.get(o.id)?.h !== o.p.h).map((o) => o.id)
			t.check(wrote.length === 0, '[B] (4) beim Öffnen wird nichts geschrieben', wrote)
		} finally {
			await world.drop(a)
		}
	},
}

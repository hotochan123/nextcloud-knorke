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
 *   edge towards its card: never on the band of a period on the line (at
 *   least 14 from the middle of the line for a date on the band, at least 3
 *   for any other).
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
 * @param {object[]} items the items of the server
 * @param {string} fid a chronology
 * @return {Map<string, number>} the edge each event's anchor must keep from the middle of the line: 14 on a band, else 3
 */
function edges(items, fid) {
	const kids = items.filter((i) => i.parent === fid)
	const bands = kids.filter((i) => i.data?.kind === 'chPeriod' && i.data.display !== 'bracket').map((i) => [i.data.from, i.data.to])
	return new Map(kids.filter((i) => i.data?.kind === 'chEvent').map((i) => [i.id, bands.some(([a, b]) => i.data.at >= a && i.data.at <= b) ? 14 : 3]))
}

export const E117 = {
	id: 'E117',
	title: 'Testboards Runde 6b (Job 545): „Deutsche Geschichte seit 1945“, „Herbst 1989“, „Website-Relaunch“ gesät; jedes lädt vollständig, jeder Anker liegt auf der Kante, keiner im Band einer Epoche; (Job 547) eine Kartenreihe je Seite; (Job 564) Linie außerhalb der Mitte, Frame-Höhe 499 bzw. ≤ 412',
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
				const want = edges([...srv.values()], built.id)
				const bad = (ch.anchors ?? []).filter((q) => Math.abs(q.y - ch.lineY) < (want.get(q.id) ?? 3) - 0.01)
				t.check((ch.anchors ?? []).length === want.size && bad.length === 0, `[S] (${step}) jeder Anker auf der Kante, keiner im Band (${want.size} Ereignisse)`, bad)
				// (job 547, round 6b step 6) one row of cards on each side: the frame as high as the fixture says
				const seeded = built.ops.find((o) => o.id === built.id).p.h
				const shown = (await itemMap(pa)).get(built.id)?.h
				const target = spec.title.startsWith('Deutsche') ? seeded === 499 : seeded <= 412
				t.check(shown === seeded && f.h === seeded && target, `[S] (${step}) Frame-Höhe der Szene = Server = Fixture (${seeded})`, { shown, server: f.h, seeded })
				// (job 564) the line off the middle: where the fixture laid it (data.chLine), in the scene as on the server
				const line = built.ops.find((o) => o.id === built.id).p.data.chLine
				t.check(line && f.data.chLine?.y === line.y && Math.abs(ch.lineY - (f.y + line.y)) < 0.01, `[S] (${step}) Linie der Szene bei ${line?.y} = Server = Fixture`, { scene: ch.lineY - f.y, server: f.data.chLine, seeded: line })
			}
		} finally {
			await world.drop(a)
		}
	},
}

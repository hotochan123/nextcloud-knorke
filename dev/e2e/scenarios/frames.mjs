/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Frames in frames (factory job 290).
 *
 * E103 alice (owner, Chromium 1440 × 900, mouse) on a board of her own:
 * frame G "Innen" (500 × 400) at (1800, 0) with note N, seeded FIRST (its z
 * lies below), then frame F "Außen" (1400 × 1000) at (0, 0). The board
 * opens at 50 %. Steps:
 *   (1) G dragged by its tab so that it lands completely inside F: G lies
 *       in F (parent F, x/y relative to F), locally and on the server, and
 *       it is drawn above F on the static layer (__knorke.staticOrder())
 *       although its z is lower;
 *   (2) F dragged by its tab 400 to the right: G and N move along (G keeps
 *       parent F and its relative place, N keeps parent G), G stays above F.
 * Own board, no instance setting: before E09, after E101.
 * Flake gate: --only E103 --repeat 3.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene,
 * [D] a harness precondition, [B] a server answer. Waiting polls from Node
 * with until() (CSP, trap 9.10).
 */
import { K, put, ulid, seedOps, openBoard, until, sleep, itemMap, dragPath } from '../lib/harness.mjs'

/** The camera alice opens with: 50 %, world (0, 0) 200 px right of and 300 px below the canvas corner. */
const CAM = Object.freeze({ x: -400, y: -600, scale: 0.5 })
/** The middle of a frame's title tab, world units above and right of its top-left corner (job 243: band 40 high). */
const TAB = Object.freeze({ dx: 40, dy: -20 })

/** @return {Promise<string[]>} the static layer's ids, bottom first */
const orderOf = (page) => page.evaluate(() => window.__knorke.staticOrder?.() ?? []).catch(() => [])
/** @return {Promise<object|null>} an item as the server holds it */
async function serverItem(page, id) {
	for (const s of await K.serverItems(page)) {
		const o = JSON.parse(s)
		if (o.id === id) return o
	}
	return null
}

export const E103 = {
	id: 'E103',
	title: 'Frames in Frames (Job 290): ein Frame ganz in einem anderen abgelegt gehört zu ihm und liegt darüber, obwohl sein z kleiner ist; der äußere Frame verschoben nimmt den inneren mit seiner Notiz mit',
	async run(t, world) {
		const board = await world.board('E103 Frames in Frames')
		const F = ulid()
		const G = ulid()
		const N = ulid()
		const res = await seedOps('alice', board, [
			put.frame(G, { x: 1800, y: 0, w: 500, h: 400, data: { title: 'Innen' } }),
			put.sticky(N, { x: 40, y: 80, parent: G, data: { text: 'Notiz' } }),
			put.frame(F, { x: 0, y: 0, w: 1400, h: 1000, data: { title: 'Außen' } }),
		])
		t.must(res.every((x) => x === 'ok'), '[B] Vorbedingung: zwei Frames und eine Notiz gesät', res)
		const a = await world.actor('alice-frames', { user: 'alice' })
		const pa = a.page
		try {
			await pa.evaluate(([k, v]) => localStorage.setItem(k, v), [`knorke.cam.${board}`, JSON.stringify(CAM)])
			await openBoard(a, board)
			const cam = await K.camera(pa)
			t.must(Math.abs(cam.scale - 0.5) < 1e-9, '[D] Vorbedingung: alice öffnet mit 50 %', cam)
			const order0 = await orderOf(pa)
			t.must(order0.indexOf(G) >= 0 && order0.indexOf(G) < order0.indexOf(F), '[D] Vorbedingung: G liegt zuerst unter F (kleineres z)', order0)

			t.step('(1) G am Reiter ganz in F ziehen')
			const from = await K.w2s(pa, 1800 + TAB.dx, TAB.dy)
			const to = await K.w2s(pa, 300 + TAB.dx, 300 + TAB.dy)
			await dragPath(pa, from, to, { steps: 16 })
			const inF = await until(async () => {
				const g = (await itemMap(pa)).get(G)
				return g && g.parent === F && g.x === 300 && g.y === 300
			}, { timeout: 5000 })
			t.check(inF, '[S] (1) G liegt in F bei (300, 300)', (await itemMap(pa)).get(G))
			t.check(await until(async () => (await serverItem(pa, G))?.parent === F, { timeout: 8000 }), '[B] (1) der Server hält G in F', await serverItem(pa, G))
			const order1 = await orderOf(pa)
			t.check(order1.indexOf(G) > order1.indexOf(F), '[S] (1) G wird über F gezeichnet', order1)
			await sleep(500)

			t.step('(2) F am Reiter 400 nach rechts ziehen: G und N gehen mit')
			const n0 = await K.rect(pa, N)
			const f0 = await K.w2s(pa, TAB.dx, TAB.dy)
			const f1 = await K.w2s(pa, 400 + TAB.dx, TAB.dy)
			await dragPath(pa, f0, f1, { steps: 16 })
			const moved = await until(async () => (await itemMap(pa)).get(F)?.x === 400, { timeout: 5000 })
			t.check(moved, '[S] (2) F steht bei x = 400', (await itemMap(pa)).get(F))
			const m = await itemMap(pa)
			t.check(m.get(G)?.parent === F && m.get(G)?.x === 300 && m.get(N)?.parent === G, '[S] (2) G bleibt in F an seinem Platz, N in G', { G: m.get(G), N: m.get(N) })
			const n1 = await K.rect(pa, N)
			t.check(!!n0 && !!n1 && Math.abs(n1.x - n0.x - 200) < 2 && Math.abs(n1.y - n0.y) < 2, '[S] (2) N ist auf dem Bildschirm 200 px (400 bei 50 %) mitgewandert', { n0, n1 })
			const order2 = await orderOf(pa)
			t.check(order2.indexOf(G) > order2.indexOf(F), '[S] (2) G bleibt über F', order2)
			t.check(await until(async () => (await serverItem(pa, F))?.x === 400, { timeout: 8000 }), '[B] (2) der Server hält F bei x = 400', await serverItem(pa, F))
		} finally {
			await world.drop(a)
		}
	},
}

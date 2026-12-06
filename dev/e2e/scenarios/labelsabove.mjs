/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Labels above lines (factory job 363).
 *
 * E108 alice on a board of her own: connector A (older, black, label "Ja",
 * left to right through (300, 200)) and connector B (newer, red, 8 wide, top
 * to bottom through x = 300, no label), so B runs through A's label pill.
 * The pixels are read from the static layer's canvas at world points
 * (worldToScreen, the overscan as in E105). Steps:
 *   (1) In the pill's top padding (x 297…303, y 188…190) no red pixel: the
 *       pill lies above B's line; above the pill (y 150…152) B is red.
 *   (2) A moves down by 60 (a patch through the server): the pill at
 *       y 248…250 has no red pixel, the old place shows B again.
 *   (3) A new label "Jawohl" (through the server): still no red pixel.
 *   (4) A is deleted: its pill goes, B is red there.
 * Own board, no instance setting: before E09, after E107.
 * Flake gate: --only E108 --repeat 3.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene,
 * [U] the interface, [D] a harness precondition, [B] a server answer.
 */
import { K, put, ulid, seedOps, openBoard, until, itemMap } from '../lib/harness.mjs'

const CAM = Object.freeze({ x: 0, y: 0, scale: 1 })
const RED = '#e01b24'

/**
 * @return {Promise<number>} red pixels (r > 180, g < 90, b < 90) of the static layer's canvas
 *   inside the world rectangle [x0, x1] × [y0, y1]; -1 when it cannot be read
 */
const redIn = (page, x0, y0, x1, y1) => page.evaluate(([a, b, c, d]) => {
	const k = window.__knorke
	const cv = document.querySelector('.konvajs-content canvas')
	const ov = k.scene()?.overscan
	const p = k.worldToScreen(a, b)
	const q = k.worldToScreen(c, d)
	if (!cv || !ov || !p || !q) return -1
	const host = cv.parentElement.parentElement.getBoundingClientRect()
	const pr = cv.width / cv.parentElement.clientWidth
	const x = Math.floor((p.x - host.left + ov.l) * pr)
	const y = Math.floor((p.y - host.top + ov.t) * pr)
	const w = Math.max(1, Math.ceil((q.x - p.x) * pr))
	const h = Math.max(1, Math.ceil((q.y - p.y) * pr))
	if (x < 0 || y < 0 || x + w > cv.width || y + h > cv.height) return -1
	const px = cv.getContext('2d').getImageData(x, y, w, h).data
	let n = 0
	for (let i = 0; i < px.length; i += 4) if (px[i] > 180 && px[i + 1] < 90 && px[i + 2] < 90 && px[i + 3] > 200) n++
	return n
}, [x0, y0, x1, y1]).catch(() => -1)

export const E108 = {
	id: 'E108',
	title: 'Beschriftungen über Linien (Job 363): die Pille eines älteren Verbinders liegt über der Linie eines späteren, auch nach Verschieben und neuem Text; gelöscht ist sie weg',
	async run(t, world) {
		const board = await world.board('E108 Beschriftungen')
		const [A, B] = [ulid(), ulid()]
		const res = await seedOps('alice', board, [
			put.connector(A, { x: 0, y: 200 }, { x: 600, y: 200 }, { data: { label: 'Ja' }, style: { endCap: 'none' } }),
			put.connector(B, { x: 300, y: 0 }, { x: 300, y: 400 }, { style: { stroke: RED, strokeWidth: 8, endCap: 'none' } }),
		])
		t.must(res.every((x) => x === 'ok'), '[B] Vorbedingung: zwei Verbinder gesät', res)
		const a = await world.actor('alice-labels', { user: 'alice' })
		const pa = a.page
		try {
			await pa.evaluate(([k, v]) => localStorage.setItem(k, v), [`knorke.cam.${board}`, JSON.stringify(CAM)])
			await openBoard(a, board)
			t.must(await until(async () => (await K.camera(pa))?.scale === 1, { timeout: 5000 }), '[D] Vorbedingung: das Board steht bei 100 %', await K.camera(pa))
			await K.waitIdle(pa, 10000)
			t.must(await until(async () => (await redIn(pa, 297, 150, 303, 152)) > 0, { timeout: 5000 }), '[D] Vorbedingung: B ist über der Pille rot zu sehen', await redIn(pa, 297, 150, 303, 152))

			t.step('(1) die Pille von A liegt über der Linie von B')
			t.check(await until(async () => (await redIn(pa, 297, 188, 303, 190)) === 0, { timeout: 3000 }), '[S] (1) kein rotes Pixel in der Pille', await redIn(pa, 297, 188, 303, 190))

			t.step('(2) A rückt um 60 nach unten')
			const r2 = await seedOps('alice', board, [{ o: 'patch', id: A, p: { 'data.start': { x: 0, y: 260 }, 'data.end': { x: 600, y: 260 } } }])
			t.must(r2.every((x) => x === 'ok'), '[B] (2) der Server nimmt die Verschiebung an', r2)
			t.must(await until(async () => (await itemMap(pa)).get(A)?.data?.start?.y === 260, { timeout: 5000 }), '[D] (2) die Verschiebung ist angekommen')
			t.check(await until(async () => (await redIn(pa, 297, 188, 303, 190)) > 0, { timeout: 3000 }), '[S] (2) am alten Platz ist B wieder rot', await redIn(pa, 297, 188, 303, 190))
			t.check(await until(async () => (await redIn(pa, 297, 248, 303, 250)) === 0, { timeout: 3000 }), '[S] (2) die Pille am neuen Platz bleibt über B', await redIn(pa, 297, 248, 303, 250))

			t.step('(3) neuer Text „Jawohl“')
			const r3 = await seedOps('alice', board, [{ o: 'patch', id: A, p: { 'data.label': 'Jawohl' } }])
			t.must(r3.every((x) => x === 'ok'), '[B] (3) der Server nimmt den Text an', r3)
			t.must(await until(async () => (await itemMap(pa)).get(A)?.data?.label === 'Jawohl', { timeout: 5000 }), '[D] (3) der Text ist angekommen')
			await K.waitIdle(pa, 5000)
			t.check(await until(async () => (await redIn(pa, 297, 248, 303, 250)) === 0, { timeout: 3000 }), '[S] (3) die Pille bleibt über B', await redIn(pa, 297, 248, 303, 250))

			t.step('(4) A wird gelöscht')
			const r4 = await seedOps('alice', board, [{ o: 'remove', id: A }])
			t.must(r4.every((x) => x === 'ok'), '[B] (4) der Server löscht A', r4)
			t.check(await until(async () => (await redIn(pa, 297, 248, 303, 250)) > 0, { timeout: 5000 }), '[S] (4) die Pille ist weg, B rot', await redIn(pa, 297, 248, 303, 250))
		} finally {
			await world.drop(a)
		}
	},
}

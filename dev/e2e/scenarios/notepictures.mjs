/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Notes as pictures (factory job 292).
 *
 * E105 alice (owner, Chromium 1440 × 900, keyboard and mouse) on a board of
 * her own with the tag "Rot" (route 44) and note N "alt" at (0, 0), opened
 * at 100 % (stored camera). __knorke.notePicture(N) tells whether N is drawn
 * from its picture and how its pixels differ from a live drawing (mean per
 * channel, % of pixels differing by more than 32). Steps:
 *   (1) N is drawn from its picture, the same pixels as live;
 *   (2) a double click opens N's editor, Ctrl+A, "neu", Esc: N stores "neu",
 *       draws "neu", from a picture again, the same pixels;
 *   (3) a change through the server (the fill #a8d8f8) arrives: the picture
 *       follows, the same pixels;
 *   (4) a change through the server gives N the tag: its tag row shows
 *       (scene().tags), the picture follows, the same pixels;
 *   (5) (round 2 of the fresh review) Ctrl + wheel zooms in over N, Shift+0
 *       back to 100 %: the camera lies between two pixels, N still the same
 *       pixels;
 *   (6) the same on a second page at device pixel ratio 1.5 (the Galaxy Tab).
 * Own board, no instance setting: directly after E104, before E09.
 * Flake gate: --only E105 --repeat 3.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene,
 * [D] a harness precondition, [B] a server answer.
 */
import { K, api, put, ulid, seedOps, openBoard, until, centerOf, itemMap } from '../lib/harness.mjs'

const EDITOR = 'textarea[data-knorke-editor]'
const CAM = Object.freeze({ x: -400, y: -200, scale: 1 })

/**
 * @return {Promise<object|null>} whether N is drawn from its picture (__knorke.notePicture) and how
 *   the static layer around it (its screen box + 30 px) differs from a live drawing: the mean
 *   difference per channel and the % of pixels differing by more than 32
 */
const picture = (page, id) => page.evaluate((i) => {
	const k = window.__knorke
	const box = k.itemScreenRect(i)
	const c = document.querySelector('.konvajs-content canvas')
	const ov = k.scene()?.overscan
	if (!box || !c || !ov) return null
	// itemScreenRect is in page coordinates; the static layer's canvas lies at (−l, −t) of the scene host
	const host = c.parentElement.parentElement.getBoundingClientRect()
	const pr = c.width / c.parentElement.clientWidth
	const x = Math.max(0, Math.floor((box.x - host.left - 30 + ov.l) * pr))
	const y = Math.max(0, Math.floor((box.y - host.top - 30 + ov.t) * pr))
	const w = Math.min(c.width - x, Math.ceil((box.w + 60) * pr))
	const h = Math.min(c.height - y, Math.ceil((box.h + 60) * pr))
	const read = () => c.getContext('2d').getImageData(x, y, w, h).data
	const held = k.notePicture(i)
	const on = read()
	k.notePicture(i, false)
	const off = read()
	k.notePicture(i, true)
	let sum = 0
	let big = 0
	for (let j = 0; j < on.length; j += 4) {
		let m = 0
		for (let q = j; q < j + 4; q++) {
			const d = Math.abs(on[q] - off[q])
			sum += d
			m = Math.max(m, d)
		}
		if (m > 32) big++
	}
	return { held, mean: sum / on.length, bigPct: 400 * big / on.length }
}, id).catch(() => null)
/** @return {Promise<boolean>} N is drawn from its picture (read only, nothing is redrawn) */
const held = (page, id) => page.evaluate((i) => window.__knorke.notePicture(i) === true, id).catch(() => false)
/**
 * Waits until N is drawn from a picture, then compares ONCE: the comparison draws every picture
 * anew, so a retry would hide a stale one.
 *
 * @return {Promise<object|null>} picture() of N
 */
async function settled(page, id) {
	await K.waitIdle(page, 10000)
	await until(() => held(page, id), { timeout: 5000 })
	return picture(page, id)
}
/**
 * Ctrl + wheel over the note (three steps in), then Shift+0 back to 100 %.
 *
 * @return {Promise<object>} the camera after
 */
async function zoomBack(page, id) {
	const c = await centerOf(page, id)
	await page.mouse.move(c.x + 37, c.y + 23)
	await page.keyboard.down('Control')
	for (let i = 0; i < 3; i++) await page.mouse.wheel(0, -100)
	await page.keyboard.up('Control')
	await K.waitIdle(page, 10000)
	await page.keyboard.press('Shift+Digit0')
	await until(async () => (await K.camera(page))?.scale === 1, { timeout: 5000 })
	await K.waitIdle(page, 10000)
	return K.camera(page)
}
/** @return {boolean} drawn from its picture and the same pixels as live */
const same = (p) => p?.held === true && p.mean <= 0.05 && p.bigPct === 0
/**
 * The same at pixel ratio 1.5: there a loaded machine makes the browser draw the edges of letters in one of two ways,
 * also on two bare canvases of one page (mean 0.075, 0.14 %; the picture stays the same). A picture that is wrong is
 * further off: 0.42 and 0.73 % for a quarter of a pixel, 0.72 and 1.17 % for one drawn at another size.
 *
 * @return {boolean} drawn from its picture and the same but for that
 */
const sameText = (p) => p?.held === true && p.mean <= 0.15 && p.bigPct <= 0.3

export const E105 = {
	id: 'E105',
	title: 'Notizbilder (Job 292): eine Notiz bei 100 % kommt aus ihrem Bild, pixelgleich mit dem Live-Zeichnen; nach Text tippen, neuer Farbe und neuem Tag (beide über den Server) wieder aus einem Bild und pixelgleich',
	async run(t, world) {
		const board = await world.board('E105 Notizbilder')
		const N = ulid()
		const tag = { id: ulid(), name: 'Rot', color: '#e53935' }
		const seeded = await api('alice', 'PUT', `/api/v1/boards/${board}/tags`, { action: 'add', tags: [tag] })
		t.must(seeded.status === 200, '[B] Vorbedingung: Route 44 legt den Tag an', seeded.status)
		const res = await seedOps('alice', board, [put.sticky(N, { x: 0, y: 0, data: { text: 'alt' }, style: { fill: '#fff6b6' } })])
		t.must(res.every((x) => x === 'ok'), '[B] Vorbedingung: Notiz gesät', res)
		const a = await world.actor('alice-pictures', { user: 'alice' })
		const pa = a.page
		let b = null
		try {
			await pa.evaluate(([k, v]) => localStorage.setItem(k, v), [`knorke.cam.${board}`, JSON.stringify(CAM)])
			await openBoard(a, board)
			t.must(await until(async () => (await K.camera(pa))?.scale === 1, { timeout: 5000 }), '[D] Vorbedingung: das Board steht bei 100 %', await K.camera(pa))
			await K.waitIdle(pa, 10000)

			t.step('(1) N kommt aus seinem Bild')
			{
				const p = await settled(pa, N)
				t.check(same(p), '[S] (1) aus dem Bild, pixelgleich', p)
			}

			t.step('(2) Text tippen')
			const c = await centerOf(pa, N)
			await pa.mouse.dblclick(c.x, c.y)
			await pa.locator(EDITOR).first().waitFor({ state: 'visible', timeout: 5000 })
			await pa.keyboard.press('ControlOrMeta+a')
			await pa.keyboard.type('neu')
			await pa.keyboard.press('Escape')
			t.check(await until(async () => (await itemMap(pa)).get(N)?.data?.text === 'neu', { timeout: 5000 }), '[S] (2) N speichert „neu“', (await itemMap(pa)).get(N)?.data)
			t.check(await until(async () => (await pa.evaluate((i) => window.__knorke.drawnText?.(i) ?? null, N))?.text === 'neu', { timeout: 3000 }), '[S] (2) „neu“ gezeichnet')
			{
				const p = await settled(pa, N)
				t.check(same(p), '[S] (2) wieder aus einem Bild, pixelgleich', p)
			}

			t.step('(3) neue Farbe über den Server')
			const r3 = await seedOps('alice', board, [{ o: 'patch', id: N, p: { 'style.fill': '#a8d8f8' } }])
			t.must(r3.every((x) => x === 'ok'), '[B] (3) Farbe gesendet', r3)
			t.check(await until(async () => (await itemMap(pa)).get(N)?.style?.fill === '#a8d8f8', { timeout: 8000 }), '[S] (3) die Farbe kommt an', (await itemMap(pa)).get(N)?.style)
			{
				const p = await settled(pa, N)
				t.check(same(p), '[S] (3) das Bild folgt, pixelgleich', p)
			}

			t.step('(4) neuer Tag über den Server')
			const r4 = await seedOps('alice', board, [{ o: 'patch', id: N, p: { 'data.tags': [tag.id] } }])
			t.must(r4.every((x) => x === 'ok'), '[B] (4) Tag gesendet', r4)
			const row = async () => (await K.scene(pa))?.tags?.find?.((x) => x.id === N) ?? null
			t.check(await until(async () => (await row())?.shown?.length === 1, { timeout: 8000 }), '[S] (4) die Tag-Zeile zeigt den Tag', await row())
			{
				const p = await settled(pa, N)
				t.check(same(p), '[S] (4) das Bild folgt, pixelgleich', p)
			}

			t.step('(5) Strg+Rad, Umschalt+0: 100 % zwischen zwei Pixeln')
			const frac = await zoomBack(pa, N)
			t.check(frac.scale === 1 && (!Number.isInteger(frac.x) || !Number.isInteger(frac.y)), '[D] (5) Kamera bei 100 % zwischen zwei Pixeln', frac)
			{
				const p = await settled(pa, N)
				t.check(same(p), '[S] (5) pixelgleich', p)
			}

			t.step('(6) Pixelverhältnis 1,5')
			b = await world.actor('alice-pictures-15', { user: 'alice', viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 })
			await b.page.evaluate(([k, v]) => localStorage.setItem(k, v), [`knorke.cam.${board}`, JSON.stringify(CAM)])
			await openBoard(b, board)
			{
				const p = await settled(b.page, N)
				t.check(sameText(p), '[S] (6) bei 100 % wie live gezeichnet', p)
			}
			await zoomBack(b.page, N)
			{
				const p = await settled(b.page, N)
				t.check(sameText(p), '[S] (6) nach Strg+Rad und Umschalt+0 wie live gezeichnet', p)
			}
		} finally {
			await world.drop(a)
			if (b) await world.drop(b)
		}
	},
}

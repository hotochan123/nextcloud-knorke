/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * A frame lies above an older frame together with everything inside it (factory job 658).
 *
 * E133 on a board of alice's own: frame „Ideen für den Betriebsausflug an den Bodensee“
 * (1600 × 1000) full of notes (6 × 4, 200 × 200, 40 apart), seeded.
 *   (1) alice on a desktop 1440 × 900 (mouse, dark theme) picks "Insert" → "Project plan":
 *       on the static layer (__knorke.staticOrder()) the plan lies above every note of the
 *       frame; a note of the frame under the plan's inside is not drawn there (the canvas
 *       pixel at its middle is not the note colour), nor under the plan's tab;
 *   (1b) she renames the plan by a double click on its tab: "Ausflugsplan";
 *   (1c) zoomed out to 8 % (LOD 2, the painted sketch): the covered note is still not
 *       painted over the plan;
 *   (2) alice on a Galaxy Tab 820 × 1180 (touch through CDP, fine pointer) opens the board and
 *       taps the middle of that covered note: it is not selected; (2b) a note put into the plan
 *       is drawn above the frame's notes, a tap selects it and a finger drags it 120 px to the
 *       right: it moves and stays in the plan.
 *   (3) (round 1) alice, desktop: a newer frame "Deckel" over the empty plan hides the plan's
 *       hint "Drag here to add a bar" (the screen pixel inside the hint becomes the lid's fill,
 *       as beside it) and the plan's note.
 * Screenshots of each step land in the run's output folder (E133-*.png).
 * Own board, no instance setting: before E09, directly after E132. Flake
 * gate: --only E133 --repeat 3.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene,
 * [C] session and UI, [D] a harness precondition, [B] a server answer.
 */
import { K, DESKTOP, TABLET, openBoard, until, idSet, itemMap, sleep, seedOps, put, ulid } from '../lib/harness.mjs'
import { decodePng } from '../lib/png.mjs'

/** The colour of the seeded notes. */
const NOTE = [0xff, 0xd6, 0xa5]
const TITLE = 'Ideen für den Betriebsausflug an den Bodensee'
const TAB = 40

async function storeCamera(page, board, cam) {
	await page.evaluate(([k, v]) => localStorage.setItem(k, v), [`knorke.cam.${board}`, JSON.stringify(cam)])
}

/** A screenshot into the run's output folder (KD_E2E_OUT), E133-<name>.png. */
async function shot(page, name) {
	const dir = process.env.KD_E2E_OUT
	if (dir) await page.screenshot({ path: `${dir}/E133-${name}.png` }).catch(() => {})
}

/** The colour [r, g, b] the board's static layer shows at a client point, or null. */
function pixelAt(page, at) {
	return page.evaluate(([x, y]) => {
		const c = document.querySelector('.knorke-canvas .konvajs-content canvas')
		const r = c?.getBoundingClientRect()
		if (!c || !r || !r.width || !r.height) return null
		const d = c.getContext('2d').getImageData(Math.floor((x - r.left) * c.width / r.width), Math.floor((y - r.top) * c.height / r.height), 1, 1).data
		return [d[0], d[1], d[2]]
	}, [at.x, at.y]).catch(() => null)
}

/** The colour [r, g, b] on screen at a client point, all layers (a 1 × 1 screenshot). */
async function screenAt(page, at) {
	const img = decodePng(await page.screenshot({ clip: { x: Math.round(at.x), y: Math.round(at.y), width: 1, height: 1 } }))
	return img.pixel(0, 0).slice(0, 3)
}

const same = (a, b) => Array.isArray(a) && Array.isArray(b) && a.every((v, i) => Math.abs(v - b[i]) <= 3)
const isNote = (p) => Array.isArray(p) && p.every((v, i) => Math.abs(v - NOTE[i]) <= 3)
const inside = (pt, r) => pt.x > r.x + 4 && pt.y > r.y + 4 && pt.x < r.x + r.w - 4 && pt.y < r.y + r.h - 4
const mid = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 })

/** A finger tap through CDP. */
async function fingerTap(cdp, p) {
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y }] })
	await sleep(40)
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
	await sleep(160)
}

export const E133 = {
	id: 'E133',
	title: 'Stapelordnung (Job 658): ein Projektplan aus „Einfügen“ liegt samt Inhalt über einem älteren Rahmen voller Notizen; eine verdeckte Notiz ist nicht zu sehen und per Finger nicht zu treffen',
	async run(t, world) {
		const board = await world.board('E133 Stapel')
		const BIG = ulid()
		const notes = []
		for (let k = 0; k < 24; k++) notes.push(put.sticky(ulid(), { x: 40 + (k % 6) * 240, y: 40 + Math.floor(k / 6) * 240, parent: BIG, data: { text: 'Idee ' + (k + 1) }, style: { fill: '#ffd6a5' } }))
		const res = await seedOps('alice', board, [put.frame(BIG, { x: 0, y: 0, w: 1600, h: 1000, data: { title: TITLE } }), ...notes])
		t.must(res.every((x) => x === 'ok'), '[B] Vorbedingung: Rahmen mit 24 Notizen', res)
		const ids = notes.map((n) => n.id)

		const a = await world.actor('alice-stack', { user: 'alice', viewport: DESKTOP, colorScheme: 'dark' })
		const pa = a.page
		let P = null
		let covered = null
		try {
			t.step('(1) Desktop, dunkel: Einfügen → Projektplan über dem vollen Rahmen')
			await storeCamera(pa, board, { x: -200, y: -150, scale: 1 })
			await openBoard(a, board)
			const before = await idSet(pa)
			await pa.locator('[data-knorke-tool=insert]').first().click({ timeout: 3000 })
			await pa.locator('[data-knorke-insert=plan]').first().click({ timeout: 3000 })
			P = await until(async () => {
				for (const [k, it] of await itemMap(pa)) if (!before.has(k) && it.t === 'frame') return k
				return null
			}, { timeout: 4000 })
			t.must(P, '[C] (1) ein neuer Projektplan')
			await pa.keyboard.press('Escape')
			await sleep(500)
			await shot(pa, '1-desktop-plan')
			const order = await pa.evaluate(() => window.__knorke.staticOrder?.() ?? [])
			const at = order.indexOf(P)
			const shown = ids.filter((id) => order.includes(id))
			t.must(at >= 0 && shown.length > 0, '[D] (1) der Plan und Notizen des Rahmens sind gezeichnet', { at, shown: shown.length })
			t.check(shown.every((id) => order.indexOf(id) < at), '[S] (1) der Plan liegt über allen Notizen des Rahmens', { at, notes: shown.map((id) => order.indexOf(id)) })
			const plan = await K.rect(pa, P)
			for (const id of ids) {
				const r = await K.rect(pa, id)
				if (r && inside(mid(r), plan)) {
					covered = id
					break
				}
			}
			t.must(covered, '[D] (1) eine Notiz des Rahmens liegt unter dem Plan', plan)
			const px = await pixelAt(pa, mid(await K.rect(pa, covered)))
			t.check(px && !isNote(px), '[S] (1) die Notiz unter dem Plan ist nicht zu sehen (kein Notizgelb in ihrer Mitte)', px)
			const s = (await K.camera(pa))?.scale ?? 1
			const tab = { x: plan.x + 30, y: plan.y - (TAB * s) / 2 }
			const tp = await pixelAt(pa, tab)
			t.check(tp && !isNote(tp), '[S] (1) der Reiter des Plans liegt über den Notizen', { tab, tp })

			t.step('(1b) Doppelklick auf den Reiter: den Plan umbenennen')
			await pa.mouse.dblclick(plan.x + 40, plan.y - (TAB * s) / 2)
			await sleep(500)
			await pa.keyboard.press('Control+a')
			await pa.keyboard.type('Ausflugsplan')
			await pa.keyboard.press('Enter')
			const renamed = await until(async () => (await itemMap(pa)).get(P)?.data?.title === 'Ausflugsplan', { timeout: 4000 })
			await shot(pa, '1b-desktop-renamed')
			t.check(renamed, '[C] (1b) der Reiter ist erreichbar: der Plan heißt „Ausflugsplan“', (await itemMap(pa)).get(P)?.data?.title)
		} finally {
			await world.drop(a)
		}

		const c = await world.actor('alice-stack-far', { user: 'alice', viewport: DESKTOP })
		const pc = c.page
		try {
			t.step('(1c) herausgezoomt auf 8 % (grobes Bild): die Notiz bleibt unter dem Plan')
			await storeCamera(pc, board, { x: -1500, y: -1500, scale: 0.08 })
			await openBoard(c, board)
			await sleep(600)
			const far = await K.rect(pc, covered)
			const fp = far ? await pixelAt(pc, mid(far)) : null
			await shot(pc, '1c-desktop-lod2')
			t.must(far && (await K.camera(pc))?.scale < 0.1, '[D] (1c) das Board ist herausgezoomt', { far, cam: await K.camera(pc) })
			t.check(fp && !isNote(fp), '[S] (1c) auch im groben Bild ist die verdeckte Notiz nicht zu sehen', fp)
		} finally {
			await world.drop(c)
		}

		const NP = ulid()
		const seeded = await seedOps('alice', board, [put.sticky(NP, { x: 400, y: 150, w: 160, h: 120, parent: P, data: { text: 'Bus buchen' }, style: { fill: '#b8f0a1' } })])
		t.must(seeded.every((x) => x === 'ok'), '[B] (2b) Vorbedingung: eine Notiz im Plan', seeded)
		const b = await world.actor('alice-stack-tab', { user: 'alice', touch: true, fine: true, viewport: TABLET })
		const pb = b.page
		try {
			t.step('(2) Galaxy Tab, Finger: Tipp auf die verdeckte Notiz')
			await storeCamera(pb, board, { x: -200, y: -150, scale: 1 })
			await openBoard(b, board)
			await sleep(400)
			const r = await K.rect(pb, covered)
			const plan = await K.rect(pb, P)
			t.must(r && plan && inside(mid(r), plan), '[D] (2) die Notiz liegt auch hier unter dem Plan', { r, plan })
			await shot(pb, '2-tablet-before')
			const cdp = await b.ctx.newCDPSession(pb)
			await fingerTap(cdp, mid(r))
			await sleep(300)
			const sel = await K.selection(pb)
			await shot(pb, '2-tablet-tap')
			t.check(Array.isArray(sel) && !sel.includes(covered), '[C] (2) der Tipp wählt die verdeckte Notiz nicht', sel)

			t.step('(2b) Finger: die Notiz im Plan antippen und 120 px nach rechts ziehen')
			const order = await pb.evaluate(() => window.__knorke.staticOrder?.() ?? [])
			t.check(order.includes(NP) && ids.filter((id) => order.includes(id)).every((id) => order.indexOf(id) < order.indexOf(NP)), '[S] (2b) die Notiz im Plan liegt über den Notizen des Rahmens', order.indexOf(NP))
			const n = await K.rect(pb, NP)
			t.must(n, '[D] (2b) die Notiz im Plan ist zu sehen')
			await fingerTap(cdp, mid(n))
			t.check(await until(async () => (await K.selection(pb))?.includes(NP), { timeout: 3000 }), '[C] (2b) der Tipp wählt die Notiz im Plan', await K.selection(pb))
			const x0 = (await itemMap(pb)).get(NP)?.x
			const from = mid(n)
			await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from.x, y: from.y }] })
			for (let i = 1; i <= 12; i++) {
				await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + 10 * i, y: from.y }] })
				await sleep(16)
			}
			await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
			const moved = await until(async () => {
				const it = (await itemMap(pb)).get(NP)
				return it && Math.abs(it.x - x0 - 120) < 25 ? it : null
			}, { timeout: 4000 })
			await shot(pb, '2b-tablet-moved')
			t.check(moved && moved.parent === P, '[C] (2b) die Notiz ist verschoben und bleibt im Plan', { x0, now: (await itemMap(pb)).get(NP) })
			// the presence after the drag (no drag preview any more) reaches the server before the tab closes
			await sleep(1500)
		} finally {
			await world.drop(b)
		}

		const d = await world.actor('alice-stack-lid', { user: 'alice', viewport: DESKTOP })
		const pd = d.page
		try {
			t.step('(3) Desktop: ein neuerer Rahmen über dem leeren Plan verdeckt dessen Hinweis')
			await storeCamera(pd, board, { x: -200, y: -150, scale: 1 })
			await openBoard(d, board)
			// the closed tablet tab may still be known with its drag preview (above everything) until its presence runs out
			t.must(await until(() => pd.evaluate((id) => (window.__knorke.staticOrder?.() ?? []).includes(id), NP), { timeout: 60000 }), '[D] (3) die Ziehvorschau des geschlossenen Tablets ist weg')
			await sleep(600)
			const r = await K.rect(pd, P)
			// the hint "Drag here to add a bar" of the empty first row: 260 right of and 90 below the plan's corner
			// (beside its text, inside its dashed box); the reference point lies in the plan's empty third row
			const hint = { x: r.x + 262, y: r.y + 86 }
			const ref = { x: r.x + r.w - 40, y: r.y + r.h - 20 }
			const was = await screenAt(pd, hint)
			await shot(pd, '3-desktop-before')
			t.must(!same(was, await screenAt(pd, ref)), '[D] (3) der leere Plan zeigt seinen Hinweis', { was, ref: await screenAt(pd, ref) })
			const it = (await itemMap(pd)).get(P)
			const LID = ulid()
			const res = await seedOps('alice', board, [put.frame(LID, { x: it.x - 20, y: it.y - 20, w: it.w + 40, h: it.h + 40, data: { title: 'Deckel' } })])
			t.must(res.every((x) => x === 'ok'), '[B] (3) Vorbedingung: Rahmen „Deckel“ über dem Plan', res)
			t.must(await until(async () => (await itemMap(pd)).has(LID), { timeout: 5000 }), '[D] (3) der Deckel ist da')
			await sleep(600)
			const now = await screenAt(pd, hint)
			const lid = await screenAt(pd, ref)
			await shot(pd, '3-desktop-lid')
			t.check(same(now, lid), '[S] (3) der Hinweis des verdeckten Plans scheint nicht durch: dort die Fläche des Deckels', { was, now, lid })
			const n = await K.rect(pd, NP)
			// beside the text, above the folded corner
			const np = n ? await pixelAt(pd, { x: n.x + 10, y: n.y + n.h - 24 }) : null
			const order = await pd.evaluate(() => window.__knorke.staticOrder?.() ?? [])
			t.check(order.indexOf(NP) >= 0 && order.indexOf(NP) < order.indexOf(LID), '[S] (3) die Notiz im Plan liegt in der Ordnung unter dem Deckel', { np: order.indexOf(NP), lid: order.indexOf(LID) })
			t.check(np && !(Math.abs(np[0] - 0xb8) <= 3 && Math.abs(np[1] - 0xf0) <= 3 && Math.abs(np[2] - 0xa1) <= 3), '[S] (3) die Notiz im Plan ist unter dem Deckel nicht zu sehen', np)
		} finally {
			await world.drop(d)
		}
	},
}

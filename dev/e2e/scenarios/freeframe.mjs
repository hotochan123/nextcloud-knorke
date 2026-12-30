/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * A frame made on the free board takes in the free notes that lie completely inside it (factory job 668).
 *
 * E137 on a board of alice's own: 35 free notes (7 × 5, 200 × 200, 270 apart, no frame), seeded.
 *   (1) alice on a desktop 1440 × 900 (mouse, dark theme) picks the frame tool and clicks among the
 *       notes: the new frame N lies on the board; every note completely inside N has N as its parent,
 *       every other note stays free (some only half inside among them); nothing moves; on the static
 *       layer (__knorke.staticOrder()) the notes on N and the half inside ones lie above N;
 *   (1b) she picks the select tool and drags N by its left border 300 px to the right: the notes on N move with it, the half inside ones
 *       stay where they were;
 *   (1c) Ctrl+Z twice: the move and then N with the taking-in are undone, every note is free again
 *       at its old place;
 *   (2) alice on a Galaxy Tab 820 × 1180 (touch through CDP) picks "Swimlanes" and taps with the
 *       finger among the notes: the swimlanes lie on the board and take in the notes completely inside
 *       them; a finger tap on such a note selects it (it lies on top).
 * Screenshots of each step land in the run's output folder (E137-*.png).
 * Own board, no instance setting: before E09, directly after E136. Flake
 * gate: --only E137 --repeat 3.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene,
 * [C] session and UI, [D] a harness precondition, [B] a server answer.
 */
import { K, DESKTOP, TABLET, openBoard, until, idSet, itemMap, sleep, seedOps, put, ulid, dragPath } from '../lib/harness.mjs'

async function storeCamera(page, board, cam) {
	await page.evaluate(([k, v]) => localStorage.setItem(k, v), [`knorke.cam.${board}`, JSON.stringify(cam)])
}

/** A screenshot into the run's output folder (KD_E2E_OUT), E137-<name>.png. */
async function shot(page, name) {
	const dir = process.env.KD_E2E_OUT
	if (dir) await page.screenshot({ path: `${dir}/E137-${name}.png` }).catch(() => {})
}

/** A finger tap through CDP. */
async function fingerTap(cdp, p) {
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y }] })
	await sleep(40)
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
	await sleep(160)
}

const holds = (a, b) => b.x >= a.x - 0.01 && b.y >= a.y - 0.01 && b.x + b.w <= a.x + a.w + 0.01 && b.y + b.h <= a.y + a.h + 0.01
const meets = (a, b) => b.x < a.x + a.w && b.x + b.w > a.x && b.y < a.y + a.h && b.y + b.h > a.y

/** The notes split by the new frame N (on the board, so its x/y are absolute), with their absolute boxes. */
async function split(page, N, ids) {
	const m = await itemMap(page)
	const n = m.get(N)
	const box = n ? { x: n.x, y: n.y, w: n.w, h: n.h } : null
	const out = { box, inside: [], half: [], parents: {}, abs: {} }
	if (!box) return out
	for (const id of ids) {
		const it = m.get(id)
		if (!it) continue
		const abs = it.parent === N ? { x: box.x + it.x, y: box.y + it.y, w: it.w, h: it.h } : { x: it.x, y: it.y, w: it.w, h: it.h }
		out.parents[id] = it.parent
		out.abs[id] = abs
		if (holds(box, abs)) out.inside.push(id)
		else if (meets(box, abs)) out.half.push(id)
	}
	return out
}

async function newFrame(page, before) {
	return until(async () => {
		for (const [k, it] of await itemMap(page)) if (!before.has(k) && it.t === 'frame') return k
		return null
	}, { timeout: 5000 })
}

export const E137 = {
	id: 'E137',
	title: 'Rahmen auf freier Fläche (Job 668): ein per Klick oder Finger-Tipp zwischen losen Notizen angelegter Rahmen nimmt die Notizen auf, die ganz in ihm liegen, und nimmt sie beim Verschieben mit; Rückgängig nimmt alles zurück',
	async run(t, world) {
		const board = await world.board('E137 Freier Rahmen')
		const notes = []
		for (let k = 0; k < 35; k++) notes.push(put.sticky(ulid(), { x: 40 + (k % 7) * 270, y: 40 + Math.floor(k / 7) * 270, data: { text: 'Idee ' + (k + 1) }, style: { fill: '#ffd6a5' } }))
		const res = await seedOps('alice', board, notes)
		t.must(res.every((x) => x === 'ok'), '[B] Vorbedingung: 35 lose Notizen', res)
		const ids = notes.map((n) => n.id)

		const a = await world.actor('alice-free', { user: 'alice', viewport: DESKTOP, colorScheme: 'dark' })
		const pa = a.page
		try {
			t.step('(1) Desktop, dunkel: Rahmenwerkzeug, Klick zwischen die losen Notizen')
			await storeCamera(pa, board, { x: -100, y: -100, scale: 0.5 })
			await openBoard(a, board)
			await sleep(400)
			const start = await itemMap(pa)
			await shot(pa, '1-desktop-before')
			await pa.locator('[data-knorke-tool=frame]').first().click({ timeout: 3000 })
			const before = await idSet(pa)
			const at = await K.w2s(pa, 700, 500)
			await pa.mouse.click(at.x, at.y)
			const N = await newFrame(pa, before)
			t.must(N, '[S] (1) der Klick legt einen Rahmen an')
			if (await pa.locator('textarea[data-knorke-editor]').isVisible().catch(() => false)) await pa.keyboard.press('Escape')
			await pa.keyboard.press('Escape')
			await sleep(600)
			await shot(pa, '1-desktop-frame')
			t.check((await itemMap(pa)).get(N)?.parent == null, '[S] (1) der neue Rahmen liegt auf der freien Fläche', (await itemMap(pa)).get(N))
			const s = await split(pa, N, ids)
			t.must(s.inside.length >= 4 && s.half.length >= 1, '[D] (1) Notizen liegen ganz und halb im neuen Rahmen', s)
			t.check(s.inside.every((id) => s.parents[id] === N), '[S] (1) jede Notiz ganz im neuen Rahmen liegt auf ihm', s)
			t.check(ids.filter((id) => !s.inside.includes(id)).every((id) => s.parents[id] == null), '[S] (1) jede andere Notiz bleibt frei, auch die halb drin', s)
			const moved = s.inside.filter((id) => Math.abs(s.abs[id].x - start.get(id).x) > 0.01 || Math.abs(s.abs[id].y - start.get(id).y) > 0.01)
			t.check(moved.length === 0, '[S] (1) keine aufgenommene Notiz verrutscht', moved)
			const order = await pa.evaluate(() => window.__knorke.staticOrder?.() ?? [])
			const at1 = order.indexOf(N)
			t.check(at1 >= 0 && [...s.inside, ...s.half].every((id) => order.indexOf(id) > at1), '[S] (1) die Notizen ganz und halb drin liegen über dem neuen Rahmen', { at1, notes: [...s.inside, ...s.half].map((id) => order.indexOf(id)) })

			t.step('(1b) Auswahlwerkzeug, den Rahmen an seinem linken Rand zwischen zwei Notizen 300 px nach rechts ziehen')
			await pa.locator('[data-knorke-tool=select]').first().click({ timeout: 3000 })
			// a frame is grabbed at its tab or border (its inside is canvas); its tab lies under a half inside
			// note, so its left border in the gap between two rows of notes (270 apart, 200 high)
			const tab = await K.w2s(pa, s.box.x, 545)
			await dragPath(pa, tab, { x: tab.x + 300, y: tab.y })
			const dx = await until(async () => {
				const x = (await itemMap(pa)).get(N)?.x
				return x !== undefined && x - s.box.x > 100 ? x - s.box.x : null
			}, { timeout: 4000 })
			await sleep(400)
			await shot(pa, '1b-desktop-moved')
			t.must(dx, '[D] (1b) der Rahmen ist verschoben', (await itemMap(pa)).get(N))
			const s2 = await split(pa, N, ids)
			// the move may snap to the grid: the notes go exactly as far as the frame
			const dy = s2.box.y - s.box.y
			t.check(s.inside.every((id) => s2.parents[id] === N && Math.abs(s2.abs[id].x - s.abs[id].x - dx) < 0.01 && Math.abs(s2.abs[id].y - s.abs[id].y - dy) < 0.01), '[S] (1b) die aufgenommenen Notizen wandern mit dem Rahmen', { dx, dy, s2 })
			const m2 = await itemMap(pa)
			t.check(s.half.every((id) => m2.get(id)?.parent == null && m2.get(id).x === start.get(id).x && m2.get(id).y === start.get(id).y), '[S] (1b) die halb drin liegenden Notizen bleiben stehen', s.half.map((id) => m2.get(id)))

			t.step('(1c) zweimal Strg+Z: Verschieben, dann Anlegen samt Aufnahme zurück')
			await pa.locator('.knorke-canvas').first().focus().catch(() => {})
			await pa.keyboard.press('Control+z')
			await until(async () => (await itemMap(pa)).get(N)?.x === s.box.x, { timeout: 4000 })
			await pa.keyboard.press('Control+z')
			const gone = await until(async () => !(await itemMap(pa)).has(N), { timeout: 4000 })
			await sleep(300)
			await shot(pa, '1c-desktop-undo')
			const m3 = await itemMap(pa)
			t.check(gone, '[C] (1c) der neue Rahmen ist weg')
			t.check(ids.every((id) => m3.get(id)?.parent == null && m3.get(id).x === start.get(id).x && m3.get(id).y === start.get(id).y), '[C] (1c) jede Notiz liegt wieder frei an ihrer Stelle', ids.map((id) => [m3.get(id)?.parent, m3.get(id)?.x, start.get(id)?.x]))
		} finally {
			await world.drop(a)
		}

		const b = await world.actor('alice-free-tab', { user: 'alice', touch: true, fine: true, viewport: TABLET })
		const pb = b.page
		try {
			t.step('(2) Galaxy Tab, Finger: Swimlanes per Tipp zwischen die losen Notizen')
			await storeCamera(pb, board, { x: -20, y: -100, scale: 0.6 })
			await openBoard(b, board)
			await sleep(400)
			await pb.locator('[data-knorke-tool=frame]').first().click({ button: 'right', timeout: 3000 })
			await pb.locator('[data-knorke-tool-option=lanes]').first().click({ timeout: 3000 })
			t.must(await until(async () => (await pb.locator('[data-knorke-tool=frame]').first().getAttribute('aria-pressed')) === 'true', { timeout: 2000 }), '[D] (2) das Rahmenwerkzeug ist gewählt (Swimlanes)')
			const before = await idSet(pb)
			const cdp = await b.ctx.newCDPSession(pb)
			await fingerTap(cdp, await K.w2s(pb, 1000, 700))
			const L = await newFrame(pb, before)
			t.must(L, '[S] (2) der Tipp legt Swimlanes an')
			if (await pb.locator('textarea[data-knorke-editor]').isVisible().catch(() => false)) await pb.keyboard.press('Escape')
			await sleep(600)
			await shot(pb, '2-tablet-lanes')
			const m = await itemMap(pb)
			t.check(m.get(L)?.parent == null && Object.keys(m.get(L)?.data?.lanes ?? {}).length === 3, '[S] (2) Swimlanes mit drei Bahnen auf der freien Fläche', m.get(L))
			const s = await split(pb, L, ids)
			t.must(s.inside.length >= 4, '[D] (2) Notizen liegen ganz in den Swimlanes', s)
			t.check(s.inside.every((id) => s.parents[id] === L), '[S] (2) jede Notiz ganz in den Swimlanes liegt auf ihnen', s)
			t.check(ids.filter((id) => !s.inside.includes(id)).every((id) => s.parents[id] == null), '[S] (2) jede andere Notiz bleibt frei', s)
			await pb.locator('[data-knorke-tool=select]').first().click({ timeout: 3000 }).catch(() => {})
			const r = await K.rect(pb, s.inside[0])
			t.must(r, '[D] (2) eine aufgenommene Notiz ist zu sehen')
			await fingerTap(cdp, { x: r.x + r.w / 2, y: r.y + r.h / 2 })
			const sel = await until(async () => ((await K.selection(pb))?.includes(s.inside[0]) ? await K.selection(pb) : null), { timeout: 3000 })
			await shot(pb, '2-tablet-tap')
			t.check(sel, '[C] (2) ein Finger-Tipp auf die aufgenommene Notiz wählt sie', await K.selection(pb))
			await sleep(800)
		} finally {
			await world.drop(b)
		}
	},
}

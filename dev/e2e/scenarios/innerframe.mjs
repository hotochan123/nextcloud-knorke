/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * A new inner frame takes in the notes of its outer frame that lie completely inside it (factory job 666).
 *
 * E136 on a board of alice's own: frame „Ideen für den Betriebsausflug an den Bodensee“ (2000 × 1400)
 * full of notes (7 × 5, 200 × 200, 270 apart), seeded.
 *   (1) alice on a desktop 1440 × 900 (mouse, dark theme) picks the frame tool and clicks inside the
 *       frame: the new frame N lies in it; every note completely inside N has N as its parent, every
 *       other note keeps the outer frame (one only half inside among them); on the static layer
 *       (__knorke.staticOrder()) the notes on N lie above N, the half inside one too;
 *   (1b) Ctrl+Z: N is gone, every note lies in the outer frame again at its old place (one step);
 *   (2) alice on a Galaxy Tab 820 × 1180 (touch through CDP) picks "Swimlanes" and taps with the
 *       finger inside the frame: the swimlanes take in the notes completely inside them; a finger tap
 *       on such a note selects it (it lies on top).
 *   (3) (review round 1) on a second board with the same frame, alice (desktop) picks "Project plan" and
 *       clicks inside the frame; the plan takes in the notes completely inside it; its start card with
 *       length 4 makes it narrower: every note no longer on it lies in the outer frame again, at its place.
 * Screenshots of each step land in the run's output folder (E136-*.png).
 * Own board, no instance setting: before E09, directly after E135. Flake
 * gate: --only E136 --repeat 3.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene,
 * [C] session and UI, [D] a harness precondition, [B] a server answer.
 */
import { K, DESKTOP, TABLET, openBoard, until, idSet, itemMap, sleep, seedOps, put, ulid } from '../lib/harness.mjs'

const TITLE = 'Ideen für den Betriebsausflug an den Bodensee'

async function storeCamera(page, board, cam) {
	await page.evaluate(([k, v]) => localStorage.setItem(k, v), [`knorke.cam.${board}`, JSON.stringify(cam)])
}

/** A screenshot into the run's output folder (KD_E2E_OUT), E136-<name>.png. */
async function shot(page, name) {
	const dir = process.env.KD_E2E_OUT
	if (dir) await page.screenshot({ path: `${dir}/E136-${name}.png` }).catch(() => {})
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

/**
 * The notes split by the new frame: inside (completely), half (overlapping, not completely), with
 * their parents now. The outer frame lies at (0, 0) on the board, so N's x/y are absolute.
 */
async function split(page, N, ids) {
	const m = await itemMap(page)
	const n = m.get(N)
	const box = n ? { x: n.x, y: n.y, w: n.w, h: n.h } : null
	const out = { box, inside: [], half: [], parents: {} }
	if (!box) return out
	for (const id of ids) {
		const it = m.get(id)
		if (!it) continue
		// a note on N stores its place relative to N
		const abs = it.parent === N ? { x: box.x + it.x, y: box.y + it.y, w: it.w, h: it.h } : { x: it.x, y: it.y, w: it.w, h: it.h }
		out.parents[id] = it.parent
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

export const E136 = {
	id: 'E136',
	title: 'Innerer Rahmen (Job 666): ein per Klick oder Finger-Tipp im vollen Rahmen angelegter Rahmen nimmt die Notizen auf, die ganz in ihm liegen; Rückgängig nimmt alles in einem Schritt zurück',
	async run(t, world) {
		const board = await world.board('E136 Innerer Rahmen')
		const BIG = ulid()
		const notes = []
		for (let k = 0; k < 35; k++) notes.push(put.sticky(ulid(), { x: 40 + (k % 7) * 270, y: 40 + Math.floor(k / 7) * 270, parent: BIG, data: { text: 'Idee ' + (k + 1) }, style: { fill: '#ffd6a5' } }))
		const res = await seedOps('alice', board, [put.frame(BIG, { x: 0, y: 0, w: 2000, h: 1400, data: { title: TITLE } }), ...notes])
		t.must(res.every((x) => x === 'ok'), '[B] Vorbedingung: Rahmen mit 35 Notizen', res)
		const ids = notes.map((n) => n.id)

		const a = await world.actor('alice-inner', { user: 'alice', viewport: DESKTOP, colorScheme: 'dark' })
		const pa = a.page
		try {
			t.step('(1) Desktop, dunkel: Rahmenwerkzeug, Klick mitten in den vollen Rahmen')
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
			await shot(pa, '1-desktop-inner')
			t.check((await itemMap(pa)).get(N)?.parent === BIG, '[S] (1) der neue Rahmen liegt im vollen Rahmen', (await itemMap(pa)).get(N))
			const s = await split(pa, N, ids)
			t.must(s.inside.length >= 4 && s.half.length >= 1, '[D] (1) Notizen liegen ganz und halb im neuen Rahmen', s)
			t.check(s.inside.every((id) => s.parents[id] === N), '[S] (1) jede Notiz ganz im neuen Rahmen liegt auf ihm', s)
			t.check(ids.filter((id) => !s.inside.includes(id)).every((id) => s.parents[id] === BIG), '[S] (1) jede andere Notiz bleibt beim äußeren Rahmen, auch die halb drin', s)
			const m1 = await itemMap(pa)
			const moved = s.inside.filter((id) => Math.abs(s.box.x + m1.get(id).x - start.get(id).x) > 0.01 || Math.abs(s.box.y + m1.get(id).y - start.get(id).y) > 0.01)
			t.check(moved.length === 0, '[S] (1) keine aufgenommene Notiz verrutscht', moved)
			const order = await pa.evaluate(() => window.__knorke.staticOrder?.() ?? [])
			const at1 = order.indexOf(N)
			t.check(at1 >= 0 && [...s.inside, ...s.half].every((id) => order.indexOf(id) > at1), '[S] (1) die Notizen ganz und halb drin liegen über dem neuen Rahmen', { at1, notes: [...s.inside, ...s.half].map((id) => order.indexOf(id)) })

			t.step('(1b) Strg+Z nimmt Rahmen und Aufnahme in einem Schritt zurück')
			await pa.locator('.knorke-canvas').first().focus().catch(() => {})
			await pa.keyboard.press('Control+z')
			const gone = await until(async () => !(await itemMap(pa)).has(N), { timeout: 4000 })
			await sleep(300)
			await shot(pa, '1b-desktop-undo')
			const m2 = await itemMap(pa)
			t.check(gone, '[C] (1b) der neue Rahmen ist weg')
			t.check(ids.every((id) => m2.get(id)?.parent === BIG && m2.get(id).x === start.get(id).x && m2.get(id).y === start.get(id).y), '[C] (1b) jede Notiz liegt wieder an ihrer Stelle im äußeren Rahmen', ids.map((id) => [m2.get(id)?.parent === BIG, m2.get(id)?.x, start.get(id)?.x]))
		} finally {
			await world.drop(a)
		}

		const b = await world.actor('alice-inner-tab', { user: 'alice', touch: true, fine: true, viewport: TABLET })
		const pb = b.page
		try {
			t.step('(2) Galaxy Tab, Finger: Swimlanes per Tipp in den vollen Rahmen')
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
			t.check(m.get(L)?.parent === BIG && Array.isArray(Object.keys(m.get(L)?.data?.lanes ?? {})) && Object.keys(m.get(L).data.lanes).length === 3, '[S] (2) Swimlanes mit drei Bahnen im vollen Rahmen', m.get(L))
			const s = await split(pb, L, ids)
			t.must(s.inside.length >= 4, '[D] (2) Notizen liegen ganz in den Swimlanes', s)
			t.check(s.inside.every((id) => s.parents[id] === L), '[S] (2) jede Notiz ganz in den Swimlanes liegt auf ihnen', s)
			t.check(ids.filter((id) => !s.inside.includes(id)).every((id) => s.parents[id] === BIG), '[S] (2) jede andere Notiz bleibt beim äußeren Rahmen', s)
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

		const board2 = await world.board('E136 Plan')
		const BIG2 = ulid()
		const notes2 = []
		for (let k = 0; k < 35; k++) notes2.push(put.sticky(ulid(), { x: 40 + (k % 7) * 270, y: 40 + Math.floor(k / 7) * 270, parent: BIG2, data: { text: 'Idee ' + (k + 1) }, style: { fill: '#ffd6a5' } }))
		const res2 = await seedOps('alice', board2, [put.frame(BIG2, { x: 0, y: 0, w: 2000, h: 1400, data: { title: TITLE } }), ...notes2])
		t.must(res2.every((x) => x === 'ok'), '[B] (3) Vorbedingung: zweites Board, Rahmen mit 35 Notizen', res2)
		const ids2 = notes2.map((n) => n.id)
		const c = await world.actor('alice-inner-plan', { user: 'alice', viewport: DESKTOP })
		const pc = c.page
		try {
			t.step('(3) Desktop: Projektplan per Klick in den vollen Rahmen, Startkarte mit 4 Wochen')
			await storeCamera(pc, board2, { x: -100, y: -100, scale: 0.5 })
			await openBoard(c, board2)
			await sleep(400)
			const start = await itemMap(pc)
			await pc.locator('[data-knorke-tool=frame]').first().click({ button: 'right', timeout: 3000 })
			await pc.locator('[data-knorke-tool-option=timeline]').first().click({ timeout: 3000 })
			const before = await idSet(pc)
			const at = await K.w2s(pc, 1000, 680)
			await pc.mouse.click(at.x, at.y)
			const P = await newFrame(pc, before)
			t.must(P, '[S] (3) der Klick legt einen Projektplan an')
			t.must(await until(async () => (await pc.locator('[data-knorke-start-card]').count()) > 0, { timeout: 3000 }), '[D] (3) die Startkarte ist offen')
			const s0 = await split(pc, P, ids2)
			t.must(s0.inside.length >= 3, '[D] (3) Notizen liegen ganz im Plan', s0)
			t.check(s0.inside.every((id) => s0.parents[id] === P), '[S] (3) jede Notiz ganz im Plan liegt auf ihm', s0)
			await shot(pc, '3-desktop-plan')
			const len = pc.locator('[data-knorke-start-field=length]').first()
			await len.fill('4')
			await pc.locator('[data-knorke-action=start-done]').first().click({ timeout: 3000 })
			const w0 = s0.box.w
			const narrow = await until(async () => ((await itemMap(pc)).get(P)?.w < w0 ? true : null), { timeout: 4000 })
			t.must(narrow, '[D] (3) die Startkarte macht den Plan schmaler', (await itemMap(pc)).get(P))
			await sleep(400)
			await shot(pc, '3-desktop-plan-4weeks')
			const s1 = await split(pc, P, ids2)
			t.check(ids2.filter((id) => !s1.inside.includes(id)).every((id) => s1.parents[id] === BIG2), '[S] (3) jede Notiz, die nicht mehr ganz auf dem schmaleren Plan liegt, gehört wieder dem äußeren Rahmen', s1)
			const m3 = await itemMap(pc)
			const off = ids2.filter((id) => m3.get(id)?.parent === BIG2 && (m3.get(id).x !== start.get(id).x || m3.get(id).y !== start.get(id).y))
			t.check(off.length === 0, '[S] (3) keine Notiz ist dabei verrutscht', off)
		} finally {
			await world.drop(c)
		}
	},
}

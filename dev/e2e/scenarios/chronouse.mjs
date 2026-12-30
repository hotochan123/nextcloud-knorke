/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Using a chronology (factory job 530).
 *
 * E114 alice (owner), Chromium 1440 × 900, 100 %, on a board of her own.
 * Steps, mouse first, then the keyboard only, no right click:
 *   (1) alice chooses "Chronology" among the variants of the frame tool and
 *       clicks: a chronology F (12 years);
 *   (2) a click on the line at unit 3 makes an event of that year, its
 *       editor open: "Wende"; in its context bar (section ch-event) the kind
 *       "Key event" and a new category "Politik" (the first colour);
 *   (3) a drag along the line from unit 6 to unit 9 makes a period of three
 *       years, its editor open: "Phase";
 *   (4) "‹ earlier" (shown at the selected period's chronology) is clicked:
 *       the line starts one year earlier, the event stays in the world;
 *   (5) a click on the line at unit 11 makes a second event; "Upload" of a
 *       PNG makes it a picture card (data.img, evKind image), at the server too;
 *       a click on its card brings the keys back to the canvas;
 *   (6) keys only: E adds an event one year after it (editor open, "Test",
 *       Escape), → moves it one year on, R adds a period of one year from
 *       there ("Kurz", Escape), Delete removes it;
 *   (7) Ctrl+Z step by step: the period back, gone; the third event one year
 *       back, gone.
 * Own board, no instance setting: before E09, directly after E113. Flake
 * gate: --only E114 --repeat 3.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene
 * (tool, editor, zone, ends, keys), [C] session and sync, [B] the server,
 * [D] a harness precondition. Waiting polls from Node with until().
 */
import { K, openBoard, until, settle, itemMap, idSet, serverMap, dragPath, centerOf } from '../lib/harness.mjs'

/** The camera alice opens with: world (0, 0) 600 px right of and 120 px below the canvas corner, 100 %. */
const CAM = Object.freeze({ x: -600, y: -120, scale: 1 })
/** Where alice clicks with the chronology tool (world). */
const AT = Object.freeze({ x: 300, y: 300 })
const UNIT = 80
/** (Job 528) The margin of a new chronology at both ends of its line. */
const PAD = 48
/** A PNG of one pixel. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')

/** Stores the camera the board opens with. */
async function storeCamera(page, board, cam) {
	await page.evaluate(([k, v]) => localStorage.setItem(k, v), [`knorke.cam.${board}`, JSON.stringify(cam)])
}

/** Client point on the line of F at unit u + f of its current start. */
async function linePoint(page, id, u, f = 0.1) {
	const it = (await itemMap(page)).get(id)
	return it ? K.w2s(page, it.x + PAD + (u + f) * UNIT, it.y + (it.data?.chLine?.y ?? it.h / 2)) : null
}

/** The text of the event that keeps the line long (job 566: the line ends with its content). */
const LAST = 'Ende'

/** The children of F of one kind, without the event LAST. */
async function kids(page, id, kind) {
	return [...(await itemMap(page)).values()].filter((it) => it.parent === id && it.data?.kind === kind && it.data.text !== LAST)
}

const editorOpen = async (page) => (await page.locator('textarea[data-knorke-editor]').count()) > 0
const mod = process.platform === 'darwin' ? 'Meta' : 'Control'
const sel = async (page) => JSON.stringify(await K.selection(page))

export const E114 = {
	id: 'E114',
	title: 'Zeitstrahl bedienen (Job 530): Klick auf die Linie, Name, Key event, Kategorie neu; Ziehen → Zeitraum; „earlier“; Upload → Bildkarte; dann nur Tasten: E, Name, →, R, Name, Entf; Undo Schritt für Schritt',
	async run(t, world) {
		const board = await world.board('E114 Zeitstrahl bedienen')
		const a = await world.actor('alice-chronouse', { user: 'alice' })
		const pa = a.page
		try {
			await storeCamera(pa, board, CAM)
			await openBoard(a, board)

			t.step('(1) alice wählt „Chronology“ und klickt')
			await pa.locator('[data-knorke-tool=frame]').first().click({ timeout: 3000 })
			await pa.locator('[data-knorke-tool-option=chrono]').first().click({ timeout: 3000 })
			const before = await idSet(pa)
			const at = await K.w2s(pa, AT.x, AT.y)
			await pa.mouse.click(at.x, at.y)
			const F = await until(async () => {
				for (const [k, it] of await itemMap(pa)) if (!before.has(k) && it.t === 'frame' && it.data?.ch) return k
				return null
			}, { timeout: 5000 })
			t.must(F, '[S] (1) der Klick legt einen Zeitstrahl an')
			await pa.keyboard.press('Escape')
			await pa.keyboard.press('Escape')
			await settle([pa])
			const ch0 = (await itemMap(pa)).get(F)?.data?.ch
			t.must(ch0?.unit === 'year' && ch0?.v === 2, '[D] (1) Jahre, Version 2', ch0)
			const Y0 = Number(ch0.start)
			// (job 620) a new line squeezes its empty stretches; on even spacing the units below hold
			const f0 = (await itemMap(pa)).get(F)
			const corner = await K.w2s(pa, f0.x + 2.5 * UNIT, f0.y)
			await pa.mouse.click(corner.x, corner.y)
			await pa.locator('[data-knorke-section=chrono]').first().click({ timeout: 3000 })
			await pa.locator('[data-knorke-action=ch-scale][data-knorke-value=even]').first().click({ timeout: 3000 })
			t.must(await until(async () => (await itemMap(pa)).get(F)?.data?.ch?.scale === 'even', { timeout: 3000 }), '[S] (1) gleichmäßige Abstände')
			await pa.keyboard.press('Escape')
			await pa.keyboard.press('Escape')
			await settle([pa])
			const p0 = await linePoint(pa, F, 11)
			await pa.mouse.move(p0.x - 20, p0.y)
			await pa.mouse.click(p0.x, p0.y)
			t.must(await until(() => editorOpen(pa), { timeout: 3000 }), '[S] (1) ein Ereignis am Ende der Linie')
			await pa.keyboard.type(LAST)
			await pa.keyboard.press('Escape')
			await pa.keyboard.press('Escape')
			await settle([pa])
			t.must((await kids(pa, F, 'chEvent')).length === 0, '[D] (1) es heißt „Ende“')

			t.step('(2) Klick auf die Linie bei Einheit 3, Name, Key event, Kategorie „Politik“')
			const p3 = await linePoint(pa, F, 3)
			await pa.mouse.move(p3.x - 20, p3.y)
			await pa.mouse.move(p3.x, p3.y)
			t.check(await until(async () => (await K.scene(pa))?.chronoUi?.plus != null, { timeout: 3000 }), '[S] (2) über der Linie das „+“')
			await pa.mouse.click(p3.x, p3.y)
			const e1 = await until(async () => (await kids(pa, F, 'chEvent'))[0] ?? null, { timeout: 5000 })
			t.must(e1, '[S] (2) ein Ereignis entsteht')
			const EV = e1.id
			t.check(e1.data.at === String(Y0 + 3), '[S] (2) am Jahr unter dem Klick', e1.data.at)
			t.must(await until(() => editorOpen(pa), { timeout: 3000 }), '[S] (2) sein Editor ist offen')
			await pa.keyboard.type('Wende')
			await pa.keyboard.press('Escape')
			t.check(await until(async () => (await itemMap(pa)).get(EV)?.data?.text === 'Wende', { timeout: 3000 }), '[C] (2) der Name „Wende“')
			t.must(await until(async () => (await sel(pa)) === JSON.stringify([EV]), { timeout: 3000 }), '[S] (2) das Ereignis ist gewählt', await K.selection(pa))
			await pa.locator('[data-knorke-section=ch-event]').first().click({ timeout: 3000 })
			await pa.locator('[data-knorke-action=ch-kind][data-knorke-value=big]').first().click({ timeout: 3000 })
			t.check(await until(async () => (await itemMap(pa)).get(EV)?.data?.evKind === 'big', { timeout: 3000 }), '[S] (2) Art „Key event“')
			// (job 638) the category has its own button in the bar, its list has "New category …"
			await pa.locator('[data-knorke-section=ch-cat]').first().click({ timeout: 3000 })
			await pa.locator('[data-knorke-action=ch-cat-pick][data-knorke-value="+"]').first().click({ timeout: 3000 })
			const nc = pa.locator('input[data-knorke-ch-cat-new]').first()
			await nc.fill('Politik')
			await nc.press('Enter')
			t.check(await until(async () => {
				const m = await itemMap(pa)
				const c = m.get(F)?.data?.ch?.cats ?? []
				return c.length === 1 && c[0].name === 'Politik' && m.get(EV)?.data?.cat === c[0].id
			}, { timeout: 3000 }), '[S] (2) neue Kategorie „Politik“ am Ereignis', (await itemMap(pa)).get(F)?.data?.ch?.cats)
			await settle([pa])
			t.check((await serverMap('alice', board)).get(EV)?.data?.evKind === 'big', '[B] (2) beim Server auch')

			t.step('(8) [vor Schritt 3] Alt+→ und Alt+← am Ereignis: das nächste Ereignis im Zeitstrahl, Alt+↑ und Alt+↓ nichts (Job 582); Undo nimmt beide zurück')
			await pa.keyboard.press('Escape')
			const cb2 = await centerOf(pa, EV)
			await pa.mouse.click(cb2.x, cb2.y)
			t.must(await until(async () => (await sel(pa)) === JSON.stringify([EV]), { timeout: 3000 }), '[S] (8) das Ereignis ist gewählt', await K.selection(pa))
			if (await editorOpen(pa)) await pa.keyboard.press('Escape')
			const all2 = async () => (await idSet(pa)).size
			const n2 = await all2()
			await pa.keyboard.press('Alt+ArrowUp')
			await pa.keyboard.press('Alt+ArrowDown')
			await settle([pa])
			t.check((await all2()) === n2, '[S] (8) Alt+↑ und Alt+↓ legen nichts an', await all2())
			await pa.keyboard.press('Alt+ArrowRight')
			const er = await until(async () => (await kids(pa, F, 'chEvent')).find((x) => x.id !== EV) ?? null, { timeout: 3000 })
			t.must(er, '[S] (8) Alt+→ legt ein Ereignis im Zeitstrahl an')
			t.check(er.data.at === String(Y0 + 4) && er.parent === F, '[S] (8) ein Jahr nach dem gewählten, Kind des Zeitstrahls', { at: er.data.at, parent: er.parent })
			t.check((await all2()) === n2 + 1, '[S] (8) sonst entsteht nichts (keine Kopie auf dem Board)', await all2())
			if (await until(() => editorOpen(pa), { timeout: 3000 })) await pa.keyboard.press('Escape')
			t.must(await until(async () => (await sel(pa)) === JSON.stringify([er.id]), { timeout: 3000 }), '[S] (8) das neue Ereignis ist gewählt', await K.selection(pa))
			await pa.keyboard.press('Alt+ArrowLeft')
			const el = await until(async () => (await kids(pa, F, 'chEvent')).find((x) => x.id !== EV && x.id !== er.id) ?? null, { timeout: 3000 })
			t.must(el, '[S] (8) Alt+← legt ein weiteres an')
			t.check(el.data.at === String(Y0 + 3) && el.parent === F, '[S] (8) ein Jahr früher als das neue, im Zeitstrahl', { at: el.data.at, parent: el.parent })
			if (await until(() => editorOpen(pa), { timeout: 3000 })) await pa.keyboard.press('Escape')
			await settle([pa])
			const sb2 = await serverMap('alice', board)
			t.check(sb2.get(er.id)?.parent === F && sb2.get(el.id)?.parent === F, '[B] (8) beim Server auch')
			for (let i = 0; i < 4 && (await all2()) > n2; i++) {
				await pa.keyboard.press(`${mod}+z`)
				await settle([pa])
			}
			t.check((await all2()) === n2 && (await itemMap(pa)).has(EV), '[C] (8) Undo nimmt beide zurück, das erste Ereignis bleibt', await all2())

			t.step('(3) Ziehen entlang der Linie von Einheit 6 bis 9')
			const from = await linePoint(pa, F, 6, 0.05)
			const to = await linePoint(pa, F, 9, 0.05)
			await pa.mouse.move(from.x, from.y)
			await dragPath(pa, from, to, { steps: 12 })
			const p1 = await until(async () => (await kids(pa, F, 'chPeriod'))[0] ?? null, { timeout: 5000 })
			t.must(p1, '[S] (3) ein Zeitraum entsteht')
			const PER = p1.id
			t.check(p1.data.from === String(Y0 + 6) && p1.data.to === String(Y0 + 9), '[S] (3) drei Jahre', p1.data)
			t.must(await until(() => editorOpen(pa), { timeout: 3000 }), '[S] (3) sein Editor ist offen')
			await pa.keyboard.type('Phase')
			await pa.keyboard.press('Escape')
			t.check(await until(async () => (await itemMap(pa)).get(PER)?.data?.text === 'Phase', { timeout: 3000 }), '[C] (3) der Name „Phase“')
			await settle([pa])

			t.step('(4) „‹ earlier“')
			const ends = await until(async () => (await K.scene(pa))?.chronoUi?.ends ?? null, { timeout: 3000 })
			t.must(ends?.left, '[S] (4) die Knöpfe der Enden sind zu sehen', ends)
			const m4 = await itemMap(pa)
			const evX = m4.get(F).x + m4.get(EV).x
			const w4 = m4.get(F).w
			const lp = await K.w2s(pa, ends.left.x + ends.left.w / 2, ends.left.y + ends.left.h / 2)
			await pa.mouse.click(lp.x, lp.y)
			t.check(await until(async () => (await itemMap(pa)).get(F)?.data?.ch?.start === String(Y0 - 1), { timeout: 3000 }), '[S] (4) der Zeitstrahl beginnt ein Jahr früher', (await itemMap(pa)).get(F)?.data?.ch)
			const m4b = await itemMap(pa)
			t.check(m4b.get(F).w === w4 + UNIT && Math.abs(m4b.get(F).x + m4b.get(EV).x - evX) < 0.5, '[C] (4) eine Einheit breiter, das Ereignis bleibt in der Welt', { w: m4b.get(F).w, x: m4b.get(F).x + m4b.get(EV).x, evX })
			await settle([pa])
			t.check((await serverMap('alice', board)).get(F)?.data?.ch?.start === String(Y0 - 1), '[B] (4) beim Server auch')

			t.step('(5) zweites Ereignis bei Einheit 11, Upload einer PNG')
			const p11 = await linePoint(pa, F, 11)
			await pa.mouse.move(p11.x - 20, p11.y)
			await pa.mouse.click(p11.x, p11.y)
			const e2 = await until(async () => (await kids(pa, F, 'chEvent')).find((x) => x.id !== EV) ?? null, { timeout: 5000 })
			t.must(e2, '[S] (5) ein zweites Ereignis')
			const EV2 = e2.id
			if (await editorOpen(pa)) await pa.keyboard.press('Escape')
			t.must(await until(async () => (await sel(pa)) === JSON.stringify([EV2]), { timeout: 3000 }), '[S] (5) es ist gewählt', await K.selection(pa))
			await pa.locator('[data-knorke-section=ch-event]').first().click({ timeout: 3000 })
			await pa.locator('input[data-knorke-ch-upload]').first().setInputFiles([{ name: 'bild.png', mimeType: 'image/png', buffer: PNG }])
			t.check(await until(async () => {
				const d = (await itemMap(pa)).get(EV2)?.data
				return d?.evKind === 'image' && d?.img != null
			}, { timeout: 5000 }), '[S] (5) eine Bildkarte', (await itemMap(pa)).get(EV2)?.data?.evKind)
			await settle([pa])
			t.check((await serverMap('alice', board)).get(EV2)?.data?.img != null, '[B] (5) das Bild beim Server')
			// back to the canvas: a click on its card (the event stays selected)
			const m5 = await itemMap(pa)
			const c5 = m5.get(EV2)
			const cp = await K.w2s(pa, m5.get(F).x + c5.x + c5.w / 2, m5.get(F).y + (c5.data.side === 'below' ? c5.y + c5.h - 24 : c5.y + 24))
			await pa.mouse.click(cp.x, cp.y)
			t.must(await until(async () => (await sel(pa)) === JSON.stringify([EV2]), { timeout: 3000 }), '[S] (5) das Bild-Ereignis wieder gewählt', await K.selection(pa))

			t.step('(6) nur Tasten: E, Name, →, R, Name, Entf')
			// (job 648) on a selected event E and R write into it: they add only on the selected chronology
			const selectLine = async () => {
				const f = (await itemMap(pa)).get(F)
				const c = await K.w2s(pa, f.x + 2.5 * UNIT, f.y)
				await pa.mouse.click(c.x, c.y)
				t.must(await until(async () => (await sel(pa)) === JSON.stringify([F]), { timeout: 3000 }), '[S] (6) der Zeitstrahl ist gewählt', await K.selection(pa))
			}
			await selectLine()
			await pa.keyboard.press('e')
			const e3 = await until(async () => (await kids(pa, F, 'chEvent')).find((x) => x.id !== EV && x.id !== EV2) ?? null, { timeout: 3000 })
			t.must(e3, '[S] (6) E legt ein Ereignis an')
			const EV3 = e3.id
			const at2 = Number(e3.data.at) - 1
			t.check(Number.isFinite(at2), '[S] (6) mit einem Jahr', e3.data.at)
			t.must(await until(() => editorOpen(pa), { timeout: 3000 }), '[S] (6) sein Editor ist offen')
			await pa.keyboard.type('Test')
			await pa.keyboard.press('Escape')
			t.must(await until(async () => (await sel(pa)) === JSON.stringify([EV3]), { timeout: 3000 }), '[S] (6) das neue Ereignis bleibt gewählt', await K.selection(pa))
			await pa.keyboard.press('ArrowRight')
			t.check(await until(async () => (await itemMap(pa)).get(EV3)?.data?.at === String(at2 + 2), { timeout: 3000 }), '[S] (6) → ein Jahr weiter', (await itemMap(pa)).get(EV3)?.data?.at)
			await selectLine()
			await pa.keyboard.press('r')
			const p2 = await until(async () => (await kids(pa, F, 'chPeriod')).find((x) => x.id !== PER) ?? null, { timeout: 3000 })
			t.must(p2, '[S] (6) R legt einen Zeitraum an')
			const PER2 = p2.id
			t.check(Number(p2.data.to) > Number(p2.data.from), '[S] (6) ein Zeitraum mit Anfang und Ende', p2.data)
			t.must(await until(() => editorOpen(pa), { timeout: 3000 }), '[S] (6) sein Editor ist offen')
			await pa.keyboard.type('Kurz')
			await pa.keyboard.press('Escape')
			t.must(await until(async () => (await sel(pa)) === JSON.stringify([PER2]), { timeout: 3000 }), '[S] (6) der Zeitraum ist gewählt', await K.selection(pa))
			await pa.keyboard.press('Delete')
			t.check(await until(async () => !(await itemMap(pa)).has(PER2), { timeout: 3000 }), '[S] (6) Entf löscht ihn')
			await settle([pa])

			t.step('(7) Undo Schritt für Schritt')
			const undo = async () => {
				await pa.keyboard.press(`${mod}+z`)
				await settle([pa])
			}
			await undo()
			t.check((await itemMap(pa)).has(PER2), '[C] (7) 1: der Zeitraum ist zurück')
			let n = 0
			while ((await itemMap(pa)).has(PER2) && n < 3) {
				await undo()
				n++
			}
			t.check(!(await itemMap(pa)).has(PER2), '[C] (7) danach (Name, Anlegen) ist der Zeitraum weg', n)
			await undo()
			t.check((await itemMap(pa)).get(EV3)?.data?.at === String(at2 + 1), '[C] (7) dann das Ereignis ein Jahr zurück', (await itemMap(pa)).get(EV3)?.data?.at)
			n = 0
			while ((await itemMap(pa)).has(EV3) && n < 3) {
				await undo()
				n++
			}
			t.check(!(await itemMap(pa)).has(EV3), '[C] (7) danach (Name, Anlegen) ist es weg', n)
			const srv = await serverMap('alice', board)
			t.check(!srv.has(EV3) && !srv.has(PER2) && srv.get(EV2)?.data?.img != null, '[B] (7) beim Server auch')
		} finally {
			await world.drop(a)
		}
	},
}

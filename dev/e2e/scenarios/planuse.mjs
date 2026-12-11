/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Using a project plan (factory job 526).
 *
 * E113 alice (owner), Chromium 1440 × 900, 100 %, on a board of her own.
 * Steps, mouse first, then the keyboard only, no right click:
 *   (1) alice chooses "Timeline" among the variants of the frame tool and
 *       clicks: a plan F (three rows, weeks);
 *   (2) a drag in row 1 from unit 1 to unit 3 draws a bar of three units;
 *       its editor is open, alice types "Build";
 *   (3) she drags the bar's right handle one unit on: four units;
 *   (4) in the bar's context bar (section "Dates") she types 50 into
 *       Progress: data.progress 50, at the server too; a start before the
 *       axis gives the notice and the field shows the bar's start again;
 *   (5) keys only: B adds a bar right after it (editor open, "Test",
 *       Escape), → moves it one unit, Shift+→ makes it one unit longer,
 *       M starts the milestone mode, Enter places a milestone, Escape
 *       closes its editor, Delete removes it;
 *   (6) Ctrl+Z step by step: the milestone back, gone, the bar one unit
 *       shorter, one unit back, ... until the second bar is gone, then the
 *       progress of the first;
 *   (7) (job 578) arrow keys keep bars in the plan: 30× ↓ puts the bar in
 *       the last row, 30× ↑ in the first; B adds a second bar, Shift+click
 *       selects both, 30× → stops both at the end of the plan;
 *   (8) (job 580) a locked plan keeps its bars and milestones: M and Enter
 *       place a milestone (its section "Milestone" is in the context bar),
 *       a click on the axis selects F, Ctrl+Shift+L locks it; the selected
 *       milestone has no section "Milestone" and → ↓ leave it; a drag of
 *       the first bar and of its left handle end where they began (scene,
 *       session and server) with the notice ch-locked; Ctrl+Z unlocks F
 *       (nothing refused made an undo step) and the bar can be dragged.
 * Own board, no instance setting: before E09, directly after E112. Flake
 * gate: --only E113 --repeat 3.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene
 * (tool, editor, handles, keys), [C] session and sync, [B] the server,
 * [D] a harness precondition. Waiting polls from Node with until().
 */
import { K, openBoard, until, settle, itemMap, idSet, serverMap, dragPath, dragItem, centerOf, handleOf } from '../lib/harness.mjs'

/** The camera alice opens with: world (0, 0) 600 px right of and 120 px below the canvas corner, 100 %. */
const CAM = Object.freeze({ x: -600, y: -120, scale: 1 })
/** Where alice clicks with the timeline tool (world). */
const AT = Object.freeze({ x: 300, y: 260 })
const UNIT = 80
/** The Z1 grid of a new plan: head column and axis. */
const HEAD = 176
const AXIS = 64
const ROW = 80

/** Stores the camera the board opens with. */
async function storeCamera(page, board, cam) {
	await page.evaluate(([k, v]) => localStorage.setItem(k, v), [`knorke.cam.${board}`, JSON.stringify(cam)])
}

/** Client point in row i of F at unit u + f (f: the fraction within the unit). */
async function rowPoint(page, id, i, u, f = 0.5) {
	const it = (await itemMap(page)).get(id)
	return it ? K.w2s(page, it.x + HEAD + (u + f) * UNIT, it.y + AXIS + (i + 0.5) * ROW) : null
}

/** The children of F of one kind, sorted by x. */
async function kids(page, id, kind) {
	return [...(await itemMap(page)).values()].filter((it) => it.parent === id && it.data?.kind === kind).sort((a, b) => a.x - b.x)
}

const editorOpen = async (page) => (await page.locator('textarea[data-knorke-editor]').count()) > 0
const mod = process.platform === 'darwin' ? 'Meta' : 'Control'

export const E113 = {
	id: 'E113',
	title: 'Projektplan bedienen (Job 526): Balken aufziehen, Name, rechter Griff +1 Einheit, Fortschritt 50 in „Dates“; dann nur Tasten: B, Name, →, Umschalt+→, M, Enter, Entf; Undo Schritt für Schritt',
	async run(t, world) {
		const board = await world.board('E113 Projektplan')
		const a = await world.actor('alice-plan', { user: 'alice' })
		const pa = a.page
		try {
			await storeCamera(pa, board, CAM)
			await openBoard(a, board)

			t.step('(1) alice wählt „Timeline“ und klickt')
			await pa.locator('[data-knorke-tool=frame]').first().click({ timeout: 3000 })
			await pa.locator('[data-knorke-tool-option=timeline]').first().click({ timeout: 3000 })
			const before = await idSet(pa)
			const at = await K.w2s(pa, AT.x, AT.y)
			await pa.mouse.click(at.x, at.y)
			const F = await until(async () => {
				for (const [k, it] of await itemMap(pa)) if (!before.has(k) && it.t === 'frame' && it.data?.tl) return k
				return null
			}, { timeout: 5000 })
			t.must(F, '[S] (1) der Klick legt einen Plan an')
			await pa.keyboard.press('Escape')
			await pa.keyboard.press('Escape')
			await settle([pa])
			t.must((await itemMap(pa)).get(F)?.data?.tl?.v === 2, '[D] (1) ein Plan im Raster Z1', (await itemMap(pa)).get(F)?.data?.tl)

			t.step('(2) Ziehen in Zeile 1 von Einheit 1 bis 3')
			const from = await rowPoint(pa, F, 0, 1, 0.3)
			const to = await rowPoint(pa, F, 0, 3, 0.6)
			await pa.mouse.move(from.x, from.y)
			await dragPath(pa, from, to, { steps: 12 })
			const b1 = await until(async () => (await kids(pa, F, 'tlBar'))[0] ?? null, { timeout: 5000 })
			t.must(b1, '[S] (2) ein Balken entsteht')
			const BAR = b1.id
			t.check(b1.w === 3 * UNIT && b1.x === HEAD + UNIT, '[S] (2) drei Einheiten ab Einheit 1', { x: b1.x, w: b1.w })
			t.must(await until(() => editorOpen(pa), { timeout: 3000 }), '[S] (2) sein Editor ist offen')
			await pa.keyboard.type('Build')
			await pa.keyboard.press('Escape')
			t.check(await until(async () => (await itemMap(pa)).get(BAR)?.data?.text === 'Build', { timeout: 3000 }), '[C] (2) der Name „Build“')
			await settle([pa])

			t.step('(3) der rechte Griff eine Einheit weiter')
			if (JSON.stringify(await K.selection(pa)) !== JSON.stringify([BAR])) {
				const c = await rowPoint(pa, F, 0, 2)
				await pa.mouse.click(c.x, c.y)
			}
			t.must(await until(async () => JSON.stringify(await K.selection(pa)) === JSON.stringify([BAR]), { timeout: 3000 }), '[S] (3) der Balken ist gewählt')
			const hs = await K.handles(pa)
			const r = hs?.find((h) => h.name === 'r')
			t.check(r && !hs.some((h) => ['tl', 'tr', 'bl', 'br', 'rot'].includes(h.name)), '[S] (3) nur die Seitengriffe (und die „+“ zum Verbinden)', hs?.map((h) => h.name))
			t.must(r, '[S] (3) der rechte Griff')
			await pa.mouse.move(r.x, r.y)
			await dragPath(pa, r, { x: r.x + UNIT + 10, y: r.y }, { steps: 10 })
			t.check(await until(async () => (await itemMap(pa)).get(BAR)?.w === 4 * UNIT, { timeout: 3000 }), '[S] (3) vier Einheiten', (await itemMap(pa)).get(BAR)?.w)
			await settle([pa])

			t.step('(4) Fortschritt 50 in „Dates“')
			await pa.locator('[data-knorke-section=tl-bar]').first().click({ timeout: 3000 })
			const prog = pa.locator('input[data-knorke-tl-progress]').first()
			await prog.click({ timeout: 3000 })
			await prog.fill('50')
			await prog.press('Enter')
			t.check(await until(async () => (await itemMap(pa)).get(BAR)?.data?.progress === 50, { timeout: 3000 }), '[S] (4) data.progress 50')
			await settle([pa])
			t.check((await serverMap('alice', board)).get(BAR)?.data?.progress === 50, '[B] (4) beim Server auch')
			const start = pa.locator('input[data-knorke-tl-start]').first()
			const shown = await start.inputValue()
			await start.fill('2020-01-01')
			await start.press('Enter')
			t.check(await until(async () => (await pa.locator('input[data-knorke-tl-start]').first().inputValue()) === shown, { timeout: 3000 }), '[S] (4) ein Start vor der Achse: das Feld zeigt wieder den Start des Balkens', await pa.locator('input[data-knorke-tl-start]').first().inputValue())
			t.check((await itemMap(pa)).get(BAR)?.x === HEAD + UNIT, '[C] (4) der Balken bleibt, wo er war', (await itemMap(pa)).get(BAR)?.x)
			// back to the canvas: the bar stays selected
			const cb = await rowPoint(pa, F, 0, 2)
			await pa.mouse.click(cb.x, cb.y)
			t.must(await until(async () => JSON.stringify(await K.selection(pa)) === JSON.stringify([BAR]), { timeout: 3000 }), '[S] (4) der Balken wieder gewählt')

			t.step('(5) nur Tasten: B, Name, →, Umschalt+→, M, Enter, Entf')
			await pa.keyboard.press('b')
			const b2 = await until(async () => (await kids(pa, F, 'tlBar')).find((x) => x.id !== BAR) ?? null, { timeout: 3000 })
			t.must(b2, '[S] (5) B legt einen zweiten Balken an')
			const BAR2 = b2.id
			t.check(b2.x === HEAD + 5 * UNIT && b2.w === UNIT, '[S] (5) eine Einheit direkt nach dem ersten', { x: b2.x, w: b2.w })
			t.must(await until(() => editorOpen(pa), { timeout: 3000 }), '[S] (5) sein Editor ist offen')
			await pa.keyboard.type('Test')
			await pa.keyboard.press('Escape')
			t.must(await until(async () => JSON.stringify(await K.selection(pa)) === JSON.stringify([BAR2]), { timeout: 3000 }), '[S] (5) der zweite Balken bleibt gewählt', await K.selection(pa))
			await pa.keyboard.press('ArrowRight')
			t.check(await until(async () => (await itemMap(pa)).get(BAR2)?.x === HEAD + 6 * UNIT, { timeout: 3000 }), '[S] (5) → eine Einheit weiter', (await itemMap(pa)).get(BAR2)?.x)
			await pa.keyboard.press('Shift+ArrowRight')
			t.check(await until(async () => (await itemMap(pa)).get(BAR2)?.w === 2 * UNIT, { timeout: 3000 }), '[S] (5) Umschalt+→ eine Einheit länger', (await itemMap(pa)).get(BAR2)?.w)
			await pa.keyboard.press('m')
			t.check(await until(async () => (await K.scene(pa))?.msMode === F, { timeout: 3000 }), '[S] (5) M startet den Meilenstein-Modus')
			await pa.keyboard.press('Enter')
			const m1 = await until(async () => (await kids(pa, F, 'tlMilestone'))[0] ?? null, { timeout: 3000 })
			t.must(m1, '[S] (5) Enter setzt einen Meilenstein')
			const MS = m1.id
			t.check(Math.abs(m1.x + m1.w / 2 - (HEAD + 8 * UNIT + UNIT / 14)) < 0.05, '[S] (5) auf der Mitte des ersten Tages nach dem zweiten Balken', m1.x)
			if (await editorOpen(pa)) await pa.keyboard.press('Escape')
			t.must(await until(async () => JSON.stringify(await K.selection(pa)) === JSON.stringify([MS]), { timeout: 3000 }), '[S] (5) der Meilenstein ist gewählt', await K.selection(pa))
			await pa.keyboard.press('Delete')
			t.check(await until(async () => !(await itemMap(pa)).has(MS), { timeout: 3000 }), '[S] (5) Entf löscht ihn')
			await settle([pa])

			t.step('(6) Undo Schritt für Schritt')
			const undo = async () => {
				await pa.keyboard.press(`${mod}+z`)
				await settle([pa])
			}
			await undo()
			t.check((await itemMap(pa)).has(MS), '[C] (6) 1: der Meilenstein ist zurück')
			await undo()
			t.check(!(await itemMap(pa)).has(MS), '[C] (6) 2: der Meilenstein ist weg')
			await undo()
			t.check((await itemMap(pa)).get(BAR2)?.w === UNIT, '[C] (6) 3: der zweite Balken eine Einheit kürzer', (await itemMap(pa)).get(BAR2)?.w)
			await undo()
			t.check((await itemMap(pa)).get(BAR2)?.x === HEAD + 5 * UNIT, '[C] (6) 4: eine Einheit zurück', (await itemMap(pa)).get(BAR2)?.x)
			let n = 0
			while ((await itemMap(pa)).has(BAR2) && n < 3) {
				await undo()
				n++
			}
			t.check(!(await itemMap(pa)).has(BAR2), '[C] (6) danach (Name, Anlegen) ist der zweite Balken weg', n)
			await undo()
			t.check((await itemMap(pa)).get(BAR)?.data?.progress == null, '[C] (6) dann der Fortschritt des ersten', (await itemMap(pa)).get(BAR)?.data?.progress)
			await undo()
			t.check((await itemMap(pa)).get(BAR)?.w === 3 * UNIT, '[C] (6) dann der Griff: wieder drei Einheiten', (await itemMap(pa)).get(BAR)?.w)
			const srv = await serverMap('alice', board)
			t.check(srv.get(BAR)?.w === 3 * UNIT && !srv.has(BAR2) && !srv.has(MS), '[B] (6) beim Server auch', { w: srv.get(BAR)?.w })

			t.step('(7) Pfeiltasten: 30× ↓ und ↑ bleiben in den Zeilen, zwei Balken 30× → halten am Planende')
			const rowIn = (it) => Math.floor((it.y + it.h / 2 - AXIS) / ROW)
			const p7 = await rowPoint(pa, F, 0, 2)
			await pa.mouse.click(p7.x, p7.y)
			t.must(await until(async () => JSON.stringify(await K.selection(pa)) === JSON.stringify([BAR]), { timeout: 3000 }), '[S] (7) der erste Balken ist gewählt', await K.selection(pa))
			for (let i = 0; i < 30; i++) await pa.keyboard.press('ArrowDown')
			await settle([pa])
			let b7 = (await itemMap(pa)).get(BAR)
			t.check(b7?.parent === F && rowIn(b7) === 2 && b7.x === HEAD + UNIT && b7.w === 3 * UNIT, '[S] (7) 30× ↓: letzte Zeile, im Plan, Start und Ende wie zuvor', b7)
			for (let i = 0; i < 30; i++) await pa.keyboard.press('ArrowUp')
			await settle([pa])
			b7 = (await itemMap(pa)).get(BAR)
			t.check(b7?.parent === F && rowIn(b7) === 0 && b7.x === HEAD + UNIT && b7.w === 3 * UNIT, '[S] (7) 30× ↑: erste Zeile, im Plan, Start und Ende wie zuvor', b7)
			await pa.keyboard.press('b')
			const b3 = await until(async () => (await kids(pa, F, 'tlBar')).find((x) => x.id !== BAR) ?? null, { timeout: 3000 })
			t.must(b3, '[S] (7) B legt wieder einen zweiten Balken an')
			if (await until(() => editorOpen(pa), { timeout: 3000 })) await pa.keyboard.press('Escape')
			const q7 = await rowPoint(pa, F, 0, 2)
			await pa.keyboard.down('Shift')
			await pa.mouse.click(q7.x, q7.y)
			await pa.keyboard.up('Shift')
			t.must(await until(async () => JSON.stringify([...(await K.selection(pa))].sort()) === JSON.stringify([BAR, b3.id].sort()), { timeout: 3000 }), '[S] (7) beide Balken sind gewählt', await K.selection(pa))
			for (let i = 0; i < 30; i++) await pa.keyboard.press('ArrowRight')
			await settle([pa])
			const m7 = await itemMap(pa)
			const end7 = m7.get(F).w
			const [x1, x2] = [m7.get(BAR), m7.get(b3.id)]
			t.check(x1?.parent === F && x2?.parent === F && x2.x + x2.w === end7 && x1.x === end7 - 4 * UNIT && x1.w === 3 * UNIT, '[S] (7) 30× →: beide am Planende, Abstand gehalten, im Plan', { end7, x1, x2 })
			const s7 = await serverMap('alice', board)
			t.check(s7.get(BAR)?.parent === F && s7.get(b3.id)?.parent === F && s7.get(BAR)?.x === x1?.x, '[B] (7) beim Server auch', { x: s7.get(BAR)?.x })

			t.step('(8) gesperrter Plan: Ziehen, Griff und Pfeiltasten ändern nichts, kein Abschnitt „Milestone“; entsperrt geht es wieder')
			const TOAST8 = '[data-knorke-toast=ch-locked]'
			const SEC8 = '.knorke-contextbar [data-knorke-section=tl-ms]'
			const sel8 = async (ids) => until(async () => JSON.stringify(await K.selection(pa)) === JSON.stringify(ids), { timeout: 3000 })
			const box8 = (it) => (it ? { x: it.x, y: it.y, w: it.w, parent: it.parent } : null)
			const same8 = (p, q) => !!p && !!q && Math.abs(p.x - q.x) < 0.5 && Math.abs(p.y - q.y) < 0.5 && Math.abs(p.w - q.w) < 0.5
			await pa.keyboard.press('Escape')
			const c8 = await centerOf(pa, BAR)
			await pa.mouse.click(c8.x, c8.y)
			t.must(await sel8([BAR]), '[S] (8) der erste Balken ist gewählt', await K.selection(pa))
			await pa.keyboard.press('m')
			await pa.keyboard.press('Enter')
			const m8 = await until(async () => (await kids(pa, F, 'tlMilestone'))[0] ?? null, { timeout: 3000 })
			t.must(m8, '[S] (8) M und Enter setzen einen Meilenstein')
			if (await until(() => editorOpen(pa), { timeout: 1500 })) await pa.keyboard.press('Escape')
			await pa.keyboard.press('Escape')
			const cm8 = await centerOf(pa, m8.id)
			await pa.mouse.click(cm8.x, cm8.y)
			t.must(await sel8([m8.id]), '[S] (8) der Meilenstein ist gewählt', await K.selection(pa))
			t.must(await until(async () => (await pa.locator(SEC8).count()) > 0, { timeout: 3000 }), '[S] (8) entsperrt: der Abschnitt „Milestone“ ist in der Kontextleiste')
			await settle([pa])
			const f8 = (await itemMap(pa)).get(F)
			const axis8 = await K.w2s(pa, f8.x + HEAD + 5.5 * UNIT, f8.y + 20)
			await pa.mouse.click(axis8.x, axis8.y)
			t.must(await sel8([F]), '[S] (8) ein Klick auf die Achse wählt den Plan', await K.selection(pa))
			await pa.keyboard.press('Control+Shift+L')
			t.must(await until(async () => !!(await itemMap(pa)).get(F)?.lock, { timeout: 3000 }), '[C] (8) Strg+Umschalt+L sperrt den Plan', (await itemMap(pa)).get(F)?.lock)
			await settle([pa])
			await pa.mouse.click(cm8.x, cm8.y)
			t.must(await sel8([m8.id]), '[S] (8) der Meilenstein des gesperrten Plans lässt sich wählen', await K.selection(pa))
			t.check(await until(async () => (await pa.locator(SEC8).count()) === 0, { timeout: 3000 }), '[S] (8) gesperrt: kein Abschnitt „Milestone“', await pa.locator(SEC8).count())
			const ms0 = box8((await itemMap(pa)).get(m8.id))
			await pa.keyboard.press('ArrowRight')
			t.check(await until(async () => (await pa.locator(TOAST8).count()) > 0, { timeout: 3000 }), '[C] (8) die Pfeiltaste meldet die Sperre')
			await pa.keyboard.press('ArrowDown')
			await settle([pa])
			t.check(same8(box8((await itemMap(pa)).get(m8.id)), ms0), '[S] (8) → und ↓ lassen den Meilenstein stehen', { ms0, now: box8((await itemMap(pa)).get(m8.id)) })
			t.must(await until(async () => (await pa.locator(TOAST8).count()) === 0, { timeout: 12000 }), '[D] (8) die Meldung der Pfeiltasten ist wieder weg')
			const bar0 = box8((await itemMap(pa)).get(BAR))
			const rect0 = await K.rect(pa, BAR)
			await dragItem(pa, BAR, { dx: -2 * UNIT, dy: ROW })
			t.check(await until(async () => (await pa.locator(TOAST8).count()) > 0, { timeout: 3000 }), '[C] (8) das Ziehen meldet die Sperre')
			await settle([pa])
			t.check(same8(box8((await itemMap(pa)).get(BAR)), bar0), '[C] (8) der gezogene Balken hat Platz und Breite wie zuvor', { bar0, now: box8((await itemMap(pa)).get(BAR)) })
			t.check(await until(async () => same8(await K.rect(pa, BAR), rect0), { timeout: 3000 }), '[S] (8) die Szene zeigt ihn wieder an seinem Platz', { rect0, now: await K.rect(pa, BAR) })
			t.must(await sel8([BAR]), '[S] (8) der Balken ist gewählt', await K.selection(pa))
			const l8 = await handleOf(pa, 'l')
			if (l8) {
				await pa.mouse.move(l8.x, l8.y)
				await dragPath(pa, l8, { x: l8.x - UNIT - 10, y: l8.y }, { steps: 10 })
				await settle([pa])
			}
			t.check(same8(box8((await itemMap(pa)).get(BAR)), bar0), '[C] (8) auch der linke Griff ändert ihn nicht', { handle: !!l8, now: box8((await itemMap(pa)).get(BAR)) })
			t.check(await until(async () => same8(await K.rect(pa, BAR), rect0), { timeout: 3000 }), '[S] (8) die Szene zeigt ihn nach dem Griff wie zuvor', { rect0, now: await K.rect(pa, BAR) })
			const s8 = await serverMap('alice', board)
			t.check(same8(box8(s8.get(BAR)), bar0) && same8(box8(s8.get(m8.id)), ms0) && !!s8.get(F)?.lock, '[B] (8) beim Server: Plan gesperrt, Balken und Meilenstein unverändert', { bar: box8(s8.get(BAR)), ms: box8(s8.get(m8.id)) })
			await pa.keyboard.press('Escape')
			await pa.keyboard.press(`${mod}+z`)
			t.must(await until(async () => !(await itemMap(pa)).get(F)?.lock, { timeout: 3000 }), '[C] (8) Strg+Z entsperrt den Plan: nichts Abgelehntes hat einen Undo-Schritt angelegt', (await itemMap(pa)).get(F)?.lock)
			await settle([pa])
			await dragItem(pa, BAR, { dx: -2 * UNIT })
			t.check(await until(async () => (await itemMap(pa)).get(BAR)?.x === bar0.x - 2 * UNIT, { timeout: 3000 }), '[S] (8) entsperrt: der Balken lässt sich zwei Einheiten ziehen', (await itemMap(pa)).get(BAR)?.x)
			await settle([pa])
			t.check((await serverMap('alice', board)).get(BAR)?.x === bar0.x - 2 * UNIT, '[B] (8) beim Server auch', (await serverMap('alice', board)).get(BAR)?.x)

			t.step('(9) Alt+→ und Alt+↓ am Balken: ein Balken danach und einer in der Zeile darunter, auf den Einheiten; das „+“ zeigt keine Vorschau 20 daneben (Job 582)')
			t.must(await sel8([BAR]), '[S] (9) der erste Balken ist gewählt', await K.selection(pa))
			const b9 = (await itemMap(pa)).get(BAR)
			const known9 = new Set((await kids(pa, F, 'tlBar')).map((x) => x.id))
			const fresh9 = async () => (await kids(pa, F, 'tlBar')).find((x) => !known9.has(x.id)) ?? null
			const count9 = (await idSet(pa)).size
			const plus9 = await handleOf(pa, 'plus-b')
			if (plus9) {
				await pa.mouse.move(plus9.x - 6, plus9.y, { steps: 2 })
				await pa.mouse.move(plus9.x, plus9.y, { steps: 2 })
				await settle([pa])
			}
			t.check(!!plus9 && (await K.scene(pa))?.plusPreview == null, '[S] (9) die Maus über dem „+“ unter dem Balken: keine Nachbar-Vorschau', { plus: !!plus9, preview: (await K.scene(pa))?.plusPreview })
			await pa.keyboard.press('Alt+ArrowRight')
			const r9 = await until(fresh9, { timeout: 3000 })
			t.must(r9, '[S] (9) Alt+→ legt einen Balken im Plan an')
			t.check(r9.parent === F && r9.x === b9.x + b9.w && r9.w === UNIT && rowIn(r9) === rowIn(b9), '[S] (9) eine Einheit direkt nach dem Ende, gleiche Zeile', { x: r9.x, w: r9.w, row: rowIn(r9), want: b9.x + b9.w })
			if (await until(() => editorOpen(pa), { timeout: 3000 })) await pa.keyboard.press('Escape')
			t.must(await sel8([r9.id]), '[S] (9) der neue Balken ist gewählt', await K.selection(pa))
			known9.add(r9.id)
			await pa.keyboard.press('Alt+ArrowDown')
			const d9 = await until(fresh9, { timeout: 3000 })
			t.must(d9, '[S] (9) Alt+↓ legt einen Balken an')
			t.check(d9.parent === F && d9.x === r9.x && d9.w === UNIT && rowIn(d9) === rowIn(r9) + 1, '[S] (9) in der Zeile darunter, auf derselben Einheit', { x: d9.x, row: rowIn(d9) })
			if (await until(() => editorOpen(pa), { timeout: 3000 })) await pa.keyboard.press('Escape')
			await settle([pa])
			t.check((await idSet(pa)).size === count9 + 2, '[S] (9) sonst entsteht nichts (kein Balken auf dem Board)', (await idSet(pa)).size - count9)
			const s9 = await serverMap('alice', board)
			t.check(s9.get(r9.id)?.parent === F && s9.get(d9.id)?.parent === F && s9.get(r9.id)?.x === r9.x, '[B] (9) beim Server auch')
			// a row built with the keys stays in view: the new bar and its editor lie on the screen
			let ed9 = null
			for (let i = 0; i < 8; i++) {
				await pa.keyboard.press('Alt+ArrowRight')
				await until(() => editorOpen(pa), { timeout: 3000 })
				await settle([pa])
				ed9 = await pa.locator('textarea[data-knorke-editor]').first().boundingBox().catch(() => null)
				if (i < 7) await pa.keyboard.press('Escape')
			}
			const last9 = (await K.selection(pa))[0]
			const rc9 = await K.rect(pa, last9)
			const vp9 = pa.viewportSize()
			const in9 = (b, w, h) => !!b && b.x >= 0 && b.y >= 0 && b.x + w <= vp9.width && b.y + h <= vp9.height
			t.check(in9(rc9, rc9?.w, rc9?.h) && in9(ed9, ed9?.width, ed9?.height), '[S] (9) nach acht weiteren Alt+→ liegen der neue Balken und sein Editor im Bild', { rc9, ed9, vp9 })
			await pa.keyboard.press('Escape')
		} finally {
			await world.drop(a)
		}
	},
}

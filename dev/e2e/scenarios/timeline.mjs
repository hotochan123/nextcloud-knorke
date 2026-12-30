/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Timeline (factory job 291).
 *
 * E104 alice (owner) and bob (shared with "edit"), Chromium 1440 × 900, both
 * at 100 % with the same camera, on a board of their own. Steps:
 *   (1) alice chooses "Timeline" among the variants of the frame tool (a
 *       right-click on [data-knorke-tool=frame], [data-knorke-tool-option=
 *       timeline]) and clicks: a timeline F; bob's __knorke.scene().timelines
 *       shows F with unit week at the latest 3 s after her click, 3 rows;
 *   (2) a right-click in the empty row 1 opens F's menu; "Add bar" puts a
 *       bar there with its editor open; alice types "Design": bob sees it;
 *   (3) alice drags the bar 1.4 units to the right: it lies on a unit line
 *       at both (snapped to the nearer one, 1 unit);
 *   (4) in the context bar of F (section timeline) alice presses "Day": bob
 *       sees the unit day;
 *   (5) "Add milestone" in row 2; bar and milestone selected, "Connect" from
 *       the menu binds a connector to both; dragging the bar on leaves the
 *       milestone where it is;
 *   (4b) (job 639) a right-click in row 1: "Export ▸" holds PNG, SVG, PDF and
 *       the plan's CSV; "As CSV" downloads "E104 Zeitplan - Project plan.csv";
 *   (6) "Move row down" on the head of row 1 takes the bar along, at both;
 *   (7) "Export as CSV" downloads "E104 Zeitplan - Project plan.csv" (job 532) with the
 *       head and a line for "Design" with its start and end date.
 * Own board, no instance setting: before E09, directly after E103. Flake
 * gate: --only E104 --repeat 3.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene
 * (tool, editor, handles, menu, snapping), [C] session and sync (what
 * reaches the other one), [B] the server, [D] a harness precondition.
 * Waiting polls from Node with until() (Nextcloud's CSP, ENTWICKLUNG trap
 * 9.10).
 */
import { K, CANVAS, api, openBoard, until, settle, itemMap, idSet, serverMap, dragPath } from '../lib/harness.mjs'
import { contextExport, contextExports } from '../lib/moderation.mjs'

/** The camera both open with: world (0, 0) 600 px right of and 120 px below the canvas corner, 100 %. */
const CAM = Object.freeze({ x: -600, y: -120, scale: 1 })
/** Where alice clicks with the timeline tool (world): a timeline 1008 × 356 centred there. */
const AT = Object.freeze({ x: 300, y: 260 })
/** AK7: bob sees the new timeline at the latest this long after alice's click. */
const SEEN_MS = 3000
const UNIT = 80
/** (Job 532, Z1 grid) The head column of a plan (src/model/timeline.js TL_HEAD_W): its units start there. */
const HEAD = 176
const MENU = '[data-knorke-menu=context]'

/** Shares a board (route 8 as alice). */
async function shareWith(board, list) {
	const r = await api('alice', 'PUT', `/api/v1/boards/${board}/shares`, { shares: list })
	if (r.status !== 200) throw new Error(`PUT shares ${board}: ${r.status} ${r.text.slice(0, 200)}`)
}

/** Stores the camera the board opens with (BoardSession reads knorke.cam.<board> on open). */
async function storeCamera(page, board, cam) {
	await page.evaluate(([k, v]) => localStorage.setItem(k, v), [`knorke.cam.${board}`, JSON.stringify(cam)])
}

/** The scene's entry of F in stats().timelines ({id, start, unit, x0, units, today}), or null. */
async function sceneTl(page, id) {
	const s = await K.scene(page).catch(() => null)
	return (s?.timelines ?? []).find((x) => x.id === id) ?? null
}

/** The scene's bands of F's rows (stats().lanes), or null. */
async function rows(page, id) {
	const s = await K.scene(page).catch(() => null)
	return (s?.lanes ?? []).find((x) => x.id === id)?.lanes ?? null
}

/** Client point in row i of F at unit u (its middle). */
async function rowPoint(page, id, i, u) {
	const it = (await itemMap(page)).get(id)
	const r = await rows(page, id)
	if (!it || !r?.[i]) return null
	return K.w2s(page, it.x + HEAD + (u + 0.5) * UNIT, it.y + r[i].y + 12)
}

/** Client point in the head of row i of F. */
async function headPoint(page, id, i) {
	const it = (await itemMap(page)).get(id)
	const r = await rows(page, id)
	if (!it || !r?.[i]) return null
	return K.w2s(page, it.x + 20, it.y + r[i].y + r[i].h / 2)
}

/** Client point at the centre of item c (absolute: c is a child of F). */
async function centre(page, id, c) {
	const m = await itemMap(page)
	const f = m.get(id)
	const it = m.get(c)
	if (!f || !it) return null
	return K.w2s(page, f.x + it.x + it.w / 2, f.y + it.y + it.h / 2)
}

/** Clicks a menu entry. */
async function menuItem(page, name) {
	await page.locator(`${MENU} button[role="menuitem"][data-knorke-menu-item="${name}"]`).first().click({ timeout: 3000 })
}

/** Right click (real input) at a client point and wait for the menu. */
async function menuAt(page, pt) {
	await page.mouse.move(pt.x, pt.y)
	await page.mouse.click(pt.x, pt.y, { button: 'right' })
	return until(async () => (await page.locator(MENU).count()) > 0, { timeout: 3000 })
}

/** The new item of kind k in F (its id), after the set before. */
async function newChild(page, before, kind) {
	return until(async () => {
		for (const [k, it] of await itemMap(page)) if (!before.has(k) && it.t === 'shape' && it.data?.kind === kind) return k
		return null
	}, { timeout: 5000 })
}

export const E104 = {
	id: 'E104',
	title: 'Timeline (Job 291): alice legt mit „Timeline“ einen Zeitplan an, bob sieht ihn ≤ 3 s; „Add bar“ in Zeile 1, Text „Design“; Ziehen um 1,4 Einheiten rastet ein; „Day“ in der Kontextleiste; Meilenstein, Verbinder, kein Mitrücken; „Move row down“ nimmt den Balken mit; „Export as CSV“',
	async run(t, world) {
		const board = await world.board('E104 Zeitplan')
		await shareWith(board, [{ kind: 'user', id: 'bob', role: 'edit' }])
		const a = await world.actor('alice-zeitplan', { user: 'alice' })
		const b = await world.actor('bob-zeitplan', { user: 'bob' })
		const pa = a.page
		const pb = b.page
		try {
			for (const x of [a, b]) {
				await storeCamera(x.page, board, CAM)
				await openBoard(x, board)
			}

			t.step('(1) alice wählt „Timeline“ und klickt')
			await pa.locator('[data-knorke-tool=frame]').first().click({ button: 'right', timeout: 3000 })
			await pa.locator('[data-knorke-tool-option=timeline]').first().click({ timeout: 3000 })
			t.must(await until(async () => (await pa.locator('[data-knorke-tool=frame]').first().getAttribute('aria-pressed')) === 'true', { timeout: 2000 }), '[S] (1) die Option wählt das Rahmenwerkzeug (aria-pressed)')
			const before = await idSet(pa)
			const at = await K.w2s(pa, AT.x, AT.y)
			await pa.mouse.click(at.x, at.y)
			const clicked = Date.now()
			const F = await until(async () => {
				for (const [k, it] of await itemMap(pa)) if (!before.has(k) && it.t === 'frame') return k
				return null
			}, { timeout: 5000 })
			t.must(F, '[S] (1) der Klick legt einen Rahmen an')
			const seen = await until(async () => ((await sceneTl(pb, F))?.unit === 'week' ? Date.now() : null), { timeout: SEEN_MS + 2000, every: 50 })
			t.check(seen !== null && seen - clicked <= SEEN_MS, `[C] (1) bob sieht F in scene().timelines mit Einheit week spätestens ${SEEN_MS} ms nach dem Klick`, seen === null ? null : seen - clicked)
			await pa.keyboard.press('Escape')
			await settle([pa, pb])
			t.check((await rows(pb, F))?.length === 3, '[C] (1) drei Zeilen, auch bei bob', await rows(pb, F))

			t.step('(2) Rechtsklick in Zeile 1, „Add bar“, Text „Design“')
			const before2 = await idSet(pa)
			t.must(await menuAt(pa, await rowPoint(pa, F, 0, 1)), '[S] (2) das Menü der Timeline öffnet sich in der leeren Zeile')
			await menuItem(pa, 'tl-bar')
			const BAR = await newChild(pa, before2, 'tlBar')
			t.must(BAR, '[S] (2) ein Balken entsteht')
			t.must(await until(async () => (await pa.locator('textarea[data-knorke-editor]').count()) > 0, { timeout: 3000 }), '[S] (2) sein Editor ist offen')
			await pa.keyboard.type('Design')
			await pa.keyboard.press('Escape')
			t.check(await until(async () => (await itemMap(pb)).get(BAR)?.data?.text === 'Design', { timeout: 5000 }), '[C] (2) bob sieht den Balken „Design“')
			t.check((await itemMap(pb)).get(BAR)?.parent === F, '[C] (2) der Balken liegt in F')
			await settle([pa, pb])

			t.step('(3) alice zieht den Balken um 1,4 Einheiten nach rechts')
			const x0 = (await itemMap(pa)).get(BAR).x
			const c3 = await centre(pa, F, BAR)
			await pa.mouse.click(c3.x, c3.y)
			await dragPath(pa, c3, { x: c3.x + 1.4 * UNIT, y: c3.y }, { steps: 14 })
			const onLine = async (p) => {
				const it = (await itemMap(p)).get(BAR)
				return it && it.x === x0 + UNIT && (it.x - HEAD) % UNIT === 0
			}
			t.check(await until(() => onLine(pa), { timeout: 3000 }), '[S] (3) der Balken liegt auf der nächsten Einheitengrenze (1 Einheit)', (await itemMap(pa)).get(BAR)?.x)
			t.check(await until(() => onLine(pb), { timeout: 5000 }), '[C] (3) auch bei bob', (await itemMap(pb)).get(BAR)?.x)
			await settle([pa, pb])

			t.step('(4) „Day“ in der Kontextleiste der Timeline')
			const unit4 = (await sceneTl(pa, F))?.unit
			const bar4 = (await itemMap(pa)).get(BAR)
			const axis = await K.w2s(pa, (await itemMap(pa)).get(F).x + HEAD + 5.5 * UNIT, (await itemMap(pa)).get(F).y + 20)
			await pa.mouse.click(axis.x, axis.y)
			t.must(await until(async () => JSON.stringify(await K.selection(pa)) === JSON.stringify([F]), { timeout: 3000 }), '[S] (4) ein Klick auf die Achse wählt F')
			await pa.locator('[data-knorke-section=timeline]').first().click({ timeout: 3000 })
			t.must(await until(async () => (await pa.locator('input[data-knorke-tl-start]').count()) > 0, { timeout: 3000 }), '[S] (4) der Abschnitt zeigt das Startdatum')
			await pa.locator('[data-knorke-action=tl-unit][data-knorke-value=day]').first().click({ timeout: 3000 })
			t.check(await until(async () => (await sceneTl(pb, F))?.unit === 'day', { timeout: 5000 }), '[C] (4) bob sieht die Einheit day')
			await pa.keyboard.press('Escape')
			await settle([pa, pb])

			// the bar kept its dates, so it now lies far right of the view: one undo gives the old axis and picture back
			t.check((await itemMap(pa)).get(BAR).w > bar4.w, '[S] (4) der Balken streckt sich auf die neue Achse', (await itemMap(pa)).get(BAR).w)
			await pa.locator(CANVAS).first().focus()
			await pa.keyboard.press('Control+z')
			t.must(await until(async () => {
				const it = (await itemMap(pb)).get(BAR)
				return (await sceneTl(pb, F))?.unit === unit4 && it?.x === bar4.x && it?.w === bar4.w
			}, { timeout: 5000 }), '[C] (4) ein Strg+Z bringt Achse und Balken zurück, auch bei bob')
			await settle([pa, pb])

			t.step('(4b) (Job 639) Rechtsklick in Zeile 1: „Export ▸“ › „As CSV“')
			t.must(await menuAt(pa, await rowPoint(pa, F, 0, 8)), '[S] (4b) das Menü in Zeile 1')
			const root4b = await pa.locator(`${MENU} button[data-knorke-menu-item]`).evaluateAll((els) => els.map((e) => e.getAttribute('data-knorke-menu-item')))
			t.check(root4b.includes('export') && !root4b.includes('tl-csv') && !root4b.some((x) => x.startsWith('export-')), '[S] (4b) „Export ▸“ statt der Exporte', root4b)
			const exps4b = await contextExports(pa)
			t.check(JSON.stringify(exps4b) === JSON.stringify(['export-png', 'export-svg', 'export-pdf', 'tl-csv']), '[S] (4b) PNG, SVG, PDF, CSV des Plans, kein BPMN', exps4b)
			const [csv4b] = await Promise.all([pa.waitForEvent('download', { timeout: 5000 }), pa.locator(`${MENU} button[data-knorke-menu-item="tl-csv"]`).first().click({ timeout: 3000 })])
			t.check(csv4b.suggestedFilename() === 'E104 Zeitplan - Project plan.csv', '[C] (4b) „As CSV“ lädt die CSV des Plans', csv4b.suggestedFilename())
			await settle([pa, pb])

			t.step('(5) Meilenstein in Zeile 2, Verbinder, kein Mitrücken')
			const before5 = await idSet(pa)
			t.must(await menuAt(pa, await rowPoint(pa, F, 1, 6)), '[S] (5) das Menü in Zeile 2')
			await menuItem(pa, 'tl-milestone')
			const MS = await newChild(pa, before5, 'tlMilestone')
			t.must(MS, '[S] (5) ein Meilenstein entsteht')
			await pa.keyboard.press('Escape')
			await settle([pa, pb])
			const cb5 = await centre(pa, F, BAR)
			const cm5 = await centre(pa, F, MS)
			await pa.mouse.click(cb5.x, cb5.y)
			await pa.keyboard.down('Shift')
			await pa.mouse.click(cm5.x, cm5.y)
			await pa.keyboard.up('Shift')
			t.must(await until(async () => ((await K.selection(pa)) || []).length === 2, { timeout: 3000 }), '[S] (5) Balken und Meilenstein gewählt', await K.selection(pa))
			const before5b = await idSet(pa)
			t.must(await menuAt(pa, cb5), '[S] (5) das Menü der beiden')
			await menuItem(pa, 'connect')
			const C = await until(async () => {
				for (const [k, it] of await itemMap(pb)) if (!before5b.has(k) && it.t === 'connector') return k
				return null
			}, { timeout: 5000 })
			const conn = C ? (await itemMap(pb)).get(C) : null
			t.check(conn && [conn.data.start?.item, conn.data.end?.item].sort().join() === [BAR, MS].sort().join(), '[C] (5) ein Verbinder bindet Balken und Meilenstein, auch bei bob', conn?.data)
			await pa.keyboard.press('Escape')
			await settle([pa, pb])
			const msX = (await itemMap(pa)).get(MS).x
			const barX = (await itemMap(pa)).get(BAR).x
			const c5 = await centre(pa, F, BAR)
			await pa.mouse.click(c5.x, c5.y)
			await dragPath(pa, c5, { x: c5.x + 3 * UNIT, y: c5.y }, { steps: 14 })
			t.check(await until(async () => (await itemMap(pb)).get(BAR)?.x === barX + 3 * UNIT, { timeout: 5000 }), '[C] (5) der Balken rückt um 3 Einheiten', (await itemMap(pb)).get(BAR)?.x)
			await settle([pa, pb])
			t.check((await itemMap(pb)).get(MS)?.x === msX, '[C] (5) der Meilenstein bleibt liegen', (await itemMap(pb)).get(MS)?.x)

			t.step('(6) „Move row down“ nimmt den Balken mit')
			const barY = (await itemMap(pa)).get(BAR).y
			const rowH = (await rows(pa, F))[0].h
			await pa.keyboard.press('Escape')
			const h6 = await headPoint(pa, F, 0)
			await pa.mouse.click(h6.x, h6.y)
			t.must(await until(async () => JSON.stringify(await K.selection(pa)) === JSON.stringify([F]), { timeout: 3000 }), '[S] (6) F gewählt')
			t.must(await menuAt(pa, h6), '[S] (6) das Menü am Kopf von Zeile 1')
			const names = await pa.locator(`${MENU} button[data-knorke-menu-item]`).evaluateAll((els) => els.map((e) => e.getAttribute('data-knorke-menu-item')))
			t.check(names.includes('tl-bar') && names.includes('export') && !names.some((x) => x.startsWith('column-') || x.includes('group')), '[S] (6) Zeilen-, Balken- und CSV-Einträge, keine Spalten oder Gruppen', names)
			await menuItem(pa, 'lane-down')
			t.check(await until(async () => (await itemMap(pb)).get(BAR)?.y === barY + rowH, { timeout: 5000 }), '[C] (6) der Balken rückt mit seiner Zeile um eine Zeilenhöhe, auch bei bob', (await itemMap(pb)).get(BAR)?.y)
			await settle([pa, pb])
			const srv = await serverMap('alice', board)
			t.check(srv.get(BAR)?.y === barY + rowH && srv.get(F)?.data?.tl?.unit === unit4, '[B] (6) beim Server auch', { y: srv.get(BAR)?.y, tl: srv.get(F)?.data?.tl })

			t.step('(7) „Export as CSV“')
			t.must(await menuAt(pa, await rowPoint(pa, F, 2, 9)), '[S] (7) das Menü in Zeile 3')
			const [download] = await Promise.all([pa.waitForEvent('download', { timeout: 5000 }), contextExport(pa, 'tl-csv')])
			t.check(download.suggestedFilename() === 'E104 Zeitplan - Project plan.csv', '[C] (7) Dateiname „<Board> - Project plan.csv“ (job 532)', download.suggestedFilename())
			const chunks = []
			for await (const c of await download.createReadStream()) chunks.push(c)
			const text = Buffer.concat(chunks).toString('utf8').replace(/^﻿/, '')
			const lines = text.split('\r\n')
			const sep = lines[0].includes(';') ? ';' : ','
			const design = lines.find((l) => l.split(sep)[1] === 'Design')?.split(sep) ?? []
			t.check(lines[0].split(sep).length === 5, '[C] (7) der Kopf hat fünf Spalten (Zeile, Text, Start, Ende, Fortschritt)', lines[0])
			t.check(design.length === 5 && /^\d{4}-\d{2}-\d{2}$/.test(design[2]) && /^\d{4}-\d{2}-\d{2}$/.test(design[3]) && design[2] < design[3], '[C] (7) eine Zeile für „Design“ mit Start und Ende', text)
		} finally {
			await world.drop(b)
			await world.drop(a)
		}
	},
}

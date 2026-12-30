/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Chronology (factory job 509).
 *
 * E112 alice (owner) and bob (shared with "edit"), Chromium 1440 × 900, both
 * at 100 % with the same camera, on a board of their own. Steps:
 *   (1) alice chooses "Chronology" among the variants of the frame tool (a
 *       right-click on [data-knorke-tool=frame], [data-knorke-tool-option=
 *       chrono]) and clicks: a chronology F; bob's __knorke.scene().chronos
 *       shows F with unit year at the latest 3 s after her click;
 *   (2) a right-click inside F opens its menu; "Add event" puts an event
 *       there with its editor open; alice types "Mauerfall": bob sees it;
 *       in the context bar (section ch-dates) she types the 9th of November
 *       one year after the line's start (job 530: a date before the
 *       start makes the line grow there, it would leave the screen);
 *   (3) alice drags the event 2.3 units to the right: at both its date is a
 *       year (YYYY) and its point lies on the start of that year;
 *   (4) a second event lies above the line (job 528: above first, its floor
 *       there is free); a period "Krieg" from five to eight years after the
 *       start (typed in the context bar);
 *   (5) "Logarithmic spacing" from the menu: bob sees scale log, the dates
 *       unchanged, the first event elsewhere; Ctrl+Z takes it back at both;
 *   (6) logarithmic again; an event typed as "65 Mio. v. Chr." lies left of
 *       the others and the line has grown;
 *   (6b) (job 513) the first event typed as "2030": bob sees a future area
 *       (fw > 0) and the event right of the reference; after Shift+1 alice
 *       deletes it with Delete: the area is gone (fw 0) at bob; Ctrl+Z
 *       brings the event and the area back;
 *   (7) "Export as CSV" downloads "E112 Zeitstrahl - Chronology.csv" with the
 *       head and one line per event and period ((job 639) through "Export ▸");
 *   (8) (job 639) carol (shared with "view") on a phone (390 × 844, touch):
 *       a finger held on the chronology opens its short menu with "Export",
 *       a tap opens the exports in the same list (PNG, SVG, PDF, CSV), a tap
 *       on "As image (PNG)" downloads a PNG.
 * Own board, no instance setting: before E09, directly after E111. Flake
 * gate: --only E112 --repeat 3.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene
 * (tool, editor, handles, menu, dragging), [C] session and sync (what
 * reaches the other one), [B] the server, [D] a harness precondition.
 * Waiting polls from Node with until() (Nextcloud's CSP, ENTWICKLUNG trap
 * 9.10).
 */
import { K, CANVAS, PHONE, api, openBoard, until, settle, itemMap, idSet, serverMap, dragPath, sleep } from '../lib/harness.mjs'
import { contextExport, contextExports } from '../lib/moderation.mjs'

/** The camera both open with: world (0, 0) 600 px right of and 120 px below the canvas corner, 100 %. */
const CAM = Object.freeze({ x: -600, y: -120, scale: 1 })
/** Where alice clicks with the chronology tool (world): a chronology 960 × 360 centred there. */
const AT = Object.freeze({ x: 300, y: 300 })
/** AK7: bob sees the new chronology at the latest this long after alice's click. */
const SEEN_MS = 3000
const UNIT = 80
/** (Job 528) The margin of a new chronology (version 2) at both ends of its line: unit i starts at PAD + UNIT · i. */
const PAD = 48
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

/** The scene's entry of F in stats().chronos, or null. */
async function sceneCh(page, id) {
	const s = await K.scene(page).catch(() => null)
	return (s?.chronos ?? []).find((x) => x.id === id) ?? null
}

/** Client point inside F at unit u, dy below its top. */
async function inside(page, id, u, dy) {
	const f = (await itemMap(page)).get(id)
	return f ? K.w2s(page, f.x + u * UNIT, f.y + dy) : null
}

/** Client point at the middle of the card of an event, at the name of a period c of F. */
async function cardPoint(page, id, c) {
	const m = await itemMap(page)
	const f = m.get(id)
	const it = m.get(c)
	if (!f || !it) return null
	const y = it.data?.kind === 'chEvent' ? (it.data.side === 'below' ? it.y + it.h - 30 : it.y + 30) : it.y + it.h / 2
	// a period by its bracket, near its left end
	const x = it.data?.kind === 'chPeriod' ? it.x + 20 : it.x + it.w / 2
	return K.w2s(page, f.x + x, f.y + y)
}

/** Clicks a menu entry (also the checkbox entries of the spacing). */
async function menuItem(page, name) {
	await page.locator(`${MENU} button[data-knorke-menu-item="${name}"]`).first().click({ timeout: 3000 })
}

/** Right click (real input) at a client point and wait for the menu. */
async function menuAt(page, pt) {
	await page.mouse.move(pt.x, pt.y)
	await page.mouse.click(pt.x, pt.y, { button: 'right' })
	return until(async () => (await page.locator(MENU).count()) > 0, { timeout: 3000 })
}

/** The new item of kind k (its id), after the set before. */
async function newChild(page, before, kind) {
	return until(async () => {
		for (const [k, it] of await itemMap(page)) if (!before.has(k) && it.t === 'shape' && it.data?.kind === kind) return k
		return null
	}, { timeout: 5000 })
}

/** Selects c by a click on its card and types a date into the field f of the section ch-dates. */
async function typeDate(page, id, c, f, text) {
	const pt = await cardPoint(page, id, c)
	await page.mouse.click(pt.x, pt.y)
	await until(async () => JSON.stringify(await K.selection(page)) === JSON.stringify([c]), { timeout: 3000 })
	if ((await page.locator(`input[data-knorke-ch-${f}]`).count()) === 0) await page.locator('[data-knorke-section=ch-dates]').first().click({ timeout: 3000 })
	const field = page.locator(`input[data-knorke-ch-${f}]`).first()
	await field.click({ timeout: 3000 })
	await page.keyboard.press('Control+A')
	await page.keyboard.type(text, { delay: 5 })
	await page.keyboard.press('Enter')
}

export const E112 = {
	id: 'E112',
	title: 'Zeitstrahl (Job 509): alice legt mit „Chronology“ einen Zeitstrahl an, bob sieht ihn ≤ 3 s; „Add event“ „Mauerfall“ am 9. November (Start + 1); Ziehen um 2,3 Einheiten gibt ein Jahr; Ereignis unten, Zeitraum „Krieg“ (Start + 5 bis + 8); logarithmisch und zurück per Strg+Z; „65 Mio. v. Chr.“; „Export ▸“ › „As CSV“; carol am Telefon: Finger halten › „Export“ › „As image (PNG)“ (Job 639)',
	async run(t, world) {
		const board = await world.board('E112 Zeitstrahl')
		await shareWith(board, [{ kind: 'user', id: 'bob', role: 'edit' }, { kind: 'user', id: 'carol', role: 'view' }])
		const a = await world.actor('alice-zeitstrahl', { user: 'alice' })
		const b = await world.actor('bob-zeitstrahl', { user: 'bob' })
		const pa = a.page
		const pb = b.page
		let c = null
		try {
			for (const x of [a, b]) {
				await storeCamera(x.page, board, CAM)
				await openBoard(x, board)
			}

			t.step('(1) alice wählt „Chronology“ und klickt')
			await pa.locator('[data-knorke-tool=frame]').first().click({ button: 'right', timeout: 3000 })
			await pa.locator('[data-knorke-tool-option=chrono]').first().click({ timeout: 3000 })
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
			const seen = await until(async () => ((await sceneCh(pb, F))?.unit === 'year' ? Date.now() : null), { timeout: SEEN_MS + 2000, every: 50 })
			t.check(seen !== null && seen - clicked <= SEEN_MS, `[C] (1) bob sieht F in scene().chronos mit Einheit year spätestens ${SEEN_MS} ms nach dem Klick`, seen === null ? null : seen - clicked)
			await pa.keyboard.press('Escape')
			await settle([pa, pb])
			// (job 530) dates on the line: one before its start would make it grow there, off the screen
			const Y0 = Number((await itemMap(pa)).get(F).data.ch.start)
			const D1 = `${Y0 + 1}-11-09`
			const KF = String(Y0 + 5)
			const KT = String(Y0 + 8)

			// (job 620) a new line squeezes its empty stretches; on even spacing the units below hold
			t.must(await menuAt(pa, await inside(pa, F, 2.5, 100)), '[S] (1) das Menü für „Even“')
			await menuItem(pa, 'ch-even')
			t.must(await until(async () => (await sceneCh(pb, F))?.scale === 'even', { timeout: 3000 }), '[C] (1) bob sieht gleichmäßige Abstände')
			await pa.keyboard.press('Escape')
			await settle([pa, pb])
			// (job 566) the line ends with its content: an event near its end keeps it long, until (6)
			const before1 = await idSet(pa)
			t.must(await menuAt(pa, await inside(pa, F, 11.7, 100)), '[S] (1) das Menü am Ende der Linie')
			await menuItem(pa, 'ch-event')
			const E0 = await newChild(pa, before1, 'chEvent')
			t.must(E0, '[S] (1) das Ereignis am Ende')
			await pa.keyboard.type('Ende')
			await pa.keyboard.press('Escape')
			await pa.keyboard.press('Escape')
			await settle([pa, pb])

			t.step('(2) „Add event“, Text „Mauerfall“, Datum 9. November (Start + 1)')
			const before2 = await idSet(pa)
			t.must(await menuAt(pa, await inside(pa, F, 2.5, 100)), '[S] (2) das Menü des Zeitstrahls öffnet sich in ihm')
			await menuItem(pa, 'ch-event')
			const E1 = await newChild(pa, before2, 'chEvent')
			t.must(E1, '[S] (2) ein Ereignis entsteht')
			t.must(await until(async () => (await pa.locator('textarea[data-knorke-editor]').count()) > 0, { timeout: 3000 }), '[S] (2) sein Editor ist offen')
			await pa.keyboard.type('Mauerfall')
			await pa.keyboard.press('Escape')
			t.check(await until(async () => (await itemMap(pb)).get(E1)?.data?.text === 'Mauerfall', { timeout: 5000 }), '[C] (2) bob sieht das Ereignis „Mauerfall“')
			t.check((await itemMap(pb)).get(E1)?.parent === F, '[C] (2) das Ereignis liegt in F')
			await settle([pa, pb])
			await typeDate(pa, F, E1, 'at', D1)
			t.check(await until(async () => (await itemMap(pb)).get(E1)?.data?.at === D1, { timeout: 5000 }), '[C] (2) bob sieht das getippte Datum', (await itemMap(pb)).get(E1)?.data)
			await pa.keyboard.press('Escape')
			await settle([pa, pb])

			t.step('(3) alice zieht das Ereignis um 2,3 Einheiten nach rechts')
			const y0 = (await itemMap(pa)).get(E1).y
			const c3 = await cardPoint(pa, F, E1)
			await pa.mouse.click(c3.x, c3.y)
			await dragPath(pa, c3, { x: c3.x + 2.3 * UNIT, y: c3.y + 30 }, { steps: 14 })
			const onYear = async (p) => {
				const m = await itemMap(p)
				const it = m.get(E1)
				if (!it || !/^\d{4}$/.test(it.data.at)) return false
				// (job 528) the point at the start of that year (PAD + UNIT · years since the start) in the middle of its card
				const px = PAD + UNIT * (Number(it.data.at) - Number(m.get(F).data.ch.start))
				return Math.abs(it.x + it.w / 2 - px) < 0.01 && it.y === y0
			}
			t.check(await until(() => onYear(pa), { timeout: 3000 }), '[S] (3) ein Jahr, der Punkt auf dessen Beginn, y bleibt', (await itemMap(pa)).get(E1))
			t.check(await until(() => onYear(pb), { timeout: 5000 }), '[C] (3) auch bei bob', (await itemMap(pb)).get(E1))
			await pa.keyboard.press('Escape')
			await settle([pa, pb])

			t.step('(4) ein zweites Ereignis, ein Zeitraum „Krieg“ (Start + 5 bis + 8)')
			const before4 = await idSet(pa)
			t.must(await menuAt(pa, await inside(pa, F, 8.5, 300)), '[S] (4) das Menü weiter rechts')
			await menuItem(pa, 'ch-event')
			const E2 = await newChild(pa, before4, 'chEvent')
			t.must(E2, '[S] (4) ein zweites Ereignis')
			await pa.keyboard.type('Heute')
			await pa.keyboard.press('Escape')
			t.check(await until(async () => (await itemMap(pb)).get(E2)?.data?.side === 'above', { timeout: 5000 }), '[C] (4) seine Karte liegt oben (job 528: erst oben, dort ist die Etage frei)')
			await settle([pa, pb])
			const before4b = await idSet(pa)
			t.must(await menuAt(pa, await inside(pa, F, 5.5, 180)), '[S] (4) das Menü auf der Linie')
			await menuItem(pa, 'ch-period')
			const P = await newChild(pa, before4b, 'chPeriod')
			t.must(P, '[S] (4) ein Zeitraum entsteht')
			await pa.keyboard.type('Krieg')
			await pa.keyboard.press('Escape')
			await settle([pa, pb])
			await typeDate(pa, F, P, 'from', KF)
			await settle([pa, pb])
			await typeDate(pa, F, P, 'to', KT)
			t.check(await until(async () => {
				const it = (await itemMap(pb)).get(P)
				return it?.data?.from === KF && it?.data?.to === KT && it?.data?.text === 'Krieg'
			}, { timeout: 5000 }), '[C] (4) bob sieht „Krieg“ mit beiden Daten', (await itemMap(pb)).get(P)?.data)
			await pa.keyboard.press('Escape')
			await settle([pa, pb])

			t.step('(5) logarithmisch und zurück')
			const at5 = (await itemMap(pb)).get(E1).data.at
			const x5 = (await itemMap(pb)).get(E2).x
			t.must(await menuAt(pa, await inside(pa, F, 10.1, 340)), '[S] (5) das Menü des Zeitstrahls')
			const names = await pa.locator(`${MENU} button[data-knorke-menu-item]`).evaluateAll((els) => els.map((e) => e.getAttribute('data-knorke-menu-item')))
			t.check(['ch-event', 'ch-period', 'ch-even', 'ch-log', 'export'].every((x) => names.includes(x)), '[S] (5) Ereignis, Zeitraum, beide Abstände, „Export ▸“ (Job 639)', names)
			await menuItem(pa, 'ch-log')
			t.check(await until(async () => (await sceneCh(pb, F))?.scale === 'log', { timeout: 5000 }), '[C] (5) bob sieht logarithmische Abstände')
			await settle([pa, pb])
			const m5 = await itemMap(pb)
			t.check(m5.get(E1).data.at === at5 && m5.get(P).data.from === KF, '[C] (5) die Daten bleiben', { at: m5.get(E1).data.at, from: m5.get(P).data.from })
			t.check(m5.get(E2).x !== x5, '[C] (5) das zweite Ereignis liegt woanders', m5.get(E2).x)
			await pa.keyboard.press('Escape')
			await pa.keyboard.press('Control+z')
			t.check(await until(async () => (await sceneCh(pb, F))?.scale === 'even' && (await itemMap(pb)).get(E2)?.x === x5, { timeout: 5000 }), '[C] (5) Strg+Z stellt Abstände und Lage zurück, auch bei bob', (await itemMap(pb)).get(E2)?.x)
			await settle([pa, pb])

			t.step('(6) logarithmisch, ein Ereignis „65 Mio. v. Chr.“')
			const c0 = await cardPoint(pa, F, E0)
			await pa.mouse.click(c0.x, c0.y)
			await until(async () => JSON.stringify(await K.selection(pa)) === JSON.stringify([E0]), { timeout: 3000 })
			await pa.keyboard.press('Delete')
			t.must(await until(async () => !(await itemMap(pb)).has(E0), { timeout: 3000 }), '[C] (6) das Ereignis am Ende gelöscht')
			await settle([pa, pb])
			t.must(await menuAt(pa, await inside(pa, F, (await itemMap(pa)).get(F).w / UNIT - 0.3, 340)), '[S] (6) das Menü des Zeitstrahls')
			await menuItem(pa, 'ch-log')
			t.must(await until(async () => (await sceneCh(pa, F))?.scale === 'log', { timeout: 3000 }), '[S] (6) logarithmisch')
			await settle([pa, pb])
			const w6 = (await itemMap(pa)).get(F).w
			const before6 = await idSet(pa)
			t.must(await menuAt(pa, await inside(pa, F, 1.5, 100)), '[S] (6) das Menü links')
			await menuItem(pa, 'ch-event')
			const E3 = await newChild(pa, before6, 'chEvent')
			t.must(E3, '[S] (6) ein drittes Ereignis')
			await pa.keyboard.type('Dinosaurier')
			await pa.keyboard.press('Escape')
			await settle([pa, pb])
			await typeDate(pa, F, E3, 'at', '65 Mio. v. Chr.')
			t.check(await until(async () => (await itemMap(pb)).get(E3)?.data?.at === '-65000000', { timeout: 5000 }), '[C] (6) bob sieht das Datum -65000000', (await itemMap(pb)).get(E3)?.data)
			await settle([pa, pb])
			const m6 = await itemMap(pb)
			t.check(m6.get(E3).x < m6.get(E1).x && m6.get(E3).x < m6.get(P).x, '[C] (6) es liegt links der anderen', { e3: m6.get(E3).x, e1: m6.get(E1).x })
			t.check(m6.get(F).w > w6 || m6.get(E3).x + m6.get(E3).w / 2 >= 0, '[C] (6) die Linie reicht bis zu ihm', { w: m6.get(F).w, w6 })
			const srv = await serverMap('alice', board)
			t.check(srv.get(E3)?.data?.at === '-65000000' && srv.get(F)?.data?.ch?.scale === 'log', '[B] (6) beim Server auch', { at: srv.get(E3)?.data?.at, ch: srv.get(F)?.data?.ch })
			await pa.keyboard.press('Escape')
			await settle([pa, pb])

			t.step('(6b) Zukunftsseite: ein Ereignis 2030, löschen, Strg+Z')
			await typeDate(pa, F, E1, 'at', '2030')
			const future = async () => {
				const sc = await sceneCh(pb, F)
				const e = (await itemMap(pb)).get(E1)
				return sc && e && e.data?.at === '2030' && sc.fw > 0 && e.x + e.w / 2 > sc.refX ? sc : null
			}
			const sc6 = await until(future, { timeout: 5000 })
			t.check(sc6, '[C] (6b) bob sieht die Zukunftsfläche und das Ereignis rechts des Bezugsdatums', await sceneCh(pb, F))
			const srv6 = await serverMap('alice', board)
			t.check(srv6.get(F)?.data?.ch?.fw > 0, '[B] (6b) beim Server data.ch.fw', srv6.get(F)?.data?.ch)
			await pa.keyboard.press('Escape')
			await pa.locator(CANVAS).first().focus()
			await pa.keyboard.press('Shift+Digit1')
			await settle([pa, pb])
			const c6 = await cardPoint(pa, F, E1)
			await pa.mouse.click(c6.x, c6.y)
			t.must(await until(async () => JSON.stringify(await K.selection(pa)) === JSON.stringify([E1]), { timeout: 3000 }), '[S] (6b) das Ereignis gewählt')
			await pa.keyboard.press('Delete')
			t.check(await until(async () => !(await itemMap(pb)).has(E1) && (await sceneCh(pb, F))?.fw === 0, { timeout: 5000 }), '[C] (6b) gelöscht: bob sieht keine Zukunftsfläche mehr', await sceneCh(pb, F))
			await pa.keyboard.press('Control+z')
			t.check(await until(future, { timeout: 5000 }), '[C] (6b) Strg+Z bringt Ereignis und Fläche zurück, auch bei bob', await sceneCh(pb, F))
			await pa.keyboard.press('Escape')
			await settle([pa, pb])

			t.step('(7) „Export as CSV“')
			const m7 = await itemMap(pa)
			t.must(await menuAt(pa, await inside(pa, F, (m7.get(F).w / UNIT) - 0.5, 40)), '[S] (7) das Menü des Zeitstrahls')
			const [download] = await Promise.all([pa.waitForEvent('download', { timeout: 5000 }), contextExport(pa, 'ch-csv')])
			t.check(download.suggestedFilename() === 'E112 Zeitstrahl - Chronology.csv', '[C] (7) Dateiname „<Board> - Chronology.csv“', download.suggestedFilename())
			const chunks = []
			for await (const c of await download.createReadStream()) chunks.push(c)
			const text = Buffer.concat(chunks).toString('utf8').replace(/^﻿/, '')
			const lines = text.split('\r\n').filter((l) => l !== '')
			const sep = lines[0].includes(';') ? ';' : ','
			t.check(lines[0].split(sep).length === 6, '[C] (7) der Kopf hat sechs Spalten (Art, Text, Start, Ende, Darstellung, Kategorie; job 528)', lines[0])
			t.check(lines.length === 5, '[C] (7) eine Zeile je Ereignis und Zeitraum', text)
			const krieg = lines.find((l) => l.split(sep)[1] === 'Krieg')?.split(sep) ?? []
			t.check(krieg[2] === KF && krieg[3] === KT, '[C] (7) „Krieg“ mit seinen beiden Jahren', krieg)
			t.check(lines.some((l) => l.split(sep)[2] === '-65000000'), '[C] (7) die Dinosaurier mit -65000000', text)
			await pa.keyboard.press('Escape')
			await settle([pa, pb])

			t.step('(8) carol (Ansehen) am Telefon: Finger halten, „Export“, „As image (PNG)“')
			const f8 = (await itemMap(pa)).get(F)
			const sc = Math.min(0.35, 340 / f8.w)
			c = await world.actor('carol-zeitstrahl', { user: 'carol', viewport: PHONE, touch: true })
			const pc = c.page
			await storeCamera(pc, board, { x: f8.x - 20 / sc, y: f8.y - 260 / sc, scale: sc })
			await openBoard(c, board)
			t.must(await until(async () => (await itemMap(pc)).has(F), { timeout: 5000 }), '[D] (8) carol sieht den Zeitstrahl')
			const p8 = await K.w2s(pc, f8.x + f8.w / 2, f8.y + 40)
			const cdp = await c.ctx.newCDPSession(pc)
			await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p8.x, y: p8.y }] })
			await sleep(800)
			await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
			t.must(await until(async () => (await pc.locator(MENU).count()) > 0, { timeout: 3000 }), '[S] (8) der Finger öffnet das kurze Menü', p8)
			const root8 = await pc.locator(`${MENU} button[data-knorke-menu-item]`).evaluateAll((els) => els.map((e) => e.getAttribute('data-knorke-menu-item')))
			t.check(JSON.stringify(root8) === JSON.stringify(['ch-lanes', 'ch-vertical', 'export']), '[S] (8) Ansichten, dann „Export ▸“', root8)
			const exps8 = await contextExports(pc, { touch: true })
			t.check(JSON.stringify(exps8) === JSON.stringify(['export-png', 'export-svg', 'export-pdf', 'ch-csv']), '[S] (8) der Tipp zeigt PNG, SVG, PDF, CSV in derselben Liste', exps8)
			const box8 = await pc.locator(MENU).first().boundingBox()
			t.check(!!box8 && box8.x >= 0 && box8.y >= 0 && box8.x + box8.width <= PHONE.width && box8.y + box8.height <= PHONE.height, '[S] (8) das Menü bleibt im Bild', box8)
			const [png8] = await Promise.all([
				pc.waitForEvent('download', { timeout: 8000 }),
				(async () => {
					await pc.locator(`${MENU} button[data-knorke-menu-item="export-png"]`).first().tap({ timeout: 3000 })
					// (job 635) cut texts: the dialog asks first
					if (await until(async () => (await pc.locator('[data-knorke-dialog=export-cut]').count()) > 0, { timeout: 1500 })) {
						await pc.locator('[data-knorke-dialog=export-cut] [data-knorke-action=export-cut-save]').first().tap({ timeout: 3000 })
					}
				})(),
			])
			t.check(png8.suggestedFilename().endsWith('.png'), '[C] (8) ein PNG wird geladen', png8.suggestedFilename())
		} finally {
			if (c) await world.drop(c)
			await world.drop(b)
			await world.drop(a)
		}
	},
}

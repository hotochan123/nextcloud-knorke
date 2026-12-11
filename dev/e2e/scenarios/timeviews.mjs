/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Views of a project plan and a chronology, the phone (factory job 534, A8).
 *
 * E116 on a board of alice's own with a project plan P (three rows, weeks,
 * one bar B of two weeks) and a chronology C (1945–2025, years, three
 * categories, the ten events of the design's phone example, one of them a
 * picture card with a source), seeded.
 * alice on a desktop 1440 × 900 (mouse):
 *   (1) P selected, its context bar "Table": the table, B's duration 2;
 *   (2) typing 3, a change elsewhere arrives: the 3 stays; Enter: B is three
 *       units wide (also at the server);
 *   (2b) an invalid start date and Enter: a visible note, the field marked
 *       (not the pastel edge) and keeping its text;
 *   (3) Esc: the board again; Ctrl/⌘+Z: B two units again;
 *   (4) C selected, "Lanes": one lane per category (3), every event there,
 *       its ring on its lane line;
 *   (5) "Vertical": "18 years later" between 1972 and 9 Nov 1989; Esc: the board.
 * alice on a phone 390 × 844 (finger, view only):
 *   (6a) a finger drag and a two-finger touch on C open nothing;
 *   (6) a finger tap on C: the vertical view of C, its switch not covered by
 *       the device notice;
 *   (7) all ten titles inside the 390 px, no horizontal scrolling (page and
 *       view);
 *   (8) a tap on "Mauerfall": the sheet with picture, source, title, text
 *       and "Open source"; Esc closes it;
 *   (9) looking sent no op.
 * Own board, no instance setting: before E09, directly after E115. Flake
 * gate: --only E116 --repeat 3.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene,
 * [C] session and UI, [B] the server, [D] a harness precondition.
 */
import { K, DESKTOP, PHONE, openBoard, until, settle, itemMap, serverMap, seedOps, put, ulid, sleep } from '../lib/harness.mjs'

const UNIT = 80
const HEAD = 176
const AXIS = 64
const ROW = 80
const PAD = 48
/** The chronology right of the plan; 81 years of 80. */
const CX = 1300
const CW = 2 * PAD + 80 * UNIT
const CH = 420
const VIEW = '[data-knorke-timeview]'
const mod = process.platform === 'darwin' ? 'Meta' : 'Control'
/** A picture of 4 × 3 px (PNG). */
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAADCAIAAAA7ljmRAAAAEElEQVR4nGM4YucKRww4OQAxEA9VBFrDPwAAAABJRU5ErkJggg=='

/** The ten events of the design's phone example (runde6 flows6.js CH10). */
const EVENTS = [
	['1945-05-08', 'Kriegsende', 'pol'],
	['1949-05-23', 'Grundgesetz', 'pol'],
	['1955-08-05', 'VW Käfer Nr. 1 000 000', 'ges'],
	['1961-08-13', 'Mauerbau', 'pol'],
	['1967-08-25', 'Farbfernsehen startet', 'tec'],
	['1972', 'Olympische Spiele München', 'ges'],
	['1989-11-09', 'Mauerfall', 'pol'],
	['1990-10-03', 'Wiedervereinigung', 'pol'],
	['2002', 'Euro als Bargeld', 'ges'],
	['2015', 'Erstes Elektroauto-Jahr', 'tec'],
]

async function storeCamera(page, board, cam) {
	await page.evaluate(([k, v]) => localStorage.setItem(k, v), [`knorke.cam.${board}`, JSON.stringify(cam)])
}

/** A finger tap through CDP (no hold). */
async function fingerTap(cdp, p) {
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y }] })
	await sleep(40)
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
	await sleep(80)
}

const rects = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((el) => {
	const r = el.getBoundingClientRect()
	return { x: r.x, y: r.y, w: r.width, h: r.height, text: el.textContent.trim() }
}), sel)

/** Selects a frame by a click at a free world point of it (F11: the tab or a free spot). */
async function selectFrame(page, id, x, y) {
	const p = await K.w2s(page, x, y)
	await page.mouse.click(p.x, p.y)
	return until(async () => JSON.stringify(await K.selection(page)) === JSON.stringify([id]), { timeout: 3000 })
}

export const E116 = {
	id: 'E116',
	title: 'Ansichten von Projektplan und Zeitstrahl, Telefon (Job 534): „Tabelle“ → Dauer tippen ändert den Balken, Undo; „Spuren“ je Kategorie, „Senkrecht“ mit „18 Jahre später“; Telefon 390 × 844: Finger-Tipp → senkrecht, 10 Titel lesbar, keine Waagrechte, Blatt mit Bild, Text und Quelle',
	async run(t, world) {
		const board = await world.board('E116 Ansichten')
		const P = ulid()
		const C = ulid()
		const B = ulid()
		const lanes = { l00000001: { o: 'i0', h: ROW, t: 'Row 1' }, l00000002: { o: 'i1', h: ROW, t: 'Row 2' }, l00000003: { o: 'i2', h: ROW, t: 'Row 3' } }
		const cats = [{ id: 'pol', name: 'Politik', color: 'koralle' }, { id: 'ges', name: 'Gesellschaft', color: 'salbei' }, { id: 'tec', name: 'Technik', color: 'indigo' }]
		const ids = EVENTS.map(() => ulid())
		const ops = [
			put.frame(P, { x: 0, y: 0, w: HEAD + 12 * UNIT, h: AXIS + 3 * ROW, data: { title: 'Plan', lanes, tl: { start: '2027-01-04', unit: 'week', v: 2 } } }),
			put.shape(B, { parent: P, x: HEAD + UNIT, y: AXIS + 16, w: 2 * UNIT, h: 48, data: { kind: 'tlBar', text: 'Build' }, style: { fill: '#a2d9fe', stroke: '#0275a9', strokeWidth: 1 } }),
			put.frame(C, { x: CX, y: 0, w: CW, h: CH, data: { title: 'Deutsche Geschichte nach 1945', ch: { start: '1945', unit: 'year', scale: 'even', v: 2, cats } } }),
			...EVENTS.map(([at, text, cat], i) => {
				const x = CX + PAD + (Number(at.slice(0, 4)) - 1945) * UNIT - 92
				const img = text === 'Mauerfall'
				return put.shape(ids[i], {
					parent: C, x, y: i % 2 ? 250 : 20, w: 184, h: img ? 186 : 130,
					data: { kind: 'chEvent', at, side: i % 2 ? 'below' : 'above', text: img ? 'Mauerfall\nDie Grenzübergänge in Berlin öffnen sich.' : text, cat, ...(img ? { evKind: 'image', img: [PNG], imgR: 750, src: 'https://commons.wikimedia.org/wiki/File:Bundesarchiv_Bild_183-1989-1110-018.jpg' } : {}) },
					style: {},
				})
			}),
		]
		const res = await seedOps('alice', board, ops)
		t.must(res?.ok !== false, '[D] (0) Plan und Zeitstrahl angelegt', res)
		const WALL = ids[EVENTS.findIndex((e) => e[1] === 'Mauerfall')]

		const a = await world.actor('alice-views', { user: 'alice', viewport: DESKTOP })
		const pa = a.page
		try {
			await storeCamera(pa, board, { x: -60, y: -80, scale: 1 })
			await openBoard(a, board)
			const its = await itemMap(pa)
			t.must(its.get(P)?.data?.tl && its.get(C)?.data?.ch && its.get(B), '[D] (0) alles geladen')

			t.step('(1) Plan wählen, „Tabelle“')
			t.must(await selectFrame(pa, P, 40, -18), '[S] (1) der Plan ist gewählt', await K.selection(pa))
			await pa.locator('[data-knorke-section=timeline]').first().click({ timeout: 3000 })
			await pa.locator('[data-knorke-action=tl-table]').first().click({ timeout: 3000 })
			t.must(await until(() => pa.locator(`${VIEW}[data-knorke-timeview=table][data-knorke-timeview-id="${P}"]`).count(), { timeout: 5000 }), '[C] (1) die Tabelle des Plans')
			const n1 = its.size
			const dur = pa.locator(`[data-knorke-timeview-entry="${B}"] input[data-knorke-timeview-cell=duration]`)
			t.check(await dur.inputValue({ timeout: 3000 }) === '2', '[C] (1) Dauer 2', await dur.inputValue().catch(() => null))

			t.step('(2) Dauer 3 tippen, jemand ändert etwas anderes, Enter')
			await dur.fill('3')
			await seedOps('alice', board, [put.shape(ulid(), { x: -900, y: -900, w: 60, h: 60, data: {}, style: {} })])
			t.check(await until(async () => (await itemMap(pa)).size === n1 + 1, { timeout: 5000 }), '[C] (2) die fremde Änderung ist da')
			await sleep(300)
			t.check(await dur.inputValue() === '3', '[C] (2) das Getippte bleibt stehen', await dur.inputValue())
			await dur.press('Enter')
			t.check(await until(async () => (await itemMap(pa)).get(B)?.w === 3 * UNIT, { timeout: 3000 }), '[S] (2) der Balken ist drei Einheiten breit', (await itemMap(pa)).get(B)?.w)
			await settle([pa])
			t.check((await serverMap('alice', board)).get(B)?.w === 3 * UNIT, '[B] (2) beim Server auch')
			t.check(await until(async () => (await pa.locator(`[data-knorke-timeview-entry="${B}"] input[data-knorke-timeview-cell=duration]`).inputValue()) === '3', { timeout: 3000 }), '[C] (2) die Tabelle zeigt 3')

			t.step('(2b) ein ungültiges Datum: sichtbarer Hinweis')
			const start = pa.locator(`[data-knorke-timeview-entry="${B}"] input[data-knorke-timeview-cell=start]`)
			await start.fill('soon')
			await start.press('Enter')
			t.check(await until(async () => ((await pa.locator('[data-knorke-timeview-hint]').textContent().catch(() => '')) ?? '').includes('Not a date'), { timeout: 3000 }), '[C] (2) der Hinweis steht da')
			t.check(await start.getAttribute('aria-invalid') === 'true' && await start.inputValue() === 'soon', '[C] (2) das Feld ist markiert und behält den Text')
			const edge = await start.evaluate((el) => getComputedStyle(el).borderTopColor)
			t.check(edge !== 'rgb(255, 231, 231)', '[C] (2) der rote Rand ist kein Pastell', edge)

			t.step('(3) Esc, Undo')
			await pa.keyboard.press('Escape')
			t.check(await until(async () => (await pa.locator(VIEW).count()) === 0, { timeout: 3000 }), '[C] (3) zurück auf dem Board')
			await pa.keyboard.press(`${mod}+z`)
			await settle([pa])
			t.check(await until(async () => (await itemMap(pa)).get(B)?.w === 2 * UNIT, { timeout: 3000 }), '[C] (3) Undo: zwei Einheiten', (await itemMap(pa)).get(B)?.w)

			t.step('(4) Zeitstrahl wählen, „Spuren“')
			t.must(await selectFrame(pa, C, CX + 16, CH - 12), '[S] (4) der Zeitstrahl ist gewählt', await K.selection(pa))
			await pa.locator('[data-knorke-section=chrono]').first().click({ timeout: 3000 })
			await pa.locator('[data-knorke-action=ch-lanes]').first().click({ timeout: 3000 })
			t.must(await until(() => pa.locator(`${VIEW}[data-knorke-timeview=lanes]`).count(), { timeout: 5000 }), '[C] (4) die Spuren')
			t.check(await pa.locator('.knorke-timeview__svglane').count() === 3, '[C] (4) drei Spuren', await pa.locator('.knorke-timeview__svglane').allTextContents())
			t.check(await pa.locator(`${VIEW} [data-knorke-timeview-event]`).count() === 10, '[C] (4) zehn Ereignisse')
			const onLane = await pa.evaluate(() => {
				const mid = (el) => { const r = el.getBoundingClientRect(); return r.y + r.height / 2 }
				const lanesY = [...document.querySelectorAll('[data-knorke-timeview] svg circle[cx="22"]')].map(mid)
				const rings = [...document.querySelectorAll('[data-knorke-timeview-event] .knorke-timeview__ring')].map(mid)
				return { lanesY, rings, ok: rings.length > 0 && rings.every((y) => lanesY.some((l) => Math.abs(l - y) <= 1)) }
			})
			t.check(onLane.ok, '[C] (4) jeder Ring liegt auf seiner Spur (±1 px)', onLane)

			t.step('(5) „Senkrecht“')
			await pa.locator('[data-knorke-timeview-switch=vertical]').click({ timeout: 3000 })
			t.must(await until(() => pa.locator(`${VIEW}[data-knorke-timeview=vertical]`).count(), { timeout: 3000 }), '[C] (5) senkrecht')
			const gaps = await pa.locator('[data-knorke-timeview-gap]').allTextContents()
			t.check(gaps.map((s) => s.trim()).includes('18 years later'), '[C] (5) „18 years later“ (1972 bis 9. Nov. 1989)', gaps)
			await pa.keyboard.press('Escape')
			t.check(await until(async () => (await pa.locator(VIEW).count()) === 0, { timeout: 3000 }), '[C] (5) Esc: das Board')
		} finally {
			await world.drop(a)
		}

		const n0 = (await serverMap('alice', board)).size
		const p = await world.actor('alice-views-phone', { user: 'alice', touch: true, viewport: PHONE })
		const pp = p.page
		try {
			await storeCamera(pp, board, { x: CX - 100, y: -800, scale: 0.4 })
			await openBoard(p, board)
			const cdp = await p.ctx.newCDPSession(pp)

			t.step('(6a) Ziehen und zwei Finger öffnen nichts')
			const p0 = await K.w2s(pp, CX + 300, CH / 2)
			await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p0.x, y: p0.y }] })
			for (let i = 1; i <= 6; i++) {
				await sleep(20)
				await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: p0.x - i * 10, y: p0.y }] })
			}
			await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
			await sleep(450)
			t.check(await pp.locator(VIEW).count() === 0, '[S] (6) ein Finger-Zug öffnet keine Ansicht')
			const p2 = await K.w2s(pp, CX + 300, CH / 2)
			await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p2.x, y: p2.y, id: 1 }, { x: p2.x + 60, y: p2.y + 40, id: 2 }] })
			await sleep(60)
			await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
			await sleep(450)
			t.check(await pp.locator(VIEW).count() === 0, '[S] (6) zwei Finger öffnen keine Ansicht')

			t.step('(6) Finger-Tipp auf den Zeitstrahl')
			const at = await K.w2s(pp, CX + 300, CH / 2)
			t.must(at.x > 0 && at.x < PHONE.width && at.y > 120 && at.y < PHONE.height - 80, '[D] (6) der Zeitstrahl ist zu sehen', at)
			await fingerTap(cdp, at)
			t.must(await until(() => pp.locator(`${VIEW}[data-knorke-timeview=vertical][data-knorke-timeview-id="${C}"]`).count(), { timeout: 5000 }), '[C] (6) die senkrechte Ansicht des Zeitstrahls')

			const free = await pp.evaluate(() => [...document.querySelectorAll('[data-knorke-timeview-switch]')].every((b) => {
				const r = b.getBoundingClientRect()
				return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
			}))
			t.check(free, '[C] (6) der Umschalter ist frei (kein Hinweis darüber)')

			t.step('(7) zehn Titel lesbar, keine Waagrechte')
			const titles = await rects(pp, `${VIEW} [data-knorke-timeview-title]`)
			t.check(titles.length === 10 && titles.every((r) => r.w > 0 && r.h > 0 && r.x >= 0 && r.x + r.w <= PHONE.width + 0.5), '[C] (7) alle zehn Titel innerhalb von 390 px', titles)
			t.check(EVENTS.every(([, text]) => titles.some((r) => r.text === text || r.text.startsWith(text + ' '))), '[C] (7) jeder Titel steht da', titles.map((r) => r.text))
			const sw = await pp.evaluate(() => {
				const v = document.querySelector('[data-knorke-timeview]')
				return { page: document.scrollingElement.scrollWidth, view: v.scrollWidth, client: v.clientWidth }
			})
			t.check(sw.page <= PHONE.width && sw.view <= sw.client, '[C] (7) keine waagrechte Scrollleiste', sw)
			t.check(await pp.locator('[data-knorke-timeview-switch]').allTextContents().then((x) => x.map((s) => s.trim()).join('|')) === 'Vertical|Line', '[C] (7) nur „Vertical“ und „Line“')

			t.step('(8) Tipp auf „Mauerfall“: das Blatt')
			const card = pp.locator(`[data-knorke-timeview-event="${WALL}"]`)
			await card.scrollIntoViewIfNeeded({ timeout: 3000 })
			const cb = await card.boundingBox()
			await fingerTap(cdp, { x: cb.x + cb.width / 2, y: cb.y + Math.min(cb.height / 2, 40) })
			const sheet = pp.locator(`[data-knorke-timeview-sheet="${WALL}"]`)
			t.must(await until(() => sheet.count(), { timeout: 3000 }), '[C] (8) das Blatt ist offen')
			t.check(await sheet.locator('[data-knorke-timeview-sheet-pic]').count() === 1, '[C] (8) mit Bild')
			t.check((await sheet.locator('[data-knorke-timeview-sheet-title]').textContent()).trim() === 'Mauerfall', '[C] (8) Titel „Mauerfall“')
			t.check((await sheet.locator('[data-knorke-timeview-sheet-text]').textContent()).trim() === 'Die Grenzübergänge in Berlin öffnen sich.', '[C] (8) der Text')
			t.check((await sheet.locator('[data-knorke-timeview-sheet-src]').textContent()).includes('Bundesarchiv'), '[C] (8) die Quelle')
			const link = sheet.locator('[data-knorke-timeview-sheet-link]')
			t.check(await link.getAttribute('href') === 'https://commons.wikimedia.org/wiki/File:Bundesarchiv_Bild_183-1989-1110-018.jpg' && await link.getAttribute('rel') === 'noopener noreferrer', '[C] (8) „Open source“ als Link')
			await pp.keyboard.press('Escape')
			t.check(await until(async () => (await sheet.count()) === 0, { timeout: 3000 }), '[C] (8) Esc schließt das Blatt')
			t.check(await pp.locator(VIEW).count() === 1, '[C] (8) die Ansicht bleibt')

			t.step('(9) Ansehen sendet nichts')
			await settle([pp])
			const srv = await serverMap('alice', board)
			t.check(srv.size === n0 && srv.get(B)?.w === 2 * UNIT, '[B] (9) unverändert beim Server', srv.size)
		} finally {
			await world.drop(p)
		}
	},
}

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
 * picture card with a source, and one period), seeded.
 * alice on a desktop 1440 × 900 (mouse):
 *   (1) P selected, its context bar "Table": the table, B's duration 2;
 *   (2) typing 3, a change elsewhere arrives: the 3 stays; Enter: B is three
 *       units wide (also at the server);
 *   (2b) an invalid start date and Enter: a visible note, the field marked
 *       (not the pastel edge) and keeping its text;
 *   (2c) (job 650) a low window, the table scrolled: its head stays at the top, title, switch and close hit;
 *   (3) Esc: the board again; Ctrl/⌘+Z: B two units again;
 *   (3b) (job 774) the table again: "Board" of the top bar closes it, so does the magnifier (its search shows);
 *   (4) C selected, "Lanes": one lane per category (3), every event there,
 *       its ring on its lane line, the name of the period's bracket clear of the
 *       years (job 629);
 *   (4b–4g) (job 638) "By category" (was Lanes), editable: a head per category, "+ Category";
 *       an event dragged with the mouse into another row gets its category, its date stays, no sheet;
 *       Alt+↓ on it one row down; a row's grip dragged up sorts the category (and the list), Alt+↓ on
 *       the grip; rename, colour, a new category, a deleted one leaves its events without one;
 *   (5) "Vertical": "18 years later" between 1972 and 9 Nov 1989; (job 649) "View only" is plain
 *       text in the colour, size and line of the summary, no fill, border or padding, no control; Esc: the board;
 *   (5b) (job 650) scrolled to the end the head stays where it was, as high, hit, nothing of the list above it;
 *       a focused event lands below it; "Lanes" from down there, scrolled: the head above the lanes' heads;
 *   (10) (job 638) two events selected, the bar's button "Category" sets both, one undo takes both back.
 *   (4h) (job 638) a finger (touch through CDP) drags an event into another row, a tap still opens its sheet.
 * alice on a phone 390 × 844 (finger, view only):
 *   (6a) a finger drag and a two-finger touch on C open nothing;
 *   (6) a finger tap on C: the vertical view of C, its switch not covered by
 *       the device notice;
 *   (7) all ten titles inside the 390 px, no horizontal scrolling (page and
 *       view);
 *   (8) a tap on "Mauerfall": the sheet with picture, source, title, text
 *       and "Open source"; Esc closes it;
 *   (8b) (job 650) scrolled to the end the head stays, "View only" in it; a finger tap on "Line" closes;
 *   (9) looking sent no op;
 *   (9b) (job 649) a finger tap on P opens its table read-only: "View only" as plain 12 px text with the eye, no inputs.
 * Own board, no instance setting: before E09, directly after E115. Flake
 * gate: --only E116 --repeat 3.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene,
 * [C] session and UI, [B] the server, [D] a harness precondition.
 */
import { K, BASE, DESKTOP, PHONE, centerOf, openBoard, until, settle, itemMap, serverMap, seedOps, put, ulid, sleep } from '../lib/harness.mjs'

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

/**
 * (job 650) The head of a view stays at the top: scrolls the view to its end and measures the head before and after
 * (place, height, hits on title, switches and close, nothing of the list in the strip above it).
 */
const headStays = (page) => page.evaluate(async () => {
	const v = document.querySelector('[data-knorke-timeview]')
	const top = v?.querySelector('[data-knorke-timeview-top]')
	if (!v || !top) return { ok: false, top: !!top }
	const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
	v.scrollTop = 0
	await frame()
	const r0 = top.getBoundingClientRect()
	const line0 = getComputedStyle(top).borderBottomColor
	v.scrollTop = v.scrollHeight
	await frame()
	const r1 = top.getBoundingClientRect()
	const hit = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) }
	const list = '[data-knorke-timeview-event], .knorke-timeview__row, [data-knorke-timeview-entry], [data-knorke-timeview-lanes]'
	const above = []
	for (const x of [r1.left + 4, r1.left + r1.width / 2, r1.right - 4]) {
		for (let y = v.getBoundingClientRect().top + 2; y < r1.top; y += 6) { const e = document.elementFromPoint(x, y); above.push(e?.closest?.(list) ? `${Math.round(x)},${Math.round(y)}:${e.tagName}` : 0) }
	}
	const got = {
		scrolled: v.scrollTop, y0: r0.top, y1: r1.top, h0: r0.height, h1: r1.height,
		line0, line1: getComputedStyle(top).borderBottomColor,
		title: hit(v.querySelector('.knorke-timeview__title')), close: hit(v.querySelector('[data-knorke-timeview-close]')),
		switches: [...v.querySelectorAll('[data-knorke-timeview-switch]')].map(hit), through: above.filter(Boolean).length, probes: above.length,
		hits: above.filter(Boolean).slice(0, 3),
	}
	got.ok = got.scrolled > 0 && Math.abs(got.y1 - got.y0) <= 1 && Math.abs(got.h1 - got.h0) <= 0.5 && got.line0 !== got.line1 &&
		got.title && got.close && got.switches.length > 0 && got.switches.every(Boolean) && got.through === 0
	return got
})

/** Selects a frame by a click at a free world point of it (F11: the tab or a free spot). */
async function selectFrame(page, id, x, y) {
	const p = await K.w2s(page, x, y)
	await page.mouse.click(p.x, p.y)
	return until(async () => JSON.stringify(await K.selection(page)) === JSON.stringify([id]), { timeout: 3000 })
}

export const E116 = {
	id: 'E116',
	title: 'Ansichten von Projektplan und Zeitstrahl, Telefon (Job 534): „Tabelle“ → Dauer tippen ändert den Balken, Undo; „Nach Kategorie“ (Job 638: Köpfe, Ziehen mit Maus und Finger, Alt+↑↓, Umbenennen, Farbe, Neu, Löschen; Knopf „Category“ für zwei Ereignisse), „Senkrecht“ mit „18 Jahre später“; Telefon 390 × 844: Finger-Tipp → senkrecht, 10 Titel lesbar, keine Waagrechte, Blatt mit Bild, Text und Quelle',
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
			put.shape(ulid(), { parent: C, x: CX + PAD + 4 * UNIT, y: 380, w: 41 * UNIT, h: 24, data: { kind: 'chPeriod', from: '1949', to: '1990', text: 'Teilung' }, style: { fill: '#b3e8b3' } }),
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

			t.step('(2c) Job 650: ein niedriges Fenster, die Tabelle gescrollt: der Kopf bleibt oben')
			await pa.setViewportSize({ width: DESKTOP.width, height: 320 })
			await sleep(150)
			const headT = await headStays(pa)
			t.check(headT.ok, '[C] (2c) Job 650: Tabelle gescrollt – Kopf an seiner Stelle, Titel, „Plan/Table“ und ✕ treffbar, nichts scheint darüber durch', headT)
			// (job 650, round 1) the column heads stay right below the head (B2): start and end stay told apart
			const cols = await pa.evaluate(() => {
				const head = document.querySelector('[data-knorke-timeview-top]').getBoundingClientRect()
				const ths = [...document.querySelectorAll('[data-knorke-timeview-thead] th')]
				const got = { scrolled: document.querySelector('[data-knorke-timeview]').scrollTop, head: head.bottom, ths: ths.map((th) => {
					const r = th.getBoundingClientRect()
					return { text: th.textContent.trim(), top: r.top, hit: th.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) }
				}) }
				got.ok = got.scrolled > 0 && got.ths.length === 4 && got.ths.every((x) => Math.abs(x.top - got.head) <= 1 && x.hit)
				return got
			})
			t.check(cols.ok, '[C] (2c) Job 650: gescrollt stehen die Spaltenköpfe direkt unter dem Kopf und sind zu sehen', cols)
			await pa.setViewportSize(DESKTOP)
			await sleep(150)

			t.step('(3) Esc, Undo')
			await pa.keyboard.press('Escape')
			t.check(await until(async () => (await pa.locator(VIEW).count()) === 0, { timeout: 3000 }), '[C] (3) zurück auf dem Board')
			t.step('(3b) Job 774: „Board“ und die Suche schließen die Ansicht')
			const table = async () => {
				if (await pa.locator('[data-knorke-action=tl-table]').count() === 0) await pa.locator('[data-knorke-section=timeline]').first().click({ timeout: 3000 })
				await pa.locator('[data-knorke-action=tl-table]').first().click({ timeout: 3000 })
				return until(() => pa.locator(`${VIEW}[data-knorke-timeview=table]`).count(), { timeout: 5000 })
			}
			const gone = () => until(async () => (await pa.locator(VIEW).count()) === 0, { timeout: 3000 })
			t.must(await table(), '[C] (3b) die Tabelle wieder offen')
			await pa.locator('[data-knorke-view=board]').first().click({ timeout: 3000 })
			t.check(await gone(), '[C] (3b) „Board“ schließt die Tabelle')
			t.must(await table(), '[C] (3b) noch einmal offen')
			await pa.locator('[data-knorke-action="search"]').first().click({ timeout: 3000 })
			t.check(await gone() && await until(() => pa.locator('[data-knorke-search]').count(), { timeout: 5000 }), '[C] (3b) die Lupe schließt sie und zeigt die Suche')
			await pa.keyboard.press('Escape')
			await until(async () => (await pa.locator('[data-knorke-search]').count()) === 0, { timeout: 3000 })
			await pa.keyboard.press(`${mod}+z`)
			await settle([pa])
			t.check(await until(async () => (await itemMap(pa)).get(B)?.w === 2 * UNIT, { timeout: 3000 }), '[C] (3) Undo: zwei Einheiten', (await itemMap(pa)).get(B)?.w)

			t.step('(4) Zeitstrahl wählen, „Spuren“')
			t.must(await selectFrame(pa, C, CX + 40, -18), '[S] (4) der Zeitstrahl ist gewählt', await K.selection(pa))
			await pa.locator('[data-knorke-section=chrono]').first().click({ timeout: 3000 })
			await pa.locator('[data-knorke-action=ch-lanes]').first().click({ timeout: 3000 })
			t.must(await until(() => pa.locator(`${VIEW}[data-knorke-timeview=lanes]`).count(), { timeout: 5000 }), '[C] (4) die Spuren')
			t.check(await pa.locator('[data-knorke-timeview-lanehead]').count() === 3, '[C] (4) drei Spuren (job 638: mit Kopf)', await pa.locator('[data-knorke-timeview-lanehead]').allTextContents())
			t.check(await pa.locator(`${VIEW} [data-knorke-timeview-event]`).count() === 10, '[C] (4) zehn Ereignisse')
			const onLane = await pa.evaluate(() => {
				const mid = (el) => { const r = el.getBoundingClientRect(); return r.y + r.height / 2 }
				const lanesY = [...document.querySelectorAll('[data-knorke-timeview] [data-knorke-timeview-lanelabel] .knorke-timeview__lanedot, [data-knorke-timeview] [data-knorke-timeview-lanecolor]')].map(mid)
				const rings = [...document.querySelectorAll('[data-knorke-timeview-event] .knorke-timeview__ring')].map(mid)
				return { lanesY, rings, ok: rings.length > 0 && rings.every((y) => lanesY.some((l) => Math.abs(l - y) <= 1)) }
			})
			t.check(onLane.ok, '[C] (4) jeder Ring liegt auf seiner Spur (±1 px)', onLane)
			const clear = await pa.evaluate(() => {
				const box = (s) => [...document.querySelectorAll(`[data-knorke-timeview] ${s}`)].map((el) => el.getBoundingClientRect())
				const names = box('.knorke-timeview__svgname')
				const years = box('.knorke-timeview__svgmajor, .knorke-timeview__svgminor')
				return { names: names.map((r) => r.top), years: Math.max(...years.map((r) => r.bottom)), ok: names.length === 1 && years.length > 0 && years.every((y) => y.bottom <= names[0].top) }
			})
			t.check(clear.ok, '[C] (4) der Name der Klammer beginnt unter den Jahreszahlen', clear)

			t.step('(4b) Job 638: „By category“ bearbeitbar – Köpfe, „+ Category“, kein Hinweis')
			const heads = () => pa.evaluate(() => [...document.querySelectorAll('[data-knorke-timeview-lanehead]')].map((el) => el.getAttribute('data-knorke-timeview-lanehead')))
			t.check(JSON.stringify(await heads()) === JSON.stringify(['pol', 'ges', 'tec']), '[C] (4b) drei Köpfe in der Reihenfolge der Kategorien', await heads())
			t.check(await pa.locator('[data-knorke-timeview-cat-add]').count() === 1 && await pa.locator('[data-knorke-timeview-nocats]').count() === 0, '[C] (4b) „+ Category“, kein Hinweis')
			t.check(await pa.locator('[data-knorke-timeview-readonly]').count() === 0, '[C] (4b) bearbeitbar: kein Chip „View only“')
			const cats638 = async () => ((await itemMap(pa)).get(C)?.data?.ch?.cats ?? []).map((c) => c.id + ':' + c.name + ':' + c.color).join(',')
			const catOf = async (id) => (await itemMap(pa)).get(id)?.data?.cat ?? ''
			const midOf = async (loc) => {
				const r = await loc.boundingBox()
				return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
			}
			const headY = async (key) => (await midOf(pa.locator(`[data-knorke-timeview-lanehead="${key}"]`))).y

			t.step('(4c) „Euro als Bargeld“ (Gesellschaft) mit der Maus in die Zeile „Politik“ ziehen')
			const EURO = ids[EVENTS.findIndex((e) => e[1] === 'Euro als Bargeld')]
			const euroAt = (await itemMap(pa)).get(EURO)?.data?.at
			// the view is wider than the window: the event comes into view first (the rows' heads may scroll away, their y stays)
			await pa.locator(`[data-knorke-timeview-event="${EURO}"]`).scrollIntoViewIfNeeded({ timeout: 3000 })
			const ring = await midOf(pa.locator(`[data-knorke-timeview-event="${EURO}"] .knorke-timeview__ring`))
			const toY = await headY('pol')
			// (job 642, AK3) scrolled across, the heads stay at the left and in reach
			const stuck = await pa.evaluate(() => {
				const box = document.querySelector('[data-knorke-timeview-lanes]')
				const b = box.getBoundingClientRect()
				return { scroll: box.scrollLeft, heads: [...document.querySelectorAll('[data-knorke-timeview-lanehead]')].map((el) => {
					const r = el.getBoundingClientRect()
					const at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
					return { left: Math.round(r.left - b.left), self: el.contains(at) }
				}) }
			})
			t.check(stuck.scroll > 0 && stuck.heads.length === 3 && stuck.heads.every((h) => h.left <= 4 && h.self), '[C] (4c) Job 642: gescrollt bleiben die Köpfe links und treffbar', stuck)
			await pa.mouse.move(ring.x, ring.y)
			await pa.mouse.down()
			for (let i = 1; i <= 8; i++) await pa.mouse.move(ring.x, ring.y + (toY - ring.y) * i / 8, { steps: 2 })
			t.check(await pa.locator('[data-knorke-timeview-lanehead="pol"].knorke-timeview__lanehead--drop').count() === 1, '[C] (4c) Job 642: beim Ziehen ist der Kopf der Zielzeile „Politik“ markiert (R3)')
			await pa.mouse.up()
			t.check(await until(async () => (await catOf(EURO)) === 'pol', { timeout: 3000 }), '[C] (4c) jetzt „Politik“', await catOf(EURO))
			t.check((await itemMap(pa)).get(EURO)?.data?.at === euroAt, '[C] (4c) das Datum bleibt', (await itemMap(pa)).get(EURO)?.data?.at)
			t.check(await pa.locator('[data-knorke-timeview-sheet]').count() === 0, '[C] (4c) das Ziehen öffnet kein Blatt')
			// round 5 (B9): the focus stays in the view after a mouse drag, so Esc closes it
			t.check(await until(() => pa.evaluate((id) => document.activeElement?.getAttribute('data-knorke-timeview-event') === id, EURO), { timeout: 3000 }), '[C] (4c) nach dem Ziehen liegt der Fokus auf dem Ereignis', await pa.evaluate(() => document.activeElement?.outerHTML?.slice(0, 120)))
			await pa.keyboard.press('Escape')
			t.check(await until(async () => (await pa.locator(VIEW).count()) === 0, { timeout: 3000 }), '[C] (4c) Esc schließt danach die Ansicht')
			// open it again as in (10b): selection off, the frame again, its menu
			await pa.keyboard.press('Escape')
			await until(async () => ((await K.selection(pa)) ?? []).length === 0, { timeout: 3000 })
			t.must(await selectFrame(pa, C, CX + 400, CH - 6), '[S] (4c) der Zeitstrahl ist wieder gewählt (eine freie Stelle unten in ihm)', await K.selection(pa))
			if (await pa.locator('[data-knorke-action=ch-lanes]').count() === 0) await pa.locator('[data-knorke-section=chrono]').first().click({ timeout: 3000 })
			await pa.locator('[data-knorke-action=ch-lanes]').first().click({ timeout: 3000 })
			t.must(await until(() => pa.locator(`${VIEW}[data-knorke-timeview=lanes]`).count(), { timeout: 5000 }), '[C] (4c) „By category“ wieder offen')
			await pa.locator(`[data-knorke-timeview-event="${EURO}"]`).scrollIntoViewIfNeeded({ timeout: 3000 })
			await pa.locator(`[data-knorke-timeview-event="${EURO}"]`).click({ timeout: 3000 })
			t.check(await until(() => pa.locator(`[data-knorke-timeview-sheet="${EURO}"]`).count(), { timeout: 3000 }), '[C] (4c) ein Klick öffnet sein Blatt wie bisher')
			await pa.keyboard.press('Escape')
			await until(async () => (await pa.locator('[data-knorke-timeview-sheet]').count()) === 0, { timeout: 3000 })

			t.step('(4d) Alt+↓ am Ereignis: eine Zeile tiefer')
			// the view shows it in its new row (it counts again after a change)
			const ringY = async () => (await midOf(pa.locator(`[data-knorke-timeview-event="${EURO}"] .knorke-timeview__ring`))).y
			t.check(await until(async () => Math.abs((await ringY()) - (await headY('pol'))) <= 2, { timeout: 3000 }), '[C] (4c) die Ansicht zeigt es in „Politik“')
			await pa.locator(`[data-knorke-timeview-event="${EURO}"]`).focus()
			await pa.keyboard.press('Alt+ArrowDown')
			t.check(await until(async () => (await catOf(EURO)) === 'ges', { timeout: 3000 }), '[C] (4d) Alt+↓: wieder „Gesellschaft“', await catOf(EURO))
			t.check(await until(() => pa.evaluate((id) => document.activeElement?.getAttribute('data-knorke-timeview-event') === id, EURO), { timeout: 3000 }), '[C] (4d) es behält den Fokus (noch ein Alt+↓ ginge weiter)')

			t.step('(4e) Zeile „Technik“ am Griff nach oben ziehen; Alt+↓ am Griff')
			await pa.locator('[data-knorke-timeview-lanes]').evaluate((el) => { el.scrollLeft = 0 })
			const grip = await midOf(pa.locator('[data-knorke-timeview-lanehead="tec"] [data-knorke-timeview-lanegrip]'))
			const topY = await headY('pol')
			await pa.mouse.move(grip.x, grip.y)
			await pa.mouse.down()
			for (let i = 1; i <= 8; i++) await pa.mouse.move(grip.x, grip.y + (topY - 20 - grip.y) * i / 8, { steps: 2 })
			await pa.mouse.up()
			t.check(await until(async () => JSON.stringify(await heads()) === JSON.stringify(['tec', 'pol', 'ges']), { timeout: 3000 }), '[C] (4e) „Technik“ oben', await heads())
			t.check((await cats638()).startsWith('tec:'), '[C] (4e) die Liste der Kategorien folgt (die Legende)', await cats638())
			t.check(await until(() => pa.evaluate(() => document.activeElement?.matches?.('[data-knorke-timeview-lanehead="tec"] [data-knorke-timeview-lanegrip]') === true), { timeout: 3000 }), '[C] (4e) nach dem Ziehen liegt der Fokus auf dem Griff', await pa.evaluate(() => document.activeElement?.outerHTML?.slice(0, 120)))
			await pa.locator('[data-knorke-timeview-lanehead="tec"] [data-knorke-timeview-lanegrip]').focus()
			await pa.keyboard.press('Alt+ArrowDown')
			t.check(await until(async () => JSON.stringify(await heads()) === JSON.stringify(['pol', 'tec', 'ges']), { timeout: 3000 }), '[C] (4e) Alt+↓ am Griff: eine Stelle tiefer', await heads())

			t.step('(4f) umbenennen, Farbe wählen')
			const room = async () => pa.evaluate(() => {
				const n = document.querySelector('[data-knorke-timeview-lanehead="ges"] [data-knorke-timeview-lanename]')
				return n ? Math.round(n.getBoundingClientRect().width) : null
			})
			const nameW = await room()
			await pa.locator('[data-knorke-timeview-lanehead="ges"] [data-knorke-timeview-lanename]').click({ timeout: 3000 })
			const nameIn = pa.locator('[data-knorke-timeview-lanename-input]')
			// (job 642, AK4) N4: the field as wide as the name's room from the start; typing makes it higher, never wider
			const field = () => nameIn.evaluate((el) => ({ w: Math.round(el.getBoundingClientRect().width), h: Math.round(el.getBoundingClientRect().height), sh: el.scrollHeight, ch: el.clientHeight, v: el.value }))
			const g0 = await field()
			await nameIn.press('End')
			await pa.keyboard.type(' und Alltag in Ost und West', { delay: 15 })
			const g1 = await field()
			t.check(nameW !== null && Math.abs(g0.w - nameW) <= 2 && g1.w === g0.w && g1.h > g0.h && g1.sh <= g1.ch + 2 && g1.v === 'Gesellschaft und Alltag in Ost und West', '[C] (4f) Job 642: das Feld hat beim Öffnen die Breite des Namens, wächst beim Tippen nur in die Höhe, zeigt alles', { nameW, g0, g1 })
			await nameIn.press('Escape')
			t.check(await until(async () => (await pa.locator('[data-knorke-timeview-lanename-input]').count()) === 0 && (await cats638()).includes('ges:Gesellschaft:'), { timeout: 3000 }), '[C] (4f) Job 642: Esc verwirft', await cats638())
			await pa.locator('[data-knorke-timeview-lanehead="ges"] [data-knorke-timeview-lanename]').click({ timeout: 3000 })
			// (job 642, round 1) a pasted line break becomes a space: a name stays on one line
			await nameIn.fill('Alltag\nim Osten')
			t.check(await nameIn.inputValue() === 'Alltag im Osten', '[C] (4f) Job 642: ein Zeilenumbruch im Namen wird ein Leerzeichen', await nameIn.inputValue())
			await nameIn.fill('Alltag')
			await nameIn.press('Enter')
			t.check(await until(async () => (await cats638()).includes('ges:Alltag:'), { timeout: 3000 }), '[C] (4f) „Gesellschaft“ heißt „Alltag“', await cats638())
			t.check(await pa.locator(VIEW).count() === 1, '[C] (4f) Enter schließt die Ansicht nicht')
			const focusIs = (sel) => until(() => pa.evaluate((q) => document.activeElement?.matches?.(q) === true, sel), { timeout: 3000 })
			t.check(await focusIs('[data-knorke-timeview-lanehead="ges"] [data-knorke-timeview-lanename]'), '[C] (4f) nach Enter liegt der Fokus auf dem Namen')
			await pa.locator('[data-knorke-timeview-lanehead="pol"] [data-knorke-timeview-lanecolor]').click({ timeout: 3000 })
			await pa.locator('[data-knorke-timeview-lanecolors] [data-knorke-timeview-colorpick="lila"]').click({ timeout: 3000 })
			t.check(await until(async () => (await cats638()).includes('pol:Politik:lila'), { timeout: 3000 }), '[C] (4f) „Politik“ ist lila', await cats638())
			t.check(await focusIs('[data-knorke-timeview-lanehead="pol"] [data-knorke-timeview-lanecolor]'), '[C] (4f) nach der Farbe liegt der Fokus auf dem Farbpunkt')
			await pa.keyboard.press('Enter')
			t.check(await until(async () => (await pa.locator('[data-knorke-timeview-lanecolors]').count()) === 1, { timeout: 3000 }), '[C] (4f) Enter auf dem Punkt öffnet die Farben')
			await pa.keyboard.press('Escape')
			t.check(await until(async () => (await pa.locator('[data-knorke-timeview-lanecolors]').count()) === 0, { timeout: 3000 }) && await pa.locator(VIEW).count() === 1, '[C] (4f) Esc auf dem Punkt schließt nur die Farben, die Ansicht bleibt')
			t.check(await focusIs('[data-knorke-timeview-lanehead="pol"] [data-knorke-timeview-lanecolor]'), '[C] (4f) danach liegt der Fokus auf dem Punkt')

			t.step('(4g) „+ Category“, dann „Technik“ löschen (am Farbpunkt): ihre Ereignisse nach „No category“')
			await pa.locator('[data-knorke-timeview-cat-add]').click({ timeout: 3000 })
			const addIn = pa.locator('[data-knorke-timeview-cat-new]')
			await addIn.fill('Kultur und Gesellschaft im Wandel der Zeit')
			await addIn.press('Enter')
			t.check(await until(async () => (await cats638()).includes(':Kultur und Gesellschaft im Wandel der Zeit:'), { timeout: 3000 }), '[C] (4g) neue Kategorie „Kultur und …“', await cats638())
			t.check(await until(async () => (await heads()).length === 4, { timeout: 3000 }), '[C] (4g) eine Zeile mehr', await heads())
			t.check(await focusIs('[data-knorke-timeview-cat-add]'), '[C] (4g) nach Enter liegt der Fokus auf „+ Category“')
			const wrap = await pa.evaluate(() => {
				const el = [...document.querySelectorAll('.knorke-timeview__lanenametext')].find((e) => e.textContent.includes('Kultur und'))
				if (!el) return null
				const r = el.getBoundingClientRect()
				const head = el.closest('[data-knorke-timeview-lanehead]').getBoundingClientRect()
				return { h: Math.round(r.height), top: Math.round(r.top - head.top), bottom: Math.round(head.bottom - r.bottom) }
			})
			t.check(wrap !== null && wrap.h >= 34 && wrap.top >= 0 && wrap.bottom >= 0, '[C] (4g) ein langer Name bricht im Kopf auf zwei Zeilen um', wrap)
			// (job 642, AK2) L2, L3: the whole name, no line starts with a mark, no word split over two lines
			const whole = await pa.evaluate(() => [...document.querySelectorAll('[data-knorke-timeview-laneheads] .knorke-timeview__lanenametext')].map((el) => {
				const tn = el.firstChild
				const s = tn?.textContent ?? ''
				const split = []
				const lines = new Set()
				for (const m of s.matchAll(/\S+/g)) {
					const r = document.createRange()
					r.setStart(tn, m.index)
					r.setEnd(tn, m.index + m[0].length)
					const rs = [...r.getClientRects()].filter((q) => q.width > 0)
					if (rs.length !== 1) split.push(m[0])
					lines.add(Math.round(rs[0]?.top ?? 0))
					if (/^[,.;:]/.test(m[0]) && lines.size > 1 && m.index > 0) split.push(m[0])
				}
				return { text: s, split, cut: el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1 }
			}))
			t.check(whole.length >= 4 && whole.every((x) => x.split.length === 0 && !x.cut), '[C] (4g) Job 642: jeder Name ganz, kein Wort umbrochen', whole)
			// (job 642, AK5) N2: the lowest row's colours are fully in sight, also when the window ends just under it
			const low = (await heads())[3]
			const lowB = (await pa.locator(`[data-knorke-timeview-lanehead="${low}"]`).boundingBox())
			const vp0 = pa.viewportSize()
			await pa.setViewportSize({ width: vp0.width, height: Math.max(500, Math.round(lowB.y + lowB.height + 60)) })
			await sleep(200)
			await pa.locator(`[data-knorke-timeview-lanehead="${low}"] [data-knorke-timeview-lanecolor]`).click({ timeout: 3000 })
			await pa.locator('[data-knorke-timeview-lanecolors]').waitFor({ timeout: 3000 })
			await sleep(200)
			const inSight = await pa.evaluate(() => {
				const els = [...document.querySelectorAll('[data-knorke-timeview-lanecolors] [data-knorke-timeview-colorpick], [data-knorke-timeview-lanecolors] [data-knorke-timeview-lanedelete]')]
				return els.map((el) => {
					const r = el.getBoundingClientRect()
					const at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
					return { ok: el === at || el.contains(at), y: Math.round(r.y), h: innerHeight }
				})
			})
			t.check(inSight.length === 13 && inSight.every((x) => x.ok), '[C] (4g) Job 642: die Farben der untersten Zeile sind ganz zu sehen und zu treffen', inSight)
			await pa.locator(`[data-knorke-timeview-lanehead="${low}"] [data-knorke-timeview-lanecolor]`).click({ timeout: 3000 })
			await pa.setViewportSize(vp0)
			await sleep(200)
			const TEC = ids.filter((_, i) => EVENTS[i][2] === 'tec')
			await pa.locator('[data-knorke-timeview-lanehead="tec"] [data-knorke-timeview-lanecolor]').click({ timeout: 3000 })
			const del = await pa.evaluate(() => {
				const b = document.querySelector('[data-knorke-timeview-lanehead="tec"] [data-knorke-timeview-lanedelete]')
				const mid = (el) => { const r = el.getBoundingClientRect(); return r.top + r.height / 2 }
				const sw = getComputedStyle(document.querySelector('[data-knorke-timeview-lanehead="tec"] [data-knorke-timeview-colorpick="schwarz"] .knorke-timeview__swatch')).boxShadow
				return { icon: mid(b.querySelector('.knorke-timeview__lanedelicon svg')), text: mid(b.querySelector('.knorke-timeview__lanedeltext')), btn: mid(b), sw }
			})
			t.check(Math.abs(del.icon - del.text) <= 2 && Math.abs(del.text - del.btn) <= 2, '[C] (4g) Papierkorb (das gezeichnete svg) und „Delete category“ auf einer Linie, mittig', del)
			t.check(/rgb\(1[2-5]\d, 1[2-5]\d, 1[2-5]\d\)/.test(del.sw), '[C] (4g) jedes Farbfeld hat einen Rand (auch Schwarz)', del.sw)
			await pa.locator('[data-knorke-timeview-lanehead="tec"] [data-knorke-timeview-lanedelete]').click({ timeout: 3000 })
			t.check(await until(async () => !(await cats638()).includes('tec:'), { timeout: 3000 }), '[C] (4g) „Technik“ ist weg', await cats638())
			t.check(await focusIs('[data-knorke-timeview-lanehead] [data-knorke-timeview-lanecolor]'), '[C] (4g) nach dem Löschen liegt der Fokus auf dem Farbpunkt der nächsten Zeile', await pa.evaluate(() => document.activeElement?.outerHTML?.slice(0, 120)))
			t.check((await Promise.all(TEC.map(catOf))).every((c) => c === ''), '[C] (4g) ihre zwei Ereignisse ohne Kategorie')
			// (job 642, AK2) the read-only head ("No category") also whole, no word split, no cut
			t.check(await until(() => pa.locator('[data-knorke-timeview-lanelabel]').count(), { timeout: 3000 }), '[C] (4g) Job 642: ein Lesekopf ist da')
			const roHead = await pa.evaluate(() => [...document.querySelectorAll('[data-knorke-timeview-lanelabel] .knorke-timeview__lanenametext')].map((el) => {
				const r = el.getBoundingClientRect()
				const col = el.closest('[data-knorke-timeview-laneheads]').getBoundingClientRect()
				return { text: el.textContent.trim(), cut: el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1, inside: r.left >= col.left && r.right <= col.right + 1 }
			}))
			t.check(roHead.length === 1 && roHead[0].text === 'No category' && !roHead[0].cut && roHead[0].inside, '[C] (4g) Job 642: der Lesekopf zeigt den ganzen Namen in der Spalte', roHead)
			t.check(await until(async () => (await pa.locator('[data-knorke-timeview-lanelabel]').allTextContents()).some((s) => s.trim() === 'No category'), { timeout: 3000 }), '[C] (4g) die Zeile „No category“')
			await settle([pa])
			const sc = (await serverMap('alice', board)).get(C)?.data?.ch?.cats ?? []
			t.check(sc.map((c) => c.id).join(',') === (await itemMap(pa)).get(C)?.data?.ch?.cats.map((c) => c.id).join(','), '[B] (4g) beim Server dieselben Kategorien', sc)

			t.step('(4h) ein Finger (Touch über CDP) zieht „Kriegsende“ in die Zeile „Alltag“; ein Tipp öffnet sein Blatt')
			const cdp = await a.ctx.newCDPSession(pa)
			await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
			// G2: the head's controls and its colours, measured with a finger (pointer: coarse)
			t.check(await until(() => pa.evaluate(() => matchMedia('(pointer: coarse)').matches), { timeout: 3000 }), '[C] (4h) Touch: pointer coarse')
			await pa.locator('[data-knorke-timeview-lanehead="pol"] [data-knorke-timeview-lanecolor]').click({ timeout: 3000 })
			await pa.locator('[data-knorke-timeview-lanecolors]').waitFor({ timeout: 3000 })
			const hits = await pa.evaluate(() => {
				const head = document.querySelector('[data-knorke-timeview-lanehead="pol"]')
				const els = [...head.querySelectorAll('[data-knorke-timeview-lanegrip], [data-knorke-timeview-lanecolor], [data-knorke-timeview-lanename], [data-knorke-timeview-colorpick], [data-knorke-timeview-lanedelete]')]
				return els.map((el) => {
					const r = el.getBoundingClientRect()
					const at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
					return { k: [...el.attributes].map((x) => x.name).find((n) => n.startsWith('data-knorke')), w: Math.round(r.width), h: Math.round(r.height), self: el === at || el.contains(at) }
				})
			})
			t.check(hits.length === 16 && hits.every((x) => x.h >= 44 && (x.k === 'data-knorke-timeview-lanename' || x.k === 'data-knorke-timeview-lanedelete' || x.w >= 44)), '[C] (4h) Touch: Griff (job 642) und Punkt ≥ 44 × 44, Name, Farben und Löschen ≥ 44 hoch', hits)
			t.check(hits.every((x) => x.self), '[C] (4h) Touch: ein Tipp auf die Mitte jedes Elements trifft es', hits)
			await pa.locator('[data-knorke-timeview-lanehead="pol"] [data-knorke-timeview-lanecolor]').click({ timeout: 3000 })
			t.check(await until(async () => (await pa.locator('[data-knorke-timeview-lanecolors]').count()) === 0, { timeout: 3000 }), '[C] (4h) ein zweiter Tipp auf den Punkt schließt die Farben')
			const KE = ids[EVENTS.findIndex((x) => x[1] === 'Kriegsende')]
			await pa.locator('[data-knorke-timeview-lanes]').evaluate((el) => { el.scrollLeft = 0 })
			const f0 = await midOf(pa.locator(`[data-knorke-timeview-event="${KE}"] .knorke-timeview__ring`))
			const fy = await headY('ges')
			await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: f0.x, y: f0.y }] })
			for (let i = 1; i <= 10; i++) {
				await sleep(20)
				await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: f0.x, y: f0.y + (fy - f0.y) * i / 10 }] })
			}
			await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
			t.check(await until(async () => (await catOf(KE)) === 'ges', { timeout: 3000 }), '[C] (4h) „Kriegsende“ ist jetzt „Alltag“', await catOf(KE))
			await sleep(300)
			t.check(await pa.locator('[data-knorke-timeview-sheet]').count() === 0, '[C] (4h) das Ziehen öffnet kein Blatt')
			const f1 = await midOf(pa.locator(`[data-knorke-timeview-event="${KE}"] .knorke-timeview__ring`))
			await fingerTap(cdp, f1)
			t.check(await until(() => pa.locator(`[data-knorke-timeview-sheet="${KE}"]`).count(), { timeout: 3000 }), '[C] (4h) ein Tipp öffnet sein Blatt')
			await pa.keyboard.press('Escape')
			await until(async () => (await pa.locator('[data-knorke-timeview-sheet]').count()) === 0, { timeout: 3000 })
			await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false })
			await cdp.detach()

			t.step('(5) „Senkrecht“')
			await pa.locator('[data-knorke-timeview-switch=vertical]').click({ timeout: 3000 })
			t.must(await until(() => pa.locator(`${VIEW}[data-knorke-timeview=vertical]`).count(), { timeout: 3000 }), '[C] (5) senkrecht')
			const gaps = await pa.locator('[data-knorke-timeview-gap]').allTextContents()
			t.check(gaps.map((s) => s.trim()).includes('18 years later'), '[C] (5) „18 years later“ (1972 bis 9. Nov. 1989)', gaps)
			// (job 649) "View only" is plain text in the line and style of the summary, not a pill that looks like a button
			const ro = await pa.evaluate(() => {
				const el = document.querySelector('[data-knorke-timeview] [data-knorke-timeview-readonly]')
				const sum = el?.nextElementSibling
				if (!el || !sum) return { ok: false, el: !!el }
				const s = getComputedStyle(el)
				const u = getComputedStyle(sum)
				const mid = (x) => { const r = x.getBoundingClientRect(); return r.top + r.height / 2 }
				const sides = ['Top', 'Right', 'Bottom', 'Left']
				const got = {
					tag: el.tagName, role: el.getAttribute('role'), tabindex: el.getAttribute('tabindex'), text: el.textContent.trim(),
					svg: el.querySelectorAll('svg').length, bg: s.backgroundColor, color: s.color, sumColor: u.color,
					size: s.fontSize, sumSize: u.fontSize, cursor: s.cursor, dy: Math.abs(mid(el) - mid(sum)),
					border: sides.map((k) => s[`border${k}Width`]), pad: sides.map((k) => s[`padding${k}`]),
				}
				got.ok = got.tag === 'SPAN' && got.role === null && got.tabindex === null && got.text === 'View only' && got.svg === 1 &&
					got.bg === 'rgba(0, 0, 0, 0)' && got.color === got.sumColor && got.size === got.sumSize && got.cursor !== 'pointer' &&
					got.dy <= 2 && got.border.every((w) => w === '0px') && got.pad.every((p) => p === '0px')
				return got
			})
			t.check(ro.ok, '[C] (5) Job 649: „View only“ schlichter Text wie die Zusammenfassung (keine Fläche, kein Rand, kein Bedienelement)', ro)

			t.step('(5b) Job 650: gescrollt bleibt der Kopf oben; der Fokus holt ein Ereignis unter ihn; „Lanes“ von unten')
			await pa.setViewportSize({ width: DESKTOP.width, height: 600 })
			await sleep(150)
			const headV = await headStays(pa)
			t.check(headV.ok, '[C] (5b) Job 650: „Vertical“ ans Ende gescrollt – Kopf an seiner Stelle und gleich hoch, Titel, Umschalter und ✕ treffbar, nichts scheint darüber durch', headV)
			const under = await pa.evaluate(async () => {
				const ev = document.querySelector('[data-knorke-timeview] [data-knorke-timeview-event]')
				ev.focus()
				await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
				const head = document.querySelector('[data-knorke-timeview-top]').getBoundingClientRect()
				const r = ev.getBoundingClientRect()
				return { ok: document.activeElement === ev && r.top >= head.bottom - 0.5, ev: r.top, head: head.bottom }
			})
			t.check(under.ok, '[C] (5b) Job 650: das fokussierte erste Ereignis liegt ganz unter dem Kopf, nicht dahinter (L1)', under)
			await pa.evaluate(() => { const v = document.querySelector('[data-knorke-timeview]'); v.scrollTop = v.scrollHeight })
			await pa.locator('[data-knorke-timeview-switch=lanes]').click({ timeout: 3000 })
			t.check(await until(() => pa.locator(`${VIEW}[data-knorke-timeview=lanes]`).count(), { timeout: 3000 }), '[C] (5b) Job 650: „Lanes“ von unten aus umgeschaltet')
			await pa.setViewportSize({ width: DESKTOP.width, height: 380 })
			await sleep(150)
			const headL = await headStays(pa)
			t.check(headL.ok, '[C] (5b) Job 650: „Lanes“ gescrollt – Kopf oben, kein Spurkopf darüber', headL)
			await pa.setViewportSize(DESKTOP)
			await sleep(150)
			await pa.keyboard.press('Escape')
			t.check(await until(async () => (await pa.locator(VIEW).count()) === 0, { timeout: 3000 }), '[C] (5) Esc: das Board')

			t.step('(10) Job 638: zwei Ereignisse gewählt, der Knopf „Category“ setzt beide')
			const [K1, K2] = [ids[0], ids[1]]
			// the board a bit to the left: both cards in the window
			const cam0 = await K.camera(pa)
			await pa.mouse.move(700, 600)
			await pa.mouse.wheel(400, 0)
			await until(async () => JSON.stringify(await K.camera(pa)) !== JSON.stringify(cam0), { timeout: 3000 })
			await sleep(300)
			const c1 = await centerOf(pa, K1)
			await pa.mouse.click(c1.x, c1.y)
			// Grundgesetz lies below the line: its card is the lower part of its box (above it the stem)
			const r2 = await K.rect(pa, K2)
			const c2 = { x: r2.x + r2.w / 2, y: r2.y + r2.h - 30 }
			await pa.keyboard.down('Shift')
			await pa.mouse.click(c2.x, c2.y)
			await pa.keyboard.up('Shift')
			t.must(await until(async () => JSON.stringify([...(await K.selection(pa)) ?? []].sort()) === JSON.stringify([K1, K2].sort()), { timeout: 3000 }), '[S] (10) beide Ereignisse sind gewählt', [await K.selection(pa), K1, K2, c1, c2])
			const btn = pa.locator('[data-knorke-section=ch-cat]').first()
			t.must(await until(() => btn.count(), { timeout: 3000 }), '[C] (10) der Knopf „Category“ ist da', await pa.evaluate(() => [...document.querySelectorAll('[data-knorke-section],[data-knorke-action]')].map((e) => e.getAttribute('data-knorke-section') ?? e.getAttribute('data-knorke-action')).join(' ')))
			// Kriegsende is "Alltag" since (4h), Grundgesetz "Politik": they differ
			t.check((await btn.textContent()).trim() === 'Category', '[C] (10) verschiedene Kategorien: der Knopf zeigt „Category“', await btn.textContent())
			await btn.click({ timeout: 3000 })
			// (job 642, AK7) L2: an entry of the list shows the whole name (it wraps), never "…"
			const entries = await pa.evaluate(() => [...document.querySelectorAll('[data-knorke-action=ch-cat-pick] .knorke-contextbar__catname')].map((el) => ({
				text: el.textContent.trim(), cut: el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1 || getComputedStyle(el).textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth,
				w: Math.round(el.closest('button').getBoundingClientRect().width),
			})))
			t.check(entries.some((e) => e.text === 'Kultur und Gesellschaft im Wandel der Zeit') && entries.every((e) => !e.cut && e.w <= 280), '[C] (10) Job 642: die Einträge zeigen den ganzen Namen', entries)
			await pa.locator('[data-knorke-action=ch-cat-pick][data-knorke-value="ges"]').first().click({ timeout: 3000 })
			t.check(await until(async () => (await catOf(K1)) === 'ges' && (await catOf(K2)) === 'ges', { timeout: 3000 }), '[C] (10) beide „Alltag“', [await catOf(K1), await catOf(K2)])
			t.check(await until(async () => (await btn.textContent()).trim() === 'Alltag', { timeout: 3000 }), '[C] (10) der Knopf zeigt „Alltag“', await btn.textContent())
			// (job 642, AK7) O4: on the pressed (accent) button and the chosen entry the dot has a ring ≥ 3:1
			if (await pa.locator('[data-knorke-action=ch-cat-pick]').count() === 0) await btn.click({ timeout: 3000 })
			await pa.locator('[data-knorke-action=ch-cat-pick][data-knorke-value="ges"]').first().waitFor({ timeout: 3000 })
			const rings = await pa.evaluate(() => {
				const rgb = (s) => (s.match(/rgba?\(([^)]+)\)/)?.[1] ?? '0,0,0').split(',').slice(0, 3).map(Number)
				const lum = ([r, g, b]) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0)
				const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
				return [...document.querySelectorAll('.button-vue[aria-pressed="true"] .knorke-contextbar__catdot')].map((d) => {
					const bg = rgb(getComputedStyle(d.closest('.button-vue')).backgroundColor)
					const sh = getComputedStyle(d).boxShadow
					return { sh, ratio: sh === 'none' ? 0 : Math.round(ratio(rgb(sh), bg) * 100) / 100 }
				})
			})
			t.check(rings.length === 2 && rings.every((r) => r.ratio >= 3), '[C] (10) Job 642: der Punkt auf Akzentgrund hat einen Ring ≥ 3:1 (Knopf und gewählter Eintrag)', rings)
			await btn.click({ timeout: 3000 })
			await pa.keyboard.press(`${mod}+z`)
			t.check(await until(async () => (await catOf(K1)) === 'ges' && (await catOf(K2)) === 'pol', { timeout: 3000 }), '[C] (10) ein Undo nimmt beide zurück', [await catOf(K1), await catOf(K2)])
			await settle([pa])

			t.step('(10b) alle Kategorien gelöscht: der Hinweis mit „Add first category“')
			await pa.keyboard.press('Escape')
			await pa.keyboard.press('Escape')
			await until(async () => ((await K.selection(pa)) ?? []).length === 0, { timeout: 3000 })
			t.must(await selectFrame(pa, C, CX + 400, CH - 6), '[S] (10b) der Zeitstrahl ist gewählt (eine freie Stelle unten in ihm)', await K.selection(pa))
			await pa.locator('[data-knorke-section=chrono]').first().click({ timeout: 3000 })
			await pa.locator('[data-knorke-action=ch-lanes]').first().click({ timeout: 3000 })
			t.must(await until(() => pa.locator(`${VIEW}[data-knorke-timeview=lanes]`).count(), { timeout: 5000 }), '[C] (10b) „By category“')
			for (let i = 0; i < 6 && (await heads()).length > 0; i++) {
				const k = (await heads())[0]
				await pa.locator(`[data-knorke-timeview-lanehead="${k}"] [data-knorke-timeview-lanecolor]`).click({ timeout: 3000 })
				await pa.locator(`[data-knorke-timeview-lanehead="${k}"] [data-knorke-timeview-lanedelete]`).click({ timeout: 3000 })
				await until(async () => !(await heads()).includes(k), { timeout: 3000 })
			}
			t.check(await until(() => pa.locator('[data-knorke-timeview-nocats]').count(), { timeout: 3000 }), '[C] (10b) der Hinweis statt nur „No category“')
			t.check(await pa.locator('[data-knorke-timeview-cat-add]').count() === 0, '[C] (10b) kein zweites „+ Category“')
			t.check((await pa.locator('[data-knorke-timeview-lanelabel]').allTextContents()).map((s) => s.trim()).join('|') === 'No category', '[C] (10b) die Ereignisse in „No category“')
			await pa.locator('[data-knorke-timeview-cat-first]').click({ timeout: 3000 })
			const first = pa.locator('[data-knorke-timeview-cat-new]')
			await first.fill('Erste')
			await first.press('Enter')
			t.check(await until(async () => (await heads()).length === 1 && (await cats638()).includes(':Erste:'), { timeout: 3000 }), '[C] (10b) die erste Kategorie, ihre Zeile', await cats638())
			t.check(await pa.locator('[data-knorke-timeview-nocats]').count() === 0, '[C] (10b) der Hinweis ist weg')
			await pa.keyboard.press('Escape')
			await settle([pa])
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

			t.step('(8b) Job 650: ans Ende gescrollt bleibt der Kopf oben; ein Finger-Tipp auf „Line“ schließt')
			const headP = await headStays(pp)
			t.check(headP.ok, '[C] (8b) Job 650: Telefon, „Vertical“ ans Ende gescrollt – Titel, „Vertical/Line“ und ✕ oben und treffbar', headP)
			t.check(await pp.locator('[data-knorke-timeview-top] [data-knorke-timeview-readonly]').count() === 1, '[C] (8b) Job 650: „View only“ und die Zusammenfassung stehen im Kopf')
			const lineB = await pp.locator('[data-knorke-timeview-switch=line]').boundingBox()
			await fingerTap(cdp, { x: lineB.x + lineB.width / 2, y: lineB.y + lineB.height / 2 })
			t.check(await until(async () => (await pp.locator(VIEW).count()) === 0, { timeout: 3000 }), '[C] (8b) Job 650: der Tipp auf „Line“ schließt die Ansicht')

			t.step('(9) Ansehen sendet nichts')
			await settle([pp])
			const srv = await serverMap('alice', board)
			t.check(srv.size === n0 && srv.get(B)?.w === 2 * UNIT, '[B] (9) unverändert beim Server', srv.size)

			t.step('(9b) Job 649: Finger-Tipp auf den Plan: die Tabelle, nur zum Ansehen, sagt es als schlichter Text')
			await pp.keyboard.press('Escape')
			await until(async () => (await pp.locator(VIEW).count()) === 0, { timeout: 3000 })
			// away from the board first: it stores its own camera when it unloads
			await pp.goto(BASE + '/status.php')
			await storeCamera(pp, board, { x: -100, y: -800, scale: 0.4 })
			await openBoard(p, board)
			const cdp2 = await p.ctx.newCDPSession(pp)
			const atP = await K.w2s(pp, HEAD + 6 * UNIT, AXIS + ROW + 40)
			t.must(atP.x > 0 && atP.x < PHONE.width && atP.y > 120 && atP.y < PHONE.height - 80, '[D] (9b) der Plan ist zu sehen', atP)
			await fingerTap(cdp2, atP)
			await cdp2.detach()
			t.must(await until(() => pp.locator(`${VIEW}[data-knorke-timeview=table][data-knorke-timeview-id="${P}"]`).count(), { timeout: 5000 }), '[C] (9b) die Tabelle des Plans')
			const roT = await pp.evaluate(() => {
				const el = document.querySelector('[data-knorke-timeview] [data-knorke-timeview-readonly]')
				if (!el) return { ok: false }
				const s = getComputedStyle(el)
				const got = { text: el.textContent.trim(), svg: el.querySelectorAll('svg').length, bg: s.backgroundColor, size: s.fontSize, inputs: document.querySelectorAll('[data-knorke-timeview] input').length }
				got.ok = got.text === 'View only' && got.svg === 1 && got.bg === 'rgba(0, 0, 0, 0)' && got.size === '12px' && got.inputs === 0
				return got
			})
			t.check(roT.ok, '[C] (9b) „View only“ als grauer Text über der Tabelle, keine Eingabefelder', roT)
		} finally {
			await world.drop(p)
		}
	},
}

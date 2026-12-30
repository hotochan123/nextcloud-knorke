/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Exports with uncut texts (factory job 635).
 *
 * E125 alice (owner), Chromium 1440 × 900 at 100 %, on a board of her own
 * titled "E125 Ungekürzt": the note N with a long text, the rectangle S with
 * a long text, the frame F with a long title, the chronology C with two
 * cards, a point, a big event and three cards in one year, all with long
 * titles, and two periods of long names side by side, the
 * project plan P with a one-week bar of a long name and a bar right after
 * it and a milestone with a long name; nothing else. Steps:
 *   (1) "⋯" → export-svg opens [data-knorke-dialog=export-cut]: the count
 *       [data-knorke-export-cut-count] names 6 or more items, "As seen" is
 *       checked; Cancel closes it without a file;
 *   (2) again, "Uncut", Save: an SVG without "…", the note's last words and
 *       the whole period name in it; lastExport() uncut true with the count;
 *       the live items (itemMap) are the same as before;
 *   (2b) a right click on C's title, export-svg of the context menu: the
 *       dialog again ("Uncut" checked), Save: an SVG of C without "…";
 *       lastExport() names C, not N; the live items the same;
 *   (3) "⋯" → export-png: the dialog opens with "Uncut" checked (stored in
 *       the browser); "As seen", Save: a PNG, lastExport() uncut false;
 *   (4) "⋯" → export-pdf: the PDF dialog shows the same choice
 *       (its count, "As seen" checked now); "Uncut", Save: a PDF whose text
 *       holds the note's last words;
 *   (5) (AK5) alice on a phone 390 × 844 (finger): the overflow menu's
 *       export-svg opens the dialog inside the screen, the row "Uncut" at
 *       least 44 high; a tap on "Uncut" and on Save loads the SVG without "…".
 * Own board, no instance setting. Flake gate: --only E125 --repeat 3.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene (the
 * files' drawing), [C] shell and session (menus, dialog, lastExport), [B]
 * the server, [D] a harness precondition.
 */
import fs from 'node:fs'
import path from 'node:path'
import { K, put, ulid, seedOps, openBoard, until, itemMap } from '../lib/harness.mjs'
import { outDir } from '../lib/bridge.mjs'
import { BOARD_MENUS, contextExport, menuAction } from '../lib/moderation.mjs'
import { isPng } from '../lib/png.mjs'
import { isPdf, readPdf, shownStrings } from '../lib/pdf.mjs'

const TITLE = 'E125 Ungekürzt'
const TAIL = 'Schlusswort Zebra'
const LONG = 'Ein sehr langer Text, der auf einer Notiz nicht mehr Platz hat und deshalb im Bild mit Auslassung endet. '.repeat(4) + TAIL
const PERIOD = 'Böhmisch-Pfälzischer und Dänisch-Niedersächsischer Krieg'
const DIALOG = '[data-knorke-dialog=export-cut]'
const PDF_DIALOG = '[data-knorke-dialog=export-pdf]'
const COUNT = '[data-knorke-export-cut-count]'
const PHONE = Object.freeze({ width: 390, height: 844 })
const MENU = '[data-knorke-menu=context]'
/** The camera alice opens with: world (0, 0) 300 px right of and 150 px below the canvas corner, 100 %. */
const CAM = Object.freeze({ x: -300, y: -150, scale: 1 })

/** __knorke.lastExport() ('missing' without the hook). */
const lastExport = (page) => page.evaluate(() => (typeof window.__knorke?.lastExport === 'function' ? window.__knorke.lastExport() : 'missing'))

/** Runs `start` and waits for the download it triggers (null without one within `ms`). */
async function download(page, start, ms = 20000) {
	const [dl] = await Promise.all([page.waitForEvent('download', { timeout: ms }).catch(() => null), start()])
	if (!dl) return null
	const chunks = []
	for await (const c of await dl.createReadStream()) chunks.push(c)
	return { name: dl.suggestedFilename(), bytes: Buffer.concat(chunks) }
}

/** The open dialog's checked choice ('seen' | 'uncut' | '?'), null without the dialog within 5 s. */
async function checkedIn(page, sel) {
	const dlg = page.locator(sel).first()
	if (!(await dlg.waitFor({ state: 'visible', timeout: 5000 }).then(() => true, () => false))) return null
	return dlg.locator('[data-knorke-export-texts] input[type=radio]:checked').first()
		.evaluate((e) => e.closest('[data-knorke-export-texts]')?.getAttribute('data-knorke-export-texts') ?? '?')
		.catch(() => '?')
}

/** The number the count line names (NaN without it). */
const countIn = async (page, sel) => Number(((await page.locator(`${sel} ${COUNT}`).first().textContent({ timeout: 2000 }).catch(() => '')) || '').match(/\d+/)?.[0])

/** The radio of a choice in the dialog `sel`. */
const radio = (page, sel, v) => page.locator(`${sel} [data-knorke-export-texts=${v}] input[type=radio]`).first()

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const snapshot = async (page) => JSON.stringify([...(await itemMap(page)).entries()].sort(([a], [b]) => (a < b ? -1 : 1)))

/** The seed: N, S, F, the chronology C with events and periods, the plan P with two bars. */
function seed() {
	const ids = {
		N: ulid(), S: ulid(), F: ulid(), C: ulid(), E1: ulid(), E2: ulid(), E3: ulid(), E4: ulid(), D1: ulid(), D2: ulid(), D3: ulid(),
		R1: ulid(), R2: ulid(), P: ulid(), B1: ulid(), B2: ulid(), M1: ulid(),
	}
	const ev = (id, at, text, evKind = 'card', side = 'above') => put.shape(id, { x: 0, y: 0, w: 184, h: 126, parent: ids.C, data: { kind: 'chEvent', at, side, text, evKind }, style: {} })
	const per = (id, from, to, text) => put.shape(id, { x: 0, y: 0, w: 100, h: 20, parent: ids.C, data: { kind: 'chPeriod', from, to, text }, style: { fill: '#b3e8b3' } })
	const bar = (id, x, w, text) => put.shape(id, { x, y: 80, w, h: 48, parent: ids.P, data: { kind: 'tlBar', text }, style: {} })
	const ops = [
		put.sticky(ids.N, { x: 0, y: 0, data: { text: LONG } }),
		put.shape(ids.S, { x: 300, y: 0, w: 160, h: 80, data: { kind: 'rect', text: LONG } }),
		put.frame(ids.F, { x: 600, y: 0, w: 200, h: 150, data: { title: 'E125 Frame mit einem Titel, der viel zu lang für seinen Reiter ist' } }),
		put.frame(ids.C, { x: 0, y: 400, w: 960, h: 420, data: { title: 'E125 Chronik', ch: { start: '1616', unit: 'year', scale: 'even', v: 2 } } }),
		ev(ids.E1, '1620', LONG),
		ev(ids.E2, '1622', LONG),
		ev(ids.E3, '1621', 'E125 Punkt mit einem langen Titel, der neben dem Punkt nicht mehr Platz hat', 'point', 'below'),
		ev(ids.E4, '1627', LONG, 'big', 'below'),
		// a dense spot: three cards in one year
		ev(ids.D1, '1625', LONG),
		ev(ids.D2, '1625', LONG),
		ev(ids.D3, '1625', LONG),
		per(ids.R1, '1618', '1623', PERIOD),
		per(ids.R2, '1624', '1629', PERIOD + ' zwei'),
		put.frame(ids.P, {
			x: 0, y: 1000, w: 176 + 16 * 80, h: 64 + 160,
			data: { title: 'E125 Plan', lanes: { l00000001: { o: 'i0', h: 80, t: 'Konzept' }, l00000002: { o: 'i1', h: 80, t: 'Design' } }, tl: { start: '2027-01-04', unit: 'week', v: 2 } },
		}),
		bar(ids.B1, 176, 80, 'E125 Balken mit einem sehr langen Namen, der nicht hineinpasst'),
		bar(ids.B2, 256, 160, 'Danach'),
		put.shape(ids.M1, { x: 416 + 40 - 11, y: 80 + 13, w: 22, h: 22, parent: ids.P, data: { kind: 'tlMilestone', text: 'E125 Meilenstein mit einem langen Namen' }, style: {} }),
	]
	return { ids, ops }
}

export const E125 = {
	id: 'E125',
	title: 'Export mit ungekürzten Texten (Job 635): „Save as SVG/PNG“ fragt bei gekürzten Texten „As seen“ / „Uncut“ mit der Zahl der Elemente; ungekürzt ohne „…“, der ganze Text und der ganze Zeitraumname im SVG, das Board bleibt; die Wahl bleibt im Browser; der PDF-Dialog zeigt dieselbe Wahl; auf dem Telefon 390 × 844 mit dem Finger',
	async run(t, world) {
		const board = await world.board(TITLE)
		const { ids, ops } = seed()
		const res = await seedOps('alice', board, ops)
		t.must(res.every((x) => x === 'ok'), '[B] Vorbedingung: Notiz, Rechteck, Frame, Chronik mit zwei Ereignissen und zwei Zeiträumen, Plan mit zwei Balken gesät', res)
		const a = await world.actor('alice-uncut', { user: 'alice' })
		const pa = a.page
		{
			await pa.evaluate(([k, v]) => localStorage.setItem(k, v), [`knorke.cam.${board}`, JSON.stringify(CAM)])
			await openBoard(a, board)
			t.must((await itemMap(pa)).size === ops.length, '[D] Vorbedingung: alle Objekte geladen', (await itemMap(pa)).size)
			const before = await snapshot(pa)

			t.step('(1) „⋯“ → export-svg: der Dialog mit Zahl, „As seen“ gewählt; Cancel ohne Datei')
			await menuAction(pa, 'export-svg', { menus: BOARD_MENUS })
			const c1 = await checkedIn(pa, DIALOG)
			t.must(c1 !== null, '[C] (1) export-svg öffnet [data-knorke-dialog=export-cut]', c1)
			t.check(c1 === 'seen', '[C] (1) beim ersten Mal ist „As seen“ gewählt', c1)
			const n = await countIn(pa, DIALOG)
			t.check(n >= 6, '[S] (1) die Zahl nennt mindestens 6 Elemente (Notiz, Rechteck, Frame, Ereignisse, Zeiträume, Balken)', n)
			const none = await download(pa, () => pa.locator(`${DIALOG} button:has-text("Cancel")`).first().click(), 1500)
			t.check(!none, '[C] (1) Cancel lädt keine Datei', none?.name)
			t.check(!(await pa.locator(DIALOG).first().isVisible().catch(() => false)), '[C] (1) Cancel schließt den Dialog')

			t.step('(2) „Uncut“, Save: SVG ohne „…“, ganzer Text, Board unverändert')
			const fs1 = await download(pa, async () => {
				await menuAction(pa, 'export-svg', { menus: BOARD_MENUS })
				await checkedIn(pa, DIALOG)
				await radio(pa, DIALOG, 'uncut').check()
				await pa.locator(`${DIALOG} [data-knorke-action=export-cut-save]`).first().click()
			})
			t.must(!!fs1, '[C] (2) Save lädt ein SVG')
			fs.writeFileSync(path.join(outDir(), 'E125-uncut.svg'), fs1.bytes)
			const svg = fs1.bytes.toString('utf8')
			const texts = (svg.match(/<text[^>]*>[^<]*<\/text>/g) ?? []).map((x) => x.replace(/<[^>]*>/g, ''))
			t.check(!svg.includes('…'), '[S] (2) kein „…“ im SVG', texts.filter((x) => x.includes('…')))
			t.check(texts.join(' ').includes('Zebra'), '[S] (2) die letzten Worte der langen Texte stehen im SVG', texts.slice(-6))
			t.check(texts.some((x) => x.includes('Niedersächsischer Krieg')), '[S] (2) der ganze Name des Zeitraums steht im SVG', texts.filter((x) => x.includes('Pfälzisch')))
			const l2 = await lastExport(pa)
			t.check(l2?.format === 'svg' && l2.uncut === true && l2.cut === n, '[C] (2) lastExport(): svg, uncut true, cut = die Zahl des Dialogs', { last: l2 && { format: l2.format, uncut: l2.uncut, cut: l2.cut }, n })
			t.check((await snapshot(pa)) === before, '[C] (2) die Objekte des Boards sind unverändert (AK4)')

			t.step('(2b) Kontextmenü der Chronik: export-svg der Auswahl, „Uncut“')
			const head = await K.w2s(pa, 40, 390)
			await pa.mouse.click(head.x, head.y, { button: 'right' })
			t.must(await until(() => pa.locator(MENU).first().isVisible().catch(() => false), { timeout: 3000 }), '[D] (2b) Vorbedingung: das Kontextmenü öffnet sich auf der Chronik', { head, sel: await K.selection(pa) })
			t.must(same(await K.selection(pa), [ids.C]), '[D] (2b) Vorbedingung: der Rechtsklick wählt die Chronik', await K.selection(pa))
			let c2b = null
			const fc = await download(pa, async () => {
				await contextExport(pa, 'export-svg')
				c2b = await checkedIn(pa, DIALOG)
				await pa.locator(`${DIALOG} [data-knorke-action=export-cut-save]`).first().click()
			})
			t.check(c2b === 'uncut', '[C] (2b) der Dialog fragt auch für die Auswahl, „Uncut“ ist gemerkt', c2b)
			t.must(!!fc, '[C] (2b) Save lädt das SVG der Chronik')
			fs.writeFileSync(path.join(outDir(), 'E125-chrono.svg'), fc.bytes)
			const csvg = fc.bytes.toString('utf8')
			t.check(!csvg.includes('…') && csvg.includes('Zebra') && csvg.includes('Niedersächsischer Krieg zwei'), '[S] (2b) das SVG der Chronik ohne „…“, mit den ganzen Titeln und Namen', (csvg.match(/<text[^>]*>[^<]*…[^<]*<\/text>/g) ?? []).slice(0, 3))
			const lc = await lastExport(pa)
			t.check(lc?.uncut === true && lc.ids.includes(ids.C) && !lc.ids.includes(ids.N), '[C] (2b) lastExport(): uncut, die Chronik und ihre Kinder, nicht die Notiz', lc && { uncut: lc.uncut, ids: lc.ids.length })
			t.check((await snapshot(pa)) === before, '[C] (2b) die Objekte des Boards sind unverändert (AK4)')
			await pa.keyboard.press('Escape')

			t.step('(3) „⋯“ → export-png: „Uncut“ gemerkt; „As seen“, Save')
			let c3 = null
			const fp = await download(pa, async () => {
				await menuAction(pa, 'export-png', { menus: BOARD_MENUS })
				c3 = await checkedIn(pa, DIALOG)
				await radio(pa, DIALOG, 'seen').check()
				await pa.locator(`${DIALOG} [data-knorke-action=export-cut-save]`).first().click()
			})
			t.check(c3 === 'uncut', '[C] (3) der Dialog öffnet mit „Uncut“ (im Browser gemerkt)', c3)
			t.check(!!fp && isPng(fp.bytes), '[C] (3) Save lädt ein PNG', fp?.name)
			const l3 = await lastExport(pa)
			t.check(l3?.format === 'png' && l3.uncut === false, '[C] (3) lastExport(): png, uncut false', l3 && { format: l3.format, uncut: l3.uncut, cut: l3.cut })

			t.step('(4) „⋯“ → export-pdf: dieselbe Wahl im PDF-Dialog; „Uncut“')
			let c4 = null
			let n4 = NaN
			const fd = await download(pa, async () => {
				await menuAction(pa, 'export-pdf', { menus: BOARD_MENUS })
				c4 = await checkedIn(pa, PDF_DIALOG)
				n4 = await countIn(pa, PDF_DIALOG)
				await radio(pa, PDF_DIALOG, 'uncut').check()
				await pa.locator(`${PDF_DIALOG} [data-knorke-action=export-pdf-save]`).first().click()
			})
			t.check(c4 === 'seen' && n4 === n, '[C] (4) der PDF-Dialog zeigt die Zahl und „As seen“ (zuletzt gewählt)', { c4, n4, n })
			t.must(!!fd && isPdf(fd.bytes), '[C] (4) Save lädt ein PDF', fd?.name)
			let shown = ''
			try { shown = shownStrings(readPdf(fd.bytes).content).join(' ') } catch (e) { shown = String(e.message || e) }
			t.check(shown.includes('Zebra'), '[S] (4) der ganze Text steht im PDF', shown.slice(-200))
			t.check((await lastExport(pa))?.uncut === true, '[C] (4) lastExport(): uncut true', await lastExport(pa))

			t.step('(5) Telefon 390 × 844, Finger')
			const phone = await world.actor('alice-uncut-phone', { user: 'alice', touch: true, viewport: PHONE })
			await openBoard(phone, board)
			const pp = phone.page
			await menuAction(pp, 'export-svg', { menus: BOARD_MENUS })
			t.must((await checkedIn(pp, DIALOG)) !== null, '[C] (5) der Dialog öffnet auf dem Telefon')
			const box = await pp.locator(DIALOG).locator('[data-knorke-action=export-cut-save]').first().boundingBox()
			t.check(!!box && box.x >= 0 && box.x + box.width <= PHONE.width && box.y + box.height <= PHONE.height, '[C] (5) Save liegt ganz im Bildschirm', box)
			const r = await pp.locator(`${DIALOG} [data-knorke-export-texts=uncut]`).first().boundingBox()
			t.check(!!r && r.x >= 0 && r.x + r.width <= PHONE.width && r.height >= 44, '[C] (5) die Zeile „Uncut“ liegt im Bildschirm und ist mindestens 44 hoch', r)
			await pp.locator(`${DIALOG} [data-knorke-export-texts=uncut]`).first().tap()
			const f5 = await download(pp, () => pp.locator(`${DIALOG} [data-knorke-action=export-cut-save]`).first().tap())
			t.check(!!f5 && !f5.bytes.toString('utf8').includes('…'), '[S] (5) ein Tipp auf Save lädt das SVG ohne „…“', f5?.name)
			t.check(same((await lastExport(pp))?.uncut, true), '[C] (5) lastExport(): uncut true', await lastExport(pp))
		}
	},
}

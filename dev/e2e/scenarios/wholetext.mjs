/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Read cut texts without editing (factory job 636).
 *
 * E126 alice (owner), Chromium 1440 × 900 at 100 %, on a board of her own
 * titled "E126 Ganzer Text": the note N with a long Markdown text (bold, a
 * list, many words, ending "Schlusswort Zebra"), the short note K, the
 * chronology C with two cards, a point, a big event and three compact cards
 * in one year, all with long German titles, and two periods of long names
 * side by side; the project plan P with a one-week bar of a long name.
 * Steps:
 *   (1) (AK3) the mouse rests on N: after 300 ms no hint, after about 0.5 s
 *       [data-knorke-wholetext=N] as a tooltip with the whole text ("Zebra",
 *       the bold part as <strong>, the list item), at most 320 px wide; the
 *       mouse moves onto the hint and the wheel scrolls it, the camera stays;
 *       the mouse leaves it and it goes; on K no hint; a pan with the button
 *       down over N shows none;
 *   (1b) (AK5) a right click on N: the menu has "Show whole text", which opens
 *       the hint as a popover (role dialog); Esc closes it; K's menu has no
 *       such entry; resting on the bar of P shows its dates and whole name;
 *   (2) (AK4) the tablet guest Tina (touch, 820 × 1180) over the vote link
 *       (mode view): a tap on a cut event card shows its date and whole
 *       title, a tap on a cut period "name · years"; a tap beside closes it;
 *       nothing of the board changed;
 *   (3) (AK5) alice on the tablet (touch with a fine pointer: mode edit): a
 *       finger held on N shows the hint (a popover), N stays where it was;
 *       (round 2) N selected by a tap first: the hint does not lie under its
 *       context bar;
 *   (4) (AK6) alice on a phone 390 × 844 (finger, mode view): tapped on N the
 *       hint lies wholly on the screen, at most 320 px wide, its long text
 *       scrolls inside; every button of the toolbar is still the element at
 *       its centre;
 *   (5) (round 1) alice on a laptop 1366 × 768 (mouse, mode edit), N
 *       selected at 200 %, as high as most of the board: the resting mouse's
 *       hint lies beside N, not over N, its handles or the pointer, and below
 *       the toolbar; Esc closes this tooltip and N stays selected.
 * Own board, no instance setting. Flake gate: --only E126 --repeat 2.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene (the
 * gestures, what is cut), [C] shell and session (the hint, the menu), [B]
 * the server, [D] a harness precondition.
 */
import path from 'node:path'
import { outDir } from '../lib/bridge.mjs'
import { K, APP, api, put, ulid, seedOps, openBoard, waitReady, until, sleep, field, action, itemMap } from '../lib/harness.mjs'

const TITLE = 'E126 Ganzer Text'
const TAIL = 'Schlusswort Zebra'
const WORDS = 'Ein sehr langer Text, der auf einer Notiz nicht mehr Platz hat und deshalb mit Auslassung endet. '
const LONG = '**Ziel des Workshops:** ' + WORDS.repeat(3) + '\n- erster Punkt der Liste\n- zweiter Punkt der Liste\n' + WORDS.repeat(14) + TAIL
const TITLE_LONG = 'Böhmisch-Pfälzischer Krieg und der Prager Fenstersturz mit sehr vielen Wörtern im Titel der Karte'
const PERIOD = 'Böhmisch-Pfälzischer und Dänisch-Niedersächsischer Krieg'
const HINT = '[data-knorke-wholetext]'
const MENU = '[data-knorke-menu=context]'
const TABLET = Object.freeze({ width: 820, height: 1180 })
const PHONE = Object.freeze({ width: 390, height: 844 })
const LAPTOP = Object.freeze({ width: 1366, height: 768 })
/** Two boxes {x, y, w, h} overlap (more than half a pixel). */
const overlaps = (a, b) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5
/** The camera alice opens with: world (0, 0) 300 px right of and 150 px below the canvas corner, 100 %. */
const CAM = Object.freeze({ x: -300, y: -150, scale: 1 })
/** Tina's camera: the chronology in view. */
const TCAM = Object.freeze({ x: -40, y: 300, scale: 0.8 })

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const snapshot = async (page) => JSON.stringify([...(await itemMap(page)).entries()].sort(([a], [b]) => (a < b ? -1 : 1)))

/** The hint shown: {id, role, text, head, strong, w, h, x, y, scrollH, clientH, scrollTop} or null. */
const hint = (page) => page.evaluate((sel) => {
	const el = document.querySelector(sel)
	if (!el) return null
	const r = el.getBoundingClientRect()
	return {
		id: el.getAttribute('data-knorke-wholetext'), role: el.getAttribute('role'), text: el.textContent.replace(/\s+/g, ' ').trim(),
		head: el.querySelector('[data-knorke-wholetext-head]')?.textContent.trim() ?? '', strong: [...el.querySelectorAll('strong')].map((s) => s.textContent), weight: Number(getComputedStyle(el.querySelector('strong') ?? el).fontWeight),
		w: r.width, h: r.height, x: r.x, y: r.y, scrollH: el.scrollHeight, clientH: el.clientHeight, scrollTop: el.scrollTop,
	}
}, HINT)

/** The centre of an item on the page. */
async function centre(page, id) {
	const r = await K.rect(page, id)
	return r ? { x: r.x + r.w / 2, y: r.y + r.h / 2 } : null
}

/** A finger through CDP: down at p, held `ms`, up. */
async function finger(cdp, p, ms = 60) {
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y }] })
	await sleep(ms)
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
	await sleep(120)
}

/** The seed: N, K, the chronology C with events and periods, the plan P with a bar. */
function seed() {
	const ids = { N: ulid(), K: ulid(), C: ulid(), E1: ulid(), E2: ulid(), E3: ulid(), E4: ulid(), D1: ulid(), D2: ulid(), D3: ulid(), R1: ulid(), R2: ulid(), P: ulid(), B1: ulid(), B2: ulid() }
	const ev = (id, at, text, evKind = 'card', side = 'above') => put.shape(id, { x: 0, y: 0, w: 184, h: 126, parent: ids.C, data: { kind: 'chEvent', at, side, text, evKind }, style: {} })
	const per = (id, from, to, text) => put.shape(id, { x: 0, y: 0, w: 100, h: 20, parent: ids.C, data: { kind: 'chPeriod', from, to, text }, style: { fill: '#b3e8b3' } })
	const bar = (id, x, w, text) => put.shape(id, { x, y: 80, w, h: 48, parent: ids.P, data: { kind: 'tlBar', text }, style: {} })
	const ops = [
		put.sticky(ids.N, { x: 0, y: 0, data: { text: LONG } }),
		put.sticky(ids.K, { x: 300, y: 0, data: { text: 'Kurz' } }),
		put.frame(ids.C, { x: 0, y: 600, w: 960, h: 420, data: { title: 'E126 Chronik', ch: { start: '1616', unit: 'year', scale: 'even', v: 2 } } }),
		ev(ids.E1, '1620', TITLE_LONG),
		ev(ids.E2, '1622', TITLE_LONG + ' zwei'),
		ev(ids.E3, '1621', 'E126 Punkt mit einem langen Titel, der neben dem Punkt nicht mehr Platz hat', 'point', 'below'),
		ev(ids.E4, '1627', TITLE_LONG + ' groß', 'big', 'below'),
		ev(ids.D1, '1625', TITLE_LONG + ' eins'),
		ev(ids.D2, '1625', TITLE_LONG + ' zwei'),
		ev(ids.D3, '1625', TITLE_LONG + ' drei'),
		per(ids.R1, '1618', '1623', PERIOD),
		per(ids.R2, '1624', '1629', PERIOD + ' zwei'),
		put.frame(ids.P, {
			x: 0, y: 250, w: 176 + 16 * 80, h: 64 + 160,
			data: { title: 'E126 Plan', lanes: { l00000001: { o: 'i0', h: 80, t: 'Konzept' }, l00000002: { o: 'i1', h: 80, t: 'Design' } }, tl: { start: '2027-01-04', unit: 'week', v: 2 } },
		}),
		bar(ids.B1, 176, 80, 'E126 Balken mit einem sehr langen Namen, der nicht hineinpasst'),
		bar(ids.B2, 256, 160, 'Danach'),
	]
	return { ids, ops }
}

/** A guest joins through /p/<token> with `name`, with the camera stored first. */
async function joinAsGuest(actor, token, name, board, cam) {
	await actor.page.goto(`${APP}/p/${token}`, { waitUntil: 'domcontentloaded' })
	await actor.page.evaluate(([k, v]) => localStorage.setItem(k, v), [`knorke.cam.${board}`, JSON.stringify(cam)])
	await field(actor.page, 'guest-name', name)
	await action(actor.page, 'guest-join')
	await waitReady(actor.page, 30000)
}

export const E126 = {
	id: 'E126',
	title: 'Gekürzte Texte lesen (Job 636): Maus ruht 0,5 s → Hinweis mit dem ganzen Text (fett, Liste, scrollbar, ≤ 320 px), Menü „Show whole text“, Tipp eines Gasts im Modus view auf Ereignis und Zeitraum (Datum, „Name · Jahre“), Finger gehalten im Modus edit auf Tablet und Telefon',
	async run(t, world) {
		const board = await world.board(TITLE)
		const { ids, ops } = seed()
		const res = await seedOps('alice', board, ops)
		t.must(res.every((x) => x === 'ok'), '[B] Vorbedingung: Notizen, Chronik mit Ereignissen und Zeiträumen, Plan mit Balken gesät', res)
		const a = await world.actor('alice-whole', { user: 'alice' })
		const pa = a.page
		await pa.evaluate(([k, v]) => localStorage.setItem(k, v), [`knorke.cam.${board}`, JSON.stringify(CAM)])
		await openBoard(a, board)
		t.must((await itemMap(pa)).size === ops.length, '[D] Vorbedingung: alle Objekte geladen', (await itemMap(pa)).size)
		const cut = await pa.evaluate((i) => window.__knorke.cutTextOf(i), ids.N)
		t.must(cut === true, '[S] Vorbedingung: N zeigt seinen Text gekürzt (cutTextOf)', cut)
		const before = await snapshot(pa)

		t.step('(1) Maus ruht auf N: nach 0,5 s der Hinweis mit dem ganzen Text; Rad scrollt ihn; verlassen schließt')
		const n = await centre(pa, ids.N)
		await pa.mouse.move(n.x, n.y)
		await pa.mouse.move(n.x + 3, n.y + 2)
		await sleep(250)
		t.check((await hint(pa)) === null, '[S] (1) nach 250 ms noch kein Hinweis')
		const h1 = await until(() => hint(pa), { timeout: 2000 })
		t.must(!!h1 && h1.id === ids.N, '[C] (1) nach dem Ruhen der Hinweis von N', h1)
		t.check(h1.role === 'tooltip', '[C] (1) von der Maus ein Tooltip', h1.role)
		t.check(h1.text.includes(TAIL) && h1.text.includes('zweiter Punkt der Liste'), '[C] (1) der ganze Text mit der Liste', h1.text.slice(-80))
		t.check(h1.strong.includes('Ziel des Workshops:') && h1.weight >= 600, '[C] (1) der fette Teil als <strong>, fett gezeichnet', { strong: h1.strong, weight: h1.weight })
		t.check(!h1.text.includes('**'), '[C] (1) die Zeichen des Markdowns stehen nicht im Hinweis', h1.text.slice(0, 60))
		t.check(h1.w <= 320.5, '[C] (1) höchstens 320 px breit', h1.w)
		t.check(h1.scrollH > h1.clientH + 4, '[C] (1) der lange Text scrollt im Hinweis', { scrollH: h1.scrollH, clientH: h1.clientH })
		await pa.screenshot({ path: path.join(outDir(), 'E126-mouse.png') })
		const cam1 = await K.camera(pa)
		await pa.mouse.move(h1.x + h1.w / 2, h1.y + Math.min(40, h1.h / 2), { steps: 4 })
		await sleep(400)
		t.check((await hint(pa))?.id === ids.N, '[C] (1) auf dem Hinweis bleibt er', await hint(pa))
		await pa.mouse.wheel(0, 240)
		await sleep(300)
		const h1b = await hint(pa)
		t.check(!!h1b && h1b.scrollTop > 0, '[C] (1) das Rad scrollt den Hinweis', h1b?.scrollTop)
		t.check(same(await K.camera(pa), cam1), '[S] (1) die Kamera bleibt beim Rad über dem Hinweis', { before: cam1, after: await K.camera(pa) })
		await pa.mouse.move(1400, 880, { steps: 4 })
		t.check(await until(async () => (await hint(pa)) === null, { timeout: 2000 }), '[C] (1) Maus weg: der Hinweis geht', await hint(pa))
		const k = await centre(pa, ids.K)
		await pa.mouse.move(k.x, k.y)
		await sleep(1000)
		t.check((await hint(pa)) === null, '[S] (1) auf der kurzen Notiz K kein Hinweis')
		// a pan with the right button held over N: never a hint
		await pa.mouse.move(n.x + 260, n.y + 300)
		await pa.mouse.down({ button: 'right' })
		await pa.mouse.move(n.x + 10, n.y, { steps: 6 })
		await sleep(900)
		t.check((await hint(pa)) === null, '[S] (1) beim Verschieben mit gedrückter Taste kein Hinweis')
		await pa.mouse.up({ button: 'right' })
		// and back: the camera of before
		await pa.mouse.down({ button: 'right' })
		await pa.mouse.move(n.x + 260, n.y + 300, { steps: 6 })
		await pa.mouse.up({ button: 'right' })
		await pa.keyboard.press('Escape')

		t.step('(1b) Kontextmenü: „Show whole text“ bei N, nicht bei K; Balken des Plans')
		await pa.mouse.move(1400, 880)
		const n2 = await centre(pa, ids.N)
		await pa.mouse.click(n2.x, n2.y, { button: 'right' })
		t.must(await until(() => pa.locator(MENU).first().isVisible().catch(() => false), { timeout: 3000 }), '[D] (1b) Vorbedingung: das Kontextmenü von N öffnet sich')
		const entry = pa.locator(`${MENU} [data-knorke-menu-item=whole-text]`).first()
		t.check(await entry.isVisible().catch(() => false), '[C] (1b) N: der Eintrag „Show whole text“', await entry.textContent().catch(() => null))
		await entry.click()
		const h2 = await until(() => hint(pa), { timeout: 2000 })
		t.check(h2?.id === ids.N && h2.role === 'dialog', '[C] (1b) der Eintrag öffnet den Hinweis als Popover', h2 && { id: h2.id, role: h2.role })
		await pa.keyboard.press('Escape')
		t.check(await until(async () => (await hint(pa)) === null, { timeout: 2000 }), '[C] (1b) Esc schließt ihn')
		const k2 = await centre(pa, ids.K)
		await pa.mouse.click(k2.x, k2.y, { button: 'right' })
		await until(() => pa.locator(MENU).first().isVisible().catch(() => false), { timeout: 3000 })
		t.check((await pa.locator(`${MENU} [data-knorke-menu-item=whole-text]`).count()) === 0, '[C] (1b) K: kein solcher Eintrag')
		await pa.keyboard.press('Escape')
		await pa.mouse.click(1400, 880)
		const b = await centre(pa, ids.B1)
		t.must(!!b && b.y > 0 && b.y < 900, '[D] (1b) Vorbedingung: der Balken ist zu sehen', b)
		await pa.mouse.move(b.x, b.y)
		await pa.mouse.move(b.x + 2, b.y)
		const hb = await until(() => hint(pa), { timeout: 2500 })
		t.check(hb?.id === ids.B1 && hb.text.includes('der nicht hineinpasst') && /2027/.test(hb.head), '[S] (1b) auf dem gekürzten Balken: Daten und ganzer Name', hb && { head: hb.head, text: hb.text })
		await pa.mouse.move(1400, 880)
		t.check((await snapshot(pa)) === before, '[C] (1) die Objekte des Boards sind unverändert (AK7)')

		t.step('(2) Gast Tina (Tablet, Modus view): Tipp auf Ereignis und Zeitraum')
		const vl = await api('alice', 'POST', `/api/v1/boards/${board}/votelink`, {})
		t.must(vl.status === 200 && typeof vl.data?.link?.token === 'string', '[B] (2) Vorbedingung: Abstimm-Link über Route 17 → 200', `${vl.status} ${vl.text.slice(0, 160)}`)
		const tina = await world.actor('tina-whole', { touch: true, viewport: TABLET })
		const pt = tina.page
		await joinAsGuest(tina, vl.data.link.token, 'Tina', board, TCAM)
		const ts = await K.state(pt)
		t.must(ts.mode === 'guest' && ts.uiMode === 'view', '[D] (2) Vorbedingung: Tina ist Gast im Modus view', ts)
		const tcdp = await tina.ctx.newCDPSession(pt)
		const cutEv = await until(async () => {
			for (const id of [ids.E1, ids.E2, ids.D1, ids.D2, ids.D3, ids.E4]) {
				if (await pt.evaluate((i) => window.__knorke.cutTextOf(i), id)) return id
			}
			return null
		}, { timeout: 3000 })
		t.must(!!cutEv, '[D] (2) Vorbedingung: eine Ereigniskarte zeigt ihren Titel gekürzt')
		const e = await centre(pt, cutEv)
		await finger(tcdp, e)
		const h3 = await until(() => hint(pt), { timeout: 2000 })
		const want = (await itemMap(pt)).get(cutEv)?.data?.text ?? ''
		// dense cards may lie over each other: the hint is the one of the card on top under the finger
		const evs = [ids.E1, ids.E2, ids.E3, ids.E4, ids.D1, ids.D2, ids.D3]
		const shownText = (await itemMap(pt)).get(h3?.id)?.data?.text ?? ''
		await pt.screenshot({ path: path.join(outDir(), 'E126-tablet-event.png') })
		t.check(evs.includes(h3?.id) && h3.role === 'dialog', '[C] (2) der Tipp öffnet den Hinweis einer gekürzten Karte', h3 && { id: h3.id, role: h3.role, cutEv, want: want.slice(0, 30) })
		t.check(!!h3 && /16\d\d/.test(h3.head) && h3.text.includes(shownText.split('\n')[0]), '[C] (2) Kopfzeile mit dem Datum, der ganze Titel', h3 && { head: h3.head, text: h3.text })
		await finger(tcdp, { x: TABLET.width - 30, y: TABLET.height - 200 })
		t.check(await until(async () => (await hint(pt)) === null, { timeout: 2000 }), '[C] (2) ein Tipp daneben schließt ihn', await hint(pt))
		const cutPer = (await pt.evaluate((i) => window.__knorke.cutTextOf(i), ids.R1)) ? ids.R1 : ids.R2
		t.must(await pt.evaluate((i) => window.__knorke.cutTextOf(i), cutPer), '[D] (2) Vorbedingung: ein Zeitraum zeigt seinen Namen gekürzt')
		const r = await K.rect(pt, cutPer)
		await finger(tcdp, { x: r.x + r.w / 2, y: r.y + Math.min(8, r.h / 2) })
		const h4 = await until(() => hint(pt), { timeout: 2000 })
		t.check([ids.R1, ids.R2].includes(h4?.id) && h4.head.startsWith(PERIOD) && h4.head.includes(' · 16'), '[C] (2) auf dem Zeitraum „Name · Jahre“', h4 && { id: h4.id, head: h4.head })
		await finger(tcdp, { x: TABLET.width - 30, y: TABLET.height - 200 })
		t.check((await snapshot(pa)) === before, '[C] (2) die Objekte des Boards sind unverändert')

		t.step('(3) alice auf dem Tablet (Modus edit): Finger gehalten auf N')
		const at = await world.actor('alice-whole-tablet', { user: 'alice', touch: true, fine: true, viewport: TABLET })
		const pat = at.page
		await pat.evaluate(([kk, v]) => localStorage.setItem(kk, v), [`knorke.cam.${board}`, JSON.stringify({ x: -100, y: -150, scale: 1 })])
		await openBoard(at, board)
		await K.waitIdle(pat)
		t.must((await K.state(pat)).uiMode === 'edit', '[D] (3) Vorbedingung: das Tablet ist im Modus edit (Touch mit feinem Zeiger)', (await K.state(pat)).uiMode)
		const acdp = await at.ctx.newCDPSession(pat)
		const nt = await centre(pat, ids.N)
		const box0 = (await itemMap(pat)).get(ids.N)
		await finger(acdp, nt)
		t.must(same(await K.selection(pat), [ids.N]), '[D] (3) Vorbedingung: der Tipp wählt N', await K.selection(pat))
		await sleep(300)
		await finger(acdp, nt, 800)
		const h5 = await until(() => hint(pat), { timeout: 2000 })
		t.check(h5?.id === ids.N && h5.role === 'dialog', '[S] (3) der gehaltene Finger öffnet den Hinweis', h5 && { id: h5.id, role: h5.role })
		const box1 = (await itemMap(pat)).get(ids.N)
		t.check(box0.x === box1.x && box0.y === box1.y, '[S] (3) N bleibt, wo es war', { before: [box0.x, box0.y], after: [box1.x, box1.y] })
		const bars = await pat.evaluate(() => [...document.querySelectorAll('.knorke-contextbar')].map((b) => {
			const r = b.getBoundingClientRect()
			return { x: r.x, y: r.y, w: r.width, h: r.height }
		}).filter((r) => r.w > 0))
		t.check(!!h5 && bars.every((b) => !overlaps(b, h5)), '[C] (3) die Kontextleiste der gewählten N liegt nicht über dem Hinweis', { hint: h5 && [h5.x, h5.y, h5.w, h5.h], bars })

		t.step('(4) Telefon 390 × 844 (Finger, Modus view): Tipp auf N, Hinweis im Bild, ≤ 320 px, scrollt; Werkzeugleiste bedienbar')
		const ph = await world.actor('alice-whole-phone', { user: 'alice', touch: true, viewport: PHONE })
		const pp = ph.page
		await pp.evaluate(([kk, v]) => localStorage.setItem(kk, v), [`knorke.cam.${board}`, JSON.stringify({ x: -60, y: -200, scale: 1 })])
		await openBoard(ph, board)
		const pcdp = await ph.ctx.newCDPSession(pp)
		const np = await centre(pp, ids.N)
		await finger(pcdp, np)
		const h6 = await until(() => hint(pp), { timeout: 2000 })
		t.must(!!h6, '[S] (4) ein Tipp auf N öffnet den Hinweis auf dem Telefon', (await K.state(pp)).uiMode)
		await pp.screenshot({ path: path.join(outDir(), 'E126-phone.png') })
		t.check(h6.x >= 0 && h6.y >= 0 && h6.x + h6.w <= PHONE.width && h6.y + h6.h <= PHONE.height, '[C] (4) der Hinweis liegt ganz im Bild', h6)
		t.check(h6.w <= 320.5 && h6.scrollH > h6.clientH + 4, '[C] (4) höchstens 320 px breit, der lange Text scrollt darin', { w: h6.w, scrollH: h6.scrollH, clientH: h6.clientH })
		const blocked = await pp.evaluate(() => [...document.querySelectorAll('[data-knorke-tool]')].filter((b) => {
			const r = b.getBoundingClientRect()
			if (r.width === 0 || r.height === 0) return false
			const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
			return !(top && (b === top || b.contains(top)))
		}).map((b) => b.getAttribute('data-knorke-tool')))
		t.check(blocked.length === 0, '[C] (4) jede Taste der Werkzeugleiste bleibt das Element in ihrer Mitte', blocked)

		t.step('(5) Laptop 1366 × 768: N gewählt bei 200 %, der Hinweis liegt neben N, nicht darüber; Esc schließt den Tooltip')
		const lp = await world.actor('alice-whole-laptop', { user: 'alice', viewport: LAPTOP })
		const pl = lp.page
		await pl.evaluate(([kk, v]) => localStorage.setItem(kk, v), [`knorke.cam.${board}`, JSON.stringify({ x: -240, y: -70, scale: 2 })])
		await openBoard(lp, board)
		await K.waitIdle(pl)
		const nl = await centre(pl, ids.N)
		await pl.mouse.click(nl.x, nl.y)
		t.must(same(await K.selection(pl), [ids.N]), '[D] (5) Vorbedingung: N ist gewählt', await K.selection(pl))
		const rn = await K.rect(pl, ids.N)
		const canvas = await pl.evaluate(() => {
			const r = document.querySelector('.knorke-board')?.getBoundingClientRect()
			return r ? { y: r.y, h: r.height } : null
		})
		t.must(!!rn && !!canvas && rn.h > canvas.h / 2, '[D] (5) Vorbedingung: N ist höher als die halbe Fläche', { rn, canvas })
		await pl.mouse.move(nl.x + 20, nl.y + 10)
		await pl.mouse.move(nl.x + 22, nl.y + 12)
		const h7 = await until(() => hint(pl), { timeout: 2500 })
		t.must(h7?.id === ids.N, '[S] (5) die ruhende Maus zeigt den Hinweis von N', h7)
		await pl.screenshot({ path: path.join(outDir(), 'E126-laptop-tall.png') })
		// the handles of the selection lie up to 8 px outside the box
		const grown = { x: rn.x - 8, y: rn.y - 8, w: rn.w + 16, h: rn.h + 16 }
		t.check(!overlaps(h7, grown), '[C] (5) der Hinweis liegt nicht über N und seinen Griffen', { hint: [h7.x, h7.y, h7.w, h7.h], n: rn })
		const tools = await pl.evaluate(() => [...document.querySelectorAll('[data-knorke-tool]')].map((b) => {
			const r = b.getBoundingClientRect()
			if (r.width === 0) return null
			const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
			return top && (b === top || b.contains(top)) ? null : b.getAttribute('data-knorke-tool')
		}).filter(Boolean))
		t.check(tools.length === 0, '[C] (5) die Werkzeugleiste liegt über dem Hinweis', tools)
		await pl.keyboard.press('Escape')
		t.check(await until(async () => (await hint(pl)) === null, { timeout: 1500 }), '[C] (5) Esc schließt den Tooltip der Maus', await hint(pl))
		t.check(same(await K.selection(pl), [ids.N]), '[C] (5) N bleibt gewählt (Esc schloss nur den Hinweis)', await K.selection(pl))
		await sleep(800)
		t.check((await hint(pl)) === null, '[S] (5) die Maus ruht weiter auf N: der Hinweis bleibt zu')
	},
}

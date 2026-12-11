/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Project plan and chronology with the pen on a tablet (factory job 533, A7).
 *
 * E115 alice (owner) on a tablet 820 × 1180 with a pen (touch, fine pointer),
 * 100 %, on a board of her own with a project plan P (three rows, weeks) and
 * a chronology C (2016–2028, years), seeded. The pen through CDP
 * Input.dispatchMouseEvent with pointerType 'pen' (left button), the finger
 * through Input.dispatchTouchEvent. No step holds the pen or the finger, no
 * right click.
 *   (1) a pen tap in row 2 at unit 3: the ghost and "Bar here", no bar yet;
 *   (2) a pen tap on "Bar here": a bar of one unit there, its editor open,
 *       alice types "Pen";
 *   (3) the context bar of the bar is 52 px high (the board has
 *       data-knorke-pen), the date fields of "Dates" at least 44;
 *   (4) a finger drag over the bar pans: the camera moves, the bar not;
 *   (5) a pen tap on the line of C: "Event · <year>" and "Period from
 *       here"; a tap on "Event · <year>": an event in that year;
 *   (6) a pen tap three years later, "Period from here", a tap five years
 *       before it: a period of those five years (swapped);
 *   (7) no contextmenu event came in all of it.
 * Own board, no instance setting: before E09, directly after E114. Flake
 * gate: --only E115 --repeat 3.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene,
 * [C] session and UI, [B] the server, [D] a harness precondition.
 */
import { K, TABLET, openBoard, until, settle, itemMap, serverMap, seedOps, put, ulid, sleep } from '../lib/harness.mjs'

const CAM = Object.freeze({ x: -60, y: -80, scale: 1 })
const UNIT = 80
const HEAD = 176
const AXIS = 64
const ROW = 80
/** The chronology: its margin at both ends of the line, its place. */
const PAD = 48
const CY = 500
const CH = 360
/** The offered buttons (screen px): 44 high, 10 over the ghost; "Event" 26 over the line, "Period" 30 under it. */
const PILL = 44
const BAR = '.knorke-contextbar'
const TOL = 1.5

async function storeCamera(page, board, cam) {
	await page.evaluate(([k, v]) => localStorage.setItem(k, v), [`knorke.cam.${board}`, JSON.stringify(cam)])
}

/** A pen tap (hover, press, release with the left button) at a client point. */
async function penTap(cdp, p) {
	const send = (type, extra) => cdp.send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, pointerType: 'pen', ...extra })
	await send('mouseMoved', { button: 'none', buttons: 0 })
	await send('mousePressed', { button: 'left', buttons: 1, clickCount: 1 })
	await sleep(40)
	await send('mouseReleased', { button: 'left', buttons: 0, clickCount: 1 })
	await sleep(60)
}

/** A pen hovering at a client point. */
async function penHover(cdp, p) {
	await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y, pointerType: 'pen', button: 'none', buttons: 0 })
}

/** One finger dragged from a to b (no hold). */
async function fingerDrag(cdp, a, b, steps = 8) {
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a.x, y: a.y }] })
	for (let i = 1; i <= steps; i++) {
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x + (b.x - a.x) * i / steps, y: a.y + (b.y - a.y) * i / steps }] })
		await sleep(16)
	}
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

const box = (page, sel) => page.evaluate((s) => {
	const el = document.querySelector(s)
	if (!el) return null
	const r = el.getBoundingClientRect()
	return { x: r.x, y: r.y, w: r.width, h: r.height }
}, sel).catch(() => null)

const kids = async (page, id, kind) => [...(await itemMap(page)).values()].filter((it) => it.parent === id && it.data?.kind === kind)
const editorOpen = async (page) => (await page.locator('textarea[data-knorke-editor]').count()) > 0

export const E115 = {
	id: 'E115',
	title: 'Projektplan und Zeitstrahl mit dem Stift (Job 533): Stift-Tipp → „Balken hier“ → Balken; Leiste 52, Datumsfelder 44; Finger schwenkt nur; Stift-Tipp auf die Linie → „Ereignis · Jahr“, „Zeitraum ab hier“ + Ende antippen; kein Rechtsklick, kein langes Drücken',
	async run(t, world) {
		const board = await world.board('E115 Stift')
		const P = ulid()
		const C = ulid()
		const lanes = { l00000001: { o: 'i0', h: ROW, t: 'Row 1' }, l00000002: { o: 'i1', h: ROW, t: 'Row 2' }, l00000003: { o: 'i2', h: ROW, t: 'Row 3' } }
		const res = await seedOps('alice', board, [
			put.frame(P, { x: 0, y: 0, w: HEAD + 12 * UNIT, h: AXIS + 3 * ROW, data: { title: 'Plan', lanes, tl: { start: '2027-01-04', unit: 'week', v: 2 } } }),
			put.frame(C, { x: 0, y: CY, w: 2 * PAD + 12 * UNIT, h: CH, data: { title: 'History', ch: { start: '2016', unit: 'year', scale: 'even' } } }),
		])
		t.must(res?.ok !== false, '[D] (0) Plan und Zeitstrahl angelegt', res)
		const a = await world.actor('alice-pen', { user: 'alice', touch: true, fine: true, viewport: TABLET })
		const pa = a.page
		try {
			await storeCamera(pa, board, CAM)
			await openBoard(a, board)
			await pa.evaluate(() => {
				window.__e115 = 0
				window.addEventListener('contextmenu', () => { window.__e115++ }, { capture: true })
			})
			const cdp = await a.ctx.newCDPSession(pa)
			const its = await itemMap(pa)
			t.must(its.get(P)?.data?.tl && its.get(C)?.data?.ch, '[D] (0) beide geladen')

			t.step('(1) Stift-Tipp in Zeile 2, Einheit 3')
			const spot = await K.w2s(pa, HEAD + 3.5 * UNIT, AXIS + 1.5 * ROW)
			await penTap(cdp, spot)
			const g = await until(async () => (await K.scene(pa))?.planGhost ?? null, { timeout: 3000 })
			t.must(g?.offer === 'Bar here', '[S] (1) Geist und „Bar here“', g)
			t.check((await kids(pa, P, 'tlBar')).length === 0, '[S] (1) noch kein Balken')

			t.step('(2) Stift-Tipp auf „Bar here“')
			const btn = await K.w2s(pa, g.box.x + g.box.w / 2, g.box.y)
			await penTap(cdp, { x: btn.x, y: btn.y - 10 - PILL / 2 })
			const b = await until(async () => (await kids(pa, P, 'tlBar'))[0] ?? null, { timeout: 3000 })
			t.must(b, '[S] (2) ein Balken entsteht')
			t.check(b.x === HEAD + 3 * UNIT && b.w === UNIT, '[S] (2) eine Einheit ab Einheit 3', { x: b.x, w: b.w })
			t.must(await until(() => editorOpen(pa), { timeout: 3000 }), '[S] (2) sein Editor ist offen')
			await pa.keyboard.type('Pen')
			await pa.keyboard.press('Escape')
			t.check(await until(async () => (await itemMap(pa)).get(b.id)?.data?.text === 'Pen', { timeout: 3000 }), '[C] (2) der Name „Pen“')
			await settle([pa])

			t.step('(3) Kontextleiste 52, Datumsfelder 44')
			if (JSON.stringify(await K.selection(pa)) !== JSON.stringify([b.id])) {
				const c = await K.w2s(pa, b.x + b.w / 2, AXIS + 1.5 * ROW)
				await penTap(cdp, c)
			}
			t.must(await until(async () => JSON.stringify(await K.selection(pa)) === JSON.stringify([b.id]), { timeout: 3000 }), '[S] (3) der Balken ist gewählt')
			t.check(await pa.evaluate(() => document.querySelector('.knorke-board')?.hasAttribute('data-knorke-pen') ?? false), '[C] (3) das Board hat data-knorke-pen')
			const bar3 = await until(() => box(pa, BAR), { timeout: 3000 })
			t.check(bar3 && Math.abs(bar3.h - 52) <= TOL, '[C] (3) die Leiste ist 52 px hoch', bar3)
			const sec = await box(pa, `${BAR} [data-knorke-section=tl-bar]`)
			t.must(sec, '[C] (3) der Abschnitt „Dates“')
			await penTap(cdp, { x: sec.x + sec.w / 2, y: sec.y + sec.h / 2 })
			const f = await until(() => box(pa, 'input[data-knorke-tl-start]'), { timeout: 3000 })
			t.check(f && f.h >= 44 - TOL, '[C] (3) das Datumsfeld ist mindestens 44 px hoch', f)
			await pa.keyboard.press('Escape')
			await settle([pa])

			t.step('(4) Finger zieht über den Balken: schwenkt nur')
			const cam0 = await K.camera(pa)
			const from = await K.w2s(pa, b.x + b.w / 2, AXIS + 1.5 * ROW)
			await fingerDrag(cdp, from, { x: from.x - 150, y: from.y })
			await settle([pa])
			const cam1 = await K.camera(pa)
			t.check(cam1 && cam0 && Math.abs(cam1.x - cam0.x) > 50, '[S] (4) die Kamera bewegt sich', { cam0, cam1 })
			t.check((await itemMap(pa)).get(b.id)?.x === b.x, '[S] (4) der Balken bleibt', (await itemMap(pa)).get(b.id)?.x)

			t.step('(5) Stift-Tipp auf die Linie, „Event · <Jahr>“')
			const lineY = CY + CH / 2
			const yx = (y) => PAD + (y - 2016) * UNIT
			await penTap(cdp, await K.w2s(pa, yx(2020) + 6, lineY + 10))
			const o = await until(async () => (await K.scene(pa))?.chronoUi?.offer ?? null, { timeout: 3000 })
			const Y = o?.event?.match(/^Event · (\d{4})$/)?.[1] ?? null
			t.must(Y && o.period === 'Period from here', '[S] (5) die beiden Knöpfe, „Event · <Jahr>“', o)
			const ev = await K.w2s(pa, o.x, o.lineY)
			await penTap(cdp, { x: ev.x, y: ev.y - 26 - PILL / 2 })
			const e = await until(async () => (await kids(pa, C, 'chEvent'))[0] ?? null, { timeout: 3000 })
			t.check(e?.data?.at === Y, '[S] (5) ein Ereignis im Jahr des Knopfs', { Y, data: e?.data })
			if (await until(() => editorOpen(pa), { timeout: 1500 })) await pa.keyboard.press('Escape')
			await settle([pa])

			t.step('(6) Stift-Tipp drei Jahre später, „Zeitraum ab hier“, Ende fünf Jahre davor')
			await penTap(cdp, await K.w2s(pa, o.x + 3 * UNIT + 6, lineY))
			const o6 = await until(async () => (await K.scene(pa))?.chronoUi?.offer ?? null, { timeout: 3000 })
			const S = o6?.event?.match(/^Event · (\d{4})$/)?.[1] ?? null
			t.must(S && S !== Y, '[S] (6) das Angebot an einem anderen Jahr', o6)
			const pp = await K.w2s(pa, o6.x, o6.lineY)
			await penTap(cdp, { x: pp.x, y: pp.y + 30 + PILL / 2 })
			t.check(await until(async () => (await K.scene(pa))?.chronoUi?.badges?.[0]?.text === 'Tap the end', { timeout: 3000 }), '[S] (6) „Tap the end“')
			const end = await K.w2s(pa, o6.x - 5 * UNIT, lineY)
			await penHover(cdp, end)
			await penTap(cdp, end)
			const per = await until(async () => (await kids(pa, C, 'chPeriod'))[0] ?? null, { timeout: 3000 })
			t.check(per?.data?.from === String(Number(S) - 5) && per?.data?.to === S, '[S] (6) ein Zeitraum fünf Jahre bis zum Start (getauscht)', { S, data: per?.data })
			if (await until(() => editorOpen(pa), { timeout: 1500 })) await pa.keyboard.press('Escape')
			await settle([pa])
			const srv = await serverMap('alice', board)
			t.check(srv.has(b.id) && srv.has(e?.id) && srv.has(per?.id), '[B] (6) Balken, Ereignis und Zeitraum beim Server')

			t.step('(7) kein Kontextmenü')
			t.check(await pa.evaluate(() => window.__e115) === 0, '[S] (7) kein contextmenu-Ereignis', await pa.evaluate(() => window.__e115))
		} finally {
			await world.drop(a)
		}
	},
}

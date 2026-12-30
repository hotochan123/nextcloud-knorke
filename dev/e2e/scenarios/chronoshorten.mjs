/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * A chronology shortened at its ends (factory job 631).
 *
 * E123 one board of alice with a seeded chronology 2016–2028 of two events
 * (2019, 2024):
 *   (1) desktop, mouse: the chronology selected, "shorten" left of
 *       "‹ earlier" starts the line in 2019, the one right of "later ›" ends
 *       it in 2025; both buttons are gone then, at the server too;
 *   (2) Ctrl+Z twice brings 2016–2028 back; "Fit to content" in the context
 *       bar shortens both ends in one step, one Ctrl+Z takes it back;
 *   (3) a tablet held upright: a finger's tap on "shorten" (CDP) does it, the
 *       board does not pan.
 *   (4) on the desktop "Fit to content" goes and comes back as another client
 *       changes the last date; a date being typed into "From" or "To"
 *       stays and is sent by Enter only, also when they change that date or
 *       the scale.
 *   (5) (job 643) a second chronology: "To" typed, then an event added with
 *       the key E: the end stays, also at the server (data.chEnd) and after
 *       the page is loaded anew.
 * Own board, no instance setting: before E09, directly after E122. Flake
 * gate: --only E123 --repeat 3.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene,
 * [C] session and UI, [B] the server, [D] a harness precondition.
 */
import { K, DESKTOP, TABLET, openBoard, until, settle, itemMap, serverMap, seedOps, put, ulid, sleep } from '../lib/harness.mjs'

export const E123 = {
	id: 'E123',
	title: 'Zeitstrahl kürzen (Job 631): „shorten“ neben „‹ earlier“ und „later ›“ mit der Maus, „Fit to content“ für beide Enden, Strg+Z; auf dem Tablet ein Fingertipp',
	async run(t, world) {
		const board = await world.board('E123 Zeitstrahl kürzen')
		const [F, E1, E2, F2, E3] = Array.from({ length: 5 }, () => ulid())
		const res = await seedOps('alice', board, [
			put.frame(F, { x: 0, y: 0, w: 1056, h: 360, data: { title: 'Zeitstrahl', ch: { start: '2016', unit: 'year', scale: 'even', v: 2 } } }),
			put.shape(E1, { x: 196, y: 38, w: 184, h: 142, parent: F, data: { kind: 'chEvent', at: '2019', side: 'above', text: 'Anfang' }, style: {} }),
			put.shape(E2, { x: 596, y: 38, w: 184, h: 142, parent: F, data: { kind: 'chEvent', at: '2024', side: 'above', text: 'Ende' }, style: {} }),
			put.frame(F2, { x: 0, y: 700, w: 1056, h: 360, data: { title: 'Dreißigjähriger Krieg', ch: { start: '1616', unit: 'year', scale: 'even', v: 2 } } }),
			put.shape(E3, { x: 196, y: 38, w: 184, h: 142, parent: F2, data: { kind: 'chEvent', at: '1618', side: 'above', text: 'Prager Fenstersturz' }, style: {} }),
		])
		t.must(res.every((r) => r === 'ok'), '[D] der Zeitstrahl gesät', res)
		const a = await world.actor('alice-chronoshorten', { user: 'alice', viewport: DESKTOP })
		const b = await world.actor('alice-chronoshorten-tablet', { user: 'alice', viewport: TABLET, touch: true, fine: true })
		const ends = async (p) => (await K.scene(p))?.chronoUi?.ends ?? null
		const at = async (p, x) => K.w2s(p, x.x + x.w / 2, x.y + x.h / 2)
		const start = async (p) => (await itemMap(p)).get(F)?.data?.ch?.start
		const startIs = (p, y) => until(async () => (await start(p)) === y, { timeout: 5000 })
		const width = async (p) => (await itemMap(p)).get(F)?.w
		const widthIs = (p, w) => until(async () => Math.abs((await width(p)) - w) < 0.5, { timeout: 5000 })
		const onCanvas = (p, q) => p.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('.knorke-canvas') !== null, [q.x, q.y])
		const open = async (x, cam) => {
			await x.page.evaluate(([k, v]) => localStorage.setItem(k, v), [`knorke.cam.${board}`, JSON.stringify(cam)])
			await openBoard(x, board)
			await settle([x.page])
		}
		try {
			const pa = a.page
			await open(a, { x: -350, y: -300, scale: 0.8 })

			t.step('(1) „shorten“ links und rechts mit der Maus')
			const corner = await K.w2s(pa, 400, 12)
			await pa.mouse.click(corner.x, corner.y)
			t.must(await until(async () => JSON.stringify(await K.selection(pa)) === JSON.stringify([F]), { timeout: 3000 }), '[S] (1) der Zeitstrahl ist gewählt', await K.selection(pa))
			const e1 = await until(async () => { const e = await ends(pa); return e?.fitLeft && e?.fitRight ? e : null }, { timeout: 3000 })
			t.must(e1, '[S] (1) an beiden Enden steht „shorten“', await ends(pa))
			const l1 = await at(pa, e1.fitLeft)
			const r1 = await at(pa, e1.fitRight)
			t.check(await onCanvas(pa, l1) && await onCanvas(pa, r1), '[S] (1) keine Leiste liegt darüber', { l1, r1 })
			await pa.mouse.move(l1.x, l1.y)
			await pa.mouse.click(l1.x, l1.y)
			t.check(await startIs(pa, '2019'), '[C] (1) die Linie beginnt 2019', await start(pa))
			t.check(await widthIs(pa, 1056 - 240), '[C] (1) und endet weiter 2028', await width(pa))
			const e2 = await until(async () => { const e = await ends(pa); return e && !e.fitLeft ? e : null }, { timeout: 3000 })
			t.must(e2?.fitRight, '[S] (1) links ist der Knopf weg, rechts steht er noch', await ends(pa))
			const r2 = await at(pa, e2.fitRight)
			await pa.mouse.click(r2.x, r2.y)
			const done = await until(async () => { const e = await ends(pa); return e && !e.fitLeft && !e.fitRight ? e : null }, { timeout: 3000 })
			t.check(done, '[S] (1) danach an keinem Ende mehr', await ends(pa))
			await settle([pa])
			const s1 = (await serverMap('alice', board))
			t.check(s1.get(F)?.data?.ch?.start === '2019' && s1.get(E1)?.data?.at === '2019' && s1.get(E2)?.data?.at === '2024', '[B] (1) beim Server auch, die Daten sind geblieben', s1.get(F)?.data?.ch)

			t.step('(2) Strg+Z, dann „Fit to content“ für beide Enden')
			await pa.keyboard.press('Control+z')
			await pa.keyboard.press('Control+z')
			t.must(await startIs(pa, '2016') && await widthIs(pa, 1056), '[C] (2) zweimal Strg+Z: wieder 2016 bis 2028', [await start(pa), await width(pa)])
			if ((await pa.locator('[data-knorke-action=ch-fit]').count()) === 0) await pa.locator('[data-knorke-section=chrono]').first().click({ timeout: 3000 })
			await pa.locator('[data-knorke-action=ch-fit]').first().click({ timeout: 3000 })
			t.check(await startIs(pa, '2019'), '[C] (2) links gekürzt', await start(pa))
			t.check(await until(async () => { const e = await ends(pa); return e && !e.fitLeft && !e.fitRight }, { timeout: 3000 }), '[S] (2) rechts auch', await ends(pa))
			t.check(await until(async () => (await pa.locator('[data-knorke-action=ch-fit]').count()) === 0, { timeout: 3000 }), '[C] (2) „Fit to content“ ist weg')
			await pa.locator('.knorke-canvas').first().focus()
			await pa.keyboard.press('Control+z')
			t.must(await startIs(pa, '2016') && await widthIs(pa, 1056), '[C] (2) ein Strg+Z nimmt beides zurück', [await start(pa), await width(pa)])
			await settle([pa])

			t.step('(3) Tablet: Fingertipp auf „shorten“')
			const pb = b.page
			await open(b, { x: -540, y: -500, scale: 0.5 })
			const cdp = await b.ctx.newCDPSession(pb)
			const tap = async (q) => {
				await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: q.x, y: q.y }] })
				await sleep(40)
				await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
				await sleep(80)
			}
			await tap(await K.w2s(pb, 60, -18))
			const e3 = await until(async () => { const e = await ends(pb); return e?.fitLeft ? e : null }, { timeout: 3000 })
			t.must(e3, '[S] (3) gewählt, links steht „shorten“', { sel: await K.selection(pb), ends: await ends(pb) })
			const cam = JSON.stringify((await K.scene(pb))?.camera ?? null)
			const q = await at(pb, e3.fitLeft)
			t.check(q.x > 0 && await onCanvas(pb, q), '[S] (3) im Bild, keine Leiste darüber', q)
			// 4 px below the button as drawn: still within a finger's 44
			await tap({ x: q.x, y: q.y + 18 })
			t.check(await startIs(pb, '2019'), '[S] (3) der Tipp kürzt links', await start(pb))
			t.check(JSON.stringify((await K.scene(pb))?.camera ?? null) === cam, '[S] (3) das Board steht still')
			await settle([pb])
			t.check((await serverMap('alice', board)).get(F)?.data?.ch?.start === '2019', '[B] (3) beim Server auch')

			t.step('(4) jemand anderes ändert ein Datum: die Leiste folgt, Getipptes bleibt')
			if ((await pa.locator('[data-knorke-ch-start]').count()) === 0) await pa.locator('[data-knorke-section=chrono]').first().click({ timeout: 3000 })
			const fits = (n) => until(async () => (await pa.locator('[data-knorke-action=ch-fit]').count()) === n, { timeout: 8000 })
			const other = (at) => seedOps('alice', board, [{ o: 'patch', id: E2, p: { 'data.at': at } }])
			t.check(await fits(1), '[C] (4) rechts ist Platz: „Fit to content“ steht da')
			await other('2027')
			t.check(await fits(0), '[C] (4) der Inhalt füllt die Linie: es ist weg')
			const from = pa.locator('[data-knorke-ch-start]').first()
			await from.click()
			await from.fill('200')
			await from.press('ArrowLeft')
			await other('2024')
			t.check(await fits(1), '[C] (4) wieder Platz: es ist wieder da')
			const typed = await from.evaluate((el) => [el.value, el.selectionStart, document.activeElement === el])
			t.check(JSON.stringify(typed) === '["200",2,true]', '[C] (4) das Getippte, der Cursor und der Fokus bleiben', typed)
			const patchF = (p) => seedOps('alice', board, [{ o: 'patch', id: F, p }])
			const to = pa.locator('[data-knorke-ch-end]').first()
			const field = (l) => l.evaluate((el) => [el.value, document.activeElement === el])
			const is = (l, v) => until(async () => JSON.stringify(await field(l)) === JSON.stringify(v), { timeout: 5000 })
			await from.fill('20')
			await patchF({ 'data.ch.start': '2017' })
			t.check(await startIs(pa, '2017'), '[C] (4) jemand anderes setzt den Beginn auf 2017', await start(pa))
			await sleep(500)
			t.check(await start(pa) === '2017' && JSON.stringify(await field(from)) === '["20",true]', '[C] (4) das halb Getippte bleibt stehen und wird nicht abgeschickt', [await start(pa), await field(from)])
			await from.press('End')
			await pa.keyboard.type('15')
			await from.press('Enter')
			t.check(await startIs(pa, '2015') && await is(from, ['2015', false]), '[C] (4) Enter schickt 2015 ab', [await start(pa), await field(from)])
			await from.click()
			await patchF({ 'data.ch.start': '2016' })
			t.check(await until(async () => (await from.inputValue()) === '2016', { timeout: 5000 }), '[C] (4) ein Feld ohne Eingabe folgt', await field(from))
			const w = await width(pa)
			const end = await to.inputValue()
			await to.click()
			await to.fill('20')
			await patchF({ w: w + 160 })
			t.check(await widthIs(pa, w + 160), '[C] (4) jemand anderes verlängert die Linie', await width(pa))
			await sleep(500)
			t.check(JSON.stringify(await field(to)) === '["20",true]', '[C] (4) „To“ behält das Getippte', await field(to))
			await to.press('Enter')
			t.check(await until(async () => Number(await to.inputValue()) === Number(end) + 2, { timeout: 5000 }) && await widthIs(pa, w + 160), '[C] (4) ein abgelehntes Ende weicht dem neuen', [end, await field(to), await width(pa)])
			// the scale decides which fields there are: "From" and "To", or only the right end of a logarithmic line
			const ch = async () => (await itemMap(pa)).get(F)?.data?.ch
			const scaleIs = (v) => until(async () => (await ch())?.scale === v, { timeout: 5000 })
			const ref = pa.locator('[data-knorke-ch-ref]').first()
			const state = async (l) => [(await l.count()) === 1 ? await field(l) : null, await ch()]
			const from0 = await start(pa)
			await from.click()
			await from.fill('20')
			await patchF({ 'data.ch.scale': 'log' })
			t.must(await scaleIs('log'), '[C] (4) jemand anderes stellt auf „Logarithmisch“', await ch())
			await sleep(500)
			t.must(await start(pa) === from0 && JSON.stringify((await state(from))[0]) === '["20",true]', '[C] (4) das halb Getippte in „From“ bleibt und wird nicht abgeschickt', [from0, await state(from)])
			await from.fill('2015')
			await from.press('Enter')
			t.must(await startIs(pa, '2015') && await until(async () => (await ref.count()) === 1 && (await from.count()) === 0, { timeout: 5000 }), '[C] (4) Enter schickt es ab, dann steht das Feld der neuen Skala da', await state(ref))
			await ref.click()
			await ref.fill('20')
			await patchF({ 'data.ch.scale': 'even' })
			t.must(await scaleIs('even'), '[C] (4) jemand anderes stellt zurück auf „Gleichmäßig“', await ch())
			await sleep(500)
			t.check((await ch()).ref === undefined && JSON.stringify((await state(ref))[0]) === '["20",true]', '[C] (4) auch das Feld für das rechte Ende behält das Getippte', await state(ref))
			await ref.press('Escape')

			t.step('(5) „To“ getippt, ein Ereignis mit E dazu, neu geladen: das Ende bleibt (Job 643)')
			await open(a, { x: -350, y: 300, scale: 0.8 })
			const tab = await K.w2s(pa, 400, 712)
			await pa.mouse.click(tab.x, tab.y)
			t.must(await until(async () => JSON.stringify(await K.selection(pa)) === JSON.stringify([F2]), { timeout: 3000 }), '[S] (5) der zweite Zeitstrahl ist gewählt', await K.selection(pa))
			if ((await pa.locator('[data-knorke-ch-end]').count()) === 0) await pa.locator('[data-knorke-section=chrono]').first().click({ timeout: 3000 })
			const to2 = pa.locator('[data-knorke-ch-end]').first()
			await to2.click()
			await to2.fill('1660')
			await to2.press('Enter')
			const chEnd = async () => (await itemMap(pa)).get(F2)?.data?.chEnd ?? null
			t.must(await until(async () => (await chEnd()) === '1660', { timeout: 5000 }), '[C] (5) „To 1660“ gilt und ist am Zeitstrahl gespeichert', await chEnd())
			const kids = async () => [...(await itemMap(pa)).values()].filter((i) => i.parent === F2).length
			await pa.locator('.knorke-canvas').first().focus()
			await pa.keyboard.press('e')
			t.must(await until(async () => (await kids()) === 2, { timeout: 5000 }), '[C] (5) E legt ein Ereignis an', await kids())
			await pa.keyboard.press('Escape')
			await settle([pa])
			// the new event is selected: the chronology again for its "To"
			await pa.mouse.click(tab.x, tab.y)
			if ((await to2.count()) === 0) await pa.locator('[data-knorke-section=chrono]').first().click({ timeout: 3000 })
			t.check(await chEnd() === '1660' && await until(async () => (await to2.count()) === 1 && (await to2.inputValue()) === '1660', { timeout: 5000 }), '[C] (5) „To“ zeigt weiter 1660', [await chEnd(), await to2.count() ? await to2.inputValue() : null])
			t.check((await serverMap('alice', board)).get(F2)?.data?.chEnd === '1660', '[B] (5) beim Server auch')
			await open(a, { x: -350, y: 300, scale: 0.8 })
			await pa.mouse.click(tab.x, tab.y)
			if ((await pa.locator('[data-knorke-ch-end]').count()) === 0) await pa.locator('[data-knorke-section=chrono]').first().click({ timeout: 3000 })
			t.check(await until(async () => (await to2.count()) === 1 && (await to2.inputValue()) === '1660', { timeout: 5000 }), '[C] (5) nach dem Neuladen steht „To“ auf 1660', await to2.count() ? await to2.inputValue() : null)
		} finally {
			await world.drop(a)
			await world.drop(b)
		}
	},
}

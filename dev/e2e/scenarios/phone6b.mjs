/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Design round 6b, step 11: the phone (factory job 554).
 *
 * E118 alice, a phone 390 × 844 (finger, view only), on a board of her own
 * with "Deutsche Geschichte seit 1945" of dev/e2e/fixtures/boards6b.json
 * (fresh ids), its scale "lens" ("With magnifier"):
 *   (1) a finger tap on the chronology: its vertical view;
 *   (2) the events 1989–1990 except "Mauerfall" (picture card) and "Deutsche
 *       Einheit" (key event) are compact rows 48 (± 1) high, 67 with a title of two lines; the rows of the
 *       magnifier lie on a grey strip named "Magnifier · months", with months
 *       left of the line ("May 1989" in its first row);
 *   (3) "Mauerfall" shows its picture; no horizontal scrolling (page and
 *       view), every compact row inside the 390 px;
 *   (4) a tap on a compact row opens its sheet; Esc closes it;
 *   (5) a tap on "Mauerfall": the sheet with the source of the photo
 *       (Bundesarchiv);
 *   (6) looking sent no op.
 * Own board, no instance setting: before E09, directly after E117. Flake
 * gate: --only E118 --repeat 3.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene,
 * [C] session and UI, [B] the server, [D] a harness precondition.
 */
import { K, PHONE, openBoard, until, settle, serverMap, seedOps, sleep } from '../lib/harness.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { freshIds } from './boards6b.mjs'

const SNAPSHOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'boards6b.json')
const VIEW = '[data-knorke-timeview]'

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

export const E118 = {
	id: 'E118',
	title: 'Zeitstrahl 6b Schritt 11, Telefon (Job 554): „Deutsche Geschichte“ mit Lupe senkrecht auf 390 × 844: 1989–1990 kompakte Zeilen 48 hoch, Mauerfall bleibt Bildkarte, grauer Streifen „Magnifier · months“ mit Monaten, keine Waagrechte, Blatt mit Quelle',
	async run(t, world) {
		const spec = JSON.parse(fs.readFileSync(SNAPSHOT, 'utf8')).boards.find((b) => b.title.startsWith('Deutsche'))
		const board = await world.board('E118 Telefon 6b')
		const built = freshIds(spec)
		const frame = built.ops.find((o) => o.id === built.id)
		frame.p.data.ch.scale = 'lens'
		const res = await seedOps('alice', board, built.ops)
		t.must(Array.isArray(res) && res.length === built.ops.length && res.every((r) => r === 'ok'), '[D] gesät mit Maßstab „lens“', (res ?? []).filter((r) => r !== 'ok').slice(0, 3))
		const srv0 = await serverMap('alice', board)
		const f = srv0.get(built.id)
		t.must(f?.data?.ch?.scale === 'lens', '[D] der Server hält „lens“', f?.data?.ch)
		const titleOf = new Map([...srv0.values()].filter((i) => i.data?.kind === 'chEvent').map((i) => [i.id, i.data]))
		const spot = [...titleOf].filter(([, d]) => d.at >= '1989' && d.at < '1991')
		t.must(spot.length === 11, '[D] 11 Ereignisse 1989–1990', spot.length)
		const wall = spot.find(([, d]) => d.evKind === 'image')?.[0]
		t.must(wall, '[D] „Mauerfall“ ist eine Bildkarte')

		const p = await world.actor('alice-phone-6b', { user: 'alice', touch: true, viewport: PHONE })
		const pp = p.page
		try {
			const scale = 0.4
			await storeCamera(pp, board, { x: f.x + 200, y: f.y + f.h / 2 - PHONE.height / 2 / scale, scale })
			await openBoard(p, board)
			const cdp = await p.ctx.newCDPSession(pp)

			t.step('(1) Finger-Tipp auf den Zeitstrahl')
			const at = await K.w2s(pp, f.x + 400, f.y + f.h / 2)
			t.must(at.x > 0 && at.x < PHONE.width && at.y > 120 && at.y < PHONE.height - 80, '[D] (1) der Zeitstrahl ist zu sehen', at)
			await fingerTap(cdp, at)
			t.must(await until(() => pp.locator(`${VIEW}[data-knorke-timeview=vertical][data-knorke-timeview-id="${built.id}"]`).count(), { timeout: 5000 }), '[C] (1) die senkrechte Ansicht')

			t.step('(2) kompakte Zeilen, Streifen, Monate')
			const rows = await pp.evaluate(() => [...document.querySelectorAll('[data-knorke-timeview-event]')].map((el) => {
				const r = el.getBoundingClientRect()
				return { id: el.getAttribute('data-knorke-timeview-event'), compact: el.hasAttribute('data-knorke-timeview-compact'), lines: Math.round((el.querySelector('[data-knorke-timeview-title]')?.getBoundingClientRect().height ?? 0) / 19), x: r.x, w: r.width, h: r.height }
			}))
			const want = spot.filter(([, d]) => d.evKind !== 'image' && d.evKind !== 'big').map(([id]) => id)
			const compact = rows.filter((r) => r.compact)
			t.check(compact.length === want.length && want.every((id) => compact.some((r) => r.id === id)), '[C] (2) genau die 9 Ereignisse 1989–1990 ohne Bild- und große Karte sind Zeilen', { want: want.length, got: compact.length })
			t.check(compact.every((r) => (r.lines === 1 || r.lines === 2) && Math.abs(r.h - 48 - 19 * (r.lines - 1)) <= 1), '[C] (2) jede Zeile 48 hoch (±1), mit einem Titel über zwei Zeilen 67 (Job 784)', compact.map((r) => [r.lines, r.h]))
			const font = await pp.evaluate((id) => {
				const el = document.querySelector(`[data-knorke-timeview-event="${id}"]`)
				const st = (q) => { const c = getComputedStyle(el.querySelector(q)); return [c.fontSize, c.fontWeight] }
				return { title: st('[data-knorke-timeview-title]'), date: st('.knorke-timeview__evdate') }
			}, want[0])
			t.check(font.title[0] === '15px' && Number(font.title[1]) >= 700 && font.date[0] === '13px', '[C] (2) Titel 15 fett, Datum 13', font)
			t.check(!rows.find((r) => r.id === wall)?.compact, '[C] (2) „Mauerfall“ ist keine Zeile')
			const strip = await pp.evaluate(() => {
				const lens = [...document.querySelectorAll('[data-knorke-timeview-lens]')]
				const bg = lens.length ? getComputedStyle(lens[0], '::before').backgroundColor : ''
				return {
					n: lens.length, bg,
					name: [...document.querySelectorAll('[data-knorke-timeview-lensname]')].map((e) => e.textContent.trim()),
					months: [...document.querySelectorAll('[data-knorke-timeview-month]')].map((e) => e.textContent.trim()),
				}
			})
			t.check(strip.n >= 11 && strip.bg !== '' && strip.bg !== 'rgba(0, 0, 0, 0)', '[C] (2) die Zeilen der Lupe liegen auf einem grauen Streifen', strip)
			t.check(strip.name.length === 1 && strip.name[0] === 'Magnifier · months', '[C] (2) der Streifen heißt „Magnifier · months“', strip.name)
			t.check(strip.months[0] === 'May 1989' && strip.months.length >= 6, '[C] (2) links Monate statt Jahre, zuerst „May 1989“', strip.months)

			t.step('(3) Bildkarte, keine Waagrechte')
			const card = pp.locator(`[data-knorke-timeview-event="${wall}"]`)
			t.check(await card.locator('img').count() === 1, '[C] (3) „Mauerfall“ zeigt sein Bild')
			const sw = await pp.evaluate(() => {
				const v = document.querySelector('[data-knorke-timeview]')
				return { page: document.scrollingElement.scrollWidth, view: v.scrollWidth, client: v.clientWidth }
			})
			t.check(sw.page <= PHONE.width && sw.view <= sw.client, '[C] (3) keine waagrechte Scrollleiste', sw)
			t.check(compact.every((r) => r.x >= 0 && r.x + r.w <= PHONE.width + 0.5), '[C] (3) jede Zeile innerhalb von 390 px', compact.map((r) => [r.x, r.w]))

			t.step('(4) Tipp auf eine Zeile')
			const row = pp.locator(`[data-knorke-timeview-event="${want[0]}"]`)
			await row.evaluate((el) => el.scrollIntoView({ block: 'center' }))
			await sleep(200)
			const rb = await row.boundingBox()
			await fingerTap(cdp, { x: rb.x + rb.width / 2, y: rb.y + rb.height / 2 })
			const sheet0 = pp.locator(`[data-knorke-timeview-sheet="${want[0]}"]`)
			t.check(await until(() => sheet0.count(), { timeout: 3000 }), '[C] (4) das Blatt der Zeile ist offen', await pp.evaluate(([x, y]) => { const el = document.elementFromPoint(x, y); return { rb: null, hit: el?.outerHTML?.slice(0, 200), sheets: [...document.querySelectorAll('[data-knorke-timeview-sheet]')].map((s) => s.getAttribute('data-knorke-timeview-sheet')) } }, [rb.x + rb.width / 2, rb.y + rb.height / 2]).then((d) => ({ ...d, rb })))
			await pp.keyboard.press('Escape')
			t.check(await until(async () => (await sheet0.count()) === 0, { timeout: 3000 }), '[C] (4) Esc schließt das Blatt')

			t.step('(5) Tipp auf „Mauerfall“: die Quelle')
			await card.evaluate((el) => el.scrollIntoView({ block: 'center' }))
			await sleep(200)
			const cb = await card.boundingBox()
			await fingerTap(cdp, { x: cb.x + cb.width / 2, y: cb.y + Math.min(cb.height / 2, 40) })
			const sheet = pp.locator(`[data-knorke-timeview-sheet="${wall}"]`)
			t.must(await until(() => sheet.count(), { timeout: 3000 }), '[C] (5) das Blatt ist offen')
			t.check(((await sheet.locator('[data-knorke-timeview-sheet-src]').textContent()) ?? '').includes('Bundesarchiv'), '[C] (5) die Quelle des Fotos')
			await pp.keyboard.press('Escape')

			t.step('(6) Ansehen sendet nichts')
			await settle([pp])
			const srv = await serverMap('alice', board)
			t.check(srv.size === srv0.size && srv.get(built.id)?.data?.ch?.scale === 'lens', '[B] (6) unverändert beim Server', srv.size)

			t.step('(7) „Herbst 1989“: der Name eines Zeitraums an einer kompakten Zeile bleibt sichtbar')
			const hbSpec = JSON.parse(fs.readFileSync(SNAPSHOT, 'utf8')).boards.find((b) => b.title === 'Herbst 1989')
			const hbBoard = await world.board('E118 Herbst 1989')
			const hb = freshIds(hbSpec)
			hb.ops.find((o) => o.id === hb.id).p.data.ch.scale = 'lens'
			const hbRes = await seedOps('alice', hbBoard, hb.ops)
			t.must(Array.isArray(hbRes) && hbRes.every((r) => r === 'ok'), '[D] (7) „Herbst 1989“ gesät', (hbRes ?? []).filter((r) => r !== 'ok').slice(0, 3))
			const hf = (await serverMap('alice', hbBoard)).get(hb.id)
			await storeCamera(pp, hbBoard, { x: hf.x + 100, y: hf.y + hf.h / 2 - PHONE.height / 2 / scale, scale })
			await openBoard(p, hbBoard)
			const cdp2 = await p.ctx.newCDPSession(pp)
			const at2 = await K.w2s(pp, hf.x + 300, hf.y + hf.h / 2)
			t.must(at2.x > 0 && at2.x < PHONE.width && at2.y > 120 && at2.y < PHONE.height - 80, '[D] (7) der Zeitstrahl ist zu sehen', at2)
			await fingerTap(cdp2, at2)
			t.must(await until(() => pp.locator(`${VIEW}[data-knorke-timeview=vertical][data-knorke-timeview-id="${hb.id}"]`).count(), { timeout: 5000 }), '[C] (7) die senkrechte Ansicht')
			const names = pp.locator('.knorke-timeview__row--bandstart .knorke-timeview__bandname')
			const nNames = await names.count()
			t.check(nNames >= 1, '[D] (7) ein Zeitraum beginnt an einer kompakten Zeile', nNames)
			for (let k = 0; k < nNames; k++) {
				const el = names.nth(k)
				await el.evaluate((e) => e.scrollIntoView({ block: 'center' }))
				await sleep(150)
				const v = await el.evaluate((e) => {
					const r = e.getBoundingClientRect()
					const li = e.closest('li').getBoundingClientRect()
					const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
					const hits = (q) => q.x < r.x + r.width && r.x < q.x + q.width && q.y < r.y + r.height && r.y < q.y + q.height
					const labels = [...document.querySelectorAll('.knorke-timeview__year, [data-knorke-timeview-lensname]')].map((y) => y.getBoundingClientRect()).filter(hits).length
					return { whole: e.scrollWidth <= e.clientWidth, text: e.textContent.trim(), inRow: r.bottom <= li.bottom + 0.5 && r.top >= li.top - 0.5, top: e.contains(hit), labels, h: r.height }
				})
				t.check(v.inRow && v.top && v.whole && v.labels === 0 && v.h <= 20, `[C] (7) „${v.text}“ ganz zu sehen, in seiner Zeile, obenauf, einzeilig, über keinem Jahr, Monat oder Lupennamen`, v)
			}
		} finally {
			await world.drop(p)
		}
	},
}

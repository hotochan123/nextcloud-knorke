/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * The key event in the vertical view keeps its pastel category colour in
 * both themes (factory job 555).
 *
 * E119 alice on a board of her own with "Deutsche Geschichte seit 1945" of
 * dev/e2e/fixtures/boards6b.json (fresh ids):
 *   (1) a phone 390 × 844 in the dark theme (finger): a tap on the
 *       chronology opens its vertical view; the key event ("big" card) shows
 *       the light tone of its category as background, its title and date in
 *       #191b1d, contrast at least 4.5:1; the picture card keeps the theme's
 *       background, a compact row stays transparent;
 *   (2) a desktop 1440 × 900 in the light theme: the chronology selected,
 *       "Vertical" of its bar; the key event shows the same pastel (not
 *       white) and the strong tone of its category as border;
 *   (3) looking sent no op;
 *   (4) (job 581) the desktop again: Ctrl+D on an event in view makes a copy of
 *       the same date in the chronology, its card in the row beside the
 *       original's (not 20 aside on it); one Ctrl+Z takes it back.
 * Own board, no instance setting: before E09, directly after E118. Flake
 * gate: --only E119 --repeat 3.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene,
 * [C] session and UI, [B] the server, [D] a harness precondition.
 */
import { K, PHONE, DESKTOP, openBoard, until, settle, serverMap, seedOps, sleep, itemMap } from '../lib/harness.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { freshIds } from './boards6b.mjs'

const SNAPSHOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'boards6b.json')
const VIEW = '[data-knorke-timeview]'
/** (Job 581) Two cards of one row that do not overlap lie at least the narrowest card apart (src/model/chronoFrame.js COMPACT_W 140); a copy 20 aside gives 40. */
const APART = 120
const mod = process.platform === 'darwin' ? 'Meta' : 'Control'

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

/** The colours of the card of one event, its category tones resolved by the browser, and the contrast of its title. */
function cardColours(page, id) {
	return page.evaluate((evId) => {
		const el = document.querySelector(`[data-knorke-timeview-event="${evId}"]`)
		if (!el) return null
		el.scrollIntoView({ block: 'center' })
		const resolve = (v) => {
			const probe = document.createElement('div')
			probe.style.color = v
			document.body.appendChild(probe)
			const c = getComputedStyle(probe).color
			probe.remove()
			return c
		}
		const rgb = (s) => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number)
		const lum = (c) => {
			const [r, g, b] = rgb(c).map((x) => { const s = x / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 })
			return 0.2126 * r + 0.7152 * g + 0.0722 * b
		}
		const cs = getComputedStyle(el)
		const title = getComputedStyle(el.querySelector('[data-knorke-timeview-title]')).color
		const date = el.querySelector('.knorke-timeview__evdate')
		const [a, b] = [lum(cs.backgroundColor), lum(title)].sort((x, y) => y - x)
		return {
			bg: cs.backgroundColor,
			border: cs.borderTopColor,
			light: resolve(el.style.getPropertyValue('--knorke-ev-light').trim()),
			strong: resolve(el.style.getPropertyValue('--knorke-ev-strong').trim()),
			title,
			date: date ? getComputedStyle(date).color : null,
			contrast: Math.round(((a + 0.05) / (b + 0.05)) * 100) / 100,
			main: resolve('var(--color-main-background)'),
		}
	}, id)
}

export const E119 = {
	id: 'E119',
	title: 'Schlüsselereignis senkrecht in seiner Kategoriefarbe (Job 555): „Deutsche Geschichte“ auf dem Telefon im dunklen Theme Pastell mit dunklem Text (Kontrast ≥ 4.5), am Desktop im hellen Theme Pastell statt Weiß mit Rand in der kräftigen Farbe; Bildkarte und kompakte Zeile unverändert',
	async run(t, world) {
		const spec = JSON.parse(fs.readFileSync(SNAPSHOT, 'utf8')).boards.find((b) => b.title.startsWith('Deutsche'))
		const board = await world.board('E119 Schlüsselereignis')
		const built = freshIds(spec)
		const res = await seedOps('alice', board, built.ops)
		t.must(Array.isArray(res) && res.length === built.ops.length && res.every((r) => r === 'ok'), '[D] „Deutsche Geschichte“ gesät', (res ?? []).filter((r) => r !== 'ok').slice(0, 3))
		const srv0 = await serverMap('alice', board)
		const f = srv0.get(built.id)
		const events = [...srv0.values()].filter((i) => i.data?.kind === 'chEvent')
		const big = events.find((i) => i.data.evKind === 'big')?.id
		const pic = events.find((i) => i.data.evKind === 'image')?.id
		t.must(f && big && pic, '[D] der Zeitstrahl mit einem Schlüsselereignis und einer Bildkarte', { f: !!f, big, pic })

		const p = await world.actor('alice-phone-dark-555', { user: 'alice', touch: true, viewport: PHONE, colorScheme: 'dark' })
		const d = await world.actor('alice-desktop-light-555', { user: 'alice', viewport: DESKTOP, colorScheme: 'light' })
		try {
			t.step('(1) Telefon, dunkles Theme')
			const pp = p.page
			const scale = 0.4
			await storeCamera(pp, board, { x: f.x + 200, y: f.y + f.h / 2 - PHONE.height / 2 / scale, scale })
			await openBoard(p, board)
			const cdp = await p.ctx.newCDPSession(pp)
			const at = await K.w2s(pp, f.x + 400, f.y + f.h / 2)
			t.must(at.x > 0 && at.x < PHONE.width && at.y > 120 && at.y < PHONE.height - 80, '[D] (1) der Zeitstrahl ist zu sehen', at)
			await fingerTap(cdp, at)
			t.must(await until(() => pp.locator(`${VIEW}[data-knorke-timeview=vertical][data-knorke-timeview-id="${built.id}"]`).count(), { timeout: 5000 }), '[C] (1) die senkrechte Ansicht')
			const dark = await cardColours(pp, big)
			t.must(dark !== null, '[C] (1) das Schlüsselereignis ist eine Karte')
			t.check(dark.main !== 'rgb(255, 255, 255)', '[D] (1) das dunkle Theme ist an', dark.main)
			t.check(dark.bg === dark.light && dark.bg !== dark.main, '[C] (1) Hintergrund = Pastell seiner Kategorie', dark)
			t.check(dark.title === 'rgb(25, 27, 29)' && dark.date === 'rgb(25, 27, 29)', '[C] (1) Titel und Datum dunkel', dark)
			t.check(dark.contrast >= 4.5, '[C] (1) Kontrast mindestens 4.5:1', dark.contrast)
			const picDark = await cardColours(pp, pic)
			t.check(picDark !== null && picDark.bg === picDark.main, '[C] (1) die Bildkarte behält den Hintergrund des Themes', picDark)
			const compactBg = await pp.evaluate(() => {
				const el = document.querySelector('[data-knorke-timeview-compact]')
				return el ? getComputedStyle(el).backgroundColor : null
			})
			t.check(compactBg === null || compactBg === 'rgba(0, 0, 0, 0)', '[C] (1) eine kompakte Zeile bleibt durchsichtig', compactBg)

			t.step('(2) Desktop, helles Theme')
			const pd = d.page
			await storeCamera(pd, board, { x: f.x - 200, y: f.y - 100, scale: 0.5 })
			await openBoard(d, board)
			// a free spot of the frame near its bottom edge (F11); the first one without an event under it
			let chosen = false
			for (const wx of [300, 700, 1100, 1500]) {
				const s = await K.w2s(pd, f.x + wx, f.y + f.h - 20)
				await pd.mouse.click(s.x, s.y)
				chosen = await until(async () => JSON.stringify(await K.selection(pd)) === JSON.stringify([built.id]), { timeout: 1500 })
				if (chosen) break
				await pd.keyboard.press('Escape')
			}
			t.must(chosen, '[S] (2) der Zeitstrahl ist gewählt', await K.selection(pd))
			await pd.locator('[data-knorke-section=chrono]').first().click({ timeout: 3000 })
			await pd.locator('[data-knorke-action=ch-vertical]').first().click({ timeout: 3000 })
			t.must(await until(() => pd.locator(`${VIEW}[data-knorke-timeview=vertical]`).count(), { timeout: 5000 }), '[C] (2) die senkrechte Ansicht')
			const light = await cardColours(pd, big)
			t.must(light !== null, '[C] (2) das Schlüsselereignis ist eine Karte')
			t.check(light.bg === light.light && light.bg !== 'rgb(255, 255, 255)', '[C] (2) Pastell statt Weiß', light)
			t.check(light.border === light.strong, '[C] (2) Rand in der kräftigen Farbe der Kategorie', light)
			t.check(light.title === 'rgb(25, 27, 29)' && light.contrast >= 4.5, '[C] (2) Titel dunkel, Kontrast mindestens 4.5:1', light)
			await pd.keyboard.press('Escape')

			t.step('(3) Ansehen sendet nichts')
			await settle([pp, pd])
			const srv = await serverMap('alice', board)
			t.check(srv.size === srv0.size, '[B] (3) unverändert beim Server', srv.size)

			t.step('(4) Strg+D auf ein Ereignis (Job 581)')
			// the vertical view of step (2) is closed first: it would take the clicks
			let shut = false
			for (let n = 0; n < 3 && !shut; n++) {
				shut = await until(async () => (await pd.locator(VIEW).count()) === 0, { timeout: 1500 })
				if (!shut) await pd.keyboard.press('Escape')
			}
			t.must(shut, '[D] (4) die senkrechte Ansicht ist zu')
			await pd.keyboard.press('Escape')
			await settle([pd])
			const m0 = await itemMap(pd)
			// an event whose whole box is on the screen (the line is longer than the window): a key event when there is one
			const fa0 = m0.get(built.id)
			const seen = []
			for (const it of m0.values()) {
				if (it.data?.kind !== 'chEvent' || it.parent !== built.id) continue
				const a = await K.w2s(pd, fa0.x + it.x, fa0.y + it.y)
				const b = await K.w2s(pd, fa0.x + it.x + it.w, fa0.y + it.y + it.h)
				if (a.x > 80 && b.x < DESKTOP.width - 80 && a.y > 140 && b.y < DESKTOP.height - 80) seen.push(it)
			}
			const b0 = seen.find((it) => it.data.evKind === 'big') ?? seen[0]
			t.must(b0, '[D] (4) ein Ereignis liegt ganz im Fenster', seen.length)
			const tgt = b0.id
			const fa = m0.get(built.id)
			// its card lies at the top of its box (below the line: at its bottom), somewhere along it; other cards may lie over the rest
			let picked = false
			const tried = []
			for (const dy of [30, 12, 55]) {
				for (let fx = 15; fx < b0.w && !picked; fx += 30) {
					const s = await K.w2s(pd, fa.x + b0.x + fx, fa.y + (b0.data.side === 'below' ? b0.y + b0.h - dy : b0.y + dy))
					await pd.mouse.click(s.x, s.y)
					picked = await until(async () => JSON.stringify(await K.selection(pd)) === JSON.stringify([tgt]), { timeout: 600 })
					if (picked) break
					const hit = (await K.selection(pd))?.[0] ?? null
					tried.push([fx, dy, hit === built.id ? 'frame' : m0.get(hit)?.data?.text ?? hit])
					await pd.keyboard.press('Escape')
					await settle([pd])
				}
				if (picked) break
			}
			t.must(picked, '[S] (4) das Ereignis ist gewählt', { box: [b0.x, b0.y, b0.w, b0.h, b0.data.side], cam: await K.camera?.(pd), tried: tried.slice(0, 20) })
			const had = new Set(m0.keys())
			await pd.keyboard.press(`${mod}+d`)
			const dup = await until(async () => [...(await itemMap(pd)).values()].find((i) => !had.has(i.id) && i.data?.kind === 'chEvent') ?? null, { timeout: 3000 })
			t.must(dup, '[S] (4) Strg+D legt eine Kopie an')
			await settle([pd])
			const m1 = await itemMap(pd)
			const bo = m1.get(tgt)
			const bd = m1.get(dup.id)
			t.check(bd.parent === built.id && bd.data.at === bo.data.at && bd.data.text === bo.data.text, '[C] (4) im Zeitstrahl, mit Datum und Namen des Originals', bd)
			// two cards in one row that do not overlap: the ends of their boxes (card, stem, point) lie a card apart
			const apart = Math.abs(bd.x - bo.x) + Math.abs(bd.x + bd.w - bo.x - bo.w)
			t.check(bd.data.side === bo.data.side && bd.y === bo.y && apart >= APART, '[C] (4) die Karte der Kopie liegt in der Reihe neben der des Originals, nicht 20 versetzt auf ihr', { bo: [bo.x, bo.y, bo.w], bd: [bd.x, bd.y, bd.w], apart })
			t.check((await serverMap('alice', board)).get(dup.id)?.parent === built.id, '[B] (4) beim Server ein Kind des Zeitstrahls')
			await pd.keyboard.press(`${mod}+z`)
			t.check(await until(async () => !(await itemMap(pd)).has(dup.id), { timeout: 3000 }), '[C] (4) ein Undo nimmt die Kopie zurück')
			await settle([pd])
			t.check((await serverMap('alice', board)).size === srv0.size, '[B] (4) beim Server wieder wie vorher')
		} finally {
			await world.drop(p)
			await world.drop(d)
		}
	},
}

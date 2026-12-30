/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Tablets edit with the finger, phones view and vote (factory job 653,
 * src/util/device.js isViewOnlyDevice: a touch device without a fine pointer
 * whose screen's shorter side is at least TABLET_MIN_SIDE = 600 CSS px edits).
 *
 * E132 on a board of alice's own, Chromium touch contexts without a fine
 * pointer (Playwright's screen equals the viewport):
 *   (1) tablet upright 820 × 1180, light: mode edit, no device banner, the
 *       toolbar shows; the finger taps the note tool and the canvas: one new
 *       note, Esc-free (a tap beside ends the editor); the finger drags it:
 *       its x/y change at the server;
 *   (2) tablet landscape 1180 × 820, dark: mode edit, a tap with the note
 *       tool puts one more note;
 *   (3) phone 390 × 844, dark: mode view, no toolbar, the banner
 *       device_vote "On this device you can view and vote. Editing works on
 *       a computer." (stage 3);
 *   (4) the tablet again, upright, panned away from the notes: alice starts
 *       a vote over the notes (route 22): the tablet switches to vote and
 *       its camera fits the voting area (SPEC-M1 §6.5.5), every note fully in
 *       view and at least 44 px, the bar's switch "Edit" at least 44 × 44 px;
 *       the vote ends through route 23.
 * Screenshots of each step land in the run's output folder (E132-*.png).
 * Own board, no instance setting: before E09, directly after E131. Flake
 * gate: --only E132 --repeat 3.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene,
 * [C] session and UI, [B] the server, [D] a harness precondition.
 */
import { K, PHONE, TABLET, api, put, ulid, seedOps, serverMap, itemMap, openBoard, until, sleep } from '../lib/harness.mjs'
import { cdpTap, cdpDrag, freeRect, tapTool, editorVisible } from './touch.mjs'

/** Step (1): what the finger's note gets (the user's words of the spec's Nutzerweg 1). */
export const E132_TEXT = 'Idee Kaffeeküche'
export const E132_DEVICE_TEXT = 'On this device you can view and vote. Editing works on a computer.'

/** A screenshot into the run's output folder (KD_E2E_OUT), E132-<name>.png. */
async function shot(page, name) {
	const dir = process.env.KD_E2E_OUT
	if (dir) await page.screenshot({ path: `${dir}/E132-${name}.png` }).catch(() => {})
}

/** Device facts of the page: fine/coarse pointer, screen, mode. */
async function device(page) {
	const env = await page.evaluate(() => ({
		fine: window.matchMedia('(any-pointer: fine)').matches,
		coarse: window.matchMedia('(any-pointer: coarse)').matches,
		screen: [window.screen.width, window.screen.height],
	}))
	const st = await K.state(page)
	return { ...env, uiMode: st.uiMode, viewOnly: st.viewOnly }
}

/** The finger taps the note tool and a free spot: the id of the one new note, or null. */
async function fingerNote(t, page, cdp, label, text = null) {
	t.must(await tapTool(page, 'sticky'), `[C] ${label} Notiz-Werkzeug per Fingertipp gewählt (aria-pressed)`)
	const spot = await freeRect(page, 60, 60)
	t.must(spot, `[D] ${label} freie Stelle auf der Leinwand`)
	const before = await itemMap(page)
	await cdpTap(cdp, spot.x + 30, spot.y + 30)
	const fresh = await until(async () => {
		const f = [...(await itemMap(page)).values()].filter((it) => !before.has(it.id))
		return f.length ? f : null
	}, { timeout: 5000 })
	t.check(Array.isArray(fresh) && fresh.length === 1 && fresh[0].t === 'sticky', `[S] ${label} ein Fingertipp legt genau eine Notiz an`, fresh)
	if (!Array.isArray(fresh) || fresh.length !== 1) return null
	if (await until(() => editorVisible(page), { timeout: 3000 })) {
		if (text) {
			await page.keyboard.type(text, { delay: 5 })
			await shot(page, `${label.replace(/\W/g, '')}-typing`)
		}
		const off = await freeRect(page, 40, 40)
		t.must(off, `[D] ${label} freie Stelle neben dem Editor`)
		await cdpTap(cdp, off.x + 20, off.y + 20)
		t.check(await until(async () => !(await editorVisible(page)), { timeout: 3000 }), `[C] ${label} ein Tipp daneben beendet den Editor`)
	}
	if (text) t.check(await until(async () => (await itemMap(page)).get(fresh[0].id)?.data?.text === text, { timeout: 5000 }), `[C] ${label} der getippte Text steht in der Notiz`, (await itemMap(page)).get(fresh[0].id)?.data)
	return fresh[0].id
}

export const E132 = {
	id: 'E132',
	title: 'Tablets bearbeiten mit dem Finger (Job 653): Tablet hoch und quer ohne Stift im Modus edit, Notiz per Fingertipp, Ziehen mit dem Finger; Handy 390 × 844 bleibt beim Ansehen mit dem Geräte-Hinweis',
	async run(t, world) {
		const board = await world.board('E132 Tablet Finger')
		const A = ulid()
		const res = await seedOps('alice', board, [put.sticky(A, { x: -300, y: -200, w: 200, h: 200, data: { text: 'Kaffeeküche' } })])
		t.must(res.every((x) => x === 'ok'), '[B] Vorbedingung: eine Notiz auf dem Board', res)

		t.step('(1) Tablet hochkant 820 × 1180, hell, nur Finger')
		const tab = await world.actor('alice-tablet-653', { user: 'alice', touch: true, viewport: TABLET })
		try {
			await openBoard(tab, board)
			const p = tab.page
			await K.waitIdle(p, 15000)
			const d = await device(p)
			t.must(d.fine === false && d.coarse === true && Math.min(...d.screen) >= 600, '[D] Tablet meldet nur Touch, Bildschirm ≥ 600 px', d)
			t.check(d.uiMode === 'edit' && d.viewOnly === false, '[C] (1) Modus edit auf dem Tablet ohne Stift', d)
			t.check(await p.locator('[data-knorke-toolbar]').first().isVisible().catch(() => false), '[C] (1) Werkzeugleiste sichtbar')
			t.check(await p.locator('[data-knorke-banner=device_vote], [data-knorke-banner=viewonly]').count() === 0, '[C] (1) kein Geräte-Hinweis')
			const small = await p.evaluate(() => [...document.querySelectorAll('[data-knorke-toolbar] [data-knorke-tool]')].map((b) => { const r = b.getBoundingClientRect(); return { tool: b.getAttribute('data-knorke-tool'), w: Math.round(r.width), h: Math.round(r.height) } }))
			t.check(small.length >= 8 && small.every((b) => b.w >= 44 && b.h >= 44), '[C] (1) jeder Knopf der Werkzeugleiste ist für den Finger mindestens 44 × 44 px', small)
			await shot(p, '1-tablet-upright')
			const cdp = await tab.ctx.newCDPSession(p)
			const id = await fingerNote(t, p, cdp, '(1)', E132_TEXT)
			t.must(id, '[D] (1) neue Notiz vorhanden')
			await shot(p, '1-tablet-note')
			t.step('(1b) die neue Notiz mit dem Finger ziehen')
			const r = await K.rect(p, id)
			t.must(r, '[D] (1b) die Notiz ist im Bild')
			const from = { x: Math.round(r.x + r.w / 2), y: Math.round(r.y + r.h / 2) }
			const it0 = (await itemMap(p)).get(id)
			await cdpTap(cdp, from.x, from.y)
			await sleep(200)
			await cdpDrag(cdp, from, { x: from.x + 80, y: from.y + 60 }, 12)
			await K.waitIdle(p, 15000)
			const it1 = (await itemMap(p)).get(id)
			t.check(it1 && it0 && (it1.x !== it0.x || it1.y !== it0.y), '[S] (1b) das Ziehen mit dem Finger verschiebt die Notiz', { it0, it1 })
			const srv = (await serverMap('alice', board)).get(id)
			t.check(srv && it1 && srv.x === it1.x && srv.y === it1.y, '[B] (1b) die neue Lage liegt beim Server', { srv, it1 })
			await shot(p, '1-tablet-dragged')
		} finally {
			await world.drop(tab)
		}

		t.step('(2) Tablet quer 1180 × 820, dunkel')
		const wide = await world.actor('alice-tablet-653-quer', { user: 'alice', touch: true, viewport: { width: TABLET.height, height: TABLET.width }, colorScheme: 'dark' })
		try {
			await openBoard(wide, board)
			const p = wide.page
			await K.waitIdle(p, 15000)
			const d = await device(p)
			t.check(d.uiMode === 'edit' && d.viewOnly === false, '[C] (2) Modus edit auch im Querformat', d)
			const cdp = await wide.ctx.newCDPSession(p)
			t.check(!!(await fingerNote(t, p, cdp, '(2)')), '[S] (2) quer legt ein Fingertipp eine Notiz an')
			await shot(p, '2-tablet-landscape-dark')
		} finally {
			await world.drop(wide)
		}

		t.step('(3) Handy 390 × 844, dunkel: ansehen und abstimmen')
		const ph = await world.actor('alice-phone-653', { user: 'alice', touch: true, viewport: PHONE, colorScheme: 'dark' })
		try {
			await openBoard(ph, board)
			const p = ph.page
			await K.waitIdle(p, 15000)
			const d = await device(p)
			t.check(d.uiMode === 'view' && d.viewOnly === true, '[C] (3) Handy im Modus view', d)
			t.check(await p.locator('[data-knorke-toolbar]').count() === 0, '[C] (3) keine Werkzeugleiste auf dem Handy')
			const banner = p.locator('[data-knorke-banner=device_vote]').first()
			t.check(await until(() => banner.isVisible().catch(() => false), { timeout: 5000 }), '[C] (3) Geräte-Hinweis device_vote sichtbar')
			const txt = (await banner.innerText().catch(() => '')).replace(/\s+/g, ' ').trim()
			t.check(txt.includes(E132_DEVICE_TEXT), '[C] (3) der Hinweis sagt, dass Bearbeiten am Computer geht', txt)
			await shot(p, '3-phone-dark')
		} finally {
			await world.drop(ph)
		}

		t.step('(4) Tablet hochkant, weggeschwenkt: alice startet eine Abstimmung, die Kamera geht auf den Bereich')
		const tv = await world.actor('alice-tablet-653-vote', { user: 'alice', touch: true, viewport: TABLET })
		let started = false
		try {
			await openBoard(tv, board)
			const p = tv.page
			await K.waitIdle(p, 15000)
			const cdp = await tv.ctx.newCDPSession(p)
			const notes = [...(await itemMap(p)).values()].filter((it) => it.t === 'sticky').map((it) => it.id)
			t.must(notes.length >= 3, '[D] (4) Vorbedingung: drei Notizen auf dem Board', notes)
			const free = await freeRect(p, 40, 40, 24, { bottomUp: true })
			t.must(free, '[D] (4) freie Stelle zum Schwenken')
			const a = { x: free.x + 20, y: free.y + 20 }
			for (let i = 0; i < 3; i++) await cdpDrag(cdp, a, { x: a.x, y: Math.max(10, a.y - 300) }, 10)
			await sleep(300)
			const cam0 = await K.camera(p)
			const vs = await api('alice', 'POST', `/api/v1/boards/${board}/vote`, { per: 3, perItem: 1, scope: null, types: ['sticky'], minutes: null })
			started = vs.status === 200
			t.must(started, '[B] (4) Abstimmung über Route 22 gestartet', vs.text.slice(0, 200))
			t.check(await until(async () => (await K.state(p)).uiMode === 'vote', { timeout: 6000 }), '[C] (4) das Tablet wechselt in den Modus vote', await K.state(p))
			const fit = await until(async () => {
				const rects = []
				for (const id of notes) rects.push(await K.rect(p, id))
				return rects.every((r) => r && r.x >= 0 && r.y >= 0 && r.x + r.w <= TABLET.width && r.y + r.h <= TABLET.height && Math.min(r.w, r.h) >= 44) ? rects : null
			}, { timeout: 6000 })
			const cam1 = await K.camera(p)
			t.check(!!fit && JSON.stringify(cam1) !== JSON.stringify(cam0), '[S] (4) die Kamera geht auf den Bereich: jede Notiz ganz im Bild, mindestens 44 px', { fit, cam0, cam1 })
			const sw = await p.evaluate(() => { const b = document.querySelector('[data-knorke-action=vote-mode]'); if (!b) return null; const r = b.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), text: b.textContent.trim() } })
			t.check(sw && sw.text === 'Edit' && sw.w >= 44 && sw.h >= 44, '[C] (4) der Schalter „Edit“ der Abstimmungsleiste ist für den Finger mindestens 44 × 44 px', sw)
			await shot(p, '4-tablet-vote-fit')
		} finally {
			if (started) await api('alice', 'PATCH', `/api/v1/boards/${board}/vote`, { action: 'end' }).catch(() => {})
			await world.drop(tv)
		}
	},
}

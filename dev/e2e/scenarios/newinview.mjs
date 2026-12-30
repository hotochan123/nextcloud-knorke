/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Large new items land fully in view (factory job 646, src/board/placeNew.js).
 *
 * E129 on an empty board of alice's own, the view moved (camera −200, −150):
 *   (1) alice on a desktop 1440 × 900 (mouse, dark theme) picks "Insert" →
 *       "Chronology": the new chronology's box and its tab (40 above it) lie
 *       wholly in the canvas, right of the tool bar and below the top bar, and
 *       elementFromPoint at the tab's middle hits the canvas, no bar; she
 *       leaves its start card open;
 *   (2) she picks the frame tool's option "Project plan" and clicks 12 px right of
 *       the tool bar: the plan lies wholly in view the same way, and the open
 *       start card did not count as a bar (round 1 of job 646): the view stays at 100 %;
 *   (3) alice on a phone 390 × 844 with a fine pointer (a finger alone only views,
 *       util/device.js; taps by finger through CDP) taps "Insert" →
 *       "Chronology": the view zoomed out (scale below 1) and the whole
 *       chronology with its tab lies in the canvas, no bar on its tab;
 *       (job 656) its start card lies at the bottom, under the chronology:
 *       all four corners and the tab are free; then "Insert" → "Project
 *       plan" the same way, its start card open; (round 1) both pills of the
 *       chronology lie in the canvas there too, beside the tool bar;
 *   (4) (job 656) alice on a Galaxy Tab upright 924 × 1480 (touch, fine
 *       pointer) taps "Insert" → "Chronology": both end pills "‹ früher" and
 *       "später ›" lie wholly in the canvas, no bar on their outer ends (so
 *       does the chronology of step 1 on the desktop);
 *   (5) (job 656) on a second board with a large frame "Workshop" full of
 *       notes and a frame in it, alice (desktop, dark) inserts "Org chart" and
 *       "Table" from the gallery: both lie on the top level (no parent, also at
 *       the server), above the notes; she drags "Workshop" 300 px to the right:
 *       both stay where they were.
 * Screenshots of each step land in the run's output folder (E129-*.png).
 * Own board, no instance setting: before E09, directly after E128. Flake
 * gate: --only E129 --repeat 3.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene,
 * [C] session and UI, [B] the server, [D] a harness precondition.
 */
import { K, DESKTOP, PHONE, openBoard, until, idSet, itemMap, sleep, seedOps, serverMap, put, ulid } from '../lib/harness.mjs'

const TAB = 40

async function storeCamera(page, board, cam) {
	await page.evaluate(([k, v]) => localStorage.setItem(k, v), [`knorke.cam.${board}`, JSON.stringify(cam)])
}

/** A screenshot into the run's output folder (KD_E2E_OUT), E129-<name>.png. */
async function shot(page, name) {
	const dir = process.env.KD_E2E_OUT
	if (dir) await page.screenshot({ path: `${dir}/E129-${name}.png` }).catch(() => {})
}

/** A finger tap through CDP. */
async function fingerTap(cdp, p) {
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y }] })
	await sleep(40)
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
	await sleep(120)
}

/** The new frame's id (appears after the action). */
async function newFrame(page, before) {
	return until(async () => {
		for (const [k, it] of await itemMap(page)) if (!before.has(k) && it.t === 'frame') return k
		return null
	}, { timeout: 4000 })
}

/**
 * Where the item and its tab lie on screen, and what covers the tab's middle and the box's corners.
 *
 * @return {Promise<object>} box (page px), tab, the tool bar's right edge, the top bar's bottom, hits
 */
async function placeOf(page, id) {
	const r = await K.rect(page, id)
	const cam = await K.camera(page)
	const s = cam?.scale ?? 1
	return page.evaluate(([r, tab]) => {
		const host = document.querySelector('canvas')?.closest('[data-knorke-canvas], .konvajs-content')?.getBoundingClientRect() ??
			document.querySelector('canvas').getBoundingClientRect()
		const top = { x: r.x, y: r.y - tab, w: r.w, h: tab }
		const onCanvas = (x, y) => {
			const e = document.elementFromPoint(x, y)
			return e !== null && e.tagName === 'CANVAS'
		}
		const bar = (sel) => [...document.querySelectorAll(sel)].map((e) => e.getBoundingClientRect()).find((b) => b.width > 0 && b.height > 0) ?? null
		const tool = bar('.knorke-toolbar, [data-knorke-toolbar]')
		const head = bar('[data-knorke-bar=top]')
		const pts = [[top.x + top.w / 2, top.y + top.h / 2], [r.x + 4, top.y + 4], [r.x + r.w - 4, top.y + 4], [r.x + 4, r.y + r.h - 4], [r.x + r.w - 4, r.y + r.h - 4]]
		return {
			box: r, tab: top, view: { w: innerWidth, h: innerHeight }, host: { x: host.left, y: host.top, w: host.width, h: host.height },
			inView: top.x >= 0 && top.y >= 0 && r.x + r.w <= innerWidth && r.y + r.h <= innerHeight,
			tabFree: onCanvas(pts[0][0], pts[0][1]),
			cornersFree: pts.map(([x, y]) => onCanvas(x, y)),
			toolRight: tool ? tool.right : null, toolTop: tool ? tool.top : null, headBottom: head ? head.bottom : null,
		}
	}, [r, TAB * s])
}

/**
 * (Job 656) The outer ends of a selected chronology's end pills (chronoEdit.endPills: bold 13 px label, 12 px padding
 * each side, 8 px gap to the frame), measured with the page's canvas, and whether the canvas shows there.
 *
 * @return {Promise<object>} left and right outer x, the canvas's edges, free at both ends
 */
async function pillsOf(page, box) {
	return page.evaluate((r) => {
		const host = document.querySelector('canvas').getBoundingClientRect()
		const c = document.createElement('canvas').getContext('2d')
		c.font = 'bold 13px ' + getComputedStyle(document.body).fontFamily
		const w = (txt) => c.measureText(txt).width + 24 + 8
		const lang = document.documentElement.lang || ''
		const de = lang.startsWith('de')
		const L = r.x - w(de ? '‹ früher' : '‹ earlier')
		const R = r.x + r.w + w(de ? 'später ›' : 'later ›')
		const y = r.y + r.h / 2
		const onCanvas = (x) => document.elementFromPoint(x, y)?.tagName === 'CANVAS'
		return { L, R, host: { left: host.left, right: host.right }, inside: L >= host.left && R <= host.right, free: onCanvas(L + 2) && onCanvas(R - 2), lang }
	}, box)
}

export const E129 = {
	id: 'E129',
	title: 'Neue große Objekte landen ganz im Blick (Job 646): Chronologie aus „Einfügen“ und Projektplan per Klick neben der Werkzeugleiste am Desktop, Chronologie am Handy mit Herauszoomen',
	async run(t, world) {
		const board = await world.board('E129 Im Blick')
		const a = await world.actor('alice-inview', { user: 'alice', viewport: DESKTOP, colorScheme: 'dark' })
		const pa = a.page
		try {
			t.step('(1) Desktop, dunkel: Einfügen → Chronologie')
			await storeCamera(pa, board, { x: -200, y: -150, scale: 1 })
			await openBoard(a, board)
			let before = await idSet(pa)
			await pa.locator('[data-knorke-tool=insert]').first().click({ timeout: 3000 })
			await pa.locator('[data-knorke-insert=chrono]').first().click({ timeout: 3000 })
			const C = await newFrame(pa, before)
			t.must(C, '[C] (1) eine neue Chronologie')
			await sleep(300)
			const c = await placeOf(pa, C)
			await shot(pa, '1-desktop-chrono')
			t.check(c.inView && c.tabFree && c.cornersFree.every(Boolean), '[C] (1) Kasten und Reiter ganz im Bild, keine Leiste darauf', c)
			t.check(c.toolRight === null || c.box.x >= c.toolRight, '[C] (1) rechts der Werkzeugleiste', c)
			t.check(c.headBottom === null || c.tab.y >= c.headBottom, '[C] (1) unter der Kopfleiste', c)
			t.check((await K.camera(pa)).scale === 1, '[C] (1) passt: kein Zoom', await K.camera(pa))
			const pl1 = await pillsOf(pa, c.box)
			t.check(pl1.inside && pl1.free, '[C] (1) beide Schilder der Chronologie ganz im Bild (Job 656)', pl1)
			t.must(await pa.locator('[data-knorke-start-card]').count() > 0, '[D] (1) die Startkarte ist offen')

			t.step('(2) Desktop: Projektplan per Klick dicht neben der Werkzeugleiste')
			before = await idSet(pa)
			await pa.locator('[data-knorke-tool=frame]').first().click({ button: 'right', timeout: 3000 })
			await pa.locator('[data-knorke-tool-option=timeline]').first().click({ timeout: 3000 })
			const tb = await pa.evaluate(() => {
				const b = [...document.querySelectorAll('.knorke-toolbar, [data-knorke-toolbar]')].map((e) => e.getBoundingClientRect()).find((r) => r.width > 0)
				return b ? { right: b.right, mid: b.top + b.height / 2 } : null
			})
			t.must(tb, '[D] (2) die Werkzeugleiste ist da')
			await pa.mouse.click(tb.right + 12, tb.mid)
			const P = await newFrame(pa, before)
			t.must(P, '[C] (2) ein neuer Projektplan')
			await sleep(300)
			const p = await placeOf(pa, P)
			await shot(pa, '2-desktop-plan')
			t.check(p.inView && p.tabFree && p.cornersFree.every(Boolean), '[C] (2) Kasten und Reiter ganz im Bild, keine Leiste darauf', p)
			t.check(p.box.x >= tb.right, '[C] (2) rechts der Werkzeugleiste', p)
			t.check((await K.camera(pa)).scale === 1, '[C] (2) die offene Startkarte zählt nicht als Leiste: kein Zoom', await K.camera(pa))
		} finally {
			await world.drop(a)
		}

		const b = await world.actor('alice-inview-phone', { user: 'alice', touch: true, fine: true, viewport: PHONE })
		const pb = b.page
		try {
			t.step('(3) Handy, Finger: Einfügen → Chronologie')
			await storeCamera(pb, board, { x: -100, y: -100, scale: 1 })
			await openBoard(b, board)
			const cdp = await b.ctx.newCDPSession(pb)
			const before = await idSet(pb)
			const tap = async (sel) => {
				const r = await pb.locator(sel).first().boundingBox({ timeout: 3000 })
				t.must(r, '[D] (3) ' + sel + ' ist zu sehen')
				await fingerTap(cdp, { x: r.x + r.width / 2, y: r.y + r.height / 2 })
			}
			await tap('[data-knorke-tool=insert]')
			await tap('[data-knorke-insert=chrono]')
			const C = await newFrame(pb, before)
			t.must(C, '[C] (3) eine neue Chronologie')
			await sleep(400)
			const c = await placeOf(pb, C)
			const cam = await K.camera(pb)
			await shot(pb, '3-phone-chrono')
			t.check(cam.scale < 1, '[C] (3) herausgezoomt', cam)
			t.check(c.inView && c.tabFree, '[C] (3) die ganze Chronologie mit Reiter im Bild, keine Leiste auf dem Reiter', c)
			const card = async () => pb.locator('[data-knorke-start-card]').first().boundingBox().catch(() => null)
			const k3 = await card()
			t.must(k3, '[D] (3) die Startkarte ist offen')
			t.check(c.cornersFree.every(Boolean) && k3.y >= c.box.y + c.box.h, '[C] (3) die Startkarte liegt unter der Chronologie, alle Ecken frei (Job 656)', { c, k3 })
			t.check(k3.y + k3.height <= PHONE.height, '[C] (3) die Startkarte ganz im Bild', k3)
			const pl3 = await pillsOf(pb, c.box)
			t.check(pl3.inside && pl3.free, '[C] (3) beide Schilder auch am Handy ganz im Bild, keine Leiste darauf (Job 656, Runde 1)', pl3)
			const tool3 = await pb.evaluate(() => [...document.querySelectorAll('.knorke-toolbar, [data-knorke-toolbar]')].map((e) => e.getBoundingClientRect()).find((r) => r.width > 0) ?? null)
			t.check(!tool3 || k3.x >= tool3.right || k3.y >= tool3.bottom, '[C] (3) die Startkarte liegt auf keiner Leiste (Job 656)', { k3, tool3 })

			t.step('(3b) Handy, Finger: Einfügen → Projektplan')
			const before2 = await idSet(pb)
			await tap('[data-knorke-tool=insert]')
			await tap('[data-knorke-insert=plan]')
			const P = await newFrame(pb, before2)
			t.must(P, '[C] (3b) ein neuer Projektplan')
			await sleep(400)
			const p = await placeOf(pb, P)
			const k4 = await card()
			await shot(pb, '3b-phone-plan')
			t.check(p.inView && p.tabFree && p.cornersFree.every(Boolean), '[C] (3b) der ganze Projektplan mit Reiter im Bild, nichts darauf (Job 656)', { p, k4 })
			t.check(k4 && k4.y >= p.box.y + p.box.h, '[C] (3b) die Startkarte liegt unter dem Plan', { p, k4 })
		} finally {
			await world.drop(b)
		}

		const board2 = await world.board('E129 Voller Rahmen')
		const [BIG, INNER] = [ulid(), ulid()]
		const notes = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => put.sticky(ulid(), { x: 100 + (k % 4) * 260, y: 120 + Math.floor(k / 4) * 260, parent: BIG, data: { text: 'Idee ' + (k + 1) } }))
		const res = await seedOps('alice', board2, [
			put.frame(BIG, { x: 0, y: 0, w: 2400, h: 1600, data: { title: 'Workshop' } }),
			put.frame(INNER, { x: 300, y: 300, w: 900, h: 500, parent: BIG, data: { title: 'Gruppe' } }),
			...notes,
		])
		t.must(res.every((x) => x === 'ok'), '[B] (5) Vorbedingung: Rahmen „Workshop“ mit Notizen und innerem Rahmen', res)
		const d = await world.actor('alice-inview-full', { user: 'alice', viewport: DESKTOP, colorScheme: 'dark' })
		const pd = d.page
		try {
			t.step('(5) Desktop, dunkel: Organigramm und Tabelle aus „Einfügen“ über einem vollen Rahmen, dann den Rahmen verschieben')
			await storeCamera(pd, board2, { x: -200, y: -200, scale: 1 })
			await openBoard(d, board2)
			const made = []
			for (const key of ['org', 'table']) {
				const before = await idSet(pd)
				await pd.locator('[data-knorke-tool=insert]').first().click({ timeout: 3000 })
				await pd.locator('[data-knorke-insert=' + key + ']').first().click({ timeout: 3000 })
				const id = await until(async () => {
					for (const [k, it] of await itemMap(pd)) if (!before.has(k) && (it.t === 'mindmap' || it.t === 'table')) return k
					return null
				}, { timeout: 4000 })
				t.must(id, '[C] (5) ein neues Objekt ' + key)
				made.push(id)
				await pd.keyboard.press('Escape')
				await sleep(200)
			}
			await sleep(800)
			const srv = await serverMap('alice', board2)
			t.check(made.every((id) => srv.get(id) && (srv.get(id).parent ?? null) === null), '[B] (5) beide auf oberster Ebene, in keinem Rahmen', made.map((id) => srv.get(id)?.parent))
			await shot(pd, '5-desktop-full-frame')
			const at = async () => { const m = await itemMap(pd); return made.map((id) => [m.get(id)?.x, m.get(id)?.y]) }
			const was = await at()
			const bigWas = (await itemMap(pd)).get(BIG)?.x
			// by its tab (40 above its top-left corner)
			const r = await K.rect(pd, BIG)
			const from = { x: r.x + 30, y: r.y - 14 }
			await pd.mouse.click(from.x, from.y)
			await sleep(200)
			await pd.mouse.move(from.x, from.y)
			await pd.mouse.down()
			for (let i = 1; i <= 12; i++) { await pd.mouse.move(from.x + 25 * i, from.y); await sleep(16) }
			await pd.mouse.up()
			await sleep(800)
			const bigNow = (await itemMap(pd)).get(BIG)?.x
			t.must(Math.abs(bigNow - bigWas - 300) < 40, '[D] (5) „Workshop“ wurde verschoben', [bigWas, bigNow])
			t.check(JSON.stringify(await at()) === JSON.stringify(was), '[C] (5) Organigramm und Tabelle bleiben stehen', { was, now: await at() })
			await shot(pd, '5-desktop-frame-moved')
		} finally {
			await world.drop(d)
		}

		const tb = await world.actor('alice-inview-tab', { user: 'alice', touch: true, fine: true, viewport: { width: 924, height: 1480 } })
		const pt = tb.page
		try {
			t.step('(4) Galaxy Tab hochkant 924 × 1480: Einfügen → Chronologie, beide Schilder im Bild')
			await storeCamera(pt, board, { x: -300, y: 400, scale: 1 })
			await openBoard(tb, board)
			const cdp = await tb.ctx.newCDPSession(pt)
			const before = await idSet(pt)
			for (const sel of ['[data-knorke-tool=insert]', '[data-knorke-insert=chrono]']) {
				const r = await pt.locator(sel).first().boundingBox({ timeout: 3000 })
				t.must(r, '[D] (4) ' + sel + ' ist zu sehen')
				await fingerTap(cdp, { x: r.x + r.width / 2, y: r.y + r.height / 2 })
			}
			const C = await newFrame(pt, before)
			t.must(C, '[C] (4) eine neue Chronologie')
			await sleep(400)
			const c = await placeOf(pt, C)
			const pl = await pillsOf(pt, c.box)
			await shot(pt, '4-tablet-chrono')
			t.check(c.inView && c.tabFree, '[C] (4) Chronologie mit Reiter im Bild', c)
			t.check(pl.inside && pl.free, '[C] (4) „‹ früher“ und „später ›“ ganz im Bild (Job 656)', pl)
		} finally {
			await world.drop(tb)
		}
	},
}

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * New items from "Insert" avoid existing content (factory job 660, src/board/placeNew.js freeSpot).
 *
 * E134 on a board of alice's own with three notes in a row in the middle of the view (camera
 * −200, −150 at 40 %), seeded:
 *   (1) alice on a desktop 1440 × 900 (mouse, dark theme) picks "Insert" → "Chronology", then
 *       "Table", then "Project plan": no box (a frame with its tab) overlaps a note or
 *       another, none of their context bars covers a note, each lies wholly in the canvas with
 *       no bar on it, the scale stays 40 %;
 *   (2) alice on a Galaxy Tab 820 × 1180 (touch through CDP, fine pointer) taps "Insert" →
 *       "Mind map": it overlaps nothing, lies in the canvas, (round 1) its context bar, wider
 *       than it, covers no other item, the scale stays;
 *   (3) on the same board, far right, an area covered with notes (8 × 6 over the whole view,
 *       camera 5800, −150 at 100 %) alice (desktop, dark) picks "Insert" → "Table": it lies in the middle of the view
 *       on top of the notes, the scale stays 100 % (no zoom-out to find a spot).
 *   (3b) alice on the Galaxy Tab (finger) in the same full area taps "Insert" → "Mind map": it
 *       lies in the middle of the view on top, the scale stays 100 %.
 * Screenshots of each step land in the run's output folder (E134-*.png).
 * Own board, no instance setting: before E09, directly after E133. Flake
 * gate: --only E134 --repeat 3.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene,
 * [C] session and UI, [D] a harness precondition, [B] a server answer.
 */
import { K, DESKTOP, TABLET, openBoard, until, idSet, itemMap, sleep, seedOps, put, ulid } from '../lib/harness.mjs'

const TAB = 40

async function storeCamera(page, board, cam) {
	await page.evaluate(([k, v]) => localStorage.setItem(k, v), [`knorke.cam.${board}`, JSON.stringify(cam)])
}

/** A screenshot into the run's output folder (KD_E2E_OUT), E134-<name>.png. */
async function shot(page, name) {
	const dir = process.env.KD_E2E_OUT
	if (dir) await page.screenshot({ path: `${dir}/E134-${name}.png` }).catch(() => {})
}

/** A finger tap through CDP. */
async function fingerTap(cdp, p) {
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y }] })
	await sleep(40)
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
	await sleep(160)
}

/**
 * The visible context bar and the notes it covers on screen.
 *
 * @return {Promise<{bar: object|null, covered: string[]}>}
 */
async function barOver(page, ids) {
	const bar = await page.evaluate(() => {
		const r = [...document.querySelectorAll('.knorke-contextbar')].map((e) => e.getBoundingClientRect()).find((b) => b.width > 0 && b.height > 0)
		return r ? { x: r.left, y: r.top, w: r.width, h: r.height } : null
	})
	const covered = []
	for (const id of ids) {
		const r = await K.rect(page, id)
		if (bar && r && overlap(bar, r)) covered.push(id)
	}
	return { bar, covered }
}

const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

/** The world box of an item, a frame with its tab. */
const worldBox = (it) => ({ x: it.x, y: it.y - (it.t === 'frame' ? TAB : 0), w: it.w, h: it.h + (it.t === 'frame' ? TAB : 0) })

/**
 * Picks a tile of "Insert" (mouse, or a finger through cdp) and waits for the new item.
 *
 * @return {Promise<string|null>} its id
 */
async function insert(page, key, cdp = null) {
	const before = await idSet(page)
	const tap = async (sel) => {
		const el = page.locator(sel).first()
		if (!cdp) return el.click({ timeout: 3000 })
		const b = await el.boundingBox({ timeout: 3000 })
		await fingerTap(cdp, { x: b.x + b.width / 2, y: b.y + b.height / 2 })
	}
	await tap('[data-knorke-tool=insert]')
	await page.locator('[data-knorke-insert=' + key + ']').first().waitFor({ timeout: 3000 })
	await tap('[data-knorke-insert=' + key + ']')
	return until(async () => {
		for (const [k, it] of await itemMap(page)) if (!before.has(k) && it.t !== 'connector') return k
		return null
	}, { timeout: 4000 })
}

/** Where the item lies on screen: wholly in the canvas, and whether no bar covers its corners and the tab. */
async function freeOnScreen(page, id, frame) {
	const r = await K.rect(page, id)
	const s = (await K.camera(page))?.scale ?? 1
	return page.evaluate(([r, tab]) => {
		const host = document.querySelector('canvas').getBoundingClientRect()
		const top = r.y - tab
		const on = (x, y) => document.elementFromPoint(x, y)?.tagName === 'CANVAS'
		const pts = [[r.x + 4, top + 4], [r.x + r.w - 4, top + 4], [r.x + 4, r.y + r.h - 4], [r.x + r.w - 4, r.y + r.h - 4]]
		return { r, inView: r.x >= host.left && top >= host.top && r.x + r.w <= host.right && r.y + r.h <= host.bottom, free: pts.every(([x, y]) => on(x, y)) }
	}, [r, frame ? TAB * s : 0])
}

export const E134 = {
	id: 'E134',
	title: 'Neue Objekte aus „Einfügen“ weichen bestehendem Inhalt aus (Job 660): Tabelle und Chronologie neben Notizen am Desktop, Mindmap per Finger am Tablet; ist alles voll, liegt das Neue in der Mitte obenauf, ohne Herauszoomen',
	async run(t, world) {
		const board = await world.board('E134 Freie Stelle')
		// the middle of the free part at −200, −150 and 40 % lies near (1675, 1050)
		const notes = [0, 1, 2].map((k) => put.sticky(ulid(), { x: 1335 + k * 240, y: 950, data: { text: 'Idee ' + (k + 1) } }))
		const res = await seedOps('alice', board, notes)
		t.must(res.every((x) => x === 'ok'), '[B] Vorbedingung: drei Notizen in der Mitte', res)
		const cam0 = { x: -200, y: -150, scale: 0.4 }

		const a = await world.actor('alice-free', { user: 'alice', viewport: DESKTOP, colorScheme: 'dark' })
		const pa = a.page
		const made = []
		try {
			t.step('(1) Desktop, dunkel: Einfügen → Chronologie, → Tabelle, → Projektplan neben den Notizen')
			await storeCamera(pa, board, cam0)
			await openBoard(a, board)
			await sleep(300)
			await shot(pa, '1-desktop-before')
			for (const key of ['chrono', 'table', 'plan']) {
				const id = await insert(pa, key)
				t.must(id, '[C] (1) ein neues Objekt ' + key)
				made.push(id)
				await sleep(300)
				const m = await itemMap(pa)
				const it = m.get(id)
				const box = worldBox(it)
				const hit = [...m].filter(([k, o]) => k !== id && o.t !== 'connector' && !o.parent && overlap(box, worldBox(o))).map(([k]) => k)
				t.check(hit.length === 0, '[C] (1) ' + key + ' liegt auf keinem anderen Objekt', { box, hit })
				const bar = await barOver(pa, notes.map((n) => n.id))
				t.check(bar.bar && bar.covered.length === 0, '[C] (1) ' + key + ': seine Kontextleiste verdeckt keine Notiz', bar)
				const s = (await K.camera(pa))?.scale
				t.check(Math.abs(s - 0.4) < 1e-6, '[C] (1) ' + key + ': der Maßstab bleibt 40 %', s)
				await shot(pa, '1-desktop-' + key)
				// the editor of a new table and the start card of a chronology close; the item stays selected
				await pa.keyboard.press('Escape')
				await sleep(300)
				const f = await freeOnScreen(pa, id, it.t === 'frame')
				t.check(f.inView && f.free, '[C] (1) ' + key + ' liegt ganz im Bild, keine Leiste darauf', f)
				await pa.keyboard.press('Escape')
				await sleep(200)
			}
		} finally {
			await world.drop(a)
		}

		const b = await world.actor('alice-free-tab', { user: 'alice', touch: true, fine: true, viewport: TABLET })
		const pb = b.page
		try {
			t.step('(2) Galaxy Tab, Finger: Einfügen → Mindmap')
			await storeCamera(pb, board, cam0)
			await openBoard(b, board)
			await sleep(400)
			const cdp = await b.ctx.newCDPSession(pb)
			const id = await insert(pb, 'mindmap', cdp)
			t.must(id, '[C] (2) eine neue Mindmap')
			await sleep(300)
			const m = await itemMap(pb)
			const box = worldBox(m.get(id))
			const hit = [...m].filter(([k, o]) => k !== id && o.t !== 'connector' && !o.parent && overlap(box, worldBox(o))).map(([k]) => k)
			t.check(hit.length === 0, '[C] (2) die Mindmap liegt auf keinem anderen Objekt', { box, hit })
			const others = [...m].filter(([k, o]) => k !== id && o.t !== 'connector' && !o.parent).map(([k]) => k)
			const bar = await barOver(pb, others)
			t.check(bar.bar && bar.covered.length === 0, '[C] (2) die Kontextleiste der Mindmap verdeckt kein Objekt (Runde 1)', bar)
			await pb.keyboard.press('Escape')
			await sleep(300)
			const f = await freeOnScreen(pb, id, false)
			t.check(f.inView && f.free, '[C] (2) die Mindmap liegt ganz im Bild, keine Leiste darauf', f)
			const s = (await K.camera(pb))?.scale
			t.check(Math.abs(s - 0.4) < 1e-6, '[C] (2) der Maßstab bleibt 40 %', s)
			await shot(pb, '2-tablet-mindmap')
		} finally {
			await world.drop(b)
		}

		const c = await world.actor('alice-free-col', { user: 'alice', touch: true, fine: true, viewport: TABLET })
		const pb2 = c.page
		try {
			t.step('(2b) Galaxy Tab, Finger: eine Spalte Notizen, Einfügen → Organigramm (Runde 1)')
			const col = [0, 1, 2].map((k) => put.sticky(ulid(), { x: -6060, y: 130 + k * 240, data: { text: 'Spalte ' + (k + 1) } }))
			const rc = await seedOps('alice', board, col)
			t.must(rc.every((x) => x === 'ok'), '[B] (2b) Vorbedingung: drei Notizen untereinander', rc)
			await storeCamera(pb2, board, { x: -6400, y: -150, scale: 1 })
			await openBoard(c, board)
			await sleep(400)
			const cdp2 = await c.ctx.newCDPSession(pb2)
			const org = await insert(pb2, 'org', cdp2)
			t.must(org, '[C] (2b) ein neues Organigramm')
			await sleep(300)
			const m2 = await itemMap(pb2)
			const ob = worldBox(m2.get(org))
			t.check(col.every((n) => !overlap(ob, worldBox(m2.get(n.id)))), '[C] (2b) das Organigramm liegt auf keiner Notiz der Spalte', ob)
			const bar2 = await barOver(pb2, col.map((n) => n.id))
			t.check(bar2.bar && bar2.covered.length === 0, '[C] (2b) seine Kontextleiste verdeckt keine Notiz der Spalte', bar2)
			const tools = await pb2.locator('[data-knorke-toolbar]').first().boundingBox()
			t.check(!!tools && !!bar2.bar && !overlap(bar2.bar, { x: tools.x, y: tools.y, w: tools.width, h: tools.height }), '[C] (2b) und liegt nicht auf der Werkzeugleiste (Job 774)', { bar: bar2.bar, tools })
			t.check(Math.abs((await K.camera(pb2))?.scale - 1) < 1e-6, '[C] (2b) der Maßstab bleibt 100 %', await K.camera(pb2))
			await shot(pb2, '2b-tablet-org-column')
		} finally {
			await world.drop(c)
		}

		const full = []
		for (let k = 0; k < 48; k++) full.push(put.sticky(ulid(), { x: 5700 + (k % 8) * 220, y: -250 + Math.floor(k / 8) * 220, data: { text: 'Notiz ' + (k + 1) } }))
		const res2 = await seedOps('alice', board, full)
		t.must(res2.every((x) => x === 'ok'), '[B] (3) Vorbedingung: 48 Notizen über die ganze Ansicht', res2.length)
		const d = await world.actor('alice-full', { user: 'alice', viewport: DESKTOP, colorScheme: 'dark' })
		const pd = d.page
		try {
			t.step('(3) Desktop, dunkel: alles voll, Einfügen → Tabelle')
			await storeCamera(pd, board, { x: 5800, y: -150, scale: 1 })
			await openBoard(d, board)
			await sleep(300)
			const id = await insert(pd, 'table')
			t.must(id, '[C] (3) eine neue Tabelle')
			await sleep(300)
			const m = await itemMap(pd)
			const box = worldBox(m.get(id))
			t.check(full.some((n) => overlap(box, worldBox(m.get(n.id)))), '[C] (3) die Tabelle liegt obenauf auf den Notizen', box)
			const r = await K.rect(pd, id)
			const host = await pd.evaluate(() => { const h = document.querySelector('canvas').getBoundingClientRect(); return { x: h.left, y: h.top, w: h.width, h: h.height } })
			const dx = r.x + r.w / 2 - (host.x + host.w / 2)
			const dy = r.y + r.h / 2 - (host.y + host.h / 2)
			t.check(Math.abs(dx) < 120 && Math.abs(dy) < 120, '[C] (3) die Tabelle liegt in der Mitte der Ansicht', { r, host, dx, dy })
			const s = (await K.camera(pd))?.scale
			t.check(Math.abs(s - 1) < 1e-6, '[C] (3) kein Herauszoomen: der Maßstab bleibt 100 %', s)
			await shot(pd, '3-desktop-full')
		} finally {
			await world.drop(d)
		}

		const e = await world.actor('alice-full-tab', { user: 'alice', touch: true, fine: true, viewport: TABLET })
		const pe = e.page
		try {
			t.step('(3b) Galaxy Tab, Finger: alles voll, Einfügen → Mindmap')
			await storeCamera(pe, board, { x: 5800, y: -150, scale: 1 })
			await openBoard(e, board)
			await sleep(400)
			const cdp = await e.ctx.newCDPSession(pe)
			const id = await insert(pe, 'mindmap', cdp)
			t.must(id, '[C] (3b) eine neue Mindmap')
			await sleep(300)
			const r = await K.rect(pe, id)
			const host = await pe.evaluate(() => { const h = document.querySelector('canvas').getBoundingClientRect(); return { x: h.left, y: h.top, w: h.width, h: h.height } })
			const dx = r.x + r.w / 2 - (host.x + host.w / 2)
			const dy = r.y + r.h / 2 - (host.y + host.h / 2)
			t.check(Math.abs(dx) < 120 && Math.abs(dy) < 120, '[C] (3b) die Mindmap liegt in der Mitte der Ansicht, obenauf', { r, host, dx, dy })
			const s = (await K.camera(pe))?.scale
			t.check(Math.abs(s - 1) < 1e-6, '[C] (3b) kein Herauszoomen: der Maßstab bleibt 100 %', s)
			await shot(pe, '3b-tablet-full')
		} finally {
			await world.drop(e)
		}
	},
}

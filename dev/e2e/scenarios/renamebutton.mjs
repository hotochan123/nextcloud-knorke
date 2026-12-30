/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * The pencil in the context bar of a chronology's event and period (factory
 * job 644): "Rename" for a period, "Edit text" for an event, right before
 * "Date"; it opens the name like a double click or Enter.
 *
 * E128 on a board of alice's own with a chronology "Weimarer Republik"
 * (1918–1934, years), the period "Weimarer Republik" (1919–1933) and a
 * picture card "Ausrufung der Republik" (a real 240 × 180 picture), seeded.
 *   (1) alice on a desktop 1440 × 900 (mouse, dark theme) clicks the period:
 *       the bar has [data-knorke-action=rename] "Rename" right before
 *       [data-knorke-section=ch-dates]; a click opens the editor, she types
 *       "Weimarer Republik und Notverordnungen", Esc: the server has the
 *       name; Ctrl+Z gives the old name back in one step;
 *   (2) alice on a tablet with pen 820 × 1180 (finger through CDP) taps the picture
 *       card: the pencil reads "Edit text", is at least 44 × 44 and
 *       elementFromPoint at its middle hits it; a tap opens the same editor
 *       as Enter (job 640: over the whole card), she types "Mauerfall in
 *       Berlin", Esc: the server has it;
 * A locked event or period has no pencil (node:test chronoBar, chronoUse). A
 * phone (below 600 px) opens the vertical view on a tap (job 534), no bar.
 * Screenshots of each step land in the run's output folder (E128-*.png).
 * Own board, no instance setting: before E09, directly after E127. Flake
 * gate: --only E128 --repeat 3.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene,
 * [C] session and UI, [B] the server, [D] a harness precondition.
 */
import { deflateSync } from 'node:zlib'
import { K, DESKTOP, TABLET, openBoard, until, settle, serverMap, seedOps, put, ulid, sleep } from '../lib/harness.mjs'

const UNIT = 80
const PAD = 48
const START = 1918
const CW = 2 * PAD + 17 * UNIT
const CH = 420
const ED = 'textarea[data-knorke-editor]'
const PENCIL = '[data-knorke-action=rename]'

/** A PNG of w × h pixels in two colours (stripes), so the picture has a real size. */
function stripesPng(w, h) {
	const table = Array.from({ length: 256 }, (_, n) => {
		let c = n
		for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
		return c >>> 0
	})
	const crc = (buf) => {
		let c = 0xffffffff
		for (const b of buf) c = table[(c ^ b) & 0xff] ^ (c >>> 8)
		return (c ^ 0xffffffff) >>> 0
	}
	const chunk = (type, data) => {
		const len = Buffer.alloc(4)
		len.writeUInt32BE(data.length)
		const td = Buffer.concat([Buffer.from(type, 'ascii'), data])
		const sum = Buffer.alloc(4)
		sum.writeUInt32BE(crc(td))
		return Buffer.concat([len, td, sum])
	}
	const head = Buffer.alloc(13)
	head.writeUInt32BE(w, 0)
	head.writeUInt32BE(h, 4)
	head[8] = 8
	head[9] = 2
	const row = 1 + 3 * w
	const raw = Buffer.alloc(row * h)
	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			const dark = Math.floor((x + y) / 20) % 2 === 0
			raw.set(dark ? [92, 64, 51] : [214, 190, 150], y * row + 1 + 3 * x)
		}
	}
	const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
	return 'data:image/png;base64,' + png.toString('base64')
}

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

/** A screenshot into the run's output folder (KD_E2E_OUT), E128-<name>.png. */
async function shot(page, name) {
	const dir = process.env.KD_E2E_OUT
	if (dir) await page.screenshot({ path: `${dir}/E128-${name}.png` }).catch(() => {})
}

/** The bar's order of actions and sections, the pencil's label, box and whether its middle hits it. */
function pencilInfo(page) {
	return page.evaluate((sel) => {
		const bar = document.querySelector('.knorke-contextbar')
		const b = bar?.querySelector(sel)
		if (!b) return null
		const order = [...bar.querySelectorAll('[data-knorke-action], [data-knorke-section]')]
			.map((e) => e.getAttribute('data-knorke-action') ?? e.getAttribute('data-knorke-section'))
		const r = b.getBoundingClientRect()
		const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
		return { order, label: b.getAttribute('aria-label'), title: b.getAttribute('title'), w: r.width, h: r.height, hits: hit !== null && b.contains(hit), inView: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight }
	}, PENCIL)
}

const textOf = async (board, id) => (await serverMap('alice', board)).get(id)?.data?.text

export const E128 = {
	id: 'E128',
	title: 'Stift in der Kontextleiste für Zeitraum und Ereignis (Job 644): „Rename“ / „Edit text“ vor „Date“, öffnet den Namen, Desktop mit Maus und Tablet mit Finger, Rückgängig in einem Schritt',
	async run(t, world) {
		const board = await world.board('E128 Stift')
		const C = ulid()
		const P = ulid()
		const E = ulid()
		const ops = [
			put.frame(C, { x: 0, y: 0, w: CW, h: CH, data: { title: 'Weimarer Republik', ch: { start: String(START), unit: 'year', scale: 'even', v: 2 } } }),
			put.shape(P, { parent: C, x: PAD + 1 * UNIT, y: 380, w: 15 * UNIT, h: 24, data: { kind: 'chPeriod', from: '1919', to: '1933', text: 'Weimarer Republik' }, style: { fill: '#a2d9fe' } }),
			put.shape(E, { parent: C, x: PAD - 92, y: 20, w: 184, h: 186, data: { kind: 'chEvent', at: '1918-11-09', side: 'above', text: 'Ausrufung der Republik', evKind: 'image', img: [stripesPng(240, 180)], imgR: 750 }, style: {} }),
		]
		const res = await seedOps('alice', board, ops)
		t.must(res?.ok !== false, '[D] (0) der Zeitstrahl angelegt', res)

		const a = await world.actor('alice-pencil', { user: 'alice', viewport: DESKTOP, colorScheme: 'dark' })
		const pa = a.page
		try {
			t.step('(1) Desktop, Maus, dunkel: Zeitraum umbenennen')
			await storeCamera(pa, board, { x: -200, y: -150, scale: 1 })
			await openBoard(a, board)
			const r = await K.rect(pa, P)
			t.must(r !== null, '[D] (1) der Zeitraum ist zu sehen', r)
			await pa.mouse.click(r.x + 40, r.y + r.h / 2)
			t.must(await until(async () => JSON.stringify(await K.selection(pa)) === JSON.stringify([P]), { timeout: 3000 }), '[S] (1) der Zeitraum ist gewählt', await K.selection(pa))
			t.must(await until(() => pa.locator(PENCIL).count(), { timeout: 3000 }), '[C] (1) der Stift ist in der Leiste')
			const info = await pencilInfo(pa)
			await shot(pa, '1-period-bar')
			t.check(info.label === 'Rename' && /Enter|↩/.test(info.title), '[C] (1) „Rename“ mit Taste Enter', info)
			t.check(info.order.indexOf('rename') === info.order.indexOf('ch-dates') - 1, '[C] (1) direkt vor „Date“', info.order)
			await pa.locator(PENCIL).first().click({ timeout: 3000 })
			t.must(await until(() => pa.locator(ED).count(), { timeout: 3000 }), '[S] (1) der Editor ist offen')
			t.check(await pa.evaluate((s) => document.activeElement === document.querySelector(s), ED), '[S] (1) der Fokus im Editor')
			await pa.locator(ED).fill('Weimarer Republik und Notverordnungen')
			await shot(pa, '1-period-editor')
			await pa.keyboard.press('Escape')
			t.check(await until(async () => (await textOf(board, P)) === 'Weimarer Republik und Notverordnungen', { timeout: 5000 }), '[B] (1) der neue Name beim Server', await textOf(board, P))
			await shot(pa, '1-period-renamed')
			await pa.keyboard.press('Control+z')
			t.check(await until(async () => (await textOf(board, P)) === 'Weimarer Republik', { timeout: 5000 }), '[B] (1) Strg+Z: der alte Name in einem Schritt', await textOf(board, P))

		} finally {
			await world.drop(a)
		}

		const b = await world.actor('alice-pencil-tablet', { user: 'alice', touch: true, fine: true, viewport: TABLET })
		const pb = b.page
		try {
			t.step('(2) Tablet, Finger: Ereignis mit Bild')
			await storeCamera(pb, board, { x: -150, y: -200, scale: 1 })
			await openBoard(b, board)
			const cdp = await b.ctx.newCDPSession(pb)
			const r = await K.rect(pb, E)
			t.must(r !== null && r.y > 0, '[D] (2) die Karte ist zu sehen', r)
			// the text part below the picture
			await fingerTap(cdp, { x: r.x + r.w / 2, y: r.y + r.h - 20 })
			t.must(await until(async () => JSON.stringify(await K.selection(pb)) === JSON.stringify([E]), { timeout: 3000 }), '[S] (2) die Karte ist gewählt', await K.selection(pb))
			t.must(await until(() => pb.locator(PENCIL).count(), { timeout: 3000 }), '[C] (2) der Stift ist in der Leiste')
			const info = await pencilInfo(pb)
			await shot(pb, '2-event-bar')
			t.check(info.label === 'Edit text', '[C] (2) „Edit text“', info)
			t.check(info.w >= 44 && info.h >= 44 && info.hits && info.inView, '[C] (2) mindestens 44 × 44, ganz zu sehen, die Mitte trifft ihn', info)
			t.check(info.order.indexOf('rename') === info.order.indexOf('ch-dates') - 1, '[C] (2) direkt vor „Date“', info.order)
			const pr = await pb.locator(PENCIL).first().boundingBox()
			await fingerTap(cdp, { x: pr.x + pr.width / 2, y: pr.y + pr.height / 2 })
			t.must(await until(() => pb.locator(ED).count(), { timeout: 3000 }), '[S] (2) der Editor ist offen')
			const box = () => pb.evaluate((s) => {
				const e = document.querySelector(s).getBoundingClientRect()
				return { x: Math.round(e.left), y: Math.round(e.top), w: Math.round(e.width), h: Math.round(e.height) }
			}, ED)
			const byPencil = await box()
			await pb.locator(ED).fill('Mauerfall in Berlin')
			await shot(pb, '2-event-editor')
			await pb.keyboard.press('Escape')
			t.check(await until(async () => (await textOf(board, E)) === 'Mauerfall in Berlin', { timeout: 5000 }), '[B] (2) der neue Text beim Server', await textOf(board, E))
			await shot(pb, '2-event-renamed')
			// the same editor as after Enter (job 640: a picture card's editor covers the whole card)
			t.must(await until(async () => JSON.stringify(await K.selection(pb)) === JSON.stringify([E]), { timeout: 3000 }), '[S] (2) die Karte bleibt gewählt', await K.selection(pb))
			await pb.keyboard.press('Enter')
			t.must(await until(() => pb.locator(ED).count(), { timeout: 3000 }), '[S] (2) Enter öffnet den Editor')
			const byEnter = await box()
			await pb.keyboard.press('Escape')
			t.check(Math.abs(byPencil.x - byEnter.x) <= 1 && Math.abs(byPencil.y - byEnter.y) <= 1 && Math.abs(byPencil.w - byEnter.w) <= 1, '[S] (2) der Stift öffnet denselben Editor wie Enter', { byPencil, byEnter })
			await settle([pb])
		} finally {
			await world.drop(b)
		}
	},
}

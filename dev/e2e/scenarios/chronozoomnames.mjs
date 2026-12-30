/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Event names stay readable when zoomed out (factory job 651): a chronology shows a label per event down to
 * 25 % (before 35 %), below 35 % the name alone, cut with "…"; where names would overlap, every other one stays.
 *
 * E131 on a board of alice's own with a chronology "Dreißigjähriger Krieg" (1618–1648, years 130 wide, two
 * periods as brackets), 15 events with long German names, two key events and a picture card with a real picture.
 *   (1) alice on a desktop 1440 × 900 (mouse, light): "Show everything" gives a zoom between 25 and 35 %; the
 *       chronology draws at least 7 names, each in screen size, none over another, inside the frame; a click on
 *       a name selects its event;
 *   (2) alice on a tablet 820 × 1180 (touch, dark) at 28 %: at least four names in view, in screen size, none
 *       over another (a large touch screen only views today: the tap is checked on the scene, AK4);
 *   (3) zoomed out below 25 % no names (the overview); looking sent no op.
 * Pictures of each step in shots/E131-*.png. Own board, no instance setting: before E09, directly after E130.
 * Flake gate: --only E131 --repeat 3.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene, [C] session and UI, [B] the server,
 * [D] a harness precondition.
 */
import fs from 'node:fs'
import { deflateSync } from 'node:zlib'
import path from 'node:path'
import { outDir } from '../lib/bridge.mjs'
import { K, DESKTOP, TABLET, openBoard, until, settle, serverMap, seedOps, put, ulid, sleep } from '../lib/harness.mjs'

const UNIT = 130
const PAD = 48
const START = 1618
const CW = 2 * PAD + 31 * UNIT
const CH = 420

/** date, name, kind (card when absent) */
const EVENTS = [
	['1618-05-23', 'Prager Fenstersturz', 'big'],
	['1620-11-08', 'Schlacht am Weißen Berg bei Prag'],
	['1622-04-27', 'Schlacht bei Wiesloch (Mingolsheim)'],
	['1625-06-01', 'Christian IV. greift in den Krieg ein'],
	['1626-08-27', 'Schlacht bei Lutter am Barenberge'],
	['1629-03-06', 'Restitutionsedikt Ferdinands II.'],
	['1630-07-06', 'Gustav Adolf landet auf Usedom', 'image'],
	['1631-05-20', 'Zerstörung Magdeburgs'],
	['1631-09-17', 'Schlacht bei Breitenfeld'],
	['1632-11-16', 'Schlacht bei Lützen, Tod Gustav Adolfs'],
	['1634-02-25', 'Ermordung Wallensteins in Eger'],
	['1635-05-30', 'Prager Frieden'],
	['1636-10-04', 'Schlacht bei Wittstock'],
	['1642-11-02', 'Zweite Schlacht bei Breitenfeld'],
	['1648-10-24', 'Westfälischer Friede in Münster und Osnabrück', 'big'],
]
const PERIODS = [['1618', '1623', 'Böhmisch-Pfälzischer Krieg'], ['1635', '1648', 'Schwedisch-Französischer Krieg']]

/**
 * A PNG of w × h pixels in two colours (stripes), so the picture has a real size.
 *
 * @param {number} w width
 * @param {number} h height
 * @return {string} a data URL
 */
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

async function picture(page, name) {
	const dir = path.join(outDir(), 'shots')
	fs.mkdirSync(dir, { recursive: true })
	return page.screenshot({ path: path.join(dir, `E131-${name}.png`), timeout: 5000 }).then(() => true, () => false)
}

/** The drawn labels of chronology C (at 0, 0, CW × CH) in screen px, with the camera's scale and the frame's screen box. */
async function labels(page, C) {
	return page.evaluate(([id, W, H]) => {
		const k = window.__knorke
		const cam = k.camera()
		const L = k.chronoLabels(id) ?? []
		const a = k.worldToScreen(0, 0)
		const b = k.worldToScreen(W, H)
		return {
			scale: cam.scale,
			frame: { x: a.x, y: a.y, r: b.x, b: b.y },
			list: L.map((l) => {
				const p = k.worldToScreen(l.x, l.y)
				return { id: l.id, title: l.title, date: l.date, x: p.x, y: p.y, w: l.w * cam.scale, h: l.h * cam.scale }
			}),
		}
	}, [C, CW, CH])
}

function sound(got) {
	const L = got.list
	const over = []
	for (let i = 0; i < L.length; i++) {
		for (let j = i + 1; j < L.length; j++) {
			const a = L[i]
			const b = L[j]
			if (a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5) over.push([a.title, b.title])
		}
	}
	const outside = L.filter((l) => l.x < got.frame.x - 0.5 || l.x + l.w > got.frame.r + 0.5 || l.y < got.frame.y - 0.5 || l.y + l.h > got.frame.b + 0.5).map((l) => l.title)
	return { over, outside, ok: over.length === 0 && outside.length === 0 }
}

export const E131 = {
	id: 'E131',
	title: 'Ereignisnamen beim Herauszoomen (Job 651): „Alles zeigen“ am Laptop zeigt die Namen der Ereignisse statt grauer Striche, keiner über einem anderen, ein Klick auf einen Namen wählt sein Ereignis, am Tablet bei 28 % ebenso Namen; unter 25 % die Übersicht',
	async run(t, world) {
		const board = await world.board('E131 Ereignisnamen')
		const C = ulid()
		const img = stripesPng(240, 180)
		const ids = EVENTS.map(() => ulid())
		const ops = [
			put.frame(C, { x: 0, y: 0, w: CW, h: CH, data: { title: 'Dreißigjähriger Krieg', ch: { start: String(START), unit: 'year', scale: 'even', v: 2 }, chUnitW: { u: 'year', w: UNIT } } }),
			...PERIODS.map(([from, to, text], i) => put.shape(ulid(), { parent: C, x: PAD + (Number(from) - START) * UNIT, y: 380, w: (Number(to) - Number(from) + 1) * UNIT, h: 24, data: { kind: 'chPeriod', from, to, text, display: 'bracket' }, style: { fill: ['#a2d9fe', '#b3e8b3'][i] } })),
			...EVENTS.map(([at, text, kind], i) => {
				const x = PAD + (Number(at.slice(0, 4)) - START) * UNIT - 92
				const below = i % 2 === 1
				return put.shape(ids[i], {
					parent: C, x, y: below ? 250 : 20, w: 184, h: kind === 'image' ? 186 : 130,
					data: { kind: 'chEvent', at, side: below ? 'below' : 'above', text, ...(kind ? { evKind: kind } : {}), ...(kind === 'image' ? { img: [img], imgR: 750 } : {}) },
					style: {},
				})
			}),
		]
		const res = await seedOps('alice', board, ops)
		t.must(res?.ok !== false, '[D] (0) der Zeitstrahl angelegt', res)
		const n0 = (await serverMap('alice', board)).size

		const a = await world.actor('alice-zoomnames', { user: 'alice', viewport: DESKTOP, colorScheme: 'light' })
		const pa = a.page
		try {
			t.step('(1) Laptop, „Alles zeigen“')
			await storeCamera(pa, board, { x: 0, y: 0, scale: 1 })
			await openBoard(a, board)
			await pa.locator('[data-knorke-action=zoom-fit]').first().click({ timeout: 3000 })
			await until(async () => (await K.camera(pa)).scale < 0.5, { timeout: 3000 })
			await sleep(400)
			const got = await labels(pa, C)
			await picture(pa, '1-laptop-fit')
			t.must(got.scale >= 0.25 && got.scale < 0.35, '[D] (1) „Alles zeigen“ zoomt auf 25–35 %', got.scale)
			t.check(got.list.length >= 7, '[S] (1) mindestens 7 Namen gezeichnet', got.list.map((l) => l.title))
			t.check(got.list.every((l) => l.date === '' && Math.round(l.h) === 18 && l.title.length > 0), '[S] (1) unter 35 % nur der Name, 18 px hoch', got.list)
			const s1 = sound(got)
			t.check(s1.ok, '[S] (1) kein Name über einem anderen, alle im Rahmen', s1)
			const target = got.list.find((l) => l.title.startsWith('Gustav')) ?? got.list[Math.floor(got.list.length / 2)]
			t.must(target, '[D] (1) ein Name zum Anklicken', got.list)
			await pa.mouse.click(target.x + target.w / 2, target.y + target.h / 2)
			t.check(await until(async () => JSON.stringify(await K.selection(pa)) === JSON.stringify([target.id]), { timeout: 2000 }), '[S] (1) ein Klick auf den Namen wählt sein Ereignis', { want: target, got: await K.selection(pa) })
			await picture(pa, '1-laptop-selected')
			await pa.keyboard.press('Escape')
		} finally {
			await world.drop(a)
		}

		const p = await world.actor('alice-zoomnames-tablet', { user: 'alice', touch: true, viewport: TABLET, colorScheme: 'dark' })
		const pp = p.page
		try {
			t.step('(2) Tablet, Touch, dunkel, 28 %')
			await storeCamera(pp, board, { x: -20, y: -1500, scale: 0.28 })
			await openBoard(p, board)
			await sleep(400)
			const got = await labels(pp, C)
			await picture(pp, '2-tablet-dark')
			t.check(got.list.length >= 4, '[S] (2) Namen gezeichnet', got.list.map((l) => l.title))
			t.check(sound(got).ok, '[S] (2) kein Name über einem anderen, alle im Rahmen', sound(got))
			// the tablet edits since job 653; the
			// tap on a name is checked on the scene (tests/js/scene/chrono651.test.mjs AK4)
			const inView = got.list.filter((l) => l.x > 0 && l.x + l.w < TABLET.width && l.y > 120 && l.y + l.h < TABLET.height - 80)
			t.check(inView.length >= 4, '[S] (2) mindestens vier Namen im Bild', got.list)
			t.check(inView.every((l) => l.title.length > 0 && Math.round(l.h) === 18), '[S] (2) jeder in Bildschirmgröße', inView)
			
			t.step('(3) unter 25 %: die Übersicht, Zoomen sendet nichts')
			for (let i = 0; i < 4 && (await K.camera(pp)).scale >= 0.25; i++) {
				await pp.locator('[data-knorke-action=zoom-out]').first().click({ timeout: 3000 })
				await sleep(300)
			}
			const far = await labels(pp, C)
			t.check(far.scale < 0.25 && far.list.length === 0, '[S] (3) unter 25 % keine Namen-Beschriftungen (Übersicht)', far)
			await picture(pp, '3-tablet-20')
			await settle([pp])
			t.check((await serverMap('alice', board)).size === n0, '[B] (3) unverändert beim Server')
		} finally {
			await world.drop(p)
		}
	},
}

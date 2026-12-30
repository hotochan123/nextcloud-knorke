/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * The name of a period in the vertical view stays beside the years (factory
 * job 634): a name of three or four lines makes its row taller instead of
 * running over the next row's year.
 *
 * E124 on a board of alice's own with a chronology "Dreißigjähriger Krieg"
 * (1618–1648, years) and the periods "Böhmisch-Pfälzischer Krieg",
 * "Ruhe" (short), "Dänisch-Niedersächsischer Krieg", "Schwedischer Krieg"
 * and "Schwedisch-Französischer Krieg", each first event a point or a plain
 * card followed by one a few days or about a year later ("Schwedischer
 * Krieg" at a dense spot of four events, compact on the phone;
 * "Schwedisch-Französischer Krieg" at the key event that ends a dense spot,
 * on a line of scale "lens": on the phone the last row of a magnifier with
 * its month and the magnifier's name, job 634 round 1); picture cards
 * (240 × 180 px) and key events with and without a picture, seeded.
 *   (1) alice on a desktop 1440 × 900 (mouse), "Vertical": every period name
 *       lies within its row and over no year, other name, card, gap or
 *       period; the row of "Ruhe" is as high as its card (± 1 px);
 *   (2) alice on a phone 390 × 844 (finger), the vertical view: the same
 *       for every name (the one under a compact row's date and the one in a
 *       magnifier's last row, beside its month and name, included), no
 *       horizontal scrolling; a tap on the card beside the longest name opens
 *       its sheet;
 *   (3) looking sent no op.
 * (Job 652) "Nach Lützen" (1632-11-16 to 1635) begins at an event of
 * "Schwedischer Krieg" and lies inside it: its name shows there and its band
 * carries its rows. Every name breaks only at a space or after a hyphen; on
 * the desktop the names take the free room left of the list (wider than
 * 200 px, "Schwedisch-Französischer Krieg" in at most two lines); on the
 * phone (dark theme) a name with a word wider than the 70 px left of the line
 * ("Dänisch-Niedersächsischer Krieg") stands in one line above its card; each
 * name has at least 4.5:1 against the page in both themes.
 * (Job 654) A name never makes its row taller than its card: every name
 * stands in one line, left of the line under the year where it fits (on the
 * desktop all six), else above its card; each row with a name is as high as
 * its padding and its card (± 1 px), the compact row's excepted. Round 1:
 * "Friedensverhandlungen in Münster und Osnabrück" (1643–1648) is too long
 * for the room left of the line: above its card, in one line on the desktop,
 * wrapped into two on the phone; no name is cut ("…").
 * Own board, no instance setting: before E09, directly after E123. Flake
 * gate: --only E124 --repeat 3.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene,
 * [C] session and UI, [B] the server, [D] a harness precondition.
 */
import { deflateSync } from 'node:zlib'
import { MIN_RATIO, contrastRatio, over, parseColor } from '../lib/contrast.mjs'
import { K, DESKTOP, PHONE, openBoard, until, settle, serverMap, seedOps, put, ulid, sleep } from '../lib/harness.mjs'

const UNIT = 80
const PAD = 48
const START = 1618
const CW = 2 * PAD + 31 * UNIT
const CH = 420
const VIEW = '[data-knorke-timeview]'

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

/** The periods: from, to, name. */
const PERIODS = [
	['1618', '1623', 'Böhmisch-Pfälzischer Krieg'],
	['1624', '1625', 'Ruhe'],
	['1625', '1629', 'Dänisch-Niedersächsischer Krieg'],
	['1630', '1635', 'Schwedischer Krieg'],
	['1636', '1648', 'Schwedisch-Französischer Krieg'],
	['1632-11-16', '1635', 'Nach Lützen'],
	['1643', '1648', 'Friedensverhandlungen in Münster und Osnabrück'],
]

/** (job 654 round 1) the name too long for the room left of the line on every device: above its card, wrapped */
const LONG = 'Friedensverhandlungen in Münster und Osnabrück'

/** The events: date, text, kind (card when absent), with a picture, above the line (else alternating). */
const EVENTS = [
	['1618-05-23', 'Prager Fenstersturz', 'point'],
	['1619-08-26', 'Wahl Friedrichs V. zum böhmischen König'],
	['1620-11-08', 'Schlacht am Weißen Berg\nDas böhmische Heer unterliegt der Liga.', 'big', true],
	['1624-06-10', 'Vertrag von Compiègne'],
	['1625-06-01', 'Christian IV. greift ein'],
	['1626-04-25', 'Schlacht an der Dessauer Brücke'],
	['1626-08-27', 'Schlacht bei Lutter am Barenberge', 'image', true],
	['1629-03-06', 'Restitutionsedikt\nGeistliche Güter sollen zurückgegeben werden.', 'big'],
	['1630-07-06', 'Landung Gustav Adolfs auf Usedom'],
	['1630-07-10', 'Bündnis mit Stralsund', undefined, false, true],
	['1630-07-14', 'Einnahme Stettins', undefined, false, true],
	['1630-07-20', 'Bündnis mit Pommern', undefined, false, true],
	['1631-05-20', 'Zerstörung Magdeburgs', 'image', true],
	['1632-11-16', 'Schlacht bei Lützen\nGustav Adolf fällt.', 'big', true],
	['1635-12-20', 'Winterlager an der Elbe', undefined, false, true],
	['1635-12-23', 'Gesandte in Hamburg', undefined, false, true],
	['1635-12-26', 'Vertrag von Stuhmsdorf', undefined, false, true],
	['1636-01-02', 'Bündnis mit Frankreich\nSchweden und Frankreich führen den Krieg gemeinsam.', 'big', false, true],
	['1638-03-03', 'Schlacht bei Rheinfelden', 'point'],
	['1637-02-15', 'Tod Ferdinands II.'],
	['1643-05-19', 'Schlacht bei Rocroi'],
	['1648-10-24', 'Westfälischer Friede\nMünster und Osnabrück.', 'big'],
]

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

/**
 * Every period name of the vertical view against its row and every other text and card.
 *
 * @param {import('playwright').Page} page the page
 * @return {Promise<object>} names (text, lines, bottom, rowBottom), the overlaps found, ok
 */
function nameLayout(page) {
	return page.evaluate(() => {
		const view = document.querySelector('[data-knorke-timeview]')
		const box = (el) => el.getBoundingClientRect()
		const cut = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5
		const names = [...view.querySelectorAll('.knorke-timeview__bandname')]
		const others = [...view.querySelectorAll('.knorke-timeview__year, .knorke-timeview__bandname, [data-knorke-timeview-event], [data-knorke-timeview-gap], [data-knorke-timeview-period], [data-knorke-timeview-lensname]')]
		const over = []
		const list = names.map((n) => {
			const r = box(n)
			const li = n.closest('.knorke-timeview__row')
			const row = box(li)
			// (job 554) under a compact row's date: its title and date count, not the button's empty edge below them
			const own = li.querySelector('[data-knorke-timeview-compact]')
			const near = own ? [...others.filter((o) => o !== own), ...own.querySelectorAll('[data-knorke-timeview-title], .knorke-timeview__evdate')] : others
			for (const o of near) {
				if (o !== n && !o.contains(n) && cut(r, box(o))) over.push({ name: n.textContent.trim(), other: o.className, text: o.textContent.trim().slice(0, 40) })
			}
			// (job 652) each piece of a name (split at spaces and after a hyphen) stands in one line: no break inside a word
			const node = n.querySelectorAll('.knorke-timeview__bandword')
			const split = []
			for (const w of node) {
				const tn = w.firstChild
				const txt = tn?.textContent ?? ''
				const re = /[^\s-]+-?|-/g
				let m
				while ((m = re.exec(txt)) !== null) {
					const rg = document.createRange()
					rg.setStart(tn, m.index)
					rg.setEnd(tn, m.index + m[0].length)
					const tops = new Set([...rg.getClientRects()].filter((q) => q.width > 0).map((q) => Math.round(q.top)))
					if (tops.size > 1) split.push(m[0])
				}
			}
			const colours = [...node].map((w) => getComputedStyle(w).color)
			// (job 654) the row: its padding and its card, nothing below the card for the name (the bottom padding of a
			// magnifier's last row is its strip's end, not room for a name)
			const card = li.querySelector('[data-knorke-timeview-event]')
			const cs = getComputedStyle(li)
			const fill = card ? Math.round((row.height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - card.getBoundingClientRect().height) * 10) / 10 : null
			return { text: n.textContent.trim(), split, colours, w: Math.round(r.width), lines: Math.round(r.height / parseFloat(getComputedStyle(n).lineHeight || '16')), above: li.classList.contains('knorke-timeview__row--bandabove'), h: Math.round(r.height), bottom: Math.round(r.bottom), rowBottom: Math.round(row.bottom), fill, cut: n.scrollWidth > n.clientWidth + 1, inRow: r.bottom <= row.bottom + 1, compact: n.closest('.knorke-timeview__row--bandstart') !== null, lens: li.querySelector('[data-knorke-timeview-lensname]') !== null && li.querySelector('[data-knorke-timeview-month]') !== null }
		})
		const bg = getComputedStyle(view).backgroundColor
		return { names: list, bg, over, ok: list.length > 0 && over.length === 0 && list.every((n) => n.inRow) }
	})
}

/** @param {object} l nameLayout @return {Array<object>} each name's colours and their contrast against the page */
function contrasts(l) {
	const bg = parseColor(l.bg)
	return l.names.flatMap((n) => n.colours.map((c) => {
		const fg = parseColor(c)
		return { name: n.text, c, bg: l.bg, ratio: fg && bg ? Math.round(contrastRatio(over(fg, bg), bg) * 100) / 100 : null }
	}))
}

/** @param {object} l nameLayout @return {boolean} every name at least MIN_RATIO */
function contrastOk(l) {
	const all = contrasts(l)
	return all.length > 0 && all.every((x) => x.ratio !== null && x.ratio >= MIN_RATIO)
}

export const E124 = {
	id: 'E124',
	title: 'Name eines Zeitabschnitts in „Senkrecht“ neben den Jahren (Job 634): „Dreißigjähriger Krieg“ mit langen Namen, Desktop und Telefon: kein Name über einer Jahreszahl, einer Karte oder einem anderen Namen; jeder Name einzeilig, links oder über der Karte, keine Zeile höher als Polster und Karte (Job 654)',
	async run(t, world) {
		const board = await world.board('E124 Zeitabschnitte')
		const C = ulid()
		const img = stripesPng(240, 180)
		const ids = EVENTS.map(() => ulid())
		const ops = [
			put.frame(C, { x: 0, y: 0, w: CW, h: CH, data: { title: 'Dreißigjähriger Krieg', ch: { start: String(START), unit: 'year', scale: 'lens', v: 2 } } }),
			...PERIODS.map(([from, to, text], i) => put.shape(ulid(), { parent: C, x: PAD + (Number(from.slice(0, 4)) - START) * UNIT, y: 380, w: (Number(to.slice(0, 4)) - Number(from.slice(0, 4)) + 1) * UNIT, h: 24, data: { kind: 'chPeriod', from, to, text }, style: { fill: ['#b3e8b3', '#fde2a7', '#a2d9fe', '#f7b6c2', '#d7c4f2', '#c4e5f2'][i] } })),
			...EVENTS.map(([at, text, kind, pic, above], i) => {
				const x = PAD + (Number(at.slice(0, 4)) - START) * UNIT - 92
				const below = i % 2 === 1 && !above
				return put.shape(ids[i], {
					parent: C, x, y: below ? 250 : 20, w: 184, h: pic ? 186 : 130,
					data: { kind: 'chEvent', at, side: below ? 'below' : 'above', text, ...(kind ? { evKind: kind } : {}), ...(pic ? { img: [img], imgR: 750 } : {}) },
					style: {},
				})
			}),
		]
		const res = await seedOps('alice', board, ops)
		t.must(res?.ok !== false, '[D] (0) der Zeitstrahl angelegt', res)
		const n0 = (await serverMap('alice', board)).size
		const FIRST = ids[0]

		const a = await world.actor('alice-periods', { user: 'alice', viewport: DESKTOP })
		const pa = a.page
		try {
			t.step('(1) Desktop, „Senkrecht“')
			await storeCamera(pa, board, { x: -60, y: -80, scale: 1 })
			await openBoard(a, board)
			// the frame's tab, else a free spot of the frame near its lower edge (F11)
			let chosen = false
			for (const [wx, wy] of [[40, -18], [300, CH - 6], [700, CH - 6]]) {
				const s = await K.w2s(pa, wx, wy)
				await pa.mouse.click(s.x, s.y)
				chosen = await until(async () => JSON.stringify(await K.selection(pa)) === JSON.stringify([C]), { timeout: 1500 })
				if (chosen) break
				await pa.keyboard.press('Escape')
			}
			t.must(chosen, '[S] (1) der Zeitstrahl ist gewählt', await K.selection(pa))
			await pa.locator('[data-knorke-section=chrono]').first().click({ timeout: 3000 })
			await pa.locator('[data-knorke-action=ch-vertical]').first().click({ timeout: 3000 })
			t.must(await until(() => pa.locator(`${VIEW}[data-knorke-timeview=vertical][data-knorke-timeview-id="${C}"]`).count(), { timeout: 5000 }), '[C] (1) die senkrechte Ansicht')
			const desk = await nameLayout(pa)
			t.check(desk.names.length === PERIODS.length, '[C] (1) sieben Namen, auch „Nach Lützen“, das an einem Ereignis des „Schwedischen Kriegs“ beginnt', desk.names.map((n) => n.text))
			t.check(desk.names.every((n) => n.split.length === 0), '[C] (1) kein Name bricht mitten im Wort um', desk.names.map((n) => [n.text, n.split]))
			t.check(desk.names.filter((n) => n.text !== LONG).every((n) => !n.above && n.w > 200), '[C] (1) die Namen nutzen den Platz links der Liste (breiter als 200 px)', desk.names.map((n) => [n.text, n.w]))
			t.check(desk.names.find((n) => n.text === LONG)?.above === true, '[C] (1) der zu lange Name steht über seiner Karte (Job 654)', desk.names.find((n) => n.text === LONG))
			t.check(desk.names.every((n) => !n.cut), '[C] (1) kein Name gekürzt (Job 654)', desk.names.map((n) => [n.text, n.cut]))
			const sf = desk.names.find((n) => n.text === 'Schwedisch-Französischer Krieg')
			t.check(sf !== undefined && !sf.above, '[C] (1) „Schwedisch-Französischer Krieg“ steht links der Linie', sf)
			t.check(desk.names.every((n) => n.h <= 18), '[C] (1) jeder Name in einer Zeile (Job 654)', desk.names.map((n) => [n.text, n.h]))
			t.check(desk.names.every((n) => n.fill !== null && Math.abs(n.fill) <= 1), '[C] (1) jede Zeile mit Namen so hoch wie Polster und Karte: keine Lücke unter der Karte (Job 654)', desk.names.map((n) => [n.text, n.fill]))
			t.check(contrastOk(desk), '[C] (1) jeder Name mindestens 4,5:1 im hellen Theme', contrasts(desk))
			t.check(desk.ok, '[C] (1) jeder Name in seiner Zeile, über keiner Jahreszahl, keiner Karte, keinem anderen Namen', desk)
			await pa.keyboard.press('Escape')
		} finally {
			await world.drop(a)
		}

		const p = await world.actor('alice-periods-phone', { user: 'alice', touch: true, viewport: PHONE, colorScheme: 'dark' })
		const pp = p.page
		try {
			t.step('(2) Telefon, senkrecht')
			await storeCamera(pp, board, { x: -100, y: -800, scale: 0.4 })
			await openBoard(p, board)
			const cdp = await p.ctx.newCDPSession(pp)
			const at = await K.w2s(pp, 300, CH / 2)
			t.must(at.x > 0 && at.x < PHONE.width && at.y > 120 && at.y < PHONE.height - 80, '[D] (2) der Zeitstrahl ist zu sehen', at)
			await fingerTap(cdp, at)
			t.must(await until(() => pp.locator(`${VIEW}[data-knorke-timeview=vertical][data-knorke-timeview-id="${C}"]`).count(), { timeout: 5000 }), '[C] (2) die senkrechte Ansicht')
			const phone = await nameLayout(pp)
			t.check(phone.names.length === PERIODS.length, '[C] (2) sieben Namen', phone.names.map((n) => n.text))
			t.check(phone.names.every((n) => n.split.length === 0), '[C] (2) kein Name bricht mitten im Wort um', phone.names.map((n) => [n.text, n.split]))
			t.check(phone.names.find((n) => n.text === 'Dänisch-Niedersächsischer Krieg')?.above === true, '[C] (2) „Dänisch-Niedersächsischer Krieg“ steht in einer Zeile über seiner Karte', phone.names)
			t.check(phone.names.every((n) => !n.cut), '[C] (2) kein Name gekürzt, auch nicht über der Karte (Job 654 Runde 1)', phone.names.map((n) => [n.text, n.cut]))
			const lp = phone.names.find((n) => n.text === LONG)
			t.check(lp?.above === true && lp.h >= 34 && lp.h <= 40, '[C] (2) der lange Name bricht über der Karte in zwei Zeilen um', lp)
			t.check(phone.names.filter((n) => !n.above && !n.compact).every((n) => n.h <= 18), '[C] (2) ein Name links der Linie in einer Zeile (Job 654)', phone.names.map((n) => [n.text, n.h]))
			t.check(phone.names.filter((n) => !n.compact).every((n) => n.fill !== null && Math.abs(n.fill) <= 1), '[C] (2) jede Zeile mit Namen so hoch wie Polster und Karte (Job 654)', phone.names.map((n) => [n.text, n.above, n.compact, n.fill]))
			t.check(contrastOk(phone), '[C] (2) jeder Name mindestens 4,5:1 im dunklen Theme', contrasts(phone))
			t.check(phone.names.some((n) => n.compact) && phone.names.some((n) => !n.compact), '[D] (2) ein Name unter dem Datum einer kompakten Zeile und einer links der Linie', phone.names)
			t.check(phone.names.some((n) => n.lens && !n.compact), '[D] (2) ein Name in der letzten Zeile einer Lupe, neben Monat und Lupenname', phone.names)
			t.check(phone.ok, '[C] (2) jeder Name in seiner Zeile, über keiner Jahreszahl, keinem Monat, keiner Karte, keinem anderen Namen', phone)
			const sw = await pp.evaluate(() => {
				const v = document.querySelector('[data-knorke-timeview]')
				return { page: document.scrollingElement.scrollWidth, view: v.scrollWidth, client: v.clientWidth }
			})
			t.check(sw.page <= PHONE.width && sw.view <= sw.client, '[C] (2) keine waagrechte Scrollleiste', sw)
			const card = pp.locator(`[data-knorke-timeview-event="${FIRST}"]`)
			await card.scrollIntoViewIfNeeded({ timeout: 3000 })
			const cb = await card.boundingBox()
			await fingerTap(cdp, { x: cb.x + cb.width / 2, y: cb.y + Math.min(cb.height / 2, 30) })
			const sheet = pp.locator(`[data-knorke-timeview-sheet="${FIRST}"]`)
			t.check(await until(() => sheet.count(), { timeout: 3000 }), '[C] (2) ein Tipp auf die Karte neben dem langen Namen öffnet ihr Blatt')
			await pp.keyboard.press('Escape')
			await until(async () => (await sheet.count()) === 0, { timeout: 3000 })
			// (job 652) the card under a name that stands above it: a finger near its top edge opens it
			const DN = ids[EVENTS.findIndex(([at]) => at === '1625-06-01')]
			const card2 = pp.locator(`[data-knorke-timeview-event="${DN}"]`)
			await card2.scrollIntoViewIfNeeded({ timeout: 3000 })
			const cb2 = await card2.boundingBox()
			await fingerTap(cdp, { x: cb2.x + cb2.width / 2, y: cb2.y + 6 })
			const sheet2 = pp.locator(`[data-knorke-timeview-sheet="${DN}"]`)
			t.check(await until(() => sheet2.count(), { timeout: 3000 }), '[C] (2) ein Tipp an die Oberkante der Karte unter „Dänisch-Niedersächsischer Krieg“ öffnet ihr Blatt')
			await pp.keyboard.press('Escape')

			t.step('(3) Ansehen sendet nichts')
			await settle([pp])
			t.check((await serverMap('alice', board)).size === n0, '[B] (3) unverändert beim Server')
		} finally {
			await world.drop(p)
		}
	},
}

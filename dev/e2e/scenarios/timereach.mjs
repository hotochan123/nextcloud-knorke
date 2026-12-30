/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * The views of a project plan and a chronology reached the way a person
 * scrolls (factory job 674, RULES.md of nc-factory "Reachable the way a
 * person scrolls", user decision 2026-12-17).
 *
 * E138 on a board of alice's own with a project plan P "Umbau
 * Gemeindezentrum" (weeks, four rows, 40 bars with long German names) and a
 * chronology C (1945–2025, years, three categories, two periods, 40 events
 * with long German names: points, cards, key events with and without a
 * picture, picture cards with a real 240 × 180 px picture, a dense autumn of
 * 1989; "Mauerfall" with a picture, a source and a text of ~4500 characters,
 * so its sheet is longer than every window), seeded. Three cases, one per
 * device, each on a board of its own so they can run side by side: a laptop
 * 1366 × 768 (mouse wheel), a tablet 820 × 1180 (finger swipes through CDP)
 * and a phone 390 × 844 (finger, the views open read-only by a tap), each
 * in the light and the dark theme. Each view is scrolled only by the wheel or
 * a finger swipe started on a free spot (no scrollIntoView, no scrollTop =,
 * no locator click to get there); after every step one evaluate takes each
 * control that is now fully in the window (IntersectionObserver ratio 1, the
 * measure of Playwright's toBeInViewport({ ratio: 1 })), clear of the sticky
 * head, the sticky column heads and the sticky row heads, and the one
 * document.elementFromPoint finds at its centre. Every control must be
 * reached once; the last one is pressed (mouse click or finger tap at its
 * centre) only then:
 *   (1) the plan table (laptop, tablet: every input; phone: every text),
 *       the last row last; its last field gets the focus (editable);
 *   (2) "By category" (laptop, tablet): across by wheel (deltaX) or swipe,
 *       every event and every row head clear of the row heads, "+ Category";
 *       the last event (2025) opens its sheet;
 *   (3) "Vertical": every card, the last one last; it opens its sheet;
 *   (4) back up to "Mauerfall", its sheet: close, source and "Open source"
 *       inside the sheet, "Open source" last; it opens a popup;
 *       before (3) and (4) are measured the view stands and no sheet is open:
 *       on the phone the click of the tap that opened the view has come (one
 *       that opens a sheet is a fault of the app, the case says so);
 *   (5) the head (title, switches, close) stays hit after every step.
 * Own board, no instance setting: directly after E137, before E09. Flake
 * gate: --only E138 --repeat 3.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene,
 * [C] session and UI, [B] the server, [D] a harness precondition.
 */
import { deflateSync } from 'node:zlib'
import { K, BASE, PHONE, TABLET, openBoard, until, serverMap, seedOps, put, ulid, sleep } from '../lib/harness.mjs'

const LAPTOP = { width: 1366, height: 768 }
const UNIT = 80
const HEAD = 176
const AXIS = 64
const ROW = 80
const PAD = 48
const BARS = 40
const PW = HEAD + (BARS + 4) * UNIT
const PH = AXIS + 4 * ROW
/** The chronology right of the plan; 81 years of 80. */
const CX = PW + 200
const CW = 2 * PAD + 80 * UNIT
const CH = 420
const VIEW = '[data-knorke-timeview]'

/**
 * A PNG of w × h pixels in two colours (stripes), so the picture has a real size (as E124).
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
			raw.set(dark ? [52, 84, 121] : [190, 210, 232], y * row + 1 + 3 * x)
		}
	}
	const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
	return 'data:image/png;base64,' + png.toString('base64')
}

const WALL_TEXT = 'Mauerfall\n' + Array.from({ length: 30 }, (_, i) => `Absatz ${i + 1}: Am Abend des 9. November 1989 verliest Günter Schabowski auf einer Pressekonferenz die neue Reiseregelung; tausende Ostberlinerinnen und Ostberliner drängen an die Grenzübergänge.`).join(' ')

/** The 40 events: date, text, category, kind (card when absent), with a picture. */
const EVENTS = [
	['1945-05-08', 'Bedingungslose Kapitulation der Wehrmacht und Ende des Krieges in Europa', 'pol', 'big', true],
	['1946-10-01', 'Urteile im Nürnberger Hauptkriegsverbrecherprozess', 'pol'],
	['1948-06-20', 'Währungsreform in den drei Westzonen', 'ges', 'point'],
	['1948-06-24', 'Beginn der Berlin-Blockade und der Luftbrücke', 'pol', 'image', true],
	['1949-05-23', 'Inkrafttreten des Grundgesetzes für die Bundesrepublik Deutschland', 'pol', 'big'],
	['1949-10-07', 'Gründung der Deutschen Demokratischen Republik', 'pol'],
	['1951-04-18', 'Gründung der Europäischen Gemeinschaft für Kohle und Stahl', 'ges'],
	['1953-06-17', 'Volksaufstand in der DDR', 'pol', 'image', true],
	['1954-07-04', 'Das Wunder von Bern: Weltmeistertitel im Fußball', 'ges', 'point'],
	['1955-05-05', 'Pariser Verträge treten in Kraft', 'pol'],
	['1957-03-25', 'Römische Verträge zur Europäischen Wirtschaftsgemeinschaft', 'pol'],
	['1961-08-13', 'Bau der Berliner Mauer', 'pol', 'big', true],
	['1963-06-26', 'Kennedy-Rede vor dem Schöneberger Rathaus', 'pol', 'point'],
	['1963-01-22', 'Élysée-Vertrag zur deutsch-französischen Freundschaft', 'pol'],
	['1967-08-25', 'Start des Farbfernsehens in der Bundesrepublik', 'tec'],
	['1968-04-11', 'Attentat auf Rudi Dutschke und Osterunruhen', 'ges'],
	['1969-07-21', 'Mondlandung live im Fernsehen', 'tec', 'image', true],
	['1970-12-07', 'Kniefall von Warschau', 'pol', 'point'],
	['1972-09-05', 'Anschlag während der Olympischen Spiele in München', 'ges'],
	['1973-09-18', 'Aufnahme beider deutscher Staaten in die Vereinten Nationen', 'pol'],
	['1974-07-07', 'Zweiter Weltmeistertitel im Fußball', 'ges', 'point'],
	['1977-10-18', 'Ende des Deutschen Herbstes', 'pol'],
	['1980-01-13', 'Gründung der Partei Die Grünen', 'pol'],
	['1983-11-22', 'Bundestag stimmt dem NATO-Doppelbeschluss zu', 'pol'],
	['1986-04-26', 'Reaktorunglück von Tschernobyl, radioaktiver Regen über Bayern', 'tec', 'image', true],
	['1989-09-11', 'Ungarn öffnet die Grenze nach Österreich', 'pol'],
	['1989-10-09', 'Montagsdemonstration in Leipzig mit siebzigtausend Menschen', 'ges'],
	['1989-10-18', 'Rücktritt Erich Honeckers', 'pol', 'point'],
	['1989-11-09', WALL_TEXT, 'pol', 'image', true, 'https://commons.wikimedia.org/wiki/File:Bundesarchiv_Bild_183-1989-1110-018.jpg'],
	['1989-12-07', 'Erste Sitzung des Zentralen Runden Tisches', 'pol'],
	['1990-10-03', 'Tag der Deutschen Einheit\nDie DDR tritt der Bundesrepublik bei.', 'pol', 'big'],
	['1991-06-20', 'Bundestag beschließt den Umzug nach Berlin', 'pol'],
	['1995-06-24', 'Christo und Jeanne-Claude verhüllen den Reichstag', 'ges', 'image', true],
	['1999-04-19', 'Erste Sitzung des Bundestages im Reichstagsgebäude', 'pol'],
	['2002-01-01', 'Euro als Bargeld', 'ges', 'point'],
	['2006-06-09', 'Sommermärchen: Fußball-Weltmeisterschaft im eigenen Land', 'ges'],
	['2011-06-30', 'Beschluss zum Ausstieg aus der Kernenergie', 'tec'],
	['2015-08-31', 'Aufnahme vieler Geflüchteter: „Wir schaffen das“', 'ges'],
	['2020-03-22', 'Erster Lockdown in der Corona-Pandemie', 'ges', 'big'],
	['2025-02-23', 'Vorgezogene Bundestagswahl nach dem Ende der Ampel-Koalition', 'pol'],
]

/** The bars of the plan: long German names, one week each, one after the other. */
const TASKS = ['Bestandsaufnahme der tragenden Wände im Erdgeschoss', 'Abstimmung mit dem Denkmalschutzamt', 'Ausschreibung der Elektroinstallation', 'Rückbau der alten Heizungsanlage im Keller', 'Schadstoffgutachten und Entsorgungskonzept', 'Fensteraustausch im großen Saal', 'Barrierefreier Zugang mit Rampe und Aufzug', 'Brandschutzertüchtigung der Fluchtwege', 'Akustikdecke im Veranstaltungsraum', 'Abnahme durch die Bauaufsicht']

/** A screenshot into the run's output folder (KD_E2E_OUT), E138-<name>.png. */
async function shot(page, name) {
	const dir = process.env.KD_E2E_OUT
	if (dir) await page.screenshot({ path: `${dir}/E138-${name}.png` }).catch(() => {})
}

async function storeCamera(page, board, cam) {
	await page.evaluate(([k, v]) => localStorage.setItem(k, v), [`knorke.cam.${board}`, JSON.stringify(cam)])
}

/**
 * In the page: every control of the view (or of the open sheet) that is now fully in the window and in its room, the
 * part of its scroll container clear of every sticky part (the head, the column heads, and for the lanes the row
 * heads): IntersectionObserver against the window (ratio 1, what Playwright's toBeInViewport({ ratio: 1 }) measures,
 * the scroll containers' clipping included), inside the room, and document.elementFromPoint at its centre is the
 * control or inside it. A control taller than the room (a card with a long text) counts when it fills the room from
 * top to bottom and the point at the centre of its visible part finds it.
 *
 * @param {import('playwright').Page} page the page
 * @param {string} sel the controls
 * @param {'y'|'x'} axis the direction of the sweep (for the parts that stick out of the room)
 * @return {Promise<object>} seen (keys reached now), all keys, why (the reason per key not reached), parts (the
 *   controls cut by the room's edge: key, lo, hi, fits), room, scroll, head
 */
const scan = (page, sel, axis = 'y') => page.evaluate(async ([s, axis]) => {
	const els = [...document.querySelectorAll(s)].filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 })
	const tag = s.includes('sheet') ? 's' : s.includes('lane') ? 'l' : s.includes('vertical') ? 'v' : 't'
	const key = (el, i) => el.getAttribute('data-knorke-reach-key') ?? (el.setAttribute('data-knorke-reach-key', tag + i), tag + i)
	const keys = els.map(key)
	const ratios = new Map()
	if (els.length > 0) {
		await new Promise((resolve) => {
			const io = new IntersectionObserver((es) => {
				for (const e of es) ratios.set(e.target, e.intersectionRatio)
				if (ratios.size >= els.length) { io.disconnect(); resolve() }
			}, { threshold: [0, 0.5, 0.999, 1] })
			for (const el of els) io.observe(el)
		})
	}
	const sheet = document.querySelector('[data-knorke-timeview-sheet]')
	const v = document.querySelector('[data-knorke-timeview]')
	const lanes = document.querySelector('[data-knorke-timeview-lanes]')
	const heads = document.querySelector('.knorke-timeview__laneheads')
	const box = sheet ?? v
	const b = box.getBoundingClientRect()
	const room = { top: Math.max(b.top, 0), bottom: Math.min(b.bottom, innerHeight), left: Math.max(b.left, 0), right: Math.min(b.right, innerWidth) }
	if (!sheet) {
		for (const el of v.querySelectorAll('[data-knorke-timeview-top], [data-knorke-timeview-thead]')) room.top = Math.max(room.top, el.getBoundingClientRect().bottom)
	}
	const roomOf = (el) => {
		if (sheet || !lanes || !lanes.contains(el) || heads?.contains(el)) return room
		const l = lanes.getBoundingClientRect()
		return { ...room, left: Math.max(room.left, l.left, heads ? heads.getBoundingClientRect().right : l.left), right: Math.min(room.right, l.right) }
	}
	const seen = []
	const why = {}
	const parts = []
	els.forEach((el, i) => {
		const r = el.getBoundingClientRect()
		const q = ratios.get(el) ?? 0
		if (q === 0) return
		const m = roomOf(el)
		const at = [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)].join(',')
		// 1 px of slack: the head's own bottom line (transparent until the view scrolls) may touch a control's box
		const across = r.left >= m.left - 1 && r.right <= m.right + 1
		const down = r.top >= m.top - 1 && r.bottom <= m.bottom + 1
		const tall = r.height > m.bottom - m.top - 1
		const wide = r.width > m.right - m.left - 1
		const hitAt = (x, y) => { const e = document.elementFromPoint(x, y); return { ok: !!e && (e === el || el.contains(e)), e } }
		const lo = axis === 'x' ? r.left : r.top
		const hi = axis === 'x' ? r.right : r.bottom
		const fits = axis === 'x' ? !wide : !tall
		const cut = { key: keys[i], lo, hi, fits, roomLo: axis === 'x' ? m.left : m.top, roomHi: axis === 'x' ? m.right : m.bottom }
		// a control wider than its room (a lane title with a picture and a long name) counts when it spans the room across
		if (wide && down && r.left <= m.left + 0.5 && r.right >= m.right - 0.5) {
			const h = hitAt((m.left + m.right) / 2, r.top + r.height / 2)
			if (h.ok) seen.push(keys[i])
			else why[keys[i]] = 'wide, covered by ' + (h.e ? h.e.tagName + '.' + h.e.className : 'nothing') + ' @' + at
			return
		}
		if (tall && across && r.top <= m.top + 0.5 && r.bottom >= m.bottom - 0.5) {
			const h = hitAt(r.left + r.width / 2, (m.top + m.bottom) / 2)
			if (h.ok) seen.push(keys[i])
			else why[keys[i]] = 'tall, covered by ' + (h.e ? h.e.tagName + '.' + h.e.className : 'nothing') + ' @' + at
			return
		}
		if (!across || !down) { why[keys[i]] = `outside its room ${JSON.stringify({ l: Math.round(m.left), t: Math.round(m.top), r: Math.round(m.right), b: Math.round(m.bottom) })} @` + at; parts.push(cut); return }
		if (q < 0.999) { why[keys[i]] = 'ratio ' + q.toFixed(3) + ' @' + at; parts.push(cut); return }
		// a text that wraps: the middle of its first line (the box's centre may fall beside a shorter last line)
		const rs = el.getClientRects()
		const c = rs.length > 1 ? rs[0] : r
		const h = hitAt(c.x + c.width / 2, c.y + c.height / 2)
		if (!h.ok) { why[keys[i]] = 'covered by ' + (h.e ? h.e.tagName + '.' + h.e.className : 'nothing') + ' @' + at; return }
		seen.push(keys[i])
	})
	const hit = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) }
	const head = sheet ? { ok: true } : {
		title: hit(v?.querySelector('.knorke-timeview__title')), close: hit(v?.querySelector('[data-knorke-timeview-close]')),
		switches: [...(v?.querySelectorAll('[data-knorke-timeview-switch]') ?? [])].map(hit),
	}
	if (!sheet) head.ok = head.title && head.close && head.switches.length > 0 && head.switches.every(Boolean)
	return {
		seen, all: keys, why, parts, room,
		scroll: { top: box?.scrollTop ?? 0, h: box?.scrollHeight ?? 0, ch: box?.clientHeight ?? 0, left: lanes?.scrollLeft ?? 0, w: lanes?.scrollWidth ?? 0, cw: lanes?.clientWidth ?? 0 },
		head,
	}
}, [sel, axis])

/**
 * In the page: a free spot to start a swipe or put the wheel, inside `area` (the view, the lanes or the sheet), clear
 * of every control and every sticky part, nearest to (fx, fy) of the area's visible box.
 *
 * @param {import('playwright').Page} page the page
 * @param {string} area the selector of the area
 * @param {number} fx 0..1 across
 * @param {number} fy 0..1 down
 * @param {string} [avoid] what the spot must not lie on besides the controls
 * @return {Promise<{x: number, y: number}|null>} the spot
 */
const freeSpot = (page, area, fx, fy, avoid = '') => page.evaluate(([a, fx, fy, avoid]) => {
	const el = document.querySelector(a)
	if (!el) return null
	const r = el.getBoundingClientRect()
	const top = Math.max(r.top, 0, ...[...document.querySelectorAll('[data-knorke-timeview-top], [data-knorke-timeview-thead]')].filter(() => !document.querySelector('[data-knorke-timeview-sheet]')).map((x) => x.getBoundingClientRect().bottom))
	const box = { left: Math.max(r.left, 0) + 4, right: Math.min(r.right, innerWidth) - 4, top: top + 4, bottom: Math.min(r.bottom, innerHeight) - 4 }
	const bad = 'button, input, a, [data-knorke-timeview-event], [data-knorke-timeview-lanehead], .knorke-timeview__laneheads, [data-knorke-timeview-top]' + (avoid ? ', ' + avoid : '')
	const want = { x: box.left + (box.right - box.left) * fx, y: box.top + (box.bottom - box.top) * fy }
	let best = null
	for (let y = box.top; y <= box.bottom; y += 8) {
		for (let x = box.left; x <= box.right; x += 8) {
			const at = document.elementFromPoint(x, y)
			if (!at || !el.contains(at) || at.closest(bad)) continue
			const d = Math.hypot(x - want.x, y - want.y)
			if (!best || d < best.d) best = { x, y, d }
		}
	}
	return best && { x: best.x, y: best.y }
}, [area, fx, fy, avoid])

/** One person on one device: a scroll step (wheel or swipe) and a press (click or tap) at a point. */
function hands(actor, cdp, touch) {
	const page = actor.page
	/** waits until no scroll container moves any more (a fling or a smooth scroll has ended) */
	const still = async () => {
		let last = ''
		for (let i = 0; i < 30; i++) {
			const now = await page.evaluate(() => [...document.querySelectorAll('[data-knorke-timeview], [data-knorke-timeview-lanes], [data-knorke-timeview-sheet]')].map((e) => e.scrollTop + ',' + e.scrollLeft).join(';'))
			if (now === last) return
			last = now
			await sleep(60)
		}
	}
	return {
		touch,
		still,
		async step(at, dx, dy) {
			if (!touch) {
				await page.mouse.move(at.x, at.y)
				await page.mouse.wheel(dx, dy)
				await sleep(60)
				await still()
				return
			}
			// a finger: a slow swipe against the scroll direction, no fling
			const to = { x: at.x - dx, y: at.y - dy }
			await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at.x, y: at.y }] })
			for (let i = 1; i <= 10; i++) {
				await sleep(24)
				await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: at.x + (to.x - at.x) * i / 10, y: at.y + (to.y - at.y) * i / 10 }] })
			}
			await sleep(120)
			await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
			await sleep(60)
			await still()
		},
		async press(p) {
			if (!touch) {
				await page.mouse.click(p.x, p.y)
			} else {
				await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y }] })
				await sleep(40)
				await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
			}
			await sleep(120)
		},
	}
}

/** The centre of the visible part (in the window, below the view's head unless a sheet is open) of the first element of `sel` with a box, or null. */
const centre = (page, sel) => page.evaluate((s) => {
	const el = [...document.querySelectorAll(s)].find((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 })
	if (!el) return null
	const r = el.getBoundingClientRect()
	const top = document.querySelector('[data-knorke-timeview-sheet]') || el.closest('[data-knorke-timeview-top]') ? 0 : document.querySelector('[data-knorke-timeview-top]')?.getBoundingClientRect().bottom ?? 0
	const y0 = Math.max(r.top, top, 0)
	const y1 = Math.min(r.bottom, innerHeight)
	const x0 = Math.max(r.left, 0)
	const x1 = Math.min(r.right, innerWidth)
	return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }
}, sel)

/**
 * Scrolls `area` step by step (wheel or swipe from a free spot) from where it stands to its end in one direction and
 * collects every control of `sel` that was fully in view and clear once. A control that sticks out of the room's far
 * edge and fits gets a shorter step, as a person aims at it; the sweep stops when the scroll offset stays.
 *
 * @return {Promise<object>} reached, all, order, steps, head, heads, scroll, why
 */
async function sweep(page, h, sel, area, { dx = 0, dy = 0, fy = 0.6, avoid = '', reached = new Set(), order = [], why = {}, stop = false } = {}) {
	const axis = dx !== 0 ? 'x' : 'y'
	const dir = Math.sign(dx || dy)
	let full = Math.abs(dx || dy)
	let all = []
	let head = true
	const heads = []
	let last = null
	let still = 0
	let steps = 0
	let scroll = null
	let aimed = false
	for (; steps < 400; steps++) {
		const got = await scan(page, sel, axis)
		all = got.all
		Object.assign(why, got.why)
		for (const k of got.seen) if (!reached.has(k)) { reached.add(k); order.push(k) }
		if (!got.head.ok) { head = false; heads.push(got.head) }
		scroll = got.scroll
		if (stop && reached.size > 0) break
		const pos = axis === 'x' ? got.scroll.left : got.scroll.top
		// a person moves about three quarters of what is in view per notch run or swipe
		if (full === 0 || steps === 0) full = Math.max(120, Math.min(Math.abs(dx || dy) * 3, Math.round(0.75 * (axis === 'x' ? got.room.right - got.room.left : got.room.bottom - got.room.top))))
		const moved = last === null || Math.abs(pos - last) >= 1
		if (!moved && !aimed) { if (++still >= 2) break } else still = 0
		last = pos
		// aim: the nearest control not reached yet that sticks out of the far edge, fits, and can come in whole
		let step = full
		if (!(aimed && !moved)) {
			for (const p of got.parts) {
				if (reached.has(p.key)) continue
				// one that fits: its far edge in; one larger than the room: its near edge out, so it spans the room
				const need = p.fits ? (dir > 0 ? p.hi - p.roomHi + 3 : p.roomLo - p.lo + 3) : (dir > 0 ? p.lo - p.roomLo + 3 : p.roomHi - p.hi + 3)
				const room = p.fits ? (dir > 0 ? p.lo - p.roomLo : p.roomHi - p.hi) : (dir > 0 ? p.hi - p.roomHi : p.roomLo - p.lo)
				if (need > 0 && need < step && need <= room + 3) step = Math.max(need, 12)
			}
		}
		aimed = step < full
		const at = await freeSpot(page, area, dx > 0 ? 0.7 : dx < 0 ? 0.3 : 0.5, dy < 0 ? 0.3 : fy, avoid)
		if (!at) break
		const wasSheet = await page.evaluate(() => {
			if (!window.__reachLog) { window.__reachLog = []; for (const n of ['touchstart', 'touchmove', 'touchend', 'touchcancel', 'pointerdown', 'pointercancel', 'pointerup', 'click', 'scroll']) window.addEventListener(n, (e) => window.__reachLog.push(n + (n === 'click' || n === 'pointerup' ? '@' + Math.round(e.clientX) + ',' + Math.round(e.clientY) + ':' + e.target.tagName : '')), true) }
			window.__reachLog.length = 0
			return document.querySelector('[data-knorke-timeview-sheet]') !== null
		})
		const under = await page.evaluate(([p, d]) => [p, { x: p.x - d.x, y: p.y - d.y }].map((q) => { const e = document.elementFromPoint(q.x, q.y); return e ? e.tagName + '.' + (e.getAttribute('class') ?? '') + ' ev=' + (e.closest('[data-knorke-timeview-event]')?.getAttribute('data-knorke-timeview-event') ?? '-') : null }).join(' → '), [at, { x: axis === 'x' ? dir * step : 0, y: axis === 'y' ? dir * step : 0 }])
		if (h.touch && step < 48) {
			// a finger moved less than ~20 px is a tap: back by 48 px, then forward by the aimed step plus 48
			await h.step(at, axis === 'x' ? -dir * 48 : 0, axis === 'y' ? -dir * 48 : 0)
			step += 48
		}
		await h.step(at, axis === 'x' ? dir * step : 0, axis === 'y' ? dir * step : 0)
		if (!wasSheet && await page.evaluate(() => document.querySelector('[data-knorke-timeview-sheet]') !== null)) {
			const opened = await page.evaluate(() => document.querySelector('[data-knorke-timeview-sheet]').getAttribute('data-knorke-timeview-sheet'))
			const log = await page.evaluate(() => window.__reachLog.filter((x, i, a) => x !== a[i - 1]).join(' '))
			why['!'] = `[${log}] a ${dx ? 'sideways' : 'downward'} scroll step from ${Math.round(at.x)},${Math.round(at.y)} (${under}) opened the sheet of ${opened}, scroll ${pos} → ${JSON.stringify((await scan(page, sel, axis)).scroll)}`
			break
		}
	}
	return { reached, all, order, steps, head, heads, scroll, why }
}


/** Scrolls `area` until the control `one` is fully in view and clear (or the end), returns its centre. */
async function reach(page, h, one, area, dy) {
	const got = await sweep(page, h, one, area, { dy, stop: true })
	return got.reached.size > 0 ? centre(page, one) : null
}

/**
 * Waits until "Vertical" stands: every card there, its pictures loaded, no sheet over it, and the cards' boxes the
 * same in four looks in a row (100 ms apart). A sheet that stays open is reported, never closed here.
 *
 * @param {import('playwright').Page} page the page
 * @param {string} cards the cards
 * @param {number} count how many there must be
 * @return {Promise<{stands: boolean, sheet: string|null, cards: number, pictures: number}>} what the last look saw
 */
async function settled(page, cards, count) {
	let last = ''
	let same = 0
	let now = null
	for (let i = 0; i < 80; i++) {
		now = await page.evaluate((s) => {
			const els = [...document.querySelectorAll(s)]
			return {
				cards: els.length,
				pictures: els.flatMap((el) => [...el.querySelectorAll('img')]).filter((el) => !el.complete || el.naturalWidth === 0).length,
				sheet: document.querySelector('[data-knorke-timeview-sheet]')?.getAttribute('data-knorke-timeview-sheet') ?? null,
				boxes: els.map((el) => { const r = el.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(',') }).join(';'),
			}
		}, cards)
		same = now.cards === count && now.pictures === 0 && now.sheet === null && now.boxes === last ? same + 1 : 0
		if (same >= 3) break
		last = now.boxes
		await sleep(100)
	}
	return { stands: same >= 3, sheet: now.sheet, cards: now.cards, pictures: now.pictures }
}

/** The case of one device: the views in the light and the dark theme. */
const reachPass = (device, viewport) => ({
	id: 'E138',
	...(viewport ? { pass: `${viewport.width}x${viewport.height}` } : {}),
	title: 'Zeitansichten erreichbar wie ein Mensch scrollt (Job 674): Tabelle, „By category“, „Vertical“ und Blatt auf langem Inhalt nur per Mausrad und Fingerwisch, jedes Bedienelement ganz im Bild und nicht verdeckt, das letzte zuletzt; ' + device + ', hell und dunkel',
	timeoutMs: 1500000,
	async run(t, world) {
		const board = await world.board(`E138 Erreichbar ${device}`)
		const P = ulid()
		const C = ulid()
		const img = stripesPng(240, 180)
		const lanes = Object.fromEntries([0, 1, 2, 3].map((i) => [`l0000000${i + 1}`, { o: 'i' + i, h: ROW, t: ['Planung und Genehmigung', 'Rückbau und Rohbau', 'Technische Gebäudeausrüstung', 'Innenausbau und Abnahme'][i] }]))
		const cats = [{ id: 'pol', name: 'Politik und Staat', color: 'koralle' }, { id: 'ges', name: 'Gesellschaft und Alltag', color: 'salbei' }, { id: 'tec', name: 'Technik und Umwelt', color: 'indigo' }]
		const bars = Array.from({ length: BARS }, () => ulid())
		const ids = EVENTS.map(() => ulid())
		const ops = [
			put.frame(P, { x: 0, y: 0, w: PW, h: PH, data: { title: 'Umbau Gemeindezentrum', lanes, tl: { start: '2027-01-04', unit: 'week', v: 2 } } }),
			...bars.map((id, i) => put.shape(id, { parent: P, x: HEAD + (i + 1) * UNIT, y: AXIS + (i % 4) * ROW + 16, w: UNIT, h: 48, data: { kind: 'tlBar', text: `${TASKS[i % TASKS.length]} (Abschnitt ${Math.floor(i / TASKS.length) + 1})` }, style: { fill: '#a2d9fe', stroke: '#0275a9', strokeWidth: 1 } })),
			put.frame(C, { x: CX, y: 0, w: CW, h: CH, data: { title: 'Deutsche Geschichte nach 1945 – Ereignisse in Ost und West', ch: { start: '1945', unit: 'year', scale: 'even', v: 2, cats } } }),
			put.shape(ulid(), { parent: C, x: CX + PAD + 4 * UNIT, y: 380, w: 41 * UNIT, h: 24, data: { kind: 'chPeriod', from: '1949', to: '1990', text: 'Teilung Deutschlands in zwei Staaten' }, style: { fill: '#b3e8b3' } }),
			put.shape(ulid(), { parent: C, x: CX + PAD + 45 * UNIT, y: 380, w: 9 * UNIT, h: 24, data: { kind: 'chPeriod', from: '1990', to: '1999', text: 'Bonner Übergangszeit' }, style: { fill: '#fde2a7' } }),
			...EVENTS.map(([at, text, cat, kind, pic, src], i) => put.shape(ids[i], {
				parent: C, x: CX + PAD + (Number(at.slice(0, 4)) - 1945) * UNIT - 92, y: i % 2 ? 250 : 20, w: 184, h: pic ? 186 : 130,
				data: { kind: 'chEvent', at, side: i % 2 ? 'below' : 'above', text, cat, ...(kind ? { evKind: kind } : {}), ...(pic ? { img: [img], imgR: 750 } : {}), ...(src ? { src } : {}) },
				style: {},
			})),
		]
		const res = await seedOps('alice', board, ops)
		t.must(res?.ok !== false, '[D] (0) Plan und Zeitstrahl angelegt', res)
		const n0 = (await serverMap('alice', board)).size
		const WALL = ids[EVENTS.findIndex((e) => e[1] === WALL_TEXT)]
		const LAST = ids[EVENTS.length - 1]

		const runs = [
			{ name: 'Laptop hell', viewport: LAPTOP, touch: false, scheme: 'light' },
			{ name: 'Laptop dunkel', viewport: LAPTOP, touch: false, scheme: 'dark' },
			{ name: 'Tablet hell', viewport: TABLET, touch: true, scheme: 'light' },
			{ name: 'Tablet dunkel', viewport: TABLET, touch: true, scheme: 'dark' },
			{ name: 'Telefon hell', viewport: PHONE, touch: true, scheme: 'light', phone: true },
			{ name: 'Telefon dunkel', viewport: PHONE, touch: true, scheme: 'dark', phone: true },
		].filter((run) => run.name.startsWith(device))
		for (const run of runs) {
			const a = await world.actor(`alice-reach-${run.viewport.width}-${run.scheme}`, { user: 'alice', touch: run.touch, viewport: run.viewport, colorScheme: run.scheme })
			const pa = a.page
			try {
				const R = run.name
				let cdp = null
				const reopen = async (cam) => {
					if (cdp) await cdp.detach().catch(() => {})
					await pa.goto(BASE + '/status.php')
					await storeCamera(pa, board, cam)
					await openBoard(a, board)
					cdp = run.touch ? await a.ctx.newCDPSession(pa) : null
					return hands(a, cdp, run.touch)
				}
				const pressAt = async (h, sel) => {
					const p = await centre(pa, sel)
					if (p) await h.press(p)
					return p
				}
				/** Opens a view the way the person does: a tap on the frame (phone) or the frame's tab and its menu. */
				const open = async (h, frame, tabX, section, action, want) => {
					if (run.phone) {
						await h.press(await K.w2s(pa, tabX, CH / 2))
					} else {
						await h.press(await K.w2s(pa, tabX, -18))
						await until(async () => JSON.stringify(await K.selection(pa)) === JSON.stringify([frame]), { timeout: 3000 })
						if (!(await centre(pa, `[data-knorke-action=${action}]`))) await pressAt(h, `[data-knorke-section=${section}]`)
						await until(() => centre(pa, `[data-knorke-action=${action}]`), { timeout: 3000 })
						await pressAt(h, `[data-knorke-action=${action}]`)
					}
					return until(() => pa.locator(`${VIEW}[data-knorke-timeview=${want}][data-knorke-timeview-id="${frame}"]`).count(), { timeout: 5000 })
				}
				const tall = (s) => s.h > s.ch + 1
				const cards = '[data-knorke-timeview-vertical] [data-knorke-timeview-event]'
				const missing = (sw) => [...(sw.why['!'] ? ['! ' + sw.why['!']] : []), ...sw.all.filter((k) => !sw.reached.has(k)).map((k) => k + ': ' + (sw.why[k] ?? 'never seen'))]

				t.step(`(1) ${R}: die Tabelle des Plans`)
				let h = await reopen(run.phone ? { x: -100, y: -600, scale: 0.4 } : { x: -60, y: -80, scale: 1 })
				t.must(await open(h, P, run.phone ? HEAD + 6 * UNIT : 40, 'timeline', 'tl-table', 'table'), `[C] (1) ${R}: die Tabelle ist offen`)
				const cell = run.phone ? '[data-knorke-timeview-entry] [data-knorke-timeview-text]' : '[data-knorke-timeview-entry] input[data-knorke-timeview-cell]'
				await shot(pa, `${run.viewport.width}-${run.scheme}-table`)
				const tb = await sweep(pa, h, cell, VIEW, { dy: 240 })
				t.check(tall(tb.scroll), `[D] (1) ${R}: die Tabelle ist länger als das Fenster`, tb.scroll)
				t.check(tb.all.length >= BARS * (run.phone ? 3 : 3), `[D] (1) ${R}: jede Zeile hat ihre Felder`, tb.all.length)
				t.check(missing(tb).length === 0, `[C] (1) ${R}: jedes Feld jeder Zeile einmal ganz im Bild, nicht unter Kopf oder Spaltenköpfen`, { missing: missing(tb).slice(0, 8), n: missing(tb).length, steps: tb.steps })
				const lastRow = await pa.evaluate((c) => { const es = [...document.querySelectorAll('[data-knorke-timeview-entry]')]; const l = es[es.length - 1]; return [...l.querySelectorAll(c.replace('[data-knorke-timeview-entry] ', ''))].map((el) => el.getAttribute('data-knorke-reach-key')) }, cell)
				t.check(lastRow.length > 0 && lastRow.every((k) => tb.order.indexOf(k) >= tb.order.length - lastRow.length - 8), `[C] (1) ${R}: die letzte Zeile kommt zuletzt`, { lastRow, tail: tb.order.slice(-6) })
				t.check(tb.head, `[C] (1) ${R}: Titel, Umschalter und ✕ nach jedem Schritt treffbar`, tb.heads.slice(0, 2))
				if (!run.phone) {
					const lastKey = lastRow[lastRow.length - 1]
					await pressAt(h, `[data-knorke-reach-key="${lastKey}"]`)
					t.check(await until(() => pa.evaluate((k) => document.activeElement?.getAttribute('data-knorke-reach-key') === k, lastKey), { timeout: 3000 }), `[C] (1) ${R}: ein Druck auf das letzte Feld gibt ihm den Fokus`)
				}

				let tapClick = null
				if (!run.phone) {
					t.step(`(2) ${R}: „By category“ quer`)
					h = await reopen({ x: CX - 60, y: -80, scale: 1 })
					t.must(await open(h, C, CX + 40, 'chrono', 'ch-lanes', 'lanes'), `[C] (2) ${R}: „By category“ ist offen`)
					await shot(pa, `${run.viewport.width}-${run.scheme}-lanes`)
					// an event is tapped at its title beside the ring (dense rings overlap, their titles never do)
					const ev = '[data-knorke-timeview-lanes] [data-knorke-timeview-event] .knorke-timeview__lanetext, [data-knorke-timeview-lanegrip], [data-knorke-timeview-lanename], [data-knorke-timeview-cat-add]'
					// across to the end, a screen down, back across, … until the view's foot
					const across = { reached: new Set(), order: [], why: {}, head: true, heads: [], steps: 0, all: [] }
					for (let pass = 0, dir = 1; pass < 8; pass++, dir = -dir) {
						const one = await sweep(pa, h, ev, '[data-knorke-timeview-lanes]', { dx: 240 * dir, avoid: '.knorke-timeview__laneev', reached: across.reached, order: across.order, why: across.why })
						Object.assign(across, { all: one.all, scroll: one.scroll, head: across.head && one.head, heads: [...across.heads, ...one.heads], steps: across.steps + one.steps })
						const got = await scan(pa, ev)
						if (got.scroll.top + got.scroll.ch >= got.scroll.h - 1) { if (pass > 0) break; continue }
						const at = await freeSpot(pa, VIEW, 0.5, 0.6, '.knorke-timeview__laneev')
						if (!at) break
						await h.step(at, 0, Math.round((got.room.bottom - got.room.top) * 0.7))
					}
					t.check(across.scroll.w > across.scroll.cw + 1, `[D] (2) ${R}: die Spuren sind breiter als das Fenster`, across.scroll)
					t.check(missing(across).length === 0, `[C] (2) ${R}: jedes Ereignis und jeder Zeilenkopf einmal ganz im Bild, nicht unter den Zeilenköpfen`, { missing: missing(across).slice(0, 8), n: missing(across).length, steps: across.steps })
					t.check(across.head, `[C] (2) ${R}: der Kopf bleibt treffbar`, across.heads.slice(0, 2))
					const lastEv = `[data-knorke-timeview-lanes] [data-knorke-timeview-event="${LAST}"] .knorke-timeview__lanetext`
					// the last event (2025) lies in the first row: up to the top, across to the right end
					await sweep(pa, h, lastEv, VIEW, { dy: -240 })
					const lastAt = await sweep(pa, h, lastEv, '[data-knorke-timeview-lanes]', { dx: 240, avoid: '.knorke-timeview__laneev', stop: true })
					t.check(lastAt.reached.size === 1, `[C] (2) ${R}: am rechten Ende steht das letzte Ereignis (2025) ganz im Bild`, lastAt.why)
					await pressAt(h, lastEv)
					t.check(await until(() => pa.locator(`[data-knorke-timeview-sheet="${LAST}"]`).count(), { timeout: 3000 }), `[C] (2) ${R}: es öffnet sein Blatt`)
					await pressAt(h, '[data-knorke-timeview-sheet-close]')
					await until(async () => (await pa.locator('[data-knorke-timeview-sheet]').count()) === 0, { timeout: 3000 })
					await pressAt(h, '[data-knorke-timeview-switch=vertical]')
				} else {
					h = await reopen({ x: CX - 100, y: -600, scale: 0.4 })
					// the browser sends the tap's click after its touchend, on a busy host only once the view is open
					await pa.evaluate(() => {
						window.__tapClick = null
						window.addEventListener('click', (e) => { window.__tapClick = `${e.target.tagName} ev=${e.target.closest?.('[data-knorke-timeview-event]')?.getAttribute('data-knorke-timeview-event') ?? '-'}` }, { capture: true, once: true })
					})
					await open(h, C, CX + 300, '', '', 'vertical')
					tapClick = await until(() => pa.evaluate(() => window.__tapClick), { timeout: 3000 })
				}

				t.step(`(3) ${R}: „Vertical“`)
				t.must(await until(() => pa.locator(`${VIEW}[data-knorke-timeview=vertical]`).count(), { timeout: 5000 }), `[C] (3) ${R}: „Vertical“ ist offen`)
				await shot(pa, `${run.viewport.width}-${run.scheme}-vertical`)
				const steady3 = await settled(pa, cards, EVENTS.length)
				t.must(steady3.sheet === null, `[C] (3) ${R}: vor dem Messen von „Vertical“ ist kein Blatt offen`, { ...steady3, tapClick })
				t.must(steady3.stands, `[C] (3) ${R}: „Vertical“ steht (alle Karten und Bilder da, nichts bewegt sich)`, steady3)
				const vt = await sweep(pa, h, cards, VIEW, { dy: 240 })
				t.check(tall(vt.scroll), `[D] (3) ${R}: „Vertical“ ist länger als das Fenster`, vt.scroll)
				t.check(vt.all.length === EVENTS.length, `[D] (3) ${R}: alle 40 Ereignisse`, vt.all.length)
				t.check(missing(vt).length === 0, `[C] (3) ${R}: jede Karte einmal ganz im Bild, nicht unter dem Kopf`, { missing: missing(vt).slice(0, 8), n: missing(vt).length, steps: vt.steps })
				t.check(vt.head, `[C] (3) ${R}: der Kopf bleibt nach jedem Schritt treffbar`, vt.heads.slice(0, 2))
				const lastCard = `${cards}[data-knorke-timeview-event="${LAST}"]`
				const lastKey = await pa.evaluate((s) => document.querySelector(s)?.getAttribute('data-knorke-reach-key'), lastCard)
				t.check(vt.order[vt.order.length - 1] === lastKey, `[C] (3) ${R}: die letzte Karte kommt zuletzt`, vt.order.slice(-3))
				await pressAt(h, lastCard)
				t.check(await until(() => pa.locator(`[data-knorke-timeview-sheet="${LAST}"]`).count(), { timeout: 3000 }), `[C] (3) ${R}: die letzte Karte öffnet ihr Blatt`)
				await pressAt(h, '[data-knorke-timeview-sheet-close]')
				await until(async () => (await pa.locator('[data-knorke-timeview-sheet]').count()) === 0, { timeout: 3000 })

				t.step(`(4) ${R}: zurück zu „Mauerfall“, sein Blatt`)
				const steady4 = await settled(pa, cards, EVENTS.length)
				t.must(steady4.sheet === null, `[C] (4) ${R}: vor dem Messen von „Vertical“ ist kein Blatt offen`, steady4)
				t.must(steady4.stands, `[C] (4) ${R}: „Vertical“ steht (alle Karten und Bilder da, nichts bewegt sich)`, steady4)
				const wall = `${cards}[data-knorke-timeview-event="${WALL}"]`
				const wp = await reach(pa, h, wall, VIEW, -240)
				t.must(wp, `[C] (4) ${R}: „Mauerfall“ nach oben gescrollt ganz im Bild und frei`)
				await h.press(wp)
				t.must(await until(() => pa.locator(`[data-knorke-timeview-sheet="${WALL}"]`).count(), { timeout: 3000 }), `[C] (4) ${R}: sein Blatt ist offen`)
				await sleep(300)
				await shot(pa, `${run.viewport.width}-${run.scheme}-sheet`)
				const sheetSel = '[data-knorke-timeview-sheet]'
				const ctl = '[data-knorke-timeview-sheet-close], [data-knorke-timeview-sheet-src], [data-knorke-timeview-sheet-link]'
				const sh = await sweep(pa, h, ctl, sheetSel, { dy: 240, fy: 0.5, avoid: 'img' })
				t.check(tall(sh.scroll), `[D] (4) ${R}: das Blatt ist länger als das Fenster`, sh.scroll)
				t.check(sh.all.length === 3 && missing(sh).length === 0, `[C] (4) ${R}: Schließen, Quelle und „Open source“ ganz im Bild und frei`, { all: sh.all, missing: missing(sh) })
				const linkKey = await pa.evaluate(() => document.querySelector('[data-knorke-timeview-sheet-link]')?.getAttribute('data-knorke-reach-key'))
				t.check(sh.order[sh.order.length - 1] === linkKey, `[C] (4) ${R}: „Open source“ kommt zuletzt`, sh.order)
				const popup = pa.waitForEvent('popup', { timeout: 5000 }).catch(() => null)
				await pressAt(h, '[data-knorke-timeview-sheet-link]')
				const pop = await popup
				t.check(pop !== null, `[C] (4) ${R}: „Open source“ öffnet die Quelle`)
				if (pop) await pop.close().catch(() => {})
				// back up in the sheet: its close button, then the view
				const cp = await reach(pa, h, '[data-knorke-timeview-sheet-close]', sheetSel, -240)
				if (cp) await h.press(cp)
				await until(async () => (await pa.locator('[data-knorke-timeview-sheet]').count()) === 0, { timeout: 3000 })
				t.check(await pa.locator('[data-knorke-timeview-sheet]').count() === 0, `[C] (4) ${R}: das Blatt schließt mit seinem ✕`)

				if (run.phone) {
					t.step(`(4b) ${R}: schließen und wieder antippen, der Tipp öffnet nur die Ansicht`)
					// job 783: the view's code is loaded now, so it opens at once at the finger's lift and the browser's
					// click of the same tap lands in it
					await pressAt(h, '[data-knorke-timeview-close]')
					t.must(await until(async () => (await pa.locator(VIEW).count()) === 0, { timeout: 3000 }), `[C] (4b) ${R}: die Ansicht ist zu`)
					const at = await K.w2s(pa, CX + 300, CH / 2)
					await pa.evaluate(() => {
						window.__tapClick = null
						window.addEventListener('click', (e) => { window.__tapClick = `${e.target.tagName} ev=${e.target.closest?.('[data-knorke-timeview-event]')?.getAttribute('data-knorke-timeview-event') ?? '-'}` }, { capture: true, once: true })
					})
					await h.press(at)
					t.must(await until(() => pa.locator(`${VIEW}[data-knorke-timeview=vertical]`).count(), { timeout: 5000 }), `[C] (4b) ${R}: „Vertical“ ist wieder offen`)
					const click = await until(() => pa.evaluate(() => window.__tapClick), { timeout: 3000 })
					const again = await settled(pa, cards, EVENTS.length)
					t.must(again.sheet === null, `[C] (4b) ${R}: der Tipp hat kein Blatt geöffnet`, { ...again, click })
					t.check(typeof click === 'string' && !click.endsWith('ev=-'), `[D] (4b) ${R}: der Klick des Tipps fiel auf eine Karte`, click)
					await shot(pa, `${run.viewport.width}-${run.scheme}-reopened`)
					const under = await pa.evaluate((p) => document.elementFromPoint(p.x, p.y)?.closest('[data-knorke-timeview-event]')?.getAttribute('data-knorke-timeview-event') ?? null, at)
					t.must(under !== null, `[D] (4b) ${R}: unter dem Finger liegt eine Karte`)
					await h.press(at)
					t.check(await until(() => pa.locator(`[data-knorke-timeview-sheet="${under}"]`).count(), { timeout: 3000 }), `[C] (4b) ${R}: ein eigener Tipp auf sie öffnet ihr Blatt`)
					await shot(pa, `${run.viewport.width}-${run.scheme}-own-tap`)
				}
				if (cdp) await cdp.detach().catch(() => {})
			} finally {
				await world.drop(a)
			}
		}

		t.step('(5) Ansehen und Scrollen senden nichts')
		t.check((await serverMap('alice', board)).size === n0, '[B] (5) unverändert beim Server')
	},
})

export const E138 = reachPass('Laptop')
export const E138_TABLET = reachPass('Tablet', TABLET)
export const E138_PHONE = reachPass('Telefon', PHONE)

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * The reference boards and their layout check (factory job 637): plain layout bugs are caught by the machine before
 * anyone looks. dev/refboards/run.sh runs this case in every job's checks, in a throwaway stack of its own.
 *
 * E127 alice, three boards of her own seeded from dev/e2e/fixtures/refboards.json ("Referenz Chronik", "Referenz
 * Projektplan", "Referenz Notizen und Formen", built through the app's code by fixtures/refboards.mjs), fresh ids.
 * "No collision" means: no text over another text or a picture (lib/layout.mjs collisions, its ALLOWED pairs only).
 * (job 782) On the project plan no visible piece of a dependency's line lies on a text of the plan either, wherever
 * the canvas or the export is checked: (1), (4), (5).
 *   (1) desktop 1440 × 900: each board loads whole; the texts and pictures the canvas draws (__knorke.layoutBoxes,
 *       live) collide nowhere;
 *   (2) the editor of each kind opened by a double click (events: point, card, compact card, picture card, key
 *       event, key event with a second line, key event with a picture; period; bar, milestone; note, shape, text,
 *       note pad title, frame title, mind map node): it lies over no picture and no text of another item; (job 640) the
 *       editor of an event with a picture covers its whole card, own picture included, on an opaque ground, and grows
 *       with twenty more lines beyond the card without a scroll bar, its top on the card; with forty more the board
 *       moves up, the editor stays whole above the bars (its foot hit by elementFromPoint); its own edge and shadow;
 *       (round 5) the picture card low on the board, opened again: the board moves up at once, the whole editor is seen
 *       before any key; where a long paragraph still scrolls, a hint shows that more text follows; (round 6) the editor
 *       opens at its full width (GROW_WIDE, never narrower than the card) and keeps width and place while the text grows;
 *       what of its neighbours lies under it, it hides (elementFromPoint hits the editor);

 *   (3) "Lanes" and "Vertical" of the chronology: no collision among the texts and pictures of the view;
 *   (4) the PNG export of each board ("As seen"): the boxes of the export collide nowhere; the file is a PNG;
 *   (5) a phone 390 × 844 (finger): each board on the canvas, then the chronology's vertical view by a tap: no
 *       collision, no horizontal scrolling;
 *   (6) right after each way of creating an event its stored box holds its kind (refboards.json sizes, eventSize +
 *       EV_ABOVE: at least as wide and as high; a card beside its point and one further out are larger) and a fresh layout of the
 *       chronology (__knorke.layoutBoxes stale, layoutOps) would not change it: a click on the line, the key E, a dropped picture file, an
 *       uploaded picture, Ctrl+D and Ctrl+C / Ctrl+V of an event of each kind; the server stores the same;
 *   (7) the fixed set of screenshots in out/<ns>/refboards/ (copied by run.sh --shots).
 * Own boards, no instance setting: before E09. Flake gate: --only E127 --repeat 3.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene (canvas, editor, layout), [C] session and UI
 * (views, export, menus), [B] the server, [D] a harness precondition.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { K, BASE, DESKTOP, PHONE, openBoard, until, settle, itemMap, serverMap, seedOps, sleep, put, ulid, centerOf } from '../lib/harness.mjs'
import { outDir } from '../lib/bridge.mjs'
import { BOARD_MENUS, menuAction } from '../lib/moderation.mjs'
import { isPng } from '../lib/png.mjs'
import { collisions, linesOverTexts, markSources, domBoxes, overlaps } from '../lib/layout.mjs'
import { freshIds } from './boards6b.mjs'
/** (job 640, round 6) GROW_WIDE of src/scene/TextEditor.js: the width a covering editor opens with, room allowing (px) */
const GROW_WIDE = 480

const SNAPSHOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'refboards.json')
const VIEW = '[data-knorke-timeview]'
const EDITOR = 'textarea[data-knorke-editor]'
const CUT_DIALOG = '[data-knorke-dialog=export-cut]'
/** The stem and point of an event below or above its card (chronoFrame.js EV_ABOVE). */
const STEM = 64

/** The folder of the screenshots (run.sh copies it with --shots). */
export function shotDir() {
	return path.join(outDir(), 'refboards')
}

/** Stores the camera the board opens with. */
async function storeCamera(page, board, cam) {
	await page.evaluate(([k, v]) => localStorage.setItem(k, v), [`knorke.cam.${board}`, JSON.stringify(cam)])
}

/** Opens the board with world point (wx, wy) in the middle of the viewport at scale; waits for every item. */
async function look(actor, board, n, wx, wy, scale = 1) {
	const vp = actor.page.viewportSize()
	// an open board stores its own camera when the page goes: leave it first, then store ours on the same origin
	await actor.page.goto('about:blank')
	await actor.page.goto(BASE + '/status.php')
	await storeCamera(actor.page, board, { x: wx - vp.width / 2 / scale, y: wy - vp.height / 2 / scale, scale })
	await openBoard(actor, board)
	const ok = await until(async () => (await itemMap(actor.page)).size === n, { timeout: 10000 })
	// pictures decode, fonts settle
	await actor.page.evaluate(() => document.fonts?.ready).catch(() => {})
	await sleep(400)
	return ok
}

/** The boxes the board draws (live: as the canvas, else as the export), in world units and on the page. */
function sceneBoxes(page, live) {
	return page.evaluate(async (lv) => {
		const k = window.__knorke
		const r = typeof k?.layoutBoxes === 'function' ? await k.layoutBoxes(lv) : null
		if (!r) return null
		const s = (b) => {
			const p = k.worldToScreen(b.x, b.y)
			const q = k.worldToScreen(b.x + b.w, b.y + b.h)
			return { ...b, x: p.x, y: p.y, w: q.x - p.x, h: q.y - p.y }
		}
		return { world: r.boxes, lines: r.lines ?? null, screen: r.boxes.map(s), failed: r.failed, stale: r.stale }
	}, live)
}

/** (Job 782) The dependency lines over a text of the plan (its own, its bars' and milestones'); null when none was drawn. */
function crossed(r, items, plan) {
	const inPlan = (id) => id === plan || items.get(id)?.parent === plan
	const lines = (r?.lines ?? []).filter((l) => inPlan(items.get(l.owner)?.data?.start?.item) && inPlan(items.get(l.owner)?.data?.end?.item))
	return lines.length > 0 ? linesOverTexts(lines, r.world.filter((b) => inPlan(b.owner))) : null
}

/** The world box of an item (children of a frame are relative to it). */
function absOf(items, id) {
	let it = items.get(id)
	let x = it.x
	let y = it.y
	while (it.parent && items.has(it.parent)) {
		it = items.get(it.parent)
		x += it.x
		y += it.y
	}
	return { x, y, w: items.get(id).w, h: items.get(id).h }
}

/** The kind of an event's box in refboards.json sizes. */
function sizeKey(data) {
	const pic = Array.isArray(data?.img) && data.img.length > 0
	if (data?.evKind === 'point') return 'point'
	if (data?.evKind === 'image') return pic ? 'image' : 'card'
	if (data?.evKind === 'big') return pic ? 'bigPicture' : 'big'
	return 'card'
}

/**
 * Its box holds the card of its kind: at least as wide (a card pushed beside its point by another one on the same
 * date spans card and point, chronoFrame.js layOnce) and at least as high as its kind and its stem (a card further
 * out has a longer one; one below the line starts EV_BELOW under it, `less` = EV_ABOVE − EV_BELOW lower). That it
 * is exactly the layout's box, the check "stale" says.
 */
const fits = (it, s, less) => !!it && it.w >= s.w - 0.5 && it.h >= s.h - (it.data?.side === 'below' ? less : 0) - 0.5

/** One DragEvent of a dragged PNG file at a client point (as E121). */
function fileDrag(page, type, x, y, b64) {
	return page.evaluate(([ty, cx, cy, data]) => {
		const dt = new DataTransfer()
		dt.items.add(new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], 'aldrin.png', { type: 'image/png' }))
		const el = document.elementFromPoint(cx, cy)
		const e = new DragEvent(ty, { bubbles: true, cancelable: true, composed: true, clientX: cx, clientY: cy, dataTransfer: dt })
		el.dispatchEvent(e)
		return { prevented: e.defaultPrevented, on: el.tagName }
	}, [type, x, y, b64])
}

/** The Aldrin photo (WebP pieces of refboards.json) as PNG in base64: the app takes PNG and JPEG files only. */
function pngOf(page, pieces) {
	return page.evaluate(async (url) => {
		const img = new Image()
		img.src = url
		await img.decode()
		const c = document.createElement('canvas')
		c.width = img.naturalWidth
		c.height = img.naturalHeight
		c.getContext('2d').drawImage(img, 0, 0)
		return c.toDataURL('image/png').replace(/^data:[^,]+,/, '')
	}, pieces.join(''))
}

/** Runs `start` and waits for the download it triggers (null without one within `ms`). */
async function download(page, start, ms = 20000) {
	const [dl] = await Promise.all([page.waitForEvent('download', { timeout: ms }).catch(() => null), start()])
	if (!dl) return null
	const chunks = []
	for await (const c of await dl.createReadStream()) chunks.push(c)
	return { name: dl.suggestedFilename(), bytes: Buffer.concat(chunks) }
}

/** A finger tap through CDP. */
async function fingerTap(cdp, p) {
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y }] })
	await sleep(40)
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
	await sleep(80)
}

/**
 * The editor targets of a board: [name, id, world point to double click].
 *
 * @param {Map} items the items
 * @param {string} key the board's key
 * @return {Array<[string, string, {x: number, y: number}]>}
 */
function editorTargets(items, key) {
	const out = []
	const list = [...items.values()]
	const at = (name, it, fx, fy) => {
		if (!it) return
		const b = absOf(items, it.id)
		out.push([name, it.id, { x: b.x + b.w * fx, y: b.y + b.h * fy }])
	}
	if (key === 'chronik') {
		const evs = list.filter((i) => i.data?.kind === 'chEvent')
		const textPart = (name, it) => {
			if (!it) return
			// the card's text part: at the foot of a card above the line, at the top of one below it
			const b = absOf(items, it.id)
			const card = it.data.side === 'below' ? { y: b.y + STEM, h: b.h - STEM } : { y: b.y, h: b.h - STEM }
			out.push([name, it.id, { x: b.x + b.w / 2, y: card.y + card.h - 16 }])
		}
		textPart('Ereignis Punkt', evs.find((i) => i.data.evKind === 'point'))
		textPart('Ereignis Karte', evs.find((i) => !i.data.evKind && i.data.at === '1953-06-17'))
		textPart('Ereignis kompakte Karte', evs.find((i) => i.data.at === '1989-10-09'))
		textPart('Ereignis Bildkarte', evs.find((i) => i.data.evKind === 'image'))
		textPart('Schlüsselereignis', evs.find((i) => i.data.evKind === 'big' && !i.data.img && !String(i.data.text).includes('\n')))
		textPart('Schlüsselereignis mit zweiter Zeile', evs.find((i) => i.data.evKind === 'big' && String(i.data.text).includes('\n')))
		textPart('Schlüsselereignis mit Bild', evs.find((i) => i.data.evKind === 'big' && i.data.img))
		at('Zeitabschnitt', list.find((i) => i.data?.kind === 'chPeriod' && i.data.display === 'bracket'), 0.5, 0.5)
	} else if (key === 'plan') {
		at('Balken', list.find((i) => i.data?.kind === 'tlBar'), 0.5, 0.5)
		at('Meilenstein', list.find((i) => i.data?.kind === 'tlMilestone'), 0.5, 0.5)
	} else {
		at('Notiz', list.find((i) => i.t === 'sticky'), 0.5, 0.5)
		at('Form', list.find((i) => i.t === 'shape'), 0.5, 0.5)
		at('Text', list.find((i) => i.t === 'text'), 0.5, 0.5)
		at('Titel des Notizblocks', list.find((i) => i.t === 'pad'), 0.5, 0.06)
		at('Knoten der Mindmap', list.find((i) => i.t === 'mindmap'), 0.5, 0.5)
		const f = list.find((i) => i.t === 'frame')
		if (f) out.push(['Rahmentitel', f.id, { x: f.x + 60, y: f.y - 16 }])
	}
	return out
}

/** Waits until a time view stands still (two equal measurements): on a busy machine it is still being laid out after a fixed half second. */
async function standsStill(page) {
	let before = ''
	return until(async () => {
		await sleep(300)
		const now = JSON.stringify(await page.evaluate(domBoxes, VIEW))
		const still = now === before
		before = now
		return still
	}, { timeout: 10000 })
}

export const E127 = {
	id: 'E127',
	title: 'Referenzboards und Layoutprüfung (Job 637): Chronik, Projektplan, Notizen und Formen mit echtem Inhalt; kein Text über Text oder Bild auf dem Board, im Editor jeder Art, in „Lanes“, „Vertical“, im PNG-Export und am Telefon; gespeicherte Größe jedes neuen Ereignisses = Größe seiner Art; feste Screenshots',
	async run(t, world) {
		const snap = JSON.parse(fs.readFileSync(SNAPSHOT, 'utf8'))
		const SHOTS = shotDir()
		fs.mkdirSync(SHOTS, { recursive: true })
		// the set of one run only: no picture of an earlier one stays
		for (const n of fs.readdirSync(SHOTS)) if (n.endsWith('.png')) fs.rmSync(path.join(SHOTS, n))
		const shot = (page, name) => page.screenshot({ path: path.join(SHOTS, name) }).catch(() => {})
		const boards = []
		for (const spec of snap.boards) {
			const board = await world.board(`E127 ${spec.title}`)
			const built = freshIds(spec)
			const res = await seedOps('alice', board, built.ops)
			t.must(Array.isArray(res) && res.every((r) => r === 'ok'), `[D] ${spec.title}: gesät (${built.ops.length} Ops)`, res)
			boards.push({ ...spec, board, id: built.id, n: built.ops.length })
		}
		const chron = boards.find((b) => b.key === 'chronik')
		const report = (hits) => hits.slice(0, 8)

		const a = await world.actor('alice-refboards', { user: 'alice', viewport: DESKTOP })
		const pa = a.page
		try {
			for (const b of boards) {
				t.step(`(1) ${b.title}: das Board`)
				const srv = await serverMap('alice', b.board)
				const f = srv.get(b.id)
				// the chronology at its dense spot of autumn 1989, the others whole
				let cx = f.x + f.w / 2
				if (b.key === 'chronik') {
					const mf = [...srv.values()].find((i) => i.data?.evKind === 'image')
					cx = f.x + mf.x + mf.w / 2
				}
				t.must(await look(a, b.board, b.n, cx, f.y + f.h / 2), `[C] (1) ${b.title}: alle ${b.n} Items in der Szene`, (await itemMap(pa)).size)
				const items = await itemMap(pa)
				await shot(pa, `${b.key}-board.png`)
				// a check, no must: against a base without the hook (run.sh --base) the screenshots still come
				const live = await sceneBoxes(pa, true)
				t.check(live && live.world.length > 0, `[D] (1) ${b.title}: __knorke.layoutBoxes liefert Boxen`, live && live.world.length)
				t.check(live && live.failed.length === 0, `[S] (1) ${b.title}: jedes Item ließ sich vermessen`, live?.failed)
				t.check(live && live.stale.length === 0, `[S] (1) ${b.title}: gespeichert, wie das Layout legt (ein frisches Layout verschiebt nichts)`, live?.stale)
				const hits = collisions(markSources(live?.world ?? [], items))
				t.check(hits.length === 0, `[S] (1) ${b.title}: kein Text über Text oder Bild auf dem Board (${live?.world.length} Boxen)`, report(hits))
				if (b.key === 'plan') {
					const over = crossed(live, items, b.id)
					t.check(over?.length === 0, `[S] (1) ${b.title}: keine Abhängigkeitslinie läuft durch einen Text`, over)
				}

				t.step(`(2) ${b.title}: die Editoren`)
				for (const [name, id, p] of editorTargets(items, b.key)) {
					// many openings of one board: the app's request limiter would answer 429
					await world.limiterReset().catch(() => {})
					t.must(await look(a, b.board, b.n, p.x, p.y), `[D] (2) ${name}: das Board ist offen`)
					const s = await K.w2s(pa, p.x, p.y)
					await pa.mouse.dblclick(s.x, s.y)
					const open = await until(async () => (await pa.locator(EDITOR).count()) > 0, { timeout: 3000 })
					t.check(open, `[S] (2) ${name}: ein Doppelklick öffnet den Editor`, await K.selection(pa))
					if (!open) {
						await shot(pa, `debug-editor-${name.replace(/[^a-z]+/gi, '-')}.png`)
						await pa.keyboard.press('Escape')
						continue
					}
					const ed = await pa.locator(EDITOR).first().boundingBox()
					const now = await sceneBoxes(pa, true)
					const its = await itemMap(pa)
					const marked = markSources(now?.screen ?? [], its)
					// (job 640) an event with a picture: its editor covers its card, own picture included, on an opaque ground
					const own = marked.filter((x) => x.owner === id)
					const covers = b.key === 'chronik' && own.some((x) => x.kind === 'picture')
					const under = marked.filter((x) => (x.owner !== id || (x.kind === 'picture' && !covers)) && overlaps({ x: ed.x, y: ed.y, w: ed.width, h: ed.height }, x))
					// (round 6) the covering editor opens wider than its card, on an opaque ground above its neighbours: what
					// lies under it must be hidden by it (elementFromPoint hits the editor), never show through or lie on top
					const hidden = covers ? await pa.evaluate((pts) => pts.map(([x, y]) => document.elementFromPoint(x, y)?.matches?.('textarea[data-knorke-editor]') === true),
						under.map((x) => [Math.min(Math.max(x.x + x.w / 2, ed.x + 2), ed.x + ed.width - 2), Math.min(Math.max(x.y + x.h / 2, ed.y + 2), ed.y + ed.height - 2)])) : []
					const over = under.filter((x, i) => !hidden[i])
					t.check(now && over.length === 0, `[S] (2) ${name}: ${covers ? 'der Editor verdeckt ganz, was unter ihm liegt' : 'der Editor liegt über keinem Bild und keinem fremden Text'}`, { editor: ed, over: over.slice(0, 6).map((x) => [x.kind, x.owner, x.text?.slice(0, 30), Math.round(x.x), Math.round(x.y), Math.round(x.w), Math.round(x.h)]) })
					if (covers) {
						const ground = await pa.locator(EDITOR).first().evaluate((el) => {
							const m = getComputedStyle(el).backgroundColor.match(/[\d.]+/g)?.map(Number) ?? []
							return { bg: getComputedStyle(el).backgroundColor, opaque: m.length === 3 || (m.length === 4 && m[3] === 1) }
						})
						const inside = own.every((x) => x.x >= ed.x - 1 && x.y >= ed.y - 1 && x.x + x.w <= ed.x + ed.width + 1 && x.y + x.h <= ed.y + ed.height + 1)
						t.check(ground.opaque && inside, `[S] (2) ${name}: der Editor deckt die ganze Karte samt Bild auf deckendem Grund ab`, { ground, editor: ed, own: own.map((x) => [x.kind, Math.round(x.x), Math.round(x.y), Math.round(x.w), Math.round(x.h)]) })
						// (round 6) at its full width from opening, as wide as it may get, and so it stays while typing (L6)
						const full = Math.max(GROW_WIDE, ...own.map((x) => x.w)) - 1
						t.check(ed.width >= full, `[S] (2) ${name}: der Editor öffnet gleich in voller Breite`, { editor: ed, full })
						const same = (g) => Math.abs(g.left - ed.x) <= 1 && Math.abs(g.right - g.left - ed.width) <= 1
						if (name === 'Ereignis Bildkarte') await shot(pa, 'chronik-editor-bildkarte.png')
						if (name === 'Schlüsselereignis mit Bild') await shot(pa, 'chronik-editor-schluesselereignis-bild.png')
						// a longer text: the editor grows beyond the card, never a scroll bar, its top stays on the card; then the text as it was
						const before = await pa.locator(EDITOR).first().inputValue()
						const where = () => pa.locator(EDITOR).first().evaluate((el) => {
							const r = el.getBoundingClientRect()
							const o = el.parentElement
							const ob = o.getBoundingClientRect()
							return { left: r.left, right: r.right, top: r.top, h: r.height, bottom: r.bottom, sh: el.scrollHeight, ch: el.clientHeight, ov: getComputedStyle(el).overflowY, scroll: o.scrollTop, obottom: ob.bottom }
						})
						await pa.keyboard.press('End')
						for (let i = 1; i <= 20; i++) await pa.keyboard.type(`\nZeile ${i}`)
						const grown = await until(async () => {
							const g = await where()
							return g.h > ed.height + 20 && g.sh <= g.ch + 1 && Math.abs(g.top - ed.y) <= 1 && g.scroll === 0 && same(g) ? g : null
						}, { timeout: 3000 })
						t.check(!!grown, `[S] (2) ${name}: der Editor wächst mit dem Text über die Karte hinaus, nur in die Höhe, ohne Scrollbalken, die Oberkante bleibt an der Karte`, { ed, now: await where().catch(() => null) })
						if (name === 'Ereignis Bildkarte') await shot(pa, 'chronik-editor-bildkarte-lang.png')
						// (round 3) taller than the room down to the bars at the bottom: the board moves up with the text, the
						// editor's whole width at its foot (the caret's line) stays above the bars, its top below the bars at the top
						for (let i = 1; i <= 40; i++) await pa.keyboard.type(`\nNoch eine Zeile ${i} eines längeren Textes`)
						const shown = await until(async () => {
							const g = await where()
							const hits = await pa.evaluate(([l, r, top, bottom]) => [[l + 6, bottom - 6], [(l + r) / 2, bottom - 6], [r - 6, bottom - 6], [(l + r) / 2, top + 6]]
								.every(([x, y]) => document.elementFromPoint(x, y)?.matches?.('textarea[data-knorke-editor]') === true) &&
								[...document.querySelectorAll('[data-knorke-format]')].every((el) => { const q = el.getBoundingClientRect(); return q.width === 0 || q.bottom <= top + 1 || q.top >= bottom - 1 || q.right <= l + 1 || q.left >= r - 1 }), [g.left, g.right, g.top, g.bottom])
							return hits && g.scroll === 0 && g.top < ed.y - 20 && same(g) ? g : null
						}, { timeout: 4000 })
						t.check(!!shown, `[S] (2) ${name}: ein Text länger als der Platz bis unten: das Board rückt hoch, der Editor bleibt ganz sichtbar über den Leisten und so breit wie beim Öffnen, die Format-Leiste liegt nicht auf ihm`, { ed, now: await where().catch(() => null) })
						if (name === 'Ereignis Bildkarte') await shot(pa, 'chronik-editor-bildkarte-sehr-lang.png')
						const edge = await pa.locator(EDITOR).first().evaluate((el) => getComputedStyle(el).boxShadow)
						t.check(/rgba\(0, 0, 0, 0\.45\)/.test(edge), `[S] (2) ${name}: der Editor hat über seine ganze Höhe eine eigene Kante und einen Schatten`, edge)
						await pa.locator(EDITOR).first().fill(before)
						if (name === 'Ereignis Bildkarte') {
							// (round 5) the card low on the board, opened again with a longer text: the board moves up at once,
							// the whole editor is seen before any key, at its full width; a long paragraph keeps that width, a hint shows more text below
							await pa.locator(EDITOR).first().fill(before + Array.from({ length: 12 }, (_, i) => `\nAbsatz ${i + 1} eines längeren Textes`).join(''))
							await pa.keyboard.press('Escape')
							await until(async () => (await pa.locator(EDITOR).count()) === 0, { timeout: 3000 })
							await sleep(600)
							await world.limiterReset().catch(() => {})
							t.must(await look(a, b.board, b.n, p.x, p.y - 300), `[D] (2) ${name}: das Board ist offen, die Karte unten`)
							const s0 = await K.w2s(pa, p.x, p.y)
							await pa.mouse.dblclick(s0.x, s0.y)
							const reopened = await until(async () => (await pa.locator(EDITOR).count()) > 0, { timeout: 3000 })
							const whole = reopened && await until(async () => {
								const g = await where()
								const s1 = await K.w2s(pa, p.x, p.y)
								const hits = await pa.evaluate(([l, r, top, bottom]) => [[l + 6, bottom - 6], [(l + r) / 2, bottom - 6], [r - 6, bottom - 6], [(l + r) / 2, top + 6]]
									.every(([x, y]) => document.elementFromPoint(x, y)?.matches?.('textarea[data-knorke-editor]') === true), [g.left, g.right, g.top, g.bottom])
								return hits && g.sh <= g.ch + 1 && g.scroll === 0 && s1.y < s0.y - 20 && g.right - g.left >= full ? g : null
							}, { timeout: 3000 })
							t.check(!!whole, `[S] (2) ${name}: unten geöffnet rückt das Board sofort hoch, der ganze Editor ist ohne Tippen in voller Breite zu sehen`, { s0, now: reopened ? await where().catch(() => null) : null })
							await shot(pa, 'chronik-editor-bildkarte-unten.png')
							if (reopened) {
								const card = await where()
								const para = Array.from({ length: 90 }, (_, i) => `Satz ${i + 1} eines langen Absatzes über den Abend.`).join(' ')
								await pa.locator(EDITOR).first().fill(para)
								const wide = await until(async () => {
									const g = await where()
									if (Math.abs(g.left - card.left) > 1 || Math.abs(g.right - card.right) > 1) return null
									const more = await pa.evaluate(() => {
										const ta = document.querySelector('textarea[data-knorke-editor]')
										ta.scrollTop = 0
										ta.dispatchEvent(new Event('scroll'))
										const m = document.querySelector('[data-knorke-editor-more]')
										const r = m?.getBoundingClientRect()
										return !!m && getComputedStyle(m).display !== 'none' && r.height > 0 && document.elementFromPoint((r.left + r.right) / 2, r.bottom - 4)?.matches?.('textarea[data-knorke-editor]') === true
									})
									return g.sh <= g.ch + 1 || more ? { ...g, more } : null
								}, { timeout: 3000 })
								t.check(!!wide, `[S] (2) ${name}: ein langer Absatz lässt Breite und Platz des Editors, wie sie sind; passt er nicht, zeigt ein Hinweis unten, dass Text folgt`, { card, now: await where().catch(() => null) })
								await shot(pa, 'chronik-editor-bildkarte-absatz.png')
								await pa.locator(EDITOR).first().fill(before)
							}
							// (round 7) the card at the top, its top level with the bars there (Board/Outline/Share, zoom bar): at
							// its full width the editor would reach under them; the board moves down on opening, so every corner
							// of the editor is the editor and its top is below the bars
							await pa.keyboard.press('Escape')
							await until(async () => (await pa.locator(EDITOR).count()) === 0, { timeout: 3000 })
							await sleep(600)
							const bars = () => pa.evaluate(() => {
								const rs = [...document.querySelectorAll('[data-knorke-chrome]')].map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0 && r.top < 200 && r.height < 160)
								return rs.length ? { top: Math.min(...rs.map((r) => r.top)), bottom: Math.max(...rs.map((r) => r.bottom)) } : null
							})
							const vh = pa.viewportSize().height
							let wy = p.y + vh / 2 - 200
							await world.limiterReset().catch(() => {})
							t.must(await look(a, b.board, b.n, p.x, wy), `[D] (2) ${name}: das Board ist offen, die Karte oben`)
							const bar = await bars()
							// one correction: put the card's top 4 px below the top of the bars
							const s2 = await K.w2s(pa, p.x, p.y)
							const top0 = s2.y - (s.y - Math.min(...own.map((x) => x.y)))
							wy += top0 - ((bar?.top ?? 60) + 4)
							await world.limiterReset().catch(() => {})
							t.must(await look(a, b.board, b.n, p.x, wy), `[D] (2) ${name}: das Board ist offen, die Karte oben an den Leisten`)
							const s3 = await K.w2s(pa, p.x, p.y)
							await pa.mouse.dblclick(s3.x, s3.y)
							const opened = await until(async () => (await pa.locator(EDITOR).count()) > 0, { timeout: 3000 })
							const free = opened && await until(async () => {
								const g = await where()
								const corners = await pa.evaluate(([l, r, top, bottom]) => [[l + 6, top + 6], [r - 6, top + 6], [l + 6, bottom - 6], [r - 6, bottom - 6]]
									.map(([x, y]) => document.elementFromPoint(x, y)?.matches?.('textarea[data-knorke-editor]') === true), [g.left, g.right, g.top, g.bottom])
								return corners.every(Boolean) && g.scroll === 0 && g.right - g.left >= full && (!bar || g.top >= bar.bottom) ? { ...g, corners } : null
							}, { timeout: 3000 })
							t.check(!!free, `[S] (2) ${name}: oben geöffnet rückt das Board nach unten, alle vier Ecken des Editors sind der Editor, keine Leiste liegt auf ihm, volle Breite`, { bar, s3, now: opened ? await where().catch(() => null) : null })
							await shot(pa, 'chronik-editor-bildkarte-oben.png')
							// (job 655) the card at the right and at the left edge, partly beyond the screen: on opening the board
							// moves sideways once, so the editor covers the whole card (no strip of the photo beside it); typing
							// moves nothing sideways
							const vw = pa.viewportSize().width
							const cardL = Math.min(...own.map((x) => x.x)) - s.x
							const cardR = Math.max(...own.map((x) => x.x + x.w)) - s.x
							for (const [side, sx] of [['rechts', vw + 20 - cardR], ['links', -20 - cardL]]) {
								await pa.keyboard.press('Escape')
								await pa.keyboard.press('Escape')
								await until(async () => (await pa.locator(EDITOR).count()) === 0, { timeout: 3000 })
								await sleep(400)
								await world.limiterReset().catch(() => {})
								t.must(await look(a, b.board, b.n, p.x + (vw / 2 - sx), p.y), `[D] (2) ${name}: das Board ist offen, die Karte am Rand ${side}`)
								const sp = await K.w2s(pa, p.x, p.y)
								// on the part of the card inside the screen, clear of the side bars
								const hx = side === 'rechts' ? sp.x + cardL + 24 : sp.x + cardR - 24
								await pa.mouse.dblclick(hx, sp.y)
								const opened2 = await until(async () => (await pa.locator(EDITOR).count()) > 0, { timeout: 3000 })
								const covered = opened2 && await until(async () => {
									const ed2 = await pa.locator(EDITOR).first().boundingBox()
									const mine = markSources((await sceneBoxes(pa, true))?.screen ?? [], await itemMap(pa)).filter((x) => x.owner === id)
									if (!ed2 || !mine.length) return null
									const pic = mine.find((x) => x.kind === 'picture')
									const inside2 = mine.every((x) => x.x >= ed2.x - 1 && x.y >= ed2.y - 1 && x.x + x.w <= ed2.x + ed2.width + 1 && x.y + x.h <= ed2.y + ed2.height + 1)
									const hits = pic && await pa.evaluate(([l, r, top, bottom]) => [[l + 3, top + 3], [r - 3, top + 3], [l + 3, bottom - 3], [r - 3, bottom - 3], [(l + r) / 2, (top + bottom) / 2]]
										.every(([x, y]) => document.elementFromPoint(x, y)?.matches?.('textarea[data-knorke-editor]') === true), [pic.x, pic.x + pic.w, pic.y, pic.y + pic.h])
									return inside2 && hits && ed2.width >= full ? { ed: ed2, pic } : null
								}, { timeout: 3000 })
								t.check(!!covered, `[S] (2) ${name}: am Rand ${side} geöffnet rückt das Board zur Seite, der Editor deckt die ganze Karte samt Bild, keine Leiste liegt auf ihm`, { sp, hx, now: opened2 ? await pa.locator(EDITOR).first().boundingBox().catch(() => null) : null })
								await shot(pa, `chronik-editor-bildkarte-${side}.png`)
								if (opened2) {
									const c0 = await K.w2s(pa, p.x, p.y)
									await pa.keyboard.press('End')
									await pa.keyboard.type(' zehn Zeich')
									await sleep(300)
									const c1 = await K.w2s(pa, p.x, p.y)
									t.check(Math.abs(c1.x - c0.x) <= 1, `[S] (2) ${name}: am Rand ${side} rückt beim Tippen nichts zur Seite`, { c0, c1 })
									await pa.locator(EDITOR).first().fill(before)
								}
							}
						}
					}

					if (b.key === 'chronik' && name.startsWith('Ereignis Karte')) await shot(pa, 'chronik-editor-karte.png')
					if (!covers && name === 'Ereignis Bildkarte') await shot(pa, 'chronik-editor-bildkarte.png')
					if (!covers && name === 'Schlüsselereignis mit Bild') await shot(pa, 'chronik-editor-schluesselereignis-bild.png')
					await pa.keyboard.press('Escape')
					await pa.keyboard.press('Escape')
				}

				t.step(`(4) ${b.title}: PNG-Export`)
				const exp = await sceneBoxes(pa, false)
				const eh = collisions(markSources(exp?.world ?? [], await itemMap(pa)))
				t.check(exp && exp.failed.length === 0 && eh.length === 0, `[S] (4) ${b.title}: im Export kein Text über Text oder Bild (${exp?.world.length} Boxen)`, exp ? { failed: exp.failed, hits: report(eh) } : null)
				if (b.key === 'plan') {
					const over = crossed(exp, await itemMap(pa), b.id)
					t.check(over?.length === 0, `[S] (4) ${b.title}: im Export läuft keine Abhängigkeitslinie durch einen Text`, over)
				}
				const file = await download(pa, async () => {
					await pa.keyboard.press('Escape')
					await menuAction(pa, 'export-png', { menus: BOARD_MENUS })
					// gekürzte Texte: „As seen“ (the board as it looks)
					const dlg = pa.locator(CUT_DIALOG).first()
					if (await dlg.waitFor({ state: 'visible', timeout: 3000 }).then(() => true, () => false)) {
						await pa.locator(`${CUT_DIALOG} [data-knorke-export-texts=seen] input[type=radio]`).first().check()
						await pa.locator(`${CUT_DIALOG} [data-knorke-action=export-cut-save]`).first().click()
					}
				})
				t.check(!!file && isPng(file.bytes), `[C] (4) ${b.title}: der Export ist ein PNG`, file?.name)
				if (file) fs.writeFileSync(path.join(SHOTS, `${b.key}-export.png`), file.bytes)
			}

			t.step('(3) „Lanes“ und „Vertical“ der Chronik')
			for (const [view, action] of [['lanes', 'ch-lanes'], ['vertical', 'ch-vertical']]) {
				await world.limiterReset().catch(() => {})
				const srv = await serverMap('alice', chron.board)
				const f = srv.get(chron.id)
				t.must(await look(a, chron.board, chron.n, f.x + 400, f.y + f.h / 2), `[D] (3) ${view}: das Board ist offen`)
				// the frame's tab selects the chronology
				const tab = await K.w2s(pa, f.x + 40, f.y - 16)
				await pa.mouse.click(tab.x, tab.y)
				t.must(await until(async () => JSON.stringify(await K.selection(pa)) === JSON.stringify([chron.id]), { timeout: 3000 }), `[D] (3) ${view}: die Chronik ist gewählt`, await K.selection(pa))
				await pa.locator('[data-knorke-section=chrono]').first().click({ timeout: 3000 })
				await pa.locator(`[data-knorke-action=${action}]`).first().click({ timeout: 3000 })
				t.must(await until(() => pa.locator(`${VIEW}[data-knorke-timeview=${view}]`).count(), { timeout: 5000 }), `[C] (3) die Ansicht „${view}“`)
				t.must(await standsStill(pa), `[D] (3) die Ansicht „${view}“ steht still`)
				const boxes = markSources(await pa.evaluate(domBoxes, VIEW), await itemMap(pa))
				const hits = collisions(boxes)
				t.check(boxes.some((x) => x.kind === 'text') && hits.length === 0, `[C] (3) „${view}“: kein Text über Text oder Bild (${boxes.length} Boxen)`, report(hits))
				// (round 1) a title cut to nothing has an empty box, which collisions skips: each one is there and has a width
				const titles = await pa.evaluate((sel) => [...document.querySelectorAll(`${sel} [data-knorke-timeview-title]`)].map((el) => [el.textContent.trim(), Math.round(el.getBoundingClientRect().width)]), VIEW)
				const gone = titles.filter(([, w]) => w < 1)
				t.check(titles.length >= [...(await itemMap(pa)).values()].filter((i) => i.data?.kind === 'chEvent').length && gone.length === 0, `[C] (3) „${view}“: jeder Titel steht da (${titles.length} Titel)`, gone.slice(0, 8))
				await shot(pa, `chronik-${view}.png`)
				await pa.keyboard.press('Escape')
			}
		} finally {
			await world.drop(a)
		}

		const p = await world.actor('alice-refboards-phone', { user: 'alice', touch: true, viewport: PHONE })
		const pp = p.page
		try {
			for (const b of boards) {
				t.step(`(5) Telefon: ${b.title}`)
				await world.limiterReset().catch(() => {})
				const srv = await serverMap('alice', b.board)
				const f = srv.get(b.id)
				t.must(await look(p, b.board, b.n, f.x + Math.min(f.w, 900) / 2, f.y + f.h / 2, 0.5), `[D] (5) ${b.title}: am Telefon geladen`)
				const live = await sceneBoxes(pp, true)
				const hits = collisions(markSources(live?.world ?? [], await itemMap(pp)))
				t.check(live && hits.length === 0, `[S] (5) ${b.title}: am Telefon kein Text über Text oder Bild`, report(hits))
				if (b.key === 'plan') {
					const over = crossed(live, await itemMap(pp), b.id)
					t.check(over?.length === 0, `[S] (5) ${b.title}: am Telefon läuft keine Abhängigkeitslinie durch einen Text`, over)
				}
				await shot(pp, `${b.key}-phone.png`)
			}
			t.step('(5) Telefon: die senkrechte Ansicht der Chronik')
			const f = (await serverMap('alice', chron.board)).get(chron.id)
			await look(p, chron.board, chron.n, f.x + 450, f.y + f.h / 2, 0.4)
			const cdp = await p.ctx.newCDPSession(pp)
			const at = await K.w2s(pp, f.x + 450, f.y + (f.data?.chLine?.y ?? f.h / 2))
			await fingerTap(cdp, at)
			t.must(await until(() => pp.locator(`${VIEW}[data-knorke-timeview=vertical]`).count(), { timeout: 5000 }), '[C] (5) ein Tipp auf die Chronik öffnet die senkrechte Ansicht')
			t.must(await standsStill(pp), '[D] (5) die senkrechte Ansicht steht still')
			const boxes = markSources(await pp.evaluate(domBoxes, VIEW), await itemMap(pp))
			const hits = collisions(boxes)
			t.check(boxes.length > 0 && hits.length === 0, `[C] (5) senkrecht am Telefon: kein Text über Text oder Bild (${boxes.length} Boxen)`, report(hits))
			const sw = await pp.evaluate(() => {
				const v = document.querySelector('[data-knorke-timeview]')
				return { page: document.scrollingElement.scrollWidth, view: v.scrollWidth, client: v.clientWidth }
			})
			t.check(sw.page <= PHONE.width && sw.view <= sw.client, '[C] (5) keine waagrechte Scrollleiste', sw)
			await shot(pp, 'chronik-vertical-phone.png')
		} finally {
			await world.drop(p)
		}

		t.step('(6) Größe direkt nach dem Anlegen, auf jedem Weg')
		await world.limiterReset().catch(() => {})
		await sizesAfterCreating(t, world, snap)
	},
}

/**
 * (6) On a chronology of its own: every way of creating an event stores the box of its kind.
 */
async function sizesAfterCreating(t, world, snap) {
	const S = snap.sizes
	const board = await world.board('E127 Anlegen')
	const F = ulid()
	const seeded = {}
	const ops = [put.frame(F, { x: 0, y: 0, w: 96 + 20 * 80, h: 900, data: { title: 'Anlegen', ch: { start: '2000', unit: 'year', scale: 'even', v: 2 } } })]
	const kinds = [['point', { evKind: 'point' }, '2003'], ['card', {}, '2006'], ['image', { evKind: 'image', img: snap.aldrin, imgR: 1008 }, '2009'], ['big', { evKind: 'big' }, '2012'], ['bigPicture', { evKind: 'big', img: snap.aldrin, imgR: 1008 }, '2015']]
	for (const [k, d, at] of kinds) {
		seeded[k] = ulid()
		const x = 48 + (Number(at) - 2000) * 80 - S[k].w / 2
		ops.push(put.shape(seeded[k], { parent: F, x, y: 450 - S[k].h, w: S[k].w, h: S[k].h, data: { kind: 'chEvent', at, side: 'above', text: 'Vorlage ' + k, ...d }, style: {} }))
	}
	const res = await seedOps('alice', board, ops)
	t.must(res.every((r) => r === 'ok'), '[D] (6) eine Chronik mit einem Ereignis jeder Art gesät', res)
	const a = await world.actor('alice-refboards-create', { user: 'alice', viewport: DESKTOP })
	const pa = a.page
	const mod = process.platform === 'darwin' ? 'Meta' : 'Control'
	const editorOpen = async () => (await pa.locator(EDITOR).count()) > 0
	const newEvent = async (before) => until(async () => [...(await itemMap(pa)).values()].find((i) => !before.has(i.id) && i.data?.kind === 'chEvent') ?? null, { timeout: 5000 })
	const ids = async () => new Set((await itemMap(pa)).keys())
	const made = []
	const checkNew = async (way, ev, want) => {
		t.must(ev, `[S] (6) ${way}: ein neues Ereignis`)
		const k = want ?? sizeKey(ev.data)
		t.check(fits(ev, S[k], snap.belowLess), `[S] (6) ${way}: gespeicherte Größe passt zu ${k} (mindestens ${S[k].w} breit und ${S[k].h} hoch, unter der Linie ${S[k].h - snap.belowLess})`, { w: ev.w, h: ev.h, kind: k, side: ev.data?.side })
		const lay = await sceneBoxes(pa, true)
		t.check(lay && !lay.stale.includes(ev.id), `[S] (6) ${way}: ein frisches Layout ändert die neue Box nicht (gespeichert wie gelegt)`, lay?.stale)
		made.push([way, ev.id])
	}
	const select = async (id) => {
		await pa.keyboard.press('Escape')
		await pa.keyboard.press('Escape')
		// on its drawn text: a card beside its point (another one on the same date) is not in its box's middle
		const target = async () => {
			const own = (await sceneBoxes(pa, true))?.screen.find((x) => x.owner === id && x.kind === 'text')
			if (own) return { x: own.x + own.w / 2, y: own.y + own.h / 2 }
			const b = absOf(await itemMap(pa), id)
			return K.w2s(pa, b.x + b.w / 2, b.y + (b.h - STEM) - 14)
		}
		let c = await target()
		// the line grew with every copy: the wheel pans it into view (stage Pan, as place.mjs panTo)
		for (let i = 0; i < 3 && (c.x < 120 || c.x > DESKTOP.width - 120 || c.y < 140 || c.y > DESKTOP.height - 120); i++) {
			await pa.mouse.move(DESKTOP.width / 2, DESKTOP.height / 2)
			await pa.mouse.wheel(c.x - DESKTOP.width / 2, c.y - DESKTOP.height / 2)
			await sleep(400)
			c = await target()
		}
		await pa.mouse.click(c.x, c.y)
		const ok = await until(async () => JSON.stringify(await K.selection(pa)) === JSON.stringify([id]), { timeout: 3000 })
		if (!ok) {
			await pa.screenshot({ path: path.join(shotDir(), `debug-select-${id.slice(-6)}.png`) }).catch(() => {})
			lastMiss = { at: c, selection: await K.selection(pa) }
		}
		if (await editorOpen()) await pa.keyboard.press('Escape')
		return ok
	}
	let lastMiss = null
	try {
		await pa.evaluate(([k, v]) => localStorage.setItem(k, v), [`knorke.cam.${board}`, JSON.stringify({ x: -40, y: -60, scale: 0.75 })])
		await openBoard(a, board)
		t.must(await until(async () => (await itemMap(pa)).size === ops.length, { timeout: 8000 }), '[D] (6) geladen')
		await settle([pa])

		// a click on the line
		let before = await ids()
		const f = (await itemMap(pa)).get(F)
		const lineY = f.y + (f.data?.chLine?.y ?? f.h / 2)
		const p = await K.w2s(pa, f.x + 48 + 18.1 * 80, lineY)
		await pa.mouse.move(p.x - 20, p.y)
		await pa.mouse.click(p.x, p.y)
		const e1 = await newEvent(before)
		if (await until(editorOpen, { timeout: 2000 })) {
			await pa.keyboard.type('Neu per Klick')
			await pa.keyboard.press('Escape')
		}
		await checkNew('Klick auf die Linie', e1)

		// the key E on the selected line (job 648: on a selected event E writes into it)
		t.must(await select(e1.id), '[D] (6) das neue Ereignis ist gewählt')
		await pa.keyboard.press('Escape')
		await pa.keyboard.press('Escape')
		const fl = (await itemMap(pa)).get(F)
		let edge = await K.w2s(pa, fl.x + 2.5 * 80, fl.y)
		for (let i = 0; i < 3 && (edge.x < 120 || edge.x > DESKTOP.width - 120 || edge.y < 140 || edge.y > DESKTOP.height - 120); i++) {
			await pa.mouse.move(DESKTOP.width / 2, DESKTOP.height / 2)
			await pa.mouse.wheel(edge.x - DESKTOP.width / 2, edge.y - DESKTOP.height / 2)
			await sleep(400)
			edge = await K.w2s(pa, fl.x + 2.5 * 80, fl.y)
		}
		await pa.mouse.click(edge.x, edge.y)
		t.must(await until(async () => JSON.stringify(await K.selection(pa)) === JSON.stringify([F]), { timeout: 3000 }), '[D] (6) die Chronik ist gewählt', await K.selection(pa))
		before = await ids()
		await pa.keyboard.press('e')
		const e2 = await newEvent(before)
		if (await until(editorOpen, { timeout: 2000 })) await pa.keyboard.press('Escape')
		await checkNew('Taste E', e2)

		// a dropped picture file on the picture field of the selected event (job 645: only while a file is dragged, on its card)
		t.must(await select(e2.id), '[D] (6) das zweite Ereignis ist gewählt')
		await settle([pa])
		t.check(((await K.scene(pa))?.chronoUi?.field ?? null) === null, '[S] (6) ohne Ziehen kein Bildfeld (Job 645)')
		const b64 = await pngOf(pa, snap.aldrin)
		const e2c = await centerOf(pa, e2.id)
		await fileDrag(pa, 'dragover', e2c.x, e2c.y, b64)
		const field = await until(async () => (await K.scene(pa))?.chronoUi?.field ?? null, { timeout: 3000 })
		t.must(field, '[D] (6) beim Ziehen zeigt sich sein Bildfeld')
		const fp = await K.w2s(pa, field.x + field.w / 2, field.y + field.h / 2)
		await fileDrag(pa, 'dragover', fp.x, fp.y, b64)
		const d = await fileDrag(pa, 'drop', fp.x, fp.y, b64)
		t.check(d.prevented, '[S] (6) die Szene nimmt die Bilddatei', d)
		const dropped = await until(async () => {
			const it = (await itemMap(pa)).get(e2.id)
			return it?.data?.evKind === 'image' && it.data.img ? it : null
		}, { timeout: 5000 })
		await checkNew('Bilddatei abgelegt', dropped, 'image')

		// an uploaded picture through the event's bar
		t.must(await select(e1.id), '[D] (6) das erste Ereignis ist gewählt')
		await pa.locator('[data-knorke-section=ch-event]').first().click({ timeout: 3000 })
		await pa.locator('input[data-knorke-ch-upload]').first().setInputFiles([{ name: 'aldrin.png', mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') }])
		const uploaded = await until(async () => {
			const it = (await itemMap(pa)).get(e1.id)
			return it?.data?.evKind === 'image' && it.data.img ? it : null
		}, { timeout: 5000 })
		await checkNew('Bild hochgeladen', uploaded, 'image')

		// Ctrl+D and Ctrl+C / Ctrl+V of an event of each kind
		for (const [k] of kinds) {
			t.must(await select(seeded[k]), `[D] (6) die Vorlage ${k} ist gewählt`, lastMiss)
			before = await ids()
			await pa.keyboard.press(`${mod}+d`)
			await checkNew(`Strg+D (${k})`, await newEvent(before), k)
			t.must(await select(seeded[k]), `[D] (6) die Vorlage ${k} ist wieder gewählt`, lastMiss)
			await pa.keyboard.press(`${mod}+c`)
			before = await ids()
			await pa.keyboard.press(`${mod}+v`)
			await checkNew(`Strg+C/Strg+V (${k})`, await newEvent(before), k)
		}
		await settle([pa])
		const srv = await serverMap('alice', board)
		const mine = await itemMap(pa)
		const differ = made.filter(([, id]) => srv.get(id)?.w !== mine.get(id)?.w || srv.get(id)?.h !== mine.get(id)?.h).map(([way]) => way)
		t.check(made.length > 0 && differ.length === 0, `[B] (6) beim Server dieselben Boxen (${made.length} neue Ereignisse)`, differ)
	} finally {
		await world.drop(a)
	}
}

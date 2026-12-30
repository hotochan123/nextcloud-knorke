/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * A dropped picture file never opens a new tab (factory job 623); the
 * picture field shows only while a file is dragged, on the card (job 645).
 *
 * E121 alice on a board of her own with a seeded chronology and one event
 * whose card sits at the frame's top, so the picture field of the selected
 * event sticks out above the frame. A PNG dragged from the desktop is a
 * DragEvent with a File, dispatched in the page (Playwright drags no files
 * from outside):
 *   (1) over the empty canvas and over a toolbar the guard takes the drag
 *       (allowed with the effect "copy": with "none" Chrome sends no drop
 *       and opens the file itself); a drop on the empty canvas changes
 *       nothing and says where pictures go;
 *   (2) the event selected: no picture field (nothing over the frame's
 *       tab); a file dragged over the empty canvas shows it on the card; over
 *       the card the scene allows the drop, above the frame the guard; the
 *       drop on the card gives the event its picture, at the server too.
 * Own board, no instance setting: before E09, directly after E120. Flake
 * gate: --only E121 --repeat 3.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene
 * (the field, the drop), [C] session (the guard, its notice), [B] the
 * server, [D] a harness precondition.
 */
import { K, openBoard, until, settle, itemMap, serverMap, seedOps, centerOf, ulid, put } from '../lib/harness.mjs'

/** A PNG of one pixel. */
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
const HINT = '[data-knorke-toast=file-drop-nowhere]'

/**
 * One DragEvent of a dragged PNG file at a client point, on the element there. A DataTransfer made by a
 * script ignores dropEffect, so an own property records what the page sets.
 *
 * @return {Promise<{prevented: boolean, effect: string, on: string}>}
 */
function fileDrag(page, type, x, y) {
	return page.evaluate(([ty, cx, cy, b64]) => {
		const dt = new DataTransfer()
		dt.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'bild.png', { type: 'image/png' }))
		Object.defineProperty(dt, 'dropEffect', { value: 'unset', writable: true })
		const el = document.elementFromPoint(cx, cy)
		const e = new DragEvent(ty, { bubbles: true, cancelable: true, composed: true, clientX: cx, clientY: cy, dataTransfer: dt })
		el.dispatchEvent(e)
		return { prevented: e.defaultPrevented, effect: dt.dropEffect, on: el.tagName, files: Array.from(dt.types).includes('Files') }
	}, [type, x, y, PNG])
}

export const E121 = {
	id: 'E121',
	title: 'Bilddatei vom Desktop (Job 623): leere Fläche und Leiste fangen sie ab und sagen, wohin Bilder gehören; (Job 645) das Bildfeld nur beim Ziehen, auf der Karte',
	async run(t, world) {
		const board = await world.board('E121 Bilddatei ablegen')
		const [F, EV] = [ulid(), ulid()]
		const res = await seedOps('alice', board, [
			put.frame(F, { x: 0, y: 0, w: 1056, h: 360, data: { title: 'Geschichte', ch: { start: '2016', unit: 'year', scale: 'even', v: 2 } } }),
			put.shape(EV, { x: 208, y: 0, w: 160, h: 120, parent: F, data: { kind: 'chEvent', at: '2019', side: 'above', text: 'Wende' }, style: {} }),
		])
		t.must(res.every((r) => r === 'ok'), '[D] Zeitstrahl und ein Ereignis gesät', res)
		const a = await world.actor('alice-filedrop', { user: 'alice' })
		const pa = a.page
		try {
			await pa.evaluate(([k, v]) => localStorage.setItem(k, v), [`knorke.cam.${board}`, JSON.stringify({ x: -200, y: -300, scale: 1 })])
			await openBoard(a, board)
			const url = pa.url()
			const n0 = (await itemMap(pa)).size

			t.step('(1) leere Fläche und Werkzeugleiste: der Wächter nimmt die Datei, Ablegen ändert nichts, der Hinweis')
			const empty = await K.w2s(pa, 500, 460)
			const o1 = await fileDrag(pa, 'dragover', empty.x, empty.y)
			t.must(o1.files, '[D] (1) das Ereignis trägt eine Datei', o1)
			t.check(o1.prevented && o1.effect === 'copy', '[C] (1) über der leeren Fläche: angenommen (nicht „none“, sonst öffnet Chrome die Datei)', o1)
			const tb = await pa.locator('[data-knorke-tool=frame]').first().boundingBox()
			const o2 = await fileDrag(pa, 'dragover', tb.x + tb.width / 2, tb.y + tb.height / 2)
			t.check(o2.prevented && o2.effect === 'copy', '[C] (1) über der Werkzeugleiste auch', o2)
			t.check((await pa.locator(HINT).count()) === 0, '[C] (1) das Ziehen allein sagt nichts')
			const d1 = await fileDrag(pa, 'drop', empty.x, empty.y)
			t.check(d1.prevented, '[C] (1) das Ablegen auf der leeren Fläche öffnet nichts', d1)
			t.check(await until(async () => (await pa.locator(HINT).count()) > 0, { timeout: 3000 }), '[C] (1) der Hinweis, wohin Bilder gehören')
			await settle([pa])
			t.check((await itemMap(pa)).size === n0 && pa.url() === url, '[C] (1) nichts entsteht, die Seite bleibt', (await itemMap(pa)).size)

			t.step('(2) das Ereignis gewählt: kein Bildfeld; beim Ziehen liegt es auf der Karte und nimmt das Bild')
			const c = await centerOf(pa, EV)
			await pa.mouse.click(c.x, c.y)
			t.must(await until(async () => JSON.stringify(await K.selection(pa)) === JSON.stringify([EV]), { timeout: 3000 }), '[S] (2) das Ereignis ist gewählt', await K.selection(pa))
			await settle([pa])
			t.check(((await K.scene(pa))?.chronoUi?.field ?? null) === null, '[S] (2) ohne Ziehen kein Bildfeld, nichts über dem Rahmenreiter (Job 645)', (await K.scene(pa))?.chronoUi)
			await fileDrag(pa, 'dragover', empty.x, empty.y)
			const field = await until(async () => (await K.scene(pa))?.chronoUi?.field ?? null, { timeout: 3000 })
			t.must(field, '[S] (2) beim Ziehen zeigt sich das Bildfeld')
			const ev = (await itemMap(pa)).get(EV)
			const fr = (await itemMap(pa)).get(F)
			t.check(field.x >= fr.x + ev.x - 1 && field.x + field.w <= fr.x + ev.x + ev.w + 1 && field.y >= fr.y && field.h < ev.h, '[S] (2) das Feld ist die Karte, im Rahmen', { field, ev, fr: { x: fr.x, y: fr.y } })
			const fp = await K.w2s(pa, field.x + field.w / 2, field.y + field.h / 2)
			const o3 = await fileDrag(pa, 'dragover', fp.x, fp.y)
			t.check(o3.prevented && o3.effect === 'copy', '[S] (2) über der Karte: Ablegen erlaubt', o3)
			t.check(((await K.scene(pa))?.chronoUi?.plus ?? null) === null, '[S] (2) kein „+“ auf der Linie: das Bild geht ans Ereignis')
			const beside = await K.w2s(pa, field.x + field.w / 2, fr.y - 30)
			const o4 = await fileDrag(pa, 'dragover', beside.x, beside.y)
			t.check(o4.prevented && o4.effect === 'copy', '[C] (2) über dem Rahmen: der Wächter nimmt sie', o4)
			const d2 = await fileDrag(pa, 'drop', fp.x, fp.y)
			t.check(d2.prevented, '[S] (2) die Szene nimmt die Datei', d2)
			t.check(await until(async () => {
				const d = (await itemMap(pa)).get(EV)?.data
				return d?.img != null && d?.evKind === 'image'
			}, { timeout: 5000 }), '[S] (2) das Ereignis ist eine Bildkarte mit seinem Bild', (await itemMap(pa)).get(EV)?.data?.evKind)
			await settle([pa])
			t.check((await serverMap('alice', board)).get(EV)?.data?.img != null, '[B] (2) das Bild beim Server')
			t.check((await itemMap(pa)).size === n0 && pa.url() === url, '[C] (2) kein weiteres Item, die Seite bleibt', (await itemMap(pa)).size)
		} finally {
			await world.drop(a)
		}
	},
}

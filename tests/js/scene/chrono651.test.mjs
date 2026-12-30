/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 651: event names readable when zoomed out. The labels of a chronology's events reach down to
 * LABEL_STEP 25 % (before: 35 %), so "Show all" on a laptop (≈ 31 %) shows names instead of the strip of density.
 * - AK2 at 31 % and 26 % (LOD 1 below 30 %) the label of each event is drawn, at 20 % the overview
 * - AK3 at 26 % no two labels overlap, all inside the frame; on an evenly dense line every other one stays
 * - AK4 a tap on a label at 28 % gives its event; at 20 % no event
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { TODAY, chronology } from '../../../dev/e2e/fixtures/boards6b.mjs'
import { chronoViews } from '../../../src/model/chronoView.js'
import { LABEL_MAX, LABEL_STEP, labelAt, labelLayout, zoomStep } from '../../../src/model/chronoZoom.js'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { boldLineWidth } from '../../../src/model/text.js'
import { zoomLevel } from '../../../src/model/timeFormat.js'
import { lodFor } from '../../../src/scene/nodes/coarse.js'
import { paintLabel } from '../../../src/scene/nodes/chronoParts.js'
import { frame as frameSpec } from '../../../src/scene/nodes/frame.js'
import { shape as shapeSpec } from '../../../src/scene/nodes/shape.js'

class Node {
	constructor(a = {}) {
		this.attrs = { ...a }
		this.kids = []
		this.className = new.target.name
	}

	setAttrs(a) { Object.assign(this.attrs, a) }
	visible(v) { this.attrs.visible = v }
	strokeWidth(w) { this.attrs.strokeWidth = w }
	getAttr(k) { return this.attrs[k] }
	transformsEnabled() {}
	add(...k) { this.kids.push(...k) }
	destroy() {}
}
class Group extends Node {}
class Rect extends Node {}
class Text extends Node {}
class Shape extends Node {}
const ctx = { Group, Rect, Text, Shape }

/** The Thirty Years' War with long German names, a key event and a picture card (the board of probe 634). */
const WAR = [
	['1618-05-23', 'Prager Fenstersturz', 'P', 'big'], ['1620-11-08', 'Schlacht am Weißen Berg bei Prag', 'P'],
	['1622-04-27', 'Schlacht bei Wiesloch (Mingolsheim)', 'P'], ['1625-06-01', 'Christian IV. greift in den Krieg ein', 'P'],
	['1626-08-27', 'Schlacht bei Lutter am Barenberge', 'P'], ['1629-03-06', 'Restitutionsedikt Ferdinands II.', 'G'],
	['1630-07-06', 'Gustav Adolf landet auf Usedom', 'P', 'image'], ['1631-05-20', 'Zerstörung Magdeburgs', 'G'],
	['1631-09-17', 'Schlacht bei Breitenfeld', 'P'], ['1632-11-16', 'Schlacht bei Lützen, Tod Gustav Adolfs', 'P'],
	['1634-02-25', 'Ermordung Wallensteins in Eger', 'P'], ['1635-05-30', 'Prager Frieden', 'P'],
	['1636-10-04', 'Schlacht bei Wittstock', 'P'], ['1642-11-02', 'Zweite Schlacht bei Breitenfeld', 'P'],
	['1648-10-24', 'Westfälischer Friede in Münster und Osnabrück', 'P', 'big'],
]
const PERIODS = [['1618', '1623', 'Böhmisch-Pfälzischer Krieg', 'indigo', true], ['1635', '1648', 'Schwedisch-Französischer Krieg', 'salbei', true]]

function modelOf(items) {
	const map = new Map(items.map((i) => [i.id, i]))
	return { items, has: (id) => map.has(id), get: (id) => map.get(id), childrenOf: (id) => items.filter((i) => i.parent === id).map((i) => i.id), abs: (id) => ({ ...map.get(id), r: 0 }) }
}

function war() {
	const b = chronology('Dreißigjähriger Krieg', { start: '1618', unit: 'year', scale: 'even', v: 2 }, 96 + 31 * 80, WAR, PERIODS, 'W', undefined, true)
	const m = modelOf(b.items)
	const views = chronoViews(m, b.id, { today: TODAY, lang: 'de' })
	return { ...b, m, f: m.get(b.id), views, fv: views.items.get(b.id) }
}

function paint(fn) {
	const out = { texts: [] }
	const st = {}
	const c = {
		beginPath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {}, rect() {}, closePath() {},
		setAttr(k, v) { st[k] = v }, save() {}, restore() {}, setLineDash() {}, translate() {}, clip() {},
		fill() {}, stroke() {}, fillRect() {}, drawImage() {}, fillShape() {}, strokeShape() {}, fillStrokeShape() {},
		fillText(t, x, y) { out.texts.push({ t, font: st.font }) },
	}
	fn(c)
	return out
}

const overlap = (a, b) => a.x < b.x + b.w - 1e-6 && a.x + a.w > b.x + 1e-6 && a.y < b.y + b.h - 1e-6 && a.y + a.h > b.y + 1e-6

describe('job 651 AK2: labels down to 25 %', () => {
	test('at 31 % ("Show all") and 26 % (LOD 1) every shown event draws its name, 12 px bold on the screen; at 20 % the overview', () => {
		assert.equal(LABEL_STEP, 0.25)
		const { m, f, fv, views, items } = war()
		const events = items.filter((i) => i.data?.kind === 'chEvent')
		for (const s of [0.31, 0.26]) {
			assert.equal(zoomStep(s), 'label')
			const L = fv.labels(s)
			assert.ok(L.size >= 5, `${L.size} labels at ${s}`)
			for (const ev of events) {
				const e = shapeSpec.build(ctx, ev, { ...m.abs(ev.id), plan: views.items.get(ev.id) }, zoomLevel(s), false)
				const p = e.parts.chrono
				assert.equal(p.zoom.attrs.visible, true, `${ev.data.text} at ${s}`)
				assert.ok(p.cardParts.every((n) => n.attrs.visible === false), 'no card')
				if (!L.has(ev.id)) continue
				const drawn = paint((c) => paintLabel(c, views.items.get(ev.id), p.state))
				const title = drawn.texts.find((t) => t.font.startsWith('bold '))
				assert.ok(title && title.t.length > 0 && title.t === L.get(ev.id).title, `${ev.data.text} → ${title?.t}`)
				assert.ok(Math.abs(Number(/([\d.]+)px/.exec(title.font)[1]) * s - 12) < 1e-9, '12 px')
			}
			// the frame paints no strip of density at the label step
			const fe = frameSpec.build(ctx, f, { ...m.abs(f.id), plan: fv }, zoomLevel(s), false)
			assert.equal(fe.parts.chronoOut.step, 'label', `no overview at ${s}`)
		}
		assert.equal(lodFor(0.26, 0), 1, 'below 30 % the board is at LOD 1')
		const fe = frameSpec.build(ctx, f, { ...m.abs(f.id), plan: fv }, zoomLevel(0.2), false)
		assert.equal(fe.parts.chronoOut.step, 'over', 'the overview at 20 %')
		for (const ev of events) {
			const e = shapeSpec.build(ctx, ev, { ...m.abs(ev.id), plan: views.items.get(ev.id) }, zoomLevel(0.2), false)
			assert.equal(e.parts.chrono.zoom.attrs.visible, false)
		}
	})
})

describe('job 651 AK3: no label over another', () => {
	test('the Thirty Years\' War at 26 % and 31 %: none over another, inside the frame, cut at 150 px', () => {
		const { f, fv } = war()
		for (const s of [0.26, 0.31]) {
			const L = [...fv.labels(s).values()]
			for (const l of L) {
				assert.ok(l.x >= 0 && l.x + l.w <= f.w + 1e-6 && l.y >= 0 && l.y + l.h <= f.h + 1e-6, 'inside the frame')
				assert.ok(boldLineWidth(l.title, 12) <= LABEL_MAX + 1e-6)
			}
			for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) assert.ok(!overlap(L[i], L[j]), `${L[i].title} / ${L[j].title}`)
		}
	})

	test('an evenly dense line: some leave, about every other stays, never more than three neighbours in a row gone (job 551 left runs of five)', () => {
		const s = 0.26
		const k = 1 / s
		for (const [n, step, rows] of [[30, 60, 0], [30, 40, 0], [15, 60, 2], [15, 70, 2], [15, 85, 2]]) {
			// n events step screen px apart, names about 120 px wide; rows 2: no room below (brackets), one row only
			const events = Array.from({ length: n }, (_, i) => ({ id: 'e' + String(i).padStart(2, '0'), x: (40 + i * step) * k, title: 'Ereignis Nummer ' + i, date: String(1600 + i), ek: '', pic: false }))
			const W = (80 + (n - 1) * step) * k
			const L = labelLayout({ W, H: (rows ? 160 : 300) * k, lineY: 80 * k, rows }, events, s)
			assert.ok(L.size < n, `${L.size} of ${n}`)
			const kept = events.map((e, i) => (L.has(e.id) ? i : -1)).filter((i) => i >= 0)
			assert.ok(kept.length >= n / 3, `${kept.length} of ${n} (${step} px, rows ${rows})`)
			for (let i = 1; i < kept.length; i++) assert.ok(kept[i] - kept[i - 1] <= 4, `gap after ${kept[i - 1]} (${step} px)`)
			const ls = [...L.values()]
			for (let i = 0; i < ls.length; i++) for (let j = i + 1; j < ls.length; j++) assert.ok(!overlap(ls[i], ls[j]))
			for (const l of ls) assert.equal(l.date, '', 'the name alone below 35 %')
		}
	})
})

describe('job 651 AK4: a tap on a label', () => {
	test('at 28 % a tap on a label gives its event, never a neighbour; at 20 % no event', () => {
		const { items, f, fv } = war()
		const m = new SceneModel()
		m.load(items.map((it, i) => ({ ...it, r: 0, z: 'i' + String(i).padStart(3, '0'), group: null, lock: null })))
		const events = new Set(items.filter((i) => i.data?.kind === 'chEvent').map((i) => i.id))
		const s = 0.28
		const tol = 22 / s
		const L = fv.labels(s)
		assert.ok(L.size >= 5)
		for (const [id, l] of L) {
			const x = l.x + l.w / 2
			const y = l.y + l.h / 2
			assert.equal(labelAt(L, x, y, tol), id)
			const got = m.hitTest(f.x + x, f.y + y, tol, { scale: s })
			assert.ok(!events.has(got) || got === id, `${id}: ${got}`)
		}
		for (const e of events) {
			const b = m.abs(e)
			assert.ok(!events.has(m.hitTest(b.x + b.w / 2, b.y + b.h / 2, 4 / 0.2, { scale: 0.2 })))
		}
	})
})

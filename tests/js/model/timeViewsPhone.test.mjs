/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 554 (design round 6b step 11, the phone): the vertical view
 * below 600 px (verticalLayout with compact) on the test boards of round 6b.
 * - AK1 "Deutsche Geschichte", lens: the dense spot 1989–1990 as compact rows
 *   except the picture card and the key event, one magnifier, months
 * - AK2 the same board "even": the compact rows of the board's dense spots,
 *   no magnifier; without compact (wide) as before
 * - AK3 "Herbst 1989", lens: two magnifiers, the key event stays a card
 * - AK4 a compact row is 48 high (title 15 bold, date 13), the strip's name
 *   is a translated text
 * - Risks: a lens line without a dense spot, a magnifier over a new year
 * - Round 1: two dense spots one after the other keep the time between them
 *   ("n years later"); the months in the language of the dates
 */
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { denseEvents, denseSpots } from '../../../src/model/chronoView.js'
import { dateLanguage, setDateLanguage } from '../../../src/model/timeFormat.js'
import { COMPACT_ROW_H, LENS_LABEL_ROWS, chronoRead, monthLabel, verticalLayout } from '../../../src/model/timeViews.js'
import { TODAY, autumn1989, germanHistory } from '../../../dev/e2e/fixtures/boards6b.mjs'

const ROOT = new URL('../../../', import.meta.url)

function read(build, scale, lang = 'de') {
	const b = build({ scale })
	const m = new SceneModel()
	m.load(b.items)
	return { m, id: b.id, r: chronoRead(m, b.id, { today: TODAY, lang }) }
}

const evRows = (rows) => rows.filter((r) => r.t === 'event')
const titled = (rows, title) => evRows(rows).find((r) => r.ev.title === title)

describe('AK1: "Deutsche Geschichte" with magnifier on the phone', () => {
	const { r } = read(germanHistory, 'lens')
	const rows = verticalLayout(r, { compact: true })
	const spot = evRows(rows).filter((x) => x.ev.at >= '1989' && x.ev.at < '1991')

	test('the events 1989–1990 are compact rows, Mauerfall stays a picture card, Deutsche Einheit a key event', () => {
		assert.equal(spot.length, 11)
		for (const x of spot) {
			const card = x.ev.kind === 'image' || x.ev.kind === 'big'
			assert.equal(x.compact, !card, x.ev.title)
		}
		assert.equal(titled(rows, 'Mauerfall').ev.kind, 'image')
		assert.equal(titled(rows, 'Mauerfall').compact, false)
		assert.ok(titled(rows, 'Mauerfall').ev.src.includes('Bundesarchiv'))
		assert.equal(titled(rows, 'Deutsche Einheit').compact, false)
	})

	test('no room for the time between two rows of the dense spot, consecutive compact rows lie tight', () => {
		for (const x of spot.slice(1)) assert.equal(x.space, 0, x.ev.title)
		assert.equal(titled(rows, 'Paneuropäisches Picknick').tight, true)
		// after the picture card a compact row keeps the room of a card
		assert.equal(titled(rows, 'Brandenburger Tor offen').tight, false)
	})

	test('one magnifier over the whole spot, the months left of the line, never the same month twice in a row', () => {
		const lensRows = rows.filter((x) => x.lens !== null)
		assert.ok(lensRows.length >= spot.length)
		assert.ok(lensRows.every((x) => x.lens === 0))
		assert.equal(spot[0].lensFirst, true)
		assert.equal(spot[spot.length - 1].lensLast, true)
		assert.equal(spot[spot.length - 1].lensLabel, true)
		assert.equal(spot[0].month, 'Mai 1989')
		// the year changes inside the magnifier: the first month of 1990 with its year
		assert.equal(titled(rows, 'Volkskammerwahl').month, 'März 1990')
		assert.match(titled(rows, 'Paneuropäisches Picknick').month, /^Aug\.?$/)
		assert.equal(titled(rows, 'Weltmeister 1990').month, null)
		let last = null
		for (const x of spot) {
			if (x.month !== null) assert.notEqual(x.month, last)
			if (x.month !== null) last = x.month
		}
	})

	test('outside the magnifier: no month, no strip, full cards', () => {
		for (const x of evRows(rows).filter((y) => y.ev.at < '1989' || y.ev.at >= '1991')) {
			assert.equal(x.lens, null, x.ev.title)
			assert.equal(x.month, null, x.ev.title)
			assert.equal(x.compact, false, x.ev.title)
		}
	})
})

describe('AK2: "even" on the phone, and the wide view', () => {
	test('the compact rows are exactly the events the board draws as compact cards; no magnifier, no months', () => {
		const { m, id, r } = read(germanHistory, 'even')
		const rows = verticalLayout(r, { compact: true })
		const dense = denseEvents(m, id, TODAY)
		assert.ok(dense.size >= 4)
		for (const x of evRows(rows)) {
			assert.equal(x.compact, dense.has(x.ev.id) && x.ev.kind !== 'image' && x.ev.kind !== 'big', x.ev.title)
			assert.equal(x.lens, null)
			assert.equal(x.month, null)
		}
	})

	test('wide (no compact): no compact row, no strip, the room as before', () => {
		for (const scale of ['even', 'lens']) {
			const { r } = read(germanHistory, scale)
			const rows = verticalLayout(r)
			assert.ok(rows.every((x) => x.t !== 'event' || (!x.compact && !x.tight && x.lens === null && x.month === null)))
			// the room between Paneuropäisches Picknick and Ungarn öffnet die Grenze follows the years as in job 534
			const a = titled(rows, 'Ungarn öffnet die Grenze').ev.y
			const b = titled(rows, 'Paneuropäisches Picknick')
			assert.equal(b.space, Math.min(70, 4 * (b.ev.y - a)))
		}
	})
})

describe('AK3: "Herbst 1989" with magnifier on the phone', () => {
	const { r } = read(autumn1989, 'lens')
	const rows = verticalLayout(r, { compact: true })

	test('two magnifiers, each with its strip; the key event Mauerfall stays a card', () => {
		const lenses = new Set(rows.filter((x) => x.lens !== null).map((x) => x.lens))
		assert.deepEqual([...lenses].sort(), [0, 1])
		assert.equal(rows.filter((x) => x.lensFirst).length, 2)
		assert.equal(rows.filter((x) => x.lensLast).length, 2)
		const mf = titled(rows, 'Mauerfall')
		assert.equal(mf.ev.kind, 'big')
		assert.equal(mf.compact, false)
		assert.equal(mf.lens, 1)
		assert.equal(titled(rows, 'Alexanderplatz').month, 'Nov. 1989')
	})
})

describe('AK4: the look of a compact row and the strip', () => {
	test('a compact row is 48 high, its title 15 bold, its date 13; a strip names itself from 3 rows', () => {
		assert.equal(COMPACT_ROW_H, 48)
		assert.equal(LENS_LABEL_ROWS, 3)
		const vue = fs.readFileSync(new URL('src/components/TimeView.vue', ROOT), 'utf8')
		const block = (sel) => {
			const i = vue.indexOf('\n' + sel + ' {')
			assert.ok(i >= 0, sel)
			return vue.slice(i, vue.indexOf('}', i))
		}
		assert.match(block('.knorke-timeview__card.knorke-timeview__card--compact'), /\bheight: 48px;/)
		assert.match(block('.knorke-timeview__evtitle'), /font-size: 15px;[\s\S]*font-weight: 700;/)
		assert.match(block('.knorke-timeview__card--compact .knorke-timeview__evdate'), /font-size: 13px;/)
		assert.match(vue, /t\('knorke', 'Magnifier · months'\)/)
		const de = JSON.parse(fs.readFileSync(new URL('l10n/de.json', ROOT), 'utf8'))
		assert.equal(de.translations['Magnifier · months'], 'Lupe · Monate')
	})

	test('monthLabel: the short month, with the year; none for a year alone', () => {
		const jan = monthLabel('1990-01-15', 'de')
		assert.equal(jan.key, 1990 * 12)
		assert.equal(jan.year, 1990)
		assert.match(jan.short, /^Jan\.?$/)
		assert.match(jan.long, /^Jan\.? 1990$/)
		assert.equal(monthLabel('1990-01-15', 'en').short, 'Jan')
		assert.equal(monthLabel('1990', 'de'), null)
		assert.equal(monthLabel('44 BC', 'de'), null)
	})
})

describe('Risks', () => {
	test('a "lens" line without a dense spot: no strip, no month, no compact row', () => {
		const b = germanHistory({ scale: 'lens' })
		const m = new SceneModel()
		// keep one event per decade: nothing dense
		const seen = new Set()
		m.load(b.items.filter((it) => {
			if (it.data?.kind !== 'chEvent') return true
			const dec = it.data.at.slice(0, 3)
			if (seen.has(dec)) return false
			seen.add(dec)
			return true
		}))
		const r = chronoRead(m, b.id, { today: TODAY, lang: 'de' })
		const rows = verticalLayout(r, { compact: true })
		assert.ok(evRows(rows).length >= 7)
		assert.ok(rows.every((x) => x.lens === null && (x.t !== 'event' || (!x.compact && x.month === null))))
	})
})

describe('Round 1', () => {
	test('two dense spots one after the other: the phone keeps the room and "n years later" between them', () => {
		const b = germanHistory({ scale: 'even' })
		const ev = b.items.find((it) => it.data?.kind === 'chEvent')
		const extra = ['2015-03-01', '2015-03-10', '2015-03-20', '2015-04-01'].map((at, k) => ({ ...ev, id: 'X' + k, z: ev.z + 'x' + k, data: { ...ev.data, at, text: 'Neu ' + k } }))
		const m = new SceneModel()
		m.load([...b.items.filter((it) => !(it.data?.kind === 'chEvent' && it.data.at > '1990-10-03')), ...extra])
		const spots = denseSpots(m, b.id, TODAY)
		assert.deepEqual(new Set(spots.keys()), denseEvents(m, b.id, TODAY))
		assert.notEqual(spots.get('X0'), spots.get([...m.childrenOf(b.id)].find((cid) => m.get(cid).data?.text === 'Zwei-plus-Vier-Vertrag')))
		const r = chronoRead(m, b.id, { today: TODAY, lang: 'en' })
		const wide = verticalLayout(r)
		const rows = verticalLayout(r, { compact: true })
		const at = (list) => list.findIndex((x) => x.ev?.title === 'Neu 0')
		const gap = (list) => list[at(list) - 1]
		assert.equal(gap(wide).t, 'gap')
		assert.equal(gap(rows).t, 'gap')
		assert.equal(gap(rows).n, gap(wide).n)
		assert.equal(gap(rows).space, gap(wide).space)
		assert.equal(rows[at(rows)].tight, false)
		assert.equal(rows[at(rows)].compact, true)
		// inside the second spot the rows follow each other again
		assert.equal(titled(rows, 'Neu 1').tight, true)
		assert.equal(titled(rows, 'Neu 1').space, 0)
	})

	test('the months speak the language of the dates (Nextcloud), not of the browser', () => {
		const was = dateLanguage()
		try {
			setDateLanguage('en')
			assert.equal(monthLabel('1990-03-18').short, 'Mar')
			setDateLanguage('de')
			assert.match(monthLabel('1990-03-18').short, /^Mär/)
			const { r } = read(germanHistory, 'lens', undefined)
			assert.match(titled(verticalLayout(r, { compact: true }), 'Volkskammerwahl').month, /^März 1990$/)
		} finally {
			setDateLanguage(was)
		}
	})
})

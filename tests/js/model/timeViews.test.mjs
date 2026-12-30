/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 534 (views of a project plan and a chronology, A8), the model:
 * - AK1 planTableRows: groups by row, the CSV order, end as shown (F4), units
 * - AK3 lanesLayout: one lane per category, "No category" only when needed,
 *   x as on the board (also logarithmic), a text that runs into the one
 *   before goes under the line
 * - AK4 verticalLayout: order, room min(70, 4 · years), a label over 8 years,
 *   periods along their events, a period without events as a line, BC dates
 * - AK5 the tap below 600 px (narrowTapOpens, timeOfTap)
 * - Risk: texts and sources stay plain, a source link only http/https
 */
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { xOf } from '../../../src/model/chrono.js'
import { boldLineWidth } from '../../../src/model/text.js'
import { lineWidth } from '../../../src/model/planView.js'
import { NARROW_PX, timeOfTap, narrowTapOpens } from '../../../src/model/chronoEdit.js'
import { timelineCsv } from '../../../src/model/timelineFrame.js'
import { TL_UNIT_W, dayOf, unitsAt } from '../../../src/model/timeline.js'
import {
	GAP_MAX, LANE_KEEP, LANE_BRACKET_DY, LANE_BRACKET_NAME_DY, LANE_BRACKET_STEP, LANE_CHROME, LANE_FOOT, LANE_H, LANE_HEAD, LANE_NAME_MAX, LANE_TIER_H, LANE_TOP, LANE_YEARS_DY, TABLE_PAGE_W, chronoRead, lanesLayout, lanesStart, nameLine, nameLines, planTableRows, tablePageW, verticalLayout, yearLabel,
} from '../../../src/model/timeViews.js'

const TODAY = '2026-12-07'

function model(items) {
	const m = new SceneModel()
	m.load(items)
	return m
}

describe('AK1: the plan as a table', () => {
	const F = 'plan'
	const tl = { start: '2027-01-04', unit: 'week', v: 2 }
	const x = (iso) => 176 + TL_UNIT_W * unitsAt(tl, dayOf(iso))
	const plan = {
		id: F, t: 'frame', x: 0, y: 0, w: 176 + 16 * TL_UNIT_W, h: 64 + 3 * 80, r: 0, z: 'a0', parent: null,
		data: { title: 'Relaunch', lanes: { l00000001: { o: 'i0', h: 80, t: 'Konzept' }, l00000002: { o: 'i1', h: 80, t: 'Design' }, l00000003: { o: 'i2', h: 80, t: 'Leer' } }, tl },
		style: { fill: '#ffffff' },
	}
	// a bar of two weeks from Monday 2027-01-18 (shown end: Friday 2027-01-29), one of three weeks earlier in the same row
	const b1 = { id: 'b1', t: 'shape', x: x('2027-01-18'), y: 80, w: 2 * TL_UNIT_W, h: 48, r: 0, z: 'b1', parent: F, data: { kind: 'tlBar', text: 'Second\nline' }, style: {} }
	const b2 = { id: 'b2', t: 'shape', x: x('2027-01-04'), y: 80, w: 3 * TL_UNIT_W, h: 48, r: 0, z: 'b2', parent: F, data: { kind: 'tlBar', text: '**First**' }, style: {} }
	const m1 = { id: 'm1', t: 'shape', x: x('2027-02-03') + TL_UNIT_W / 14 - 11, y: 64 + 80 + 29, w: 22, h: 22, r: 0, z: 'm1', parent: F, data: { kind: 'tlMilestone', text: 'Go' }, style: {} }
	const m = model([plan, b1, b2, m1])

	test('one group per row with its colour, the CSV order, start, end as shown, units', () => {
		const r = planTableRows(m, F)
		assert.equal(r.unit, 'week')
		assert.deepEqual(r.groups.map((g) => g.title), ['Konzept', 'Design', 'Leer'])
		assert.deepEqual(r.groups[0].entries.map((e) => e.id), ['b2', 'b1'], 'by start')
		assert.deepEqual(r.groups[0].entries[0], { id: 'b2', kind: 'bar', name: 'First', start: '2027-01-04', end: '2027-01-22', units: 3, unit: 'week', locked: false })
		assert.equal(r.groups[0].entries[1].name, 'Second line', 'one line, marks gone')
		assert.equal(r.groups[0].entries[1].end, '2027-01-29', 'a whole week ends on its Friday (F4)')
		assert.deepEqual(r.groups[1].entries[0], { id: 'm1', kind: 'ms', name: 'Go', start: '2027-02-03', end: null, units: null, unit: null, locked: false })
		assert.deepEqual(r.groups[2].entries, [], 'an empty row stays')
		assert.match(r.groups[0].strong, /^#[0-9a-f]{6}$/)
		// job 774 F49: short names keep the page's width, a long one widens it by what it needs
		assert.equal(tablePageW(r), TABLE_PAGE_W)
		const wide = tablePageW(planTableRows(model([plan, { ...b1, data: { kind: 'tlBar', text: 'Abstimmung mit dem Betriebsrat und der Datenschutzbeauftragten' } }]), F))
		assert.ok(wide > TABLE_PAGE_W + 100 && wide < 1200, String(wide))
		// job 774 F48: a bar off the unit lines counts days, as on the board
		const days = planTableRows(model([plan, { ...b1, w: x('2027-01-23') - x('2027-01-18') }]), F).groups[0].entries[0]
		assert.deepEqual([days.end, days.units, days.unit], ['2027-01-22', 5, 'day'])
		// the same order and dates as the CSV
		const csv = timelineCsv(m, F).split('\r\n').slice(1, 4).map((l) => l.split(','))
		assert.deepEqual(csv.map((l) => l[2]), ['2027-01-04', '2027-01-18', '2027-02-03'])
		assert.deepEqual(csv.slice(0, 2).map((l) => l[3]), r.groups[0].entries.map((e) => e.end), '(job 593) the CSV writes the end the table shows')
	})
	test('locks: the plan locks every line, an item itself', () => {
		const lockedItem = model([plan, { ...b1, lock: { by: 'u', at: 1 } }])
		const e = planTableRows(lockedItem, F).groups[0].entries[0]
		assert.equal(e.locked, true)
		const lockedPlan = model([{ ...plan, lock: { by: 'u', at: 1 } }, b1])
		assert.equal(planTableRows(lockedPlan, F).locked, true)
		assert.equal(planTableRows(lockedPlan, F).groups[0].entries[0].locked, true)
	})
	test('no plan: null', () => {
		assert.equal(planTableRows(m, 'b1'), null)
		assert.equal(planTableRows(m, 'nope'), null)
	})
})

const cats = [{ id: 'pol', name: 'Politik', color: 'koralle' }, { id: 'ges', name: 'Gesellschaft', color: 'salbei' }]
const frame = (ch, o = {}) => ({ id: 'f', t: 'frame', x: 0, y: 0, w: 48 * 2 + 81 * 80, h: 420, r: 0, z: 'a0', parent: null, data: { title: 'Deutschland', ch }, style: {}, ...o })
const ev = (id, at, data = {}, o = {}) => ({ id, t: 'shape', x: 0, y: 60, w: 184, h: 130, r: 0, z: 'b' + id, parent: 'f', data: { kind: 'chEvent', at, side: 'above', text: id, ...data }, style: {}, ...o })
const per = (id, from, to, text = '', o = {}) => ({ id, t: 'shape', x: 0, y: 200, w: 160, h: 28, r: 0, z: 'c' + id, parent: 'f', data: { kind: 'chPeriod', from, to, text }, style: { fill: '#ffaaa7' }, ...o })
const ch = { start: '1945', unit: 'year', scale: 'even', v: 2, cats }

describe('chronoRead: events by date, their texts, category, source', () => {
	test('order, texts of the sheet, tones, link only http/https', () => {
		const m = model([
			frame(ch),
			ev('wall', '1989-11-09', { text: 'Mauerfall\nDie Grenzen öffnen sich.\nAuch am Checkpoint', cat: 'pol', src: 'https://commons.wikimedia.org/x', evKind: 'big' }),
			ev('gg', '1949-05-23', { text: '<script>x</script>', cat: 'ges', src: 'javascript:alert(1)' }),
			ev('none', '1961', { text: 'Bau', cat: 'gone' }),
		])
		const r = chronoRead(m, 'f', { today: TODAY, lang: 'de' })
		assert.deepEqual(r.events.map((e) => e.id), ['gg', 'none', 'wall'])
		const wall = r.events[2]
		assert.equal(wall.head, 'Mauerfall')
		assert.equal(wall.text, 'Die Grenzen öffnen sich.\nAuch am Checkpoint')
		assert.equal(wall.label, '9. Nov. 1989')
		assert.equal(wall.year, '1989')
		assert.deepEqual(wall.cat, { id: 'pol', name: 'Politik' })
		assert.equal(wall.strong, '#c43e45')
		assert.equal(wall.link, 'https://commons.wikimedia.org/x')
		assert.equal(r.events[0].title, '<script>x</script>', 'plain text, the view never renders HTML')
		assert.equal(r.events[0].link, null, 'javascript: is no link')
		assert.equal(r.events[0].src, 'javascript:alert(1)', 'shown as text')
		assert.equal(r.events[1].cat, null, 'an unknown category: none')
		assert.equal(chronoRead(m, 'wall', { today: TODAY }), null)
	})
	test('before Christ: sorted before AD, its year label', () => {
		const m = model([frame({ start: '-100', unit: 'year', scale: 'even', v: 2 }), ev('a', '0010'), ev('c', '-44')])
		const r = chronoRead(m, 'f', { today: TODAY, lang: 'en' })
		assert.deepEqual(r.events.map((e) => e.id), ['c', 'a'])
		assert.equal(yearLabel('-44', 'en'), '44 BC')
		assert.equal(yearLabel('2026-03-01'), '2026')
	})
})

describe('AK3: lanes', () => {
	test('one lane per category in its order, "No category" only when an event has none', () => {
		const m = model([frame(ch), ev('a', '1950', { cat: 'ges' }), ev('b', '1960', { cat: 'pol' })])
		const L = lanesLayout(chronoRead(m, 'f', { today: TODAY }), { today: TODAY, noCat: 'No category' })
		assert.deepEqual(L.lanes.map((l) => l.name), ['Politik', 'Gesellschaft'])
		const m2 = model([frame(ch), ev('a', '1950', { cat: 'ges' }), ev('x', '1955')])
		const L2 = lanesLayout(chronoRead(m2, 'f', { today: TODAY }), { today: TODAY, noCat: 'No category' })
		assert.deepEqual(L2.lanes.map((l) => l.name), ['Politik', 'Gesellschaft', 'No category'])
		const ex = L2.events.find((e) => e.id === 'x')
		assert.equal(ex.y, L2.lanes[2].y)
	})
	test('x as on the board right of the head, also logarithmic', () => {
		const m = model([frame(ch), ev('a', '1989-11-09', { cat: 'pol' })])
		const read = chronoRead(m, 'f', { today: TODAY })
		const L = lanesLayout(read, { today: TODAY, noCat: '-' })
		assert.equal(L.events[0].x, LANE_HEAD + xOf(ch, '1989-11-09', read.W, TODAY))
		const log = { scale: 'log', start: '1945', unit: 'year', v: 2, cats }
		const ml = model([frame(log, { w: 1200 }), ev('d', '-65000000', { cat: 'pol' }), ev('k', '1492', { cat: 'pol' })])
		const rl = chronoRead(ml, 'f', { today: TODAY })
		const Ll = lanesLayout(rl, { today: TODAY, noCat: '-' })
		assert.equal(Ll.events.find((e) => e.id === 'd').x, LANE_HEAD + xOf(log, '-65000000', 1200, TODAY))
		assert.ok(Ll.events.find((e) => e.id === 'd').x < Ll.events.find((e) => e.id === 'k').x)
		assert.ok(Ll.ticks.length > 0 && Ll.ticks.every((t) => t.label !== ''))
	})
	test('job 781 AK5: the dates of the axis never touch, a major one never gives way to another', () => {
		const cases = [
			[{ ...ch, start: '1989-01-01', unit: 'day' }, 20000], [{ ...ch, start: '1989-01-01', unit: 'week' }, 20000], [{ ...ch, start: '1989-01-01', unit: 'month' }, 9000],
			[ch, 12000], [{ scale: 'log', start: '1945', unit: 'year', v: 2, cats }, 1200],
		]
		for (const [c, w] of cases) {
			for (const lang of ['de', 'en']) {
				const read = chronoRead(model([frame(c, { w }), ev('a', '1989-11-09', { cat: 'pol' })]), 'f', { today: TODAY })
				const tk = lanesLayout(read, { today: TODAY, noCat: '-', lang }).ticks.toSorted((a, b) => a.x - b.x)
				const ext = (k) => { const half = (k.major ? boldLineWidth(k.label, 13) : lineWidth(k.label, 12)) / 2; return [k.x - half, k.x + half] }
				assert.ok(tk.length > 1, c.unit)
				for (let i = 1; i < tk.length; i++) assert.ok(ext(tk[i])[0] - ext(tk[i - 1])[1] >= 8 - 0.01, `${c.unit} ${c.scale} ${lang}: ${tk[i - 1].label} | ${tk[i].label}`)
				if (c.scale !== 'log') assert.ok(tk.some((k) => k.major), c.unit + ': a major one stays')
			}
		}
	})
	test('a text that would run into the one before goes under the line; far apart both stay above', () => {
		const m = model([frame(ch), ev('a', '1960', { cat: 'pol', text: 'Ein langer Titel' }), ev('b', '1961', { cat: 'pol' }), ev('c', '1990', { cat: 'pol' })])
		const L = lanesLayout(chronoRead(m, 'f', { today: TODAY }), { today: TODAY, noCat: '-' })
		const by = Object.fromEntries(L.events.map((e) => [e.id, e]))
		assert.equal(by.a.below, false)
		assert.equal(by.b.below, true)
		assert.equal(by.c.below, false)
	})
	// (job 642, AK1) the head column grows with the longest name up to LANE_NAME_MAX; a name is never cut
	const named = (...names) => {
		const c = { ...ch, cats: names.map((name, i) => ({ id: 'c' + i, name, color: 'koralle' })) }
		return chronoRead(model([frame(c), ...names.map((n, i) => ev('e' + i, String(1950 + i), { cat: 'c' + i }))]), 'f', { today: TODAY })
	}
	test('(job 642) short names: the head stays LANE_HEAD wide, everything where it was', () => {
		const read = named('Politik', 'Technik')
		const L = lanesLayout(read, { today: TODAY, noCat: '-' })
		assert.equal(L.head, LANE_HEAD)
		assert.equal(L.events[0].x, LANE_HEAD + xOf(ch, '1950', read.W, TODAY))
		assert.equal(lanesLayout(read, { today: TODAY, noCat: '-', chrome: LANE_CHROME.mouse }).head, LANE_HEAD)
	})
	test('(job 642) a long name: never cut, the head grows up to chrome + LANE_NAME_MAX; between: as wide as it needs', () => {
		const long = 'Gesellschaft, Kultur und Alltag in Ost und West und im Exil'
		const r = named('Politik', long)
		const L = lanesLayout(r, { today: TODAY, noCat: '-', chrome: LANE_CHROME.touch })
		assert.equal(L.lanes[1].name, long)
		assert.equal(L.lanes[1].full, long)
		assert.equal(L.head, LANE_CHROME.touch + LANE_NAME_MAX)
		assert.equal(lanesLayout(r, { today: TODAY, noCat: '-' }).head, LANE_CHROME.read + LANE_NAME_MAX, 'read-only: its own chrome')
		const mid = 'Produktentwicklung'
		const M = lanesLayout(named(mid), { today: TODAY, noCat: '-', chrome: LANE_CHROME.mouse })
		const want = Math.max(LANE_HEAD, Math.ceil(LANE_CHROME.mouse + boldLineWidth(mid, 15) + 8))
		assert.equal(M.head, want)
		assert.ok(want > LANE_HEAD && want < LANE_CHROME.mouse + LANE_NAME_MAX, String(want))
		for (const X of [L, M]) {
			assert.ok(X.events.every((e) => e.x >= X.head), 'events right of the head')
			assert.ok(X.ticks.every((k) => k.x >= X.head), 'ticks right of the head')
			assert.ok(X.brackets.every((b) => b.x >= X.head), 'brackets right of the head')
			assert.ok(X.width >= X.head + 0, 'width holds the head')
		}
	})
	test('(job 642) a period early in the chronology: its label starts right of the head column (which covers what lies left)', () => {
		const c = { ...ch, cats: [{ id: 'pol', name: 'Gesellschaft, Kultur und Alltag in Ost und West', color: 'koralle' }] }
		const m = model([frame(c), ev('a', '1950', { cat: 'pol' }), per('p', '1945', '1946', 'Besatzungszeit der Alliierten'), per('q', '1946', '1948', 'Ein zweiter Zeitraum mit langem Namen')])
		for (const chrome of [LANE_CHROME.read, LANE_CHROME.mouse, LANE_CHROME.touch]) {
			const L = lanesLayout(chronoRead(m, 'f', { today: TODAY }), { today: TODAY, noCat: '-', chrome })
			assert.ok(L.head > LANE_HEAD)
			for (const b of L.brackets) {
				const left = b.x + b.w / 2 - boldLineWidth(b.text, 13) / 2
				assert.ok(b.text === '' || left >= L.head, JSON.stringify({ head: L.head, b, left }))
			}
		}
	})
	test('(job 642) "No category" counts for the head width too', () => {
		const c = { ...ch, cats: [{ id: 'pol', name: 'Politik', color: 'koralle' }] }
		const r = chronoRead(model([frame(c), ev('a', '1950')]), 'f', { today: TODAY })
		const noCat = 'Ohne Kategorie und ohne jede weitere Zuordnung'
		assert.equal(lanesLayout(r, { today: TODAY, noCat }).head, Math.ceil(LANE_CHROME.read + Math.min(LANE_NAME_MAX, boldLineWidth(noCat, 15) + 8)))
	})
	test('(job 637) both sides taken: the text goes one row further out, the lane grows by it', () => {
		// "Referenz Chronik": Berlin-Blockade (long), Grundgesetz (short) and Adenauer (long) within fifteen months
		const m = model([frame(ch), ev('a', '1948-06-24', { cat: 'pol', text: 'Beginn der Berlin-Blockade und der Luftbrücke der Westalliierten' }),
			ev('b', '1949-05-23', { cat: 'pol', text: 'Grundgesetz' }), ev('c', '1949-09-15', { cat: 'pol', text: 'Konrad Adenauer wird erster Bundeskanzler der Bundesrepublik' }),
			ev('g', '1950', { cat: 'ges' })])
		const L = lanesLayout(chronoRead(m, 'f', { today: TODAY }), { today: TODAY, noCat: '-' })
		const by = Object.fromEntries(L.events.map((e) => [e.id, e]))
		assert.deepEqual([by.a.below, by.a.tier, by.b.below, by.b.tier], [false, 0, true, 0])
		assert.deepEqual([by.c.below, by.c.tier], [false, 1], 'one row further out above')
		assert.equal(by.c.ty, by.c.y - 36 - LANE_TIER_H)
		assert.equal(L.lanesH, 2 * LANE_H + LANE_TIER_H, 'Politik grows by one row')
		assert.equal(L.lanes[0].y, LANE_TOP + LANE_TIER_H + LANE_H / 2 - 10, 'its line lower by the row above')
		assert.equal(L.lanes[1].y, LANE_TOP + LANE_H + LANE_TIER_H + LANE_H / 2 - 10, 'the next lane below it')
	})
	test('(job 637) dense dates, one with a picture: every text whole, none over another, each within its lane', () => {
		const pic = { evKind: 'image', img: ['data:image/png;base64,iVBORw0KGgo='], imgR: 1008 }
		const m = model([frame(ch),
			ev('a', '1989-10-07', { cat: 'pol', text: '40. Jahrestag der DDR' }),
			ev('b', '1989-10-18', { cat: 'pol', text: 'Rücktritt Erich Honeckers' }),
			ev('c', '1989-11-09', { cat: 'pol', text: 'Mauerfall', ...pic }),
			ev('d', '1989-11-10', { cat: 'pol', text: 'Öffnung weiterer Grenzübergänge in Berlin' }),
			ev('e', '1989-11-12', { cat: 'pol', text: 'Grenzübergang Potsdamer Platz geöffnet' }),
			ev('g', '1989-11-11', { cat: 'ges', text: 'Demonstration' })])
		const read = chronoRead(m, 'f', { today: TODAY })
		const L = lanesLayout(read, { today: TODAY, noCat: '-' })
		const info = Object.fromEntries(read.events.map((e) => [e.id, e]))
		assert.ok(L.events.find((e) => e.id === 'c').picW > 0, 'the picture is shown')
		const box = (p) => ({ x: p.tx, y: p.ty, w: Math.max(boldLineWidth(info[p.id].title, 14), lineWidth(info[p.id].label, 12)) + p.picW, h: p.picW > 0 ? 48 : 34 })
		const boxes = L.events.map((p) => [p, box(p)])
		for (const [p, q] of boxes) assert.ok(q.w > 0, p.id)
		for (let i = 0; i < boxes.length; i++) {
			for (let j = i + 1; j < boxes.length; j++) {
				const [p, q] = [boxes[i][1], boxes[j][1]]
				const hit = p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h
				assert.ok(!hit, boxes[i][0].id + ' / ' + boxes[j][0].id)
			}
			// no text over another event's point on the line (a text next to the line ends 2 px over it, as before)
			for (const r of L.events) {
				const q = boxes[i][1]
				assert.ok(!(r.x > q.x && r.x < q.x + q.w && r.y > q.y && r.y < q.y + q.h), boxes[i][0].id + ' over the point of ' + r.id)
			}
		}
		// the lanes do not overlap: Politik's texts end above the line of Gesellschaft's texts
		const ges = boxes.filter(([p]) => p.id === 'g').map(([, q]) => q)
		for (const [p, q] of boxes) if (p.id !== 'g') for (const g of ges) assert.ok(q.y + q.h <= g.y, p.id)
		assert.ok(L.lanesH > 2 * LANE_H)
		assert.ok(L.height >= LANE_TOP + L.lanesH)
	})
	test('(job 626) periods: brackets under the lanes, overlapping ones on their levels, a label never over the next one', () => {
		const m = model([frame(ch), per('p', '1949', '1990', 'Teilung'), per('q', '1947', '1991', 'Kalter Krieg', { data: { kind: 'chPeriod', from: '1947', to: '1991', text: 'Kalter Krieg', display: 'bracket' } })])
		const L = lanesLayout(chronoRead(m, 'f', { today: TODAY }), { today: TODAY, noCat: '-' })
		assert.deepEqual(L.brackets.map((b) => b.text), ['Kalter Krieg · 1947 – 1991', 'Teilung · 1949 – 1990'])
		assert.equal(L.brackets[0].y - L.brackets[1].y, LANE_BRACKET_STEP)
		const n = lanesLayout(chronoRead(model([frame(ch), per('p', '1949', '1950', 'Ein langer Name'), per('q', '1950', '1951', 'Noch ein langer Name')]), 'f', { today: TODAY }), { today: TODAY, noCat: '-' }).brackets
		assert.equal(n[0].y, n[1].y)
		for (const b of n) assert.ok(boldLineWidth(b.text, 13) <= b.w, b.text)
	})
	test('(job 629) the names of the brackets start under the row of years, with one period and with several, also without a lane', () => {
		const layout = (items) => lanesLayout(chronoRead(model(items), 'f', { today: TODAY }), { today: TODAY, noCat: '-' })
		const four = ['1946', '1947', '1948', '1949'].map((from, i) => per('p' + i, from, '1990', 'Zeitraum ' + i))
		const bare = { scale: 'even', start: '1945', unit: 'year', v: 2 }
		for (const [name, f, n] of [['one', ch, 1], ['two', ch, 2], ['four', ch, 4], ['no lane', bare, 1]]) {
			const L = layout([frame(f), ...four.slice(0, n)])
			// bold 13 px: under the baseline at most 3 px, above it at most 12 px
			const yearsBottom = LANE_TOP + L.lanes.length * LANE_H + LANE_YEARS_DY + 3
			const ys = L.brackets.map((b) => b.y)
			const top = Math.min(...ys) - LANE_BRACKET_NAME_DY - 12
			assert.equal(ys.length, n, name)
			assert.ok(top > yearsBottom, `${name}: name from ${top}, years to ${yearsBottom}`)
			assert.equal(Math.max(...ys) - Math.min(...ys), (n - 1) * LANE_BRACKET_STEP, name)
			assert.equal(L.height - Math.max(...ys), LANE_BRACKET_DY, name + ': the room under the lowest one')
		}
		const none = layout([frame(ch), ev('a', '1950', { cat: 'pol' })])
		assert.equal(none.height, LANE_TOP + none.lanes.length * LANE_H + LANE_FOOT, 'no period: as before')
	})
})

describe('AK4: vertical', () => {
	test('order, room min(70, 4 · years), a label only over 8 years with the rounded years', () => {
		const m = model([frame(ch), ev('a', '1945'), ev('b', '1949'), ev('c', '1961'), ev('d', '1989'), ev('e', '1990')])
		const rows = verticalLayout(chronoRead(m, 'f', { today: TODAY }))
		assert.deepEqual(rows.map((r) => r.t === 'gap' ? 'gap' + r.n : r.ev.id), ['a', 'b', 'gap12', 'c', 'gap28', 'd', 'e'])
		assert.equal(rows[0].space, 0)
		assert.equal(rows[1].space, 16, '4 years: 16')
		assert.equal(rows[2].space, 48, '12 years: 48, shown as the gap')
		assert.equal(rows[3].space, 0, 'the room went to the gap')
		assert.equal(rows[4].space, GAP_MAX, '28 years: at most 70')
		assert.equal(rows[6].space, 4)
	})
	test('exactly 8 years: no label', () => {
		const rows = verticalLayout(chronoRead(model([frame(ch), ev('a', '1950'), ev('b', '1958')]), 'f', { today: TODAY }))
		assert.deepEqual(rows.map((r) => r.t), ['event', 'event'])
		assert.equal(rows[1].space, 32)
	})
	test('a period colours its first to its last event; one without events is a line where it starts', () => {
		const m = model([frame(ch), ev('a', '1945'), ev('b', '1950'), ev('c', '1970'), ev('d', '1995'), per('p', '1949', '1980', 'Bonn'), per('q', '1982', '1984', 'Leer')])
		const rows = verticalLayout(chronoRead(m, 'f', { today: TODAY }))
		const kinds = rows.map((r) => r.t === 'event' ? r.ev.id + (r.band ? ':' + r.band.name : '') + (r.first ? '!' : '') : r.t === 'gap' ? 'gap' + (r.band ? ':' + r.band.name : '') : 'period:' + r.p.name)
		assert.deepEqual(kinds, ['a', 'b:Bonn!', 'gap:Bonn', 'c:Bonn', 'period:Leer', 'gap', 'd'])
	})
	const tag = (r) => r.t === 'event' ? r.ev.id + (r.band ? ':' + r.band.name : '') + (r.names.length ? '!' + r.names.map((p) => p.name).join('+') : '') : r.t === 'gap' ? 'gap' + (r.band ? ':' + r.band.name : '') : 'period:' + r.p.name
	test('(job 652, AK1) an event on the border of two periods: the band turns to the new one, which shows its name', () => {
		const m = model([frame(ch), ev('a', '1632'), ev('b', '1635'), ev('c', '1636'), ev('d', '1642'), per('s', '1630', '1635', 'Schwedischer Krieg'), per('sf', '1635', '1648', 'Schwedisch-Französischer Krieg')])
		const rows = verticalLayout(chronoRead(m, 'f', { today: TODAY }))
		assert.deepEqual(rows.map(tag), ['a:Schwedischer Krieg!Schwedischer Krieg', 'b:Schwedisch-Französischer Krieg!Schwedisch-Französischer Krieg', 'c:Schwedisch-Französischer Krieg', 'd:Schwedisch-Französischer Krieg'])
	})
	test('(job 652, AK2) a period inside another carries its rows and its name, then the outer one again; two from one event', () => {
		const m = model([frame(ch), ev('a', '1620'), ev('b', '1626'), ev('c', '1628'), ev('d', '1635'), per('o', '1620', '1640', 'Außen'), per('i', '1625', '1630', 'Innen')])
		assert.deepEqual(verticalLayout(chronoRead(m, 'f', { today: TODAY })).map(tag), ['a:Außen!Außen', 'b:Innen!Innen', 'c:Innen', 'd:Außen'])
		const two = model([frame(ch), ev('a', '1620'), ev('b', '1625'), per('l', '1620', '1630', 'Lang'), per('k', '1620', '1622', 'Kurz'), per('n', '1620', '1621', '')])
		const rows = verticalLayout(chronoRead(two, 'f', { today: TODAY }))
		assert.deepEqual(rows.map(tag), ['a:!Kurz+Lang', 'b:Lang'], 'the shortest carries the band (its name is empty: not shown), each named one once')
		assert.equal(rows[0].band.name, '', 'the unnamed one of one event carries the band')
	})
	test('(job 652, AK3) the chronology of the probe: every event in a band, all four names once', () => {
		const years = [1618, 1619, 1620, 1622, 1623, 1625, 1626, 1629, 1630, 1631, 1632, 1634, 1635, 1636, 1642]
		const m = model([frame({ ...ch, start: '1615' }), ...years.map((y) => ev('e' + y, String(y))),
			per('p1', '1618', '1623', 'Böhmisch-Pfälzischer Krieg'), per('p2', '1625', '1629', 'Dänisch-Niedersächsischer Krieg'),
			per('p3', '1630', '1635', 'Schwedischer Krieg'), per('p4', '1635', '1648', 'Schwedisch-Französischer Krieg')])
		const rows = verticalLayout(chronoRead(m, 'f', { today: TODAY })).filter((r) => r.t === 'event')
		assert.equal(rows.length, years.length)
		assert.ok(rows.every((r) => r.band !== null), 'no event without a band')
		assert.equal(rows.at(-1).band.name, 'Schwedisch-Französischer Krieg', '1642 lies in its band')
		assert.deepEqual(rows.flatMap((r) => r.names.map((p) => r.ev.id + ' ' + p.name)), ['e1618 Böhmisch-Pfälzischer Krieg', 'e1625 Dänisch-Niedersächsischer Krieg', 'e1630 Schwedischer Krieg', 'e1635 Schwedisch-Französischer Krieg'])
	})
	test('(job 654, AK1) the names of a row in one line; it fits left of the line when the whole line does', () => {
		const m7 = (t) => 7 * t.length
		assert.deepEqual(nameLine([{ name: 'Ruhe' }], 70, m7), { text: 'Ruhe', fits: true })
		assert.deepEqual(nameLine([{ name: 'Schwedischer Krieg' }, { name: 'Nach Lützen' }], 240, m7), { text: 'Schwedischer Krieg · Nach Lützen', fits: true })
		assert.equal(nameLine([{ name: 'Schwedisch-Französischer Krieg' }], 70, m7).fits, false, '210 px in 70: above the card')
		assert.equal(nameLine([{ name: 'x'.repeat(10) }], 70, m7).fits, true, 'exactly the room fits')
		assert.equal(nameLine([{ name: 'x'.repeat(10) }], 69, m7).fits, false, 'one px less does not')
		assert.equal(nameLine([{ name: '' }, { name: 'Lang' }], 70, m7).text, 'Lang', 'an empty name is left out')
	})
	test('(job 654, round 1) a name above the card wraps at spaces and after hyphens instead of being cut', () => {
		const m7 = (t) => 7 * t.length
		assert.equal(nameLines('Ruhe', 250, m7), 1)
		assert.equal(nameLines('Wirtschaftswunder der jungen Bundesrepublik', 250, m7), 2, '301 px in 250: two lines')
		assert.equal(nameLines('Friedliche Revolution und Wiedervereinigung Deutschlands', 250, m7), 2)
		assert.equal(nameLines('Friedliche Revolution und Wiedervereinigung Deutschlands', 140, m7), 4, 'Friedliche / Revolution und / Wiedervereinigung / Deutschlands')
		assert.equal(nameLines('x'.repeat(30) + ' y', 140, m7), 3, 'a long piece inside: two lines for it, one for "y"')
		assert.equal(nameLines('Dänisch-Niedersächsischer Krieg', 126, m7), 3, 'after the hyphen: "Dänisch-" / "Niedersächsischer" / "Krieg"')
		assert.equal(nameLines('x'.repeat(60), 140, m7), 3, 'one word of 420 px in 140: three lines')
		assert.equal(nameLines('aa bb', 35, m7), 1, 'the space at the end of a line does not count')
	})
	test('BC dates: in order, the gap over thousands of years stays at most 70', () => {
		const m = model([frame({ start: '-3000', unit: 'year', scale: 'even', v: 2 }), ev('x', '2000'), ev('y', '-2500')])
		const rows = verticalLayout(chronoRead(m, 'f', { today: TODAY }))
		assert.deepEqual(rows.map((r) => r.t === 'event' ? r.ev.id : r.t), ['y', 'gap', 'x'])
		assert.equal(rows[1].n, 4499)
		assert.equal(rows[1].space, GAP_MAX)
	})
})

describe('AK5: a tap below 600 px', () => {
	test('a finger always, any pointer only when the board is not editable here', () => {
		assert.equal(NARROW_PX, 600)
		assert.equal(narrowTapOpens({ width: 390, type: 'touch', editable: true }), true)
		assert.equal(narrowTapOpens({ width: 390, type: 'mouse', editable: false }), true)
		assert.equal(narrowTapOpens({ width: 390, type: 'pen', editable: true }), false)
		assert.equal(narrowTapOpens({ width: 390, type: 'mouse', editable: true }), false)
		assert.equal(narrowTapOpens({ width: 599, type: 'touch', editable: true }), true)
		assert.equal(narrowTapOpens({ width: 600, type: 'touch', editable: false }), false, 'from 600 px: never')
		assert.equal(narrowTapOpens({ width: 844, type: 'touch', editable: false }), false, 'a phone across')
	})
	test('the chronology of a tap: itself, an event, a period, inside its box; else none', () => {
		const m = model([frame(ch), ev('a', '1950'), per('p', '1960', '1970'), { id: 'n', t: 'sticky', x: 9000, y: 0, w: 100, h: 100, r: 0, z: 'z', parent: null, data: { text: '' }, style: {} }])
		assert.equal(timeOfTap(m, 'f', null), 'f')
		assert.equal(timeOfTap(m, 'a', null), 'f')
		assert.equal(timeOfTap(m, 'p', null), 'f')
		assert.equal(timeOfTap(m, null, { x: 200, y: 300 }), 'f')
		assert.equal(timeOfTap(m, 'n', { x: 9050, y: 50 }), null)
		assert.equal(timeOfTap(m, null, { x: -50, y: 50 }), null)
	})
	test('job 588 AK6: the project plan of a tap: itself, a bar, a milestone, inside its box; a shape of that kind outside a plan: none', () => {
		const pl = { id: 'pl', t: 'frame', x: 3000, y: 0, w: 800, h: 300, r: 0, z: 'b', parent: null, data: { title: 'P', lanes: { l00000001: { o: 'i0', h: 100 } }, tl: { start: '2030-01-07', unit: 'week', v: 2 } }, style: {} }
		const sh = (id, kind, parent) => ({ id, t: 'shape', x: 200, y: 100, w: 160, h: 40, r: 0, z: 'c' + id, parent, data: { kind, text: '' }, style: {} })
		const m = model([frame(ch), ev('a', '1950'), pl, sh('b', 'tlBar', 'pl'), sh('ms', 'tlMilestone', 'pl'), sh('lost', 'tlBar', null)])
		assert.equal(timeOfTap(m, 'pl', null), 'pl')
		assert.equal(timeOfTap(m, 'b', null), 'pl')
		assert.equal(timeOfTap(m, 'ms', null), 'pl')
		assert.equal(timeOfTap(m, null, { x: 3010, y: 10 }), 'pl', 'its head and axis belong to its box')
		assert.equal(timeOfTap(m, null, { x: 3400, y: 200 }), 'pl')
		assert.equal(timeOfTap(m, 'lost', null), null)
		assert.equal(timeOfTap(m, null, { x: 200, y: 300 }), 'f', 'the chronology stays')
		assert.equal(timeOfTap(m, 'nope', null), null)
	})
})

describe('job 638: "By category" editable', () => {
	test('each lane has its band (top, h) one after the other; "+ Category" only with o.add, under the last lane, the lanes as high as without', () => {
		const m = model([frame(ch), ev('a', '1950', { cat: 'ges' }), ev('b', '1960', { cat: 'pol' }), ev('x', '1955')])
		const read = chronoRead(m, 'f', { today: TODAY })
		const L = lanesLayout(read, { today: TODAY, noCat: 'No category' })
		assert.equal(L.addY, null)
		assert.equal(L.lanes[0].top, LANE_TOP)
		for (let i = 1; i < L.lanes.length; i++) assert.equal(L.lanes[i].top, L.lanes[i - 1].top + L.lanes[i - 1].h)
		for (const l of L.lanes) assert.ok(l.y > l.top && l.y < l.top + l.h, 'its line lies in its band')
		assert.deepEqual(L.lanes.map((l) => l.color), [read.cats[0].color, read.cats[1].color, undefined], 'a category\'s colour, none for "No category"')
		const E = lanesLayout(read, { today: TODAY, noCat: 'No category', add: true })
		const last = E.lanes.at(-1)
		assert.equal(E.addY, last.top + last.h)
		assert.equal(E.lanesH, L.lanesH, 'no row of its own: the years stay where they were')
		assert.equal(E.height, L.height)
		assert.deepEqual(E.events, L.events, 'the events stay where they were')
	})
	test('chronoRead says which event and whether the chronology is locked', () => {
		const m = model([frame(ch, { lock: { by: 'x' } }), ev('a', '1950', {}, { lock: { by: 'y' } }), ev('b', '1960')])
		const read = chronoRead(m, 'f', { today: TODAY })
		assert.equal(read.locked, true)
		assert.deepEqual(read.events.map((e) => [e.id, e.locked]), [['a', true], ['b', false]])
		assert.equal(chronoRead(model([frame(ch), ev('b', '1960')]), 'f', { today: TODAY }).locked, false)
	})
})

test('job 774 F46: "By category" starts at its first event when that lies out of sight', () => {
	const l = { head: 296, events: [{ x: 1500, tx: 1512 }, { x: 900, tx: 912 }] }
	assert.equal(lanesStart(l, 1300), 0, 'in sight: from the start of the line')
	const at = lanesStart(l, 772)
	assert.ok(900 - at > l.head && 912 + 200 - at <= 772, 'right of the heads, its text in sight: ' + at)
	assert.equal(lanesStart({ head: 296, events: [] }, 772), 0)
})

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Job 637) The reference boards (fixtures/refboards.mjs) and E127, no browser, no stack: the snapshot equals the
 * module; every kind the check needs is on the boards with real pictures and long names; the chronology is laid out
 * by the app; E127 is registered once before E09 and dev/refboards/run.sh runs it alone; the app's check e2e has it in every round.
 * Run: node --test 'dev/e2e/*.test.mjs'
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { snapshot, SNAPSHOT, chronicle, REF_BOARDS } from './fixtures/refboards.mjs'
import { layoutOps, eventSize, EV_ABOVE, CARD_W } from '../../src/model/chronoFrame.js'

const DIR = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.join(DIR, '..', '..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')

/** Width and height of a WebP (VP8) from its header. */
function webpSize(uri) {
	const b = Buffer.from(uri.replace(/^data:image\/webp;base64,/, ''), 'base64')
	assert.equal(b.toString('ascii', 12, 16), 'VP8 ')
	return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff }
}

test('refboards.json equals the module (node dev/e2e/fixtures/refboards.mjs --write)', () => {
	assert.deepEqual(JSON.parse(fs.readFileSync(SNAPSHOT, 'utf8')), JSON.parse(JSON.stringify(snapshot())))
})

test('the boards: a chronology with every kind of event, a project plan, notes and shapes; real pictures', () => {
	const snap = snapshot()
	assert.deepEqual(snap.boards.map((b) => b.title), REF_BOARDS.map((b) => b.title))
	const [ch, plan, notes] = snap.boards.map((b) => b.ops.map((o) => ({ id: o.id, t: o.t, ...o.p })))
	const evs = ch.filter((i) => i.data?.kind === 'chEvent')
	const kinds = new Set(evs.map((e) => eventSize(e.data).kind))
	for (const k of ['point', 'card', 'image', 'big']) assert.ok(kinds.has(k), k)
	assert.ok(evs.some((e) => e.data.evKind === 'big' && e.data.img), 'a key event with a picture')
	assert.ok(evs.some((e) => e.data.evKind === 'big' && !e.data.img && e.data.text.includes('\n')), 'a key event with a second line')
	const pics = evs.filter((e) => e.data.img).map((e) => e.data.img.join(''))
	assert.ok(new Set(pics).size >= 2, 'two different photos')
	for (const p of pics) assert.ok(webpSize(p).w >= 400, 'at least 400 px wide, not 1 × 1')
	assert.ok(evs.some((e) => e.data.src), 'a photo with its source')
	assert.ok(ch.filter((i) => i.data?.kind === 'chPeriod').some((p) => p.data.text.length > 30), 'a long period name')
	assert.ok(evs.filter((e) => e.data.text.length > 50).length >= 3, 'long names that wrap or get cut')
	assert.ok(plan.some((i) => i.data?.kind === 'tlBar' && i.data.text.length > 40 && i.w <= 2 * 80), 'a short bar with a long name')
	assert.ok(plan.some((i) => i.data?.kind === 'tlMilestone' && i.data.allRows === 'on'), 'a milestone across all rows')
	assert.ok(plan.some((i) => i.t === 'connector'), 'dependencies')
	for (const t of ['sticky', 'shape', 'text', 'pad', 'mindmap', 'frame']) assert.ok(notes.some((i) => i.t === t), t)
	assert.ok(notes.find((i) => i.t === 'frame').data.title.length > 60, 'a long frame title')
})

test('the chronology is laid out by the app: its events at the box of their kind, a dense spot, a fresh layout moves nothing', () => {
	const r = chronicle()
	const items = r.items
	const model = {
		has: (id) => items.some((i) => i.id === id),
		get: (id) => items.find((i) => i.id === id),
		childrenOf: (id) => items.filter((i) => i.parent === id).map((i) => i.id),
		abs: (id) => ({ ...items.find((i) => i.id === id), r: 0 }),
	}
	for (const e of items.filter((i) => i.data?.kind === 'chEvent')) {
		const s = eventSize(e.data)
		assert.ok(e.h >= s.h + EV_ABOVE - 14, e.data.text)
	}
	const compact = items.filter((i) => i.data?.kind === 'chEvent' && eventSize(i.data).kind === 'card' && i.w < CARD_W)
	assert.ok(compact.length >= 2, 'a dense spot with compact cards')
	const again = layoutOps(model, r.id, { today: '2026-12-07' })
	assert.equal(again.error, undefined)
	assert.deepEqual(again.ops, [], 'a fresh layout moves nothing')
})

test('E127 registered once before E09; run.sh runs it', () => {
	const idx = read('dev/e2e/scenarios/index.mjs')
	const list = idx.match(/SCENARIOS = \[([^\]]+)\]/)[1].split(',').map((s) => s.trim())
	assert.equal(list.filter((x) => x === 'E127').length, 1)
	assert.ok(list.indexOf('E127') < list.indexOf('E09'), 'before E09 (own boards)')
	assert.match(idx, /^import \{ E127 \} from '\.\/refboards\.mjs'$/m)
	assert.match(read('dev/refboards/run.sh'), /--only E127\b/)
})

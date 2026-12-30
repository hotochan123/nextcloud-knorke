/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * The acceptance data set (factory job 691, dev/abnahme/): its plan has the size of a real server, every batch fits
 * the server's limits, factory.json names the seed and the pages, and the seed refuses without a stack. The load
 * itself (every ack ok, the figures counted on the server) runs against a dev stack: dev/abnahme/seed.sh <ns>.
 * Run: node --test 'dev/selftest/*.test.mjs'
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { accounts, batches, boards, chronicleEvents, denseBoard, smallBoardOps, DENSE_TITLE, GETEILT, PAGE_KEYS, TAG_NAMES } from '../abnahme/data.mjs'
import { CH_CATS_MAX } from '../../src/model/chrono.js'
import { NODE_KEY_RE } from '../../src/model/mindmap.js'
import { checkTable } from '../../src/model/table.js'
import { isValidKey } from '../../src/model/zorder.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
/** Ids as the seed's ulid would give them (26 of Crockford's base32), but counted, so two plans are equal. */
const counter = () => {
	let n = 0
	return () => '01KABN' + String(++n).padStart(20, '0')
}
const UMLAUT = /[äöüÄÖÜß]/
const len = (s) => [...s].length

test('accounts: twelve with 32 hex digits as id and a German display name', () => {
	const acc = accounts()
	assert.equal(acc.length, 12)
	assert.equal(new Set(acc.map((a) => a.uid)).size, 12, 'ids unique')
	for (const a of acc) {
		assert.match(a.uid, /^[0-9a-f]{32}$/, a.name)
		assert.ok(len(a.name) >= 8, a.name)
		// no 4-byte character: MySQL without utf8mb4
		assert.doesNotMatch(a.name, /[\u{10000}-\u{10FFFF}]/u, a.name)
	}
	assert.ok(acc.filter((a) => /[^\x20-\x7e]/.test(a.name)).length >= 8, 'most names carry umlauts or accents')
	assert.deepEqual(accounts(), acc, 'the same accounts on every run')
})

test('the board list: 40 boards with long German names, all shared, a few empty and favourites', () => {
	const list = boards()
	assert.equal(list.length, 40)
	assert.equal(new Set(list.map((b) => b.title)).size, 40, 'titles unique')
	assert.ok(list.every((b) => b.title !== DENSE_TITLE))
	assert.ok(list.every((b) => len(b.title) <= 200), 'Limits::MAX_TITLE')
	assert.ok(list.filter((b) => len(b.title) >= 50 && UMLAUT.test(b.title)).length >= 30, '≥ 30 names of ≥ 50 characters with umlauts')
	assert.ok(list.every((b) => b.shares.length >= 1 && b.shares.length <= 20), 'each shared, at most MAX_NEW_SHARES at once')
	const uids = new Set(accounts().map((a) => a.uid))
	for (const b of list) {
		assert.ok(b.owner === 'alice' || uids.has(b.owner), b.title)
		assert.ok(b.shares.every((s) => s.uid !== b.owner && ['edit', 'view'].includes(s.role)), b.title)
		if (b.owner !== 'alice') assert.ok(b.shares.some((s) => s.uid === 'alice'), `${b.title}: alice sees it`)
	}
	assert.ok(list.filter((b) => b.owner !== 'alice').length >= 10, 'boards of other accounts in alice\'s list')
	assert.ok(list.some((b) => b.notes === 0), 'an empty board')
	assert.ok(list.filter((b) => b.favorite).length >= 3)
	const g = list[GETEILT]
	assert.ok(g.owner !== 'alice' && g.shares.find((s) => s.uid === 'alice').role === 'view', '{board:geteilt}: alice only views it')
	const ops = smallBoardOps(counter(), 30, 7)
	assert.equal(ops.length, 30)
	assert.ok(ops.every((o) => o.t === 'sticky' && isValidKey(o.p.z)))
})

test('the dense board: 600+ items of every kind, valid ids, parents, ends and keys', () => {
	const d = denseBoard(counter())
	const items = d.items
	assert.ok(items.length >= 600, `${items.length} items`)
	const count = (f) => items.filter(f).length
	const notes = items.filter((i) => i.t === 'sticky')
	assert.ok(notes.length >= 250)
	assert.ok(notes.filter((n) => n.data.text.length >= 300).length >= 50, 'long note texts')
	assert.ok(notes.every((n) => n.data.text.length >= 2 && n.data.text.length <= 6000))
	assert.ok(notes.filter((n) => n.data.tags?.length).length >= 70, 'notes with tags')
	assert.ok(notes.every((n) => (n.data.tags ?? []).length <= 8), 'TAGS_PER_NOTE')
	assert.ok(d.reactNotes.length >= 60, 'notes with reactions')
	assert.ok(count((i) => i.t === 'frame') >= 12)
	assert.ok(count((i) => i.t === 'shape' && ['rect', 'ellipse', 'diamond'].includes(i.data.kind)) >= 60)
	assert.ok(count((i) => i.t === 'table') >= 4)
	assert.ok(count((i) => i.t === 'mindmap') >= 2)
	assert.ok(count((i) => i.t === 'shape' && i.data.kind === 'image') >= 6, 'pictures')
	assert.ok(count((i) => i.t === 'connector') >= 40)
	assert.ok(count((i) => i.t === 'text') >= 1 && count((i) => i.t === 'pad') >= 1)
	assert.ok(d.comments.length >= 40)
	assert.equal(d.tags.length, TAG_NAMES.length)
	assert.ok(TAG_NAMES.every((n) => len(n) <= 30), 'TAG_NAME_MAX')
	assert.ok(d.tags.every((t) => /^#[0-9a-f]{6}$/.test(t.color)))
	// structure
	const ids = new Set(items.map((i) => i.id))
	assert.equal(ids.size, items.length, 'ids unique')
	assert.ok(items.every((i) => /^[0-9A-HJKMNP-TV-Z]{26}$/.test(i.id)))
	assert.ok(items.every((i) => isValidKey(i.z)), 'z keys of the app (zorder.js)')
	assert.equal(new Set(items.map((i) => i.z)).size, items.length, 'z keys unique')
	const frames = new Set(items.filter((i) => i.t === 'frame').map((i) => i.id))
	assert.ok(items.every((i) => i.parent === null || frames.has(i.parent)), 'every parent is a frame of the board')
	const seen = new Set()
	for (const i of items) {
		if (i.parent) assert.ok(seen.has(i.parent), 'a frame before its children')
		seen.add(i.id)
	}
	for (const c of items.filter((i) => i.t === 'connector')) assert.ok(ids.has(c.data.start.item) && ids.has(c.data.end.item))
	assert.ok(d.reactNotes.every((id) => notes.some((n) => n.id === id)))
	assert.ok(d.comments.every((c) => ids.has(c.item)))
	for (const t of items.filter((i) => i.t === 'table')) assert.ok(checkTable(t.data), 'table data valid (checkTable)')
	for (const m of items.filter((i) => i.t === 'mindmap')) {
		const keys = Object.values(m.data.nodes).flatMap((b) => Object.keys(b))
		assert.ok(keys.length >= 15 && keys.every((k) => NODE_KEY_RE.test(k)))
	}
	assert.ok(items.every((i) => JSON.stringify(i).length <= 65536), 'MAX_ITEM_BYTES')
	// nothing of the top level lies on another (connectors aside): the board reads like a real one
	const top = items.filter((i) => i.parent === null && i.t !== 'connector')
	for (let a = 0; a < top.length; a++) {
		for (let b = a + 1; b < top.length; b++) {
			const [p, q] = [top[a], top[b]]
			assert.ok(!(p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h), `${p.t} ${p.id} over ${q.t} ${q.id}`)
		}
	}
	// batches the server takes
	const bs = batches(d.ops)
	assert.equal(bs.flat().length, d.ops.length)
	assert.ok(bs.every((b) => b.length <= 200 && JSON.stringify(b).length < 1048576 - 4096), 'MAX_OPS and MAX_BODY_BYTES')
	assert.deepEqual(denseBoard(counter()).ops, d.ops, 'the same plan on every run')
})

test('the chronology: 150+ events over 2025 and 2026 in eight lanes, every kind, six periods', () => {
	const d = denseBoard(counter())
	const frame = d.items.find((i) => i.id === d.chronoId)
	assert.ok(frame.data.ch && frame.data.ch.cats.length >= 8 && frame.data.ch.cats.length <= CH_CATS_MAX)
	const evs = d.items.filter((i) => i.parent === frame.id && i.data.kind === 'chEvent')
	assert.ok(evs.length >= 150, `${evs.length} events`)
	assert.ok(evs.every((e) => e.data.at >= '2025-01-01' && e.data.at <= '2026-12-31'))
	const span = (Date.parse(evs.map((e) => e.data.at).sort().at(-1)) - Date.parse(evs.map((e) => e.data.at).sort()[0])) / 86400000
	assert.ok(span >= 700, `${span} days`)
	assert.ok(new Set(evs.map((e) => e.data.cat)).size >= 8, 'eight lanes')
	const kinds = new Set(evs.map((e) => (e.data.evKind ?? 'card') + (e.data.img ? '+img' : '')))
	for (const k of ['card', 'point', 'image+img', 'big', 'big+img']) assert.ok(kinds.has(k), k)
	assert.ok(d.items.filter((i) => i.parent === frame.id && i.data.kind === 'chPeriod').length >= 6)
	// a dense spot: at least ten events within two weeks
	const days = evs.map((e) => Date.parse(e.data.at) / 86400000).sort((a, b) => a - b)
	assert.ok(days.some((x, i) => days[i + 9] !== undefined && days[i + 9] - x <= 14), 'a dense spot')
	assert.ok(chronicleEvents().length >= 150)
	// below every other item of the board
	const others = d.items.filter((i) => i.id !== frame.id && i.parent !== frame.id)
	assert.ok(others.every((i) => i.y + i.h <= frame.y), 'the chronology lies below the rest')
})

test('factory.json: abnahme.seed and abnahme.pages (every page a user opens, placeholders the seed knows)', () => {
	const conf = JSON.parse(fs.readFileSync(path.join(ROOT, 'factory.json'), 'utf8'))
	assert.deepEqual(conf.abnahme.seed, ['dev/abnahme/seed.sh', '{ns}'])
	const pages = conf.abnahme.pages
	assert.ok(Array.isArray(pages) && pages.length >= 8)
	assert.equal(new Set(pages.map((p) => p.id)).size, pages.length, 'ids unique')
	for (const p of pages) {
		assert.deepEqual(Object.keys(p).sort(), ['id', 'label', 'path'])
		assert.match(p.id, /^[a-z][a-z0-9-]*$/)
		assert.ok(p.label.length >= 10 && p.path.startsWith('/index.php/'), p.id)
		for (const [, k] of p.path.matchAll(/\{([^}]+)\}/g)) assert.ok(PAGE_KEYS.includes(k), `${p.id}: placeholder {${k}}`)
	}
	const paths = pages.map((p) => p.path)
	assert.ok(paths.includes('/index.php/apps/knorke/'), 'the board list')
	assert.ok(paths.includes('/index.php/apps/knorke/b/{board:dicht}'), 'the dense board')
	for (const k of ['ref-chronik', 'ref-plan', 'ref-notizen', 'geteilt']) assert.ok(paths.includes(`/index.php/apps/knorke/b/{board:${k}}`), k)
	assert.ok(paths.includes('/index.php/apps/knorke/p/{link:dicht}'), 'the public link (guest)')
	assert.ok(paths.includes('/index.php/settings/admin/knorke'), 'the admin settings')
	assert.ok(fs.statSync(path.join(ROOT, conf.abnahme.seed[0])).mode & 0o111, 'seed.sh is executable')
})

test('seed.sh refuses bad arguments and a namespace without a running stack (exit 2), before any docker call', () => {
	const run = (args) => spawnSync(path.join(ROOT, 'dev/abnahme/seed.sh'), args, { encoding: 'utf8', env: { ...process.env, PATH: '/nonexistent-docker-free:' + process.env.PATH, KD_NS: '' } })
	for (const args of [[], ['A'], ['abcdefghi'], ['../etc'], ['a b'], ['fa1']]) {
		const r = run(args)
		assert.equal(r.status, 2, `${JSON.stringify(args)}: ${r.stderr}`)
		assert.match(r.stderr, /usage: dev\/abnahme\/seed\.sh <ns>/)
	}
	const r = run(['zzabn'])
	assert.equal(r.status, 2, r.stderr)
	assert.match(r.stderr, /kein laufender Stack zzabn/)
	assert.equal(fs.existsSync(path.join(ROOT, 'dev', '.state', 'zzabn')), false, 'no state written')
})

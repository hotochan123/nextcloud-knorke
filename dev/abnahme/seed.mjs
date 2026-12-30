/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Loads the acceptance data set (dev/abnahme/data.mjs, factory job 691) into the RUNNING dev stack of one namespace.
 * Called by dev/abnahme/seed.sh, which checks the namespace first. Talks to that stack only: HTTP to its
 * 127.0.0.1:<port>, occ and redis-cli in its containers knorke-dev-<ns>-* (names from env.json, checked here).
 *
 * Idempotent: accounts, group, shares and favourites are set to what the plan says (a share list is only written when
 * it differs); a board is found by owner and title and kept when its content is whole, else deleted and built anew.
 * Between steps it clears Nextcloud's limiter state in the stack's own Redis (as dev/e2e/hostbridge.sh
 * ratelimit-reset), and it waits out a 429 or a busy answer (retryMs).
 *
 * Ends with the figures, counted on the server, and the pages of factory.json "abnahme.pages" with their
 * placeholders resolved (also written to dev/.state/<ns>/abnahme-pages.json).
 * Exit 0 done, 1 a step failed, 2 no stack.
 */
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { ulid } from '../../src/model/ids.js'
import { accounts, boards, batches, denseBoard, smallBoardOps, reactionEmoji, DENSE_TITLE, GETEILT, GROUP, GROUP_NAME, PAGE_KEYS } from './data.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const START = Date.now()
const NS = process.argv[2] ?? ''
const fail = (msg, code = 1) => { console.error('abnahme seed: ' + msg); process.exit(code) }
const info = (msg) => console.error(`  · ${msg}`)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

if (!/^[a-z]{1,8}$/.test(NS)) fail('usage: dev/abnahme/seed.sh <ns>', 2)
const ENV_FILE = path.join(ROOT, 'dev', '.state', NS, 'env.json')
if (!fs.existsSync(ENV_FILE)) fail(`kein laufender Stack ${NS} (dev/.state/${NS}/env.json fehlt; KD_NS=${NS} dev/up.sh)`, 2)
const ENV = JSON.parse(fs.readFileSync(ENV_FILE, 'utf8'))
const NC = ENV.containers?.nc
const REDIS = ENV.containers?.redis
if (NC !== `knorke-dev-${NS}-nc` || REDIS !== `knorke-dev-${NS}-redis`) fail(`env.json nennt fremde Container (${NC}, ${REDIS})`, 2)
const BASE = ENV.baseHost
const APP = BASE + '/index.php/apps/knorke'
const PASS = ENV.userPass

// ── side channels into this stack ────────────────────────────────────────
function run(args, env = {}) {
	const e = Object.entries(env).flatMap(([k]) => ['-e', k])
	return execFileSync('docker', ['exec', ...e, '-u', 'www-data', NC, 'php', 'occ', ...args], { env: { ...process.env, ...env }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
}
function occ(args, env) {
	try {
		return run(args, env)
	} catch (e) {
		return fail(`occ ${args.slice(0, 2).join(' ')}: ${String(e.stderr || e.message).split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 2).join(' ')}`)
	}
}
function occOk(args, env) {
	try { run(args, env); return true } catch { return false }
}
/** Nextcloud's limiter state and the daily byte counters in this stack's Redis (hostbridge.sh ratelimit-reset). */
function limiterReset() {
	for (const pat of ['*/OC*RateLimiting*MemoryCacheBackend*', '*/knorke/*/wd:*', '*/knorke/*/wu:*']) {
		// line by line: the limiter keys hold backslashes (OC\Security\…), which xargs would eat
		execFileSync('docker', ['exec', REDIS, 'sh', '-c', 'redis-cli --no-auth-warning --scan --pattern "$1" | while IFS= read -r k; do redis-cli --no-auth-warning del "$k" >/dev/null; done', '_', pat], { stdio: 'ignore' })
	}
}

// ── HTTP ─────────────────────────────────────────────────────────────────
async function api(user, method, p, body, base = APP) {
	const pass = user === 'admin' ? ENV.admin.pass : PASS
	for (let attempt = 0; ; attempt++) {
		const headers = { Authorization: 'Basic ' + Buffer.from(`${user}:${pass}`).toString('base64'), 'OCS-APIRequest': 'true', Accept: 'application/json' }
		if (body !== undefined) headers['Content-Type'] = 'application/json'
		const r = await fetch(base + p, { method, headers, body: body === undefined ? (['GET', 'HEAD'].includes(method) ? undefined : '') : JSON.stringify(body) })
		const text = await r.text()
		let data = null
		try { data = JSON.parse(text) } catch { /* not JSON */ }
		if (r.status === 429 && attempt < 8) {
			limiterReset()
			await sleep(Math.min(5000, data?.retryMs ?? 1000))
			continue
		}
		return { status: r.status, data, text }
	}
}
async function must(user, method, p, body, ok = [200, 201]) {
	const r = await api(user, method, p, body)
	if (!ok.includes(r.status)) fail(`${method} ${p} als ${user}: ${r.status} ${r.text.slice(0, 300)}`)
	return r.data
}
const snapshot = (user, id) => must(user, 'GET', `/api/v1/boards/${id}/snapshot`)

/** Sends ops through /sync in batches; every ack must be ok (busy: wait retryMs, send again). */
async function sendOps(user, id, ops) {
	let n = 0
	for (const batch of batches(ops)) {
		for (let attempt = 0; ; attempt++) {
			const s = await snapshot(user, id)
			const client = 'cAbn' + Math.random().toString(16).slice(2, 8)
			const d = await must(user, 'POST', `/api/v1/boards/${id}/sync`, { proto: 2, client, since: s.rev, ep: s.epoch, pres: 0, seq: 1, ops: batch })
			const res = d?.acks?.res
			if (!Array.isArray(res)) fail(`sync ${id}: keine acks (${JSON.stringify(d).slice(0, 200)})`)
			if (res.every((x) => x === 'busy') && attempt < 20) {
				limiterReset()
				await sleep(Math.min(11000, d.acks.retryMs ?? 2000))
				continue
			}
			const bad = res.findIndex((x) => x !== 'ok')
			if (bad >= 0) fail(`sync ${id}: Op ${n + bad} (${batch[bad].t ?? batch[bad].o} ${batch[bad].id}) → ${JSON.stringify(res[bad])}`)
			n += batch.length
			break
		}
	}
	return n
}

/** Fresh ids for a board of refboards.json (as scenarios/boards6b.mjs freshIds). */
function freshIds(b) {
	const ids = new Map(b.ops.map((o) => [o.id, ulid()]))
	const text = JSON.stringify(b.ops).replace(/"([0-9A-Z]{26})"/g, (m, id) => (ids.has(id) ? '"' + ids.get(id) + '"' : m))
	return JSON.parse(text)
}

const boardsOf = async (user) => (await must(user, 'GET', '/api/v1/boards')).boards ?? []

/**
 * A board of `owner` with `title` whose content is whole (`whole(snapshot)`), else deleted and created anew with `build(id)`.
 * @return {Promise<{id: number, built: boolean}>}
 */
async function ensureBoard(owner, title, ops, whole = (s) => (s.items ?? []).length === ops.length, after = async () => {}) {
	// the list's owner is {uid, name}; one whole board is kept, every other of that title (a broken run) goes
	const mine = (await boardsOf(owner)).filter((b) => b.title === title && b.owner?.uid === owner)
	let keep = null
	for (const b of mine) {
		if (keep === null && whole(await snapshot(owner, b.id))) keep = b.id
		else await must(owner, 'DELETE', `/api/v1/boards/${b.id}`, undefined, [200, 204])
	}
	if (keep !== null) return { id: keep, built: false }
	const id = (await must(owner, 'POST', '/api/v1/boards', { title })).board.id
	if (ops.length) await sendOps(owner, id, ops)
	await after(id)
	return { id, built: true }
}

/** Sets the shares of a board to `want` ([{kind, id, role}]) when they differ. */
async function ensureShares(owner, id, want) {
	const cur = (await must(owner, 'GET', `/api/v1/boards/${id}/shares`)).shares ?? []
	const key = (l) => l.map((s) => `${s.kind}\0${s.id}\0${s.role}`).sort().join('\n')
	if (key(cur) === key(want)) return false
	limiterReset()
	await must(owner, 'PUT', `/api/v1/boards/${id}/shares`, { shares: want })
	return true
}

// ── 1. server language, accounts, group ──────────────────────────────────
info(`Stack ${NS} (${BASE})`)
occ(['config:system:set', 'default_language', '--value=de'])
occ(['config:system:set', 'default_locale', '--value=de_DE'])
const ACC = accounts()
if (!occOk(['group:info', GROUP])) occ(['group:add', '--display-name', GROUP_NAME, GROUP])
for (const a of ACC) {
	if (!occOk(['user:info', a.uid])) occ(['user:add', '--password-from-env', '--display-name', a.name, a.uid], { OC_PASS: PASS })
	else occOk(['user:setting', a.uid, 'settings', 'display_name', a.name]) // exit 1 when it is the same already
	occ(['user:setting', a.uid, 'core', 'lang', 'de'])
	occOk(['group:adduser', GROUP, a.uid])
}
occ(['user:setting', 'alice', 'core', 'lang', 'de'])
occOk(['group:adduser', GROUP, 'alice'])
info(`${ACC.length} Konten, Gruppe ${GROUP_NAME}`)
limiterReset()

// ── 2. the boards of the list ────────────────────────────────────────────
const PLAN = boards()
const ids = {}
let built = 0
for (const [i, b] of PLAN.entries()) {
	const r = await ensureBoard(b.owner, b.title, smallBoardOps(ulid, b.notes, 100 + i))
	ids['liste-' + i] = r.id
	built += r.built ? 1 : 0
	const want = b.shares.map((s) => ({ kind: 'user', id: s.uid, role: s.role }))
	if (b.group) want.push({ kind: 'group', id: GROUP, role: 'view' })
	await ensureShares(b.owner, r.id, want)
}
info(`${PLAN.length} Boards der Liste (${built} neu gebaut)`)

// the reference boards (dev/e2e/fixtures/refboards.json), each shared with two accounts
const REF = JSON.parse(fs.readFileSync(path.join(ROOT, 'dev', 'e2e', 'fixtures', 'refboards.json'), 'utf8'))
for (const [i, b] of REF.boards.entries()) {
	const r = await ensureBoard('alice', b.title, freshIds(b))
	ids['ref-' + b.key] = r.id
	await ensureShares('alice', r.id, [{ kind: 'user', id: ACC[i].uid, role: 'edit' }, { kind: 'user', id: ACC[i + 5].uid, role: 'view' }])
}
info(`${REF.boards.length} Referenzboards`)

// ── 3. the dense board ───────────────────────────────────────────────────
const D = denseBoard(ulid)
const EDITORS = ACC.slice(0, 8)
const reactors = (j) => ['alice', ...EDITORS.map((a) => a.uid)].slice(0, 2 + (j % 5))
const wantReactions = D.reactNotes.reduce((n, _, j) => n + reactors(j).length, 0)
const reactCount = (s) => (s.items ?? []).reduce((n, it) => n + Object.keys(it.data?.react ?? {}).length, 0)
const commentsOf = async (id) => (await must('alice', 'GET', `/api/v1/boards/${id}/comments`))
const commentCount = (c) => (c?.threads ?? c?.comments ?? []).length
let denseComments = 0
const dense = await ensureBoard('alice', DENSE_TITLE, D.ops,
	(s) => (s.items ?? []).length === D.ops.length && reactCount(s) >= wantReactions && (s.board?.meta?.tags ?? []).length >= D.tags.length,
	async (id) => {
		limiterReset()
		await must('alice', 'PUT', `/api/v1/boards/${id}/tags`, { action: 'add', tags: D.tags })
		// the reactions: one patch per person and note, sent by that person (its own pid)
		await ensureShares('alice', id, [...ACC.map((a, k) => ({ kind: 'user', id: a.uid, role: k < 8 ? 'edit' : 'view' })), { kind: 'group', id: GROUP, role: 'view' }])
		const byUser = new Map()
		D.reactNotes.forEach((note, j) => {
			reactors(j).forEach((u, k) => {
				if (!byUser.has(u)) byUser.set(u, [])
				byUser.get(u).push([note, reactionEmoji(j + k)])
			})
		})
		for (const [u, list] of byUser) {
			const me = (await snapshot(u, id)).me
			await sendOps(u, id, list.map(([note, e]) => ({ o: 'patch', id: note, p: { [`data.react.p${me.pid}`]: { e, n: me.name } } })))
		}
	})
ids.dicht = dense.id
await ensureShares('alice', dense.id, [...ACC.map((a, k) => ({ kind: 'user', id: a.uid, role: k < 8 ? 'edit' : 'view' })), { kind: 'group', id: GROUP, role: 'view' }])
// comments: as many as missing to 45 (a kept board keeps its own)
{
	const have = commentCount(await commentsOf(dense.id))
	const snap = await snapshot('alice', dense.id)
	const notes = (snap.items ?? []).filter((it) => it.t === 'sticky')
	for (let c = have; c < D.comments.length; c++) {
		if (c % 20 === 0) limiterReset()
		const nt = notes[(c * 7) % notes.length]
		await must('alice', 'POST', `/api/v1/boards/${dense.id}/comments`, { text: D.comments[c].text, item: nt.id, x: nt.x + 180, y: nt.y + 10 })
	}
	denseComments = commentCount(await commentsOf(dense.id))
}
info(`dichtes Board ${dense.id} (${dense.built ? 'neu gebaut' : 'vorhanden'})`)

// a public link of the dense board (guest page)
let token = null
{
	const s = await snapshot('alice', dense.id)
	const links = s.board?.links ?? []
	const have = (Array.isArray(links) ? links : Object.values(links)).find((l) => l?.role === 'edit' || l?.url)
	const url = have?.url ?? (await must('alice', 'POST', `/api/v1/boards/${dense.id}/link`, {}))?.link?.url
	token = url ? url.split('/p/')[1] : null
	if (!token) {
		const again = await must('alice', 'GET', `/api/v1/boards/${dense.id}/shares`)
		const l = (Array.isArray(again.links) ? again.links : Object.values(again.links ?? {})).find((x) => x?.url)
		token = l?.url?.split('/p/')[1] ?? null
	}
	if (!token) fail('kein öffentlicher Link für das dichte Board')
}

// favourites of alice
for (const [i, b] of PLAN.entries()) if (b.favorite) await must('alice', 'PUT', `/api/v1/boards/${ids['liste-' + i]}/favorite`, { favorite: true }, [200, 204])
await must('alice', 'PUT', `/api/v1/boards/${dense.id}/favorite`, { favorite: true }, [200, 204])

// ── 4. figures, counted on the server ────────────────────────────────────
const list = await boardsOf('alice')
const umlaut = /[äöüÄÖÜß]/
const longNames = list.filter((b) => [...b.title].length >= 50 && umlaut.test(b.title)).length
const longest = list.reduce((a, b) => ([...b.title].length > [...a].length ? b.title : a), '')
let shared = 0
for (const [i, b] of PLAN.entries()) shared += ((await must(b.owner, 'GET', `/api/v1/boards/${ids['liste-' + i]}/shares`)).shares ?? []).length > 0 ? 1 : 0
const snap = await snapshot('alice', dense.id)
const kinds = {}
for (const it of snap.items ?? []) {
	const k = it.t === 'shape' ? ({ chEvent: 'Ereignis', chPeriod: 'Zeitraum', image: 'Bild' }[it.data?.kind] ?? 'Form') : it.t
	kinds[k] = (kinds[k] ?? 0) + 1
}
const events = (snap.items ?? []).filter((it) => it.data?.kind === 'chEvent')
const dates = events.map((e) => e.data.at).sort()
const lanes = new Set(events.map((e) => e.data.cat))
const reacted = (snap.items ?? []).filter((it) => Object.keys(it.data?.react ?? {}).length >= 2).length
const tagged = (snap.items ?? []).filter((it) => (it.data?.tags ?? []).length > 0).length
const denseShares = ((await must('alice', 'GET', `/api/v1/boards/${dense.id}/shares`)).shares ?? []).length

// ── 5. the pages, placeholders resolved ──────────────────────────────────
const KEYS = { 'board:dicht': ids.dicht, 'link:dicht': token, 'board:ref-chronik': ids['ref-chronik'], 'board:ref-plan': ids['ref-plan'], 'board:ref-notizen': ids['ref-notizen'], 'board:geteilt': ids['liste-' + GETEILT] }
if (Object.keys(KEYS).sort().join() !== [...PAGE_KEYS].sort().join()) fail('PAGE_KEYS und KEYS weichen ab')
const conf = JSON.parse(fs.readFileSync(path.join(ROOT, 'factory.json'), 'utf8'))
const pages = (conf.abnahme?.pages ?? []).map((p) => ({ ...p, path: p.path.replace(/\{([a-z:-]+)\}/g, (m, k) => (KEYS[k] === undefined ? fail(`Platzhalter ${m} unbekannt`) : String(KEYS[k]))) }))
fs.writeFileSync(path.join(ROOT, 'dev', '.state', NS, 'abnahme-pages.json'), JSON.stringify(pages, null, '\t') + '\n')

const secs = Math.round((Date.now() - START) / 1000)
console.log(`abnahme: Konten ${ACC.length} (IDs 32 hex, Gruppe „${GROUP_NAME}“)`)
console.log(`abnahme: Boards in alices Liste ${list.length}, davon ${longNames} mit ≥ 50 Zeichen und Umlaut; längster Name (${[...longest].length}): ${longest}`)
console.log(`abnahme: Boards der Liste mit Freigabe ${shared}/${PLAN.length}; dichtes Board an ${denseShares} Konten/Gruppen`)
console.log(`abnahme: dichtes Board ${dense.id}: ${(snap.items ?? []).length} Elemente – ${Object.entries(kinds).sort().map(([k, v]) => `${k} ${v}`).join(', ')}`)
console.log(`abnahme: Notizen mit Tags ${tagged}, mit Reaktionen von ≥ 2 Personen ${reacted}, Kommentare ${denseComments}`)
console.log(`abnahme: Chronik ${events.length} Ereignisse in ${lanes.size} Spuren, ${dates[0]} bis ${dates[dates.length - 1]}`)
console.log(`abnahme: Laufzeit ${secs} s`)
console.log('abnahme: Seiten (dev/.state/' + NS + '/abnahme-pages.json)')
for (const p of pages) console.log(`  ${p.id}\t${BASE}${p.path}\t${p.label}`)

/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Job 765) The slow checks of the factory: factory.json names what there is (axes, cases, which file concerns which
 * case), dev/checks/run.sh is one run. No stack, no Docker daemon (sandbox).
 * Run: node --test 'dev/selftest/*.test.mjs'
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { Sandbox, REPO } from './lib/sandbox.mjs'

const conf = JSON.parse(fs.readFileSync(path.join(REPO, 'factory.json'), 'utf8'))
const check = (name) => conf.checks.find((c) => c.name === name)
const e2e = check('e2e')
const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: REPO, encoding: 'utf8' }).split('\n').filter(Boolean)
const names = execFileSync(e2e.cases.list[0], e2e.cases.list.slice(1), { cwd: REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('\n')

test('cases.list prints every case of the scenarios once, without a stack, without the measurements', () => {
	const index = fs.readFileSync(path.join(REPO, 'dev/e2e/scenarios/index.mjs'), 'utf8')
	const list = index.match(/^export const SCENARIOS = \[(.+)\]$/m)[1].split(', ')
	assert.equal(names.length, list.filter((x) => !/^M\d/.test(x)).length)
	assert.equal(new Set(names).size, names.length)
	assert.ok(names.includes('E127') && names.includes('E31@390x844') && !names.includes('M01'))
	assert.ok(names.every((n) => /^E\d+[a-z]?(@\d+x\d+)?$/.test(n)), names.join(' '))
})

test('affects: every pattern meets a file, every case exists and is reached', () => {
	const seen = new Set()
	for (const [glob, cases] of Object.entries(e2e.cases.affects)) {
		assert.ok(files.some((f) => path.matchesGlob(f, glob)), `${glob} meets no file`)
		assert.equal(new Set(cases).size, cases.length, `${glob} names a case twice`)
		for (const c of cases) { assert.ok(names.includes(c), `${glob}: ${c} is no case`); seen.add(c) }
	}
	assert.deepEqual(names.filter((n) => !seen.has(n)), [], 'cases no file leads to')
	// a scenario file leads to every case it defines
	for (const f of files.filter((x) => x.startsWith('dev/e2e/scenarios/'))) {
		const ids = [...fs.readFileSync(path.join(REPO, f), 'utf8').matchAll(/^\tid: '(E\d+[a-z]?)'/gm)].map((m) => m[1])
		const got = Object.entries(e2e.cases.affects).filter(([g]) => path.matchesGlob(f, g)).flatMap(([, l]) => l)
		assert.deepEqual(names.filter((n) => ids.includes(n.split('@')[0]) && !got.includes(n)), [], `${f}: cases missing`)
	}
})

test('every supported Nextcloud version is an axis value and stays in the round', () => {
	const [, min, max] = fs.readFileSync(path.join(REPO, 'appinfo/info.xml'), 'utf8').match(/<nextcloud min-version="(\d+)" max-version="(\d+)"/)
	const want = Array.from({ length: max - min + 1 }, (_, i) => String(Number(min) + i))
	for (const c of [check('integration'), e2e]) {
		const nc = c.axes.find((a) => a.id === 'nc')
		assert.deepEqual(nc.values.map((v) => v.id), want, c.name)
		for (const v of nc.values) assert.match(v.env.KD_NC_IMAGE, new RegExp(`^nextcloud:${v.id}[.-]`))
		assert.equal(nc.when, undefined, `${c.name}: never left out`)
	}
	assert.deepEqual(check('integration').axes[0].round, ['**'])
})

const CHECK_OK = [
	[1, 'network inspect *', '', 'Error: No such network\n'],
	[1, 'container inspect *', '', 'Error: No such container\n'],
	[0, 'ps *', ''], [0, 'network ls *', ''], [0, 'volume ls *', ''],
	[1, 'network create *', '', 'fake: network create stopped here\n'],
]

test('a run takes a namespace, port and subnets of its own, cleans up and ends with 2 when the stack does not start', (t) => {
	const sb = new Sandbox()
	t.after(() => sb.cleanup())
	fs.mkdirSync(path.join(sb.root, 'js'), { recursive: true })
	fs.writeFileSync(path.join(sb.root, 'js/knorke-main.mjs'), '')
	fs.mkdirSync(path.join(sb.root, 'appinfo'), { recursive: true })
	fs.writeFileSync(path.join(sb.root, 'appinfo/info.xml'), '<id>knorke</id>')
	const locks = path.join(sb.root, 'locks')
	sb.rules(CHECK_OK)
	const r = sb.run('checks/run.sh', ['integration'], { KD_CHECKS_LOCK_DIR: locks, KD_NS: 'try' })
	assert.equal(r.status, 2, r.stderr)
	assert.match(r.stderr, /der Stack ckaa startet nicht/)
	const made = sb.calls().filter((c) => c.startsWith('network create'))
	assert.deepEqual(made, ['network create --label knorke=dev-ckaa --label kd-own-subnet=1 --subnet 10.213.0.0/25 knorke-dev-ckaa-net'])
	assert.equal(fs.existsSync(path.join(sb.dev, '.state/ckaa')), false)
	assert.ok(sb.calls().every((c) => !/try/.test(c)), 'KD_NS from outside is ignored')
	assert.equal(sb.run('checks/run.sh', ['all'], { KD_CHECKS_LOCK_DIR: locks }).status, 2)
})

test('up.sh: a stack with its own subnets passes the stack cap and is not counted; a malformed KD_SUBNETS is refused', (t) => {
	const sb = new Sandbox()
	t.after(() => sb.cleanup())
	const nets = Array.from({ length: 11 }, (_, i) => `knorke-dev-s${i}-net|knorke=dev-s${i}\n`).join('')
	const own = Array.from({ length: 10 }, (_, i) => `knorke-dev-ck${i}-net|kd-own-subnet=1,knorke=dev-ck${i}\n`).join('')
	const env = { KD_NS: 'dzsub', KD_PORT: '18609', KD_APP_DIR: path.join(REPO, 'dev/selftest/placeholder'), KD_SKIP_BUILD_CHECK: '1' }
	sb.rules([[0, 'network ls --format *', nets + own], ...CHECK_OK])
	let r = sb.run('up.sh', [], { ...env, KD_SUBNETS: '10.213.7.0/25 10.213.7.128/25' })
	assert.equal(r.status, 1, r.stderr)
	assert.match(r.stderr, /11 von 11 Knorke-Netzen belegt/)
	assert.match(r.stderr, /network create stopped here/)
	r = sb.run('up.sh', [], env)
	assert.equal(r.status, 2, 'without subnets the cap holds')
	for (const bad of ['10.213.7.0/25', '10.213.7.0/25 x', '10.213.999.0/25 10.213.7.128/25', '10.213.7.0/25 10.213.7.128/25 --internal']) {
		sb.rules(CHECK_OK)
		r = sb.run('up.sh', [], { ...env, KD_SUBNETS: bad })
		assert.equal(r.status, 1, bad)
		assert.match(r.stderr, /KD_SUBNETS='.*' ist ungültig/)
		assert.deepEqual(sb.calls(), [], 'before any docker call')
	}
})

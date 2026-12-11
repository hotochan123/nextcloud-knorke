/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * dev/release.sh (SPEC-M1 §10 P9, Revision 19 T4-08), without the real
 * bundle: the script runs from a throwaway repo tree under os.tmpdir() with a
 * fake build/check-fresh.mjs, runtime folders and everything a release must
 * NOT carry (dev/, tests/, node_modules/, src/, build/, docs/, tools/, the
 * check companion js/knorke-style.fresh.json, a stray appinfo/signature.json,
 * root build files, a symlink).
 * - the lists in the script are exactly those of §10 P9, EXCLUDE also drops
 *   appinfo/signature.json
 * - check-fresh not green (exit ≠ 0, or "n differing" with n > 0) → exit 1,
 *   nothing written; also when its CSS line (T4-26) is missing or reports a
 *   missing entry, even with exit 0 (ask of [C], stage 4 phase 1)
 * - green: dev/release/out/knorke-<version>/ holds exactly the runtime
 *   files, the archive the folder knorke/ with the same files, the .sha256
 *   matches, and a second run gives the same archive bytes; no docker call
 * - no argument is taken (factory job 315: the App Store signing mode of job 047
 *   moved to the nc-factory, /factory release knorke): any argument, the old
 *   --key/--cert form included → exit 2, only the usage line, nothing written;
 *   a fake docker first on PATH logs every call, and dev/release.sh makes none;
 *   the script names no signing image, occ integrity command, openssl or signed/
 * - factory job 165: a PEM private key anywhere in the release (also binary
 *   files and the root files) refuses the run: exit 1, named by its source
 *   path, empty stdout, no release directory, archive or .sha256 of the version
 *   (an older clean one is gone too); a key in what is not shipped (src/,
 *   EXCLUDE, the target of a symlink) refuses nothing; a search that fails
 *   (grep 2) never counts as clean. The key is a real RSA-2048 key (openssl
 *   req) in a temp folder outside the tree; no line of it appears on stderr
 * P7-C (SPEC-M1 §33.1 k, ED-31), on the REAL tree (no build, no Docker; no
 * new abort in dev/release.sh): no runtime folder holds a file named
 * cron.php, public.php, remote.php or status.php (P7-05), and the real
 * appinfo/info.xml names no version or milestone in its two descriptions (en
 * and de; since factory job 050), never M0 or "not for production", and lists
 * OCA\Knorke\Command\Orphans in <commands> (P7-06, P7-02)
 * Run: node --test 'dev/selftest/*.test.mjs'
 */
import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const SCRIPT = fs.readFileSync(path.join(REPO, 'dev', 'release.sh'), 'utf8')
const USAGE = 'usage: dev/release.sh'

/** Runtime files of the fake tree (relative paths) – what a release must contain. */
const RUNTIME = [
	'appinfo/info.xml', 'appinfo/routes.php', 'lib/Service/A.php', 'templates/main.php', 'img/app.svg',
	'js/knorke-main.mjs', 'js/knorke-main.mjs.map', 'js/knorke-main.mjs.license', 'css/knorke-style.css',
	'l10n/de.json', 'l10n/de.js', 'LICENSE', 'README.md', 'THIRD-PARTY.md', 'CHANGELOG.md',
]
/** Files a release must never carry. */
const NEVER = [
	'js/knorke-style.fresh.json', 'appinfo/signature.json', 'src/main.js', 'tests/php/ATest.php', 'dev/up.sh', 'node_modules/x/index.js',
	'build/check-bundle.mjs', 'docs/ENTWICKLUNG.md', 'tools/phpunit.phar', 'composer.json', 'package.json',
	'package-lock.json', 'vite.config.js', 'phpunit.xml', '.htaccess', '.gitignore',
]

/** A throwaway repo tree with dev/release.sh and a fake check-fresh (output and exit code from the env). */
function fakeRepo(t) {
	const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kdrel-')))
	t.after(() => fs.rmSync(root, { recursive: true, force: true }))
	const w = (rel, body) => {
		fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true })
		fs.writeFileSync(path.join(root, rel), body)
	}
	for (const f of [...RUNTIME, ...NEVER]) w(f, `x ${f}\n`)
	w('appinfo/info.xml', '<?xml version="1.0"?>\n<info>\n    <id>knorke</id>\n    <version>1.2.3</version>\n</info>\n')
	w('build/check-fresh.mjs', 'process.stdout.write((process.env.FAKE_FRESH ?? "check-fresh OK\\n  9 src/ entries in 3 maps, 0 differing, 0 missing\\n  css: 1 src/styles entries, 0 differing, 0 missing") + "\\n"); process.exit(Number(process.env.FAKE_RC ?? 0))\n')
	fs.copyFileSync(path.join(REPO, 'dev', 'release.sh'), path.join(root, 'dev', 'release.sh'))
	fs.copyFileSync(path.join(REPO, 'dev', 'lib.sh'), path.join(root, 'dev', 'lib.sh'))
	// a symlink inside a runtime folder never reaches the release
	fs.symlinkSync('../src/main.js', path.join(root, 'lib', 'link.js'))
	// a git work tree with everything committed: release.sh ships nothing git does not track (3c)
	for (const args of [['init', '-q'], ['add', '-A'], ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'x']]) {
		const g = spawnSync('git', ['-C', root, ...args], { encoding: 'utf8' })
		assert.equal(g.status, 0, `git ${args.join(' ')}: ${g.stderr}`)
	}
	return root
}

/** The fake docker: logs every call (one tab-separated line); dev/release.sh must never call it. */
const FAKE_DOCKER = `#!/usr/bin/env bash
args=("$@")
{ printf '%s' "\${args[0]-}"; for a in "\${args[@]:1}"; do printf '\\t%s' "$a"; done; printf '\\n'; } >>"$FAKE_DOCKER_LOG"
exit 0
`

/** A fake docker first on PATH, with its log outside the tree: env for run(), calls() = the logged calls (arrays of arguments). */
function fakeDocker(t) {
	const bin = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kdbin-')))
	t.after(() => fs.rmSync(bin, { recursive: true, force: true }))
	fs.writeFileSync(path.join(bin, 'docker'), FAKE_DOCKER, { mode: 0o755 })
	const log = path.join(bin, 'docker.log')
	return {
		env: { PATH: `${bin}:${process.env.PATH}`, FAKE_DOCKER_LOG: log },
		calls: () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').split('\n').filter(Boolean).map((l) => l.split('\t')) : []),
	}
}

/** A real RSA-2048 key with a self-signed certificate CN=knorke, in a temp folder outside every tree (shared by the file). */
const KEYS = {}
before(() => {
	KEYS.dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kdkey-')))
	KEYS.key = path.join(KEYS.dir, 'knorke.key')
	KEYS.crt = path.join(KEYS.dir, 'knorke.crt')
	KEYS.pub = path.join(KEYS.dir, 'knorke.pub')
	const r = spawnSync('openssl', ['req', '-x509', '-nodes', '-newkey', 'rsa:2048', '-keyout', KEYS.key, '-out', KEYS.crt, '-subj', '/CN=knorke', '-days', '2'], { encoding: 'utf8' })
	assert.equal(r.status, 0, `openssl req: ${r.stderr}`)
	const pub = spawnSync('openssl', ['x509', '-in', KEYS.crt, '-pubkey', '-noout'], { encoding: 'utf8' })
	assert.equal(pub.status, 0, pub.stderr)
	fs.writeFileSync(KEYS.pub, pub.stdout)
	// the base64 lines of the key (no BEGIN/END line): none may show up anywhere
	KEYS.lines = fs.readFileSync(KEYS.key, 'utf8').split('\n').filter((l) => l && !l.startsWith('-----'))
	assert.ok(KEYS.lines.length > 10, 'the key has its base64 lines')
})
after(() => { if (KEYS.dir) fs.rmSync(KEYS.dir, { recursive: true, force: true }) })

const run = (root, env = {}, args = []) => spawnSync('bash', [path.join(root, 'dev', 'release.sh'), ...args], { encoding: 'utf8', env: { ...process.env, ...env }, timeout: 60000 })
const sha = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const noKeyLine = (text, what) => {
	for (const l of KEYS.lines) assert.ok(!text.includes(l), `${what} holds no line of the key`)
}

/** Every file below dir (relative, sorted). */
function files(dir, rel = '') {
	return fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).flatMap((e) => {
		const p = path.join(rel, e.name)
		return e.isDirectory() ? files(dir, p) : [p]
	}).sort()
}

/** The file entries of a .tar.gz (sorted). */
const tarList = (tgz) => spawnSync('tar', ['tzf', tgz], { encoding: 'utf8' }).stdout.split('\n').filter((l) => l && !l.endsWith('/')).sort()

test('the lists of dev/release.sh are those of SPEC-M1 §10 P9 (R19): runtime folders, root files, the check companion and the code signature excluded; no store mode (AK1; factory job 315 AK3)', () => {
	assert.match(SCRIPT, /^RUNTIME_DIRS="appinfo lib templates img js css l10n"$/m)
	assert.match(SCRIPT, /^RUNTIME_FILES="LICENSE README\.md THIRD-PARTY\.md CHANGELOG\.md"$/m)
	assert.match(SCRIPT, /^EXCLUDE="js\/knorke-style\.fresh\.json appinfo\/signature\.json"$/m)
	// factory job 315 (AK3): no store mode left – no signing image, no occ, no openssl, no docker, no signed/ output
	for (const word of ['SIGN_IMAGE', 'integrity:', 'openssl', 'docker', 'signed', '--key', '--cert']) assert.ok(!SCRIPT.includes(word), `dev/release.sh does not name ${word}`)
	assert.match(SCRIPT, /^OUT="\$DEV\/release\/out"$/m)
	assert.ok(NEVER.includes('appinfo/signature.json'), 'the throwaway tree carries a signature.json the release must drop')
	const fresh = SCRIPT.indexOf('node build/check-fresh.mjs')
	assert.ok(fresh > 0 && fresh < SCRIPT.indexOf('cp -R --'), 'check-fresh before anything is copied')
	assert.match(fs.readFileSync(path.join(REPO, '.gitignore'), 'utf8'), /^\/dev\/release\/out\/$/m, 'the output is ignored by git')
	assert.match(fs.readFileSync(path.join(REPO, 'dev', 'm1-flow-exclude.txt'), 'utf8'), /^dev\/\*\/out$/m, 'and never flows back to $ROOT')
})

test('check-fresh not green → exit 1, nothing written', (t) => {
	for (const env of [{ FAKE_RC: '1' }, { FAKE_FRESH: 'check-fresh FAILED\n  9 src/ entries in 3 maps, 2 differing, 0 missing' }, { FAKE_FRESH: '  css: 1 src/styles entries, 1 differing, 0 missing\n  9 src/ entries, 0 differing' }]) {
		const root = fakeRepo(t)
		const r = run(root, env)
		assert.equal(r.status, 1, `${JSON.stringify(env)}: ${r.stderr}`)
		assert.ok(!fs.existsSync(path.join(root, 'dev', 'release', 'out', 'knorke-1.2.3')), 'no release directory')
	}
})

test('check-fresh without a green CSS line → exit 1, nothing written (R19 T4-26; a CSS-only change would go unseen)', (t) => {
	assert.match(SCRIPT, /grep -Eq '\^  css: \[0-9\]\+ src\/styles entries, 0 differing, 0 missing\$'/, 'release.sh requires the green CSS line')
	for (const env of [
		{ FAKE_FRESH: 'check-fresh OK\n  9 src/ entries in 3 maps, 0 differing, 0 missing, 0 without sourcesContent' },
		{ FAKE_FRESH: 'check-fresh OK\n  9 src/ entries in 3 maps, 0 differing, 0 missing, 0 without sourcesContent\n  css: 1 src/styles entries, 0 differing, 1 missing' },
		{ FAKE_FRESH: 'check-fresh OK\n  9 src/ entries in 3 maps, 0 differing, 0 missing\ncss: 1 src/styles entries, 0 differing, 0 missing' },
	]) {
		const root = fakeRepo(t)
		const r = run(root, env)
		assert.equal(r.status, 1, `${JSON.stringify(env)}: ${r.stderr}`)
		assert.match(r.stderr, /CSS-Zeile/)
		assert.ok(!fs.existsSync(path.join(root, 'dev', 'release', 'out', 'knorke-1.2.3')), 'no release directory')
	}
	// the real check-fresh output form (first line unchanged, the indented CSS line, a note line) passes
	const root = fakeRepo(t)
	const ok = run(root, { FAKE_FRESH: 'check-fresh OK\n  118 src/ entries in 3 maps, 0 differing, 0 missing, 0 without sourcesContent\n  css: 1 src/styles entries, 0 differing, 0 missing\n  note: in no map (no code of their own or not imported): src/scene/index.js' })
	assert.equal(ok.status, 0, ok.stderr)
})

test('green: exactly the runtime files (no signature.json), the archive with the folder knorke/, a matching .sha256, the same bytes twice, no docker call (AK1, AK3)', (t) => {
	const root = fakeRepo(t)
	const dk = fakeDocker(t)
	const r = run(root, dk.env)
	assert.equal(r.status, 0, r.stderr)
	const out = path.join(root, 'dev', 'release', 'out')
	const dest = path.join(out, 'knorke-1.2.3')
	assert.equal(r.stdout, `${dest}\n`, 'stdout is the path of the release directory, nothing else')
	assert.deepEqual(files(dest), [...RUNTIME].sort(), 'exactly the runtime files (no companion, no signature, no symlink)')
	for (const f of NEVER) assert.ok(!fs.existsSync(path.join(dest, f)), `${f} not in the release`)
	const tgz = path.join(out, 'knorke-1.2.3.tar.gz')
	const list = tarList(tgz)
	assert.deepEqual(list, RUNTIME.map((f) => `knorke/${f}`).sort(), 'archive: the folder knorke/ with the same files')
	assert.ok(!list.includes('knorke/appinfo/signature.json'), 'no signature.json in the archive')
	const sum = sha(tgz)
	assert.equal(fs.readFileSync(`${tgz}.sha256`, 'utf8'), `${sum}  knorke-1.2.3.tar.gz\n`, 'sha256sum format')
	const again = run(root, dk.env)
	assert.equal(again.status, 0, again.stderr)
	assert.equal(sha(tgz), sum, 'reproducible archive')
	assert.ok(!fs.existsSync(path.join(out, 'signed')), 'a run without arguments never creates signed/')
	assert.deepEqual(dk.calls(), [], 'no docker call')
})

test('usage: any argument, the old signing form with readable key and certificate included → exit 2 before anything is written, no docker call (factory job 315, AK2)', (t) => {
	const root = fakeRepo(t)
	const dk = fakeDocker(t)
	const K = KEYS.key
	const C = KEYS.crt
	for (const args of [['x'], ['--key', K, '--cert', C], ['--cert', C, '--key', K], [`--key=${K}`], ['--help'], ['']]) {
		const r = run(root, dk.env, args)
		assert.equal(r.status, 2, `${JSON.stringify(args)}: ${r.stderr}`)
		assert.equal(r.stderr, `${USAGE}\n`, `${JSON.stringify(args)}: only the usage line`)
		assert.equal(r.stdout, '', 'stdout stays empty')
		assert.ok(!fs.existsSync(path.join(root, 'dev', 'release', 'out')), `${JSON.stringify(args)}: no dev/release/out/`)
		assert.deepEqual(dk.calls(), [], `${JSON.stringify(args)}: no docker call`)
		noKeyLine(r.stderr, `stderr of ${JSON.stringify(args)}`)
	}
})

// ── factory job 165: every release refuses a file with a private key ───────────

/** The FEHLER line of a refused release, for the file rel below the release (= its path in the source tree). */
const keyRefusal = (rel) => new RegExp(`FEHLER: ${rel.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')} enthält einen privaten Schlüssel – aus dem Quellbaum entfernen, kein Release geschrieben`)

/** A refused run: exit 1, empty stdout, no line of the key on stderr, no docker call since `before` calls, no release directory, archive or .sha256 of the version. */
function assertNoRelease(root, r, dk, what, before = 0) {
	assert.equal(r.status, 1, `${what}: ${r.stderr}`)
	assert.equal(r.stdout, '', `${what}: stdout stays empty`)
	noKeyLine(r.stderr, `${what}: stderr`)
	assert.deepEqual(dk.calls().slice(before), [], `${what}: no docker call`)
	const out = path.join(root, 'dev', 'release', 'out')
	for (const p of ['knorke-1.2.3', 'knorke-1.2.3.tar.gz', 'knorke-1.2.3.tar.gz.sha256']) assert.ok(!fs.existsSync(path.join(out, p)), `${what}: no dev/release/out/${p}`)
}

test('job 165 AK1: without arguments a private key in the release is refused, named by its source path; an older clean release of the version is gone too', (t) => {
	const root = fakeRepo(t)
	const dk = fakeDocker(t)
	const clean = run(root, dk.env)
	assert.equal(clean.status, 0, clean.stderr)
	assert.ok(fs.existsSync(path.join(root, 'dev', 'release', 'out', 'knorke-1.2.3.tar.gz')), 'precondition: a clean release of 1.2.3')
	fs.copyFileSync(KEYS.key, path.join(root, 'lib', 'knorke.pem'))
	const r = run(root, dk.env)
	assertNoRelease(root, r, dk, 'lib/knorke.pem')
	assert.match(r.stderr, keyRefusal('lib/knorke.pem'))
	assert.match(r.stderr, /^\[release main\] FEHLER: lib\/knorke\.pem enthält einen privaten Schlüssel – aus dem Quellbaum entfernen, kein Release geschrieben\. War er schon auf try oder Prod, gilt er als offengelegt \(docs\/ENTWICKLUNG\.md §11\)$/m, 'the whole line')
	assert.doesNotMatch(r.stderr, /fertig:/, 'no fertig line')
	assert.ok(!fs.existsSync(path.join(root, 'dev', 'release', 'out', 'signed')), 'signed/ untouched')
	// other PEM headers in a root file, a binary and a translation, each in its own tree
	const png = (body) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0xff, 0xfe]), Buffer.from(body), Buffer.from([0, 1, 2, 0xff, 0])])
	for (const kind of ['RSA ', 'OPENSSH ', 'ENCRYPTED ']) {
		const pem = `-----BEGIN ${kind}PRIVATE KEY-----\nMIIfake\n-----END ${kind}PRIVATE KEY-----\n`
		for (const [rel, body] of [['CHANGELOG.md', `# Changelog\n\n${pem}`], ['img/x.png', png(pem)], ['l10n/de.json', `{"translations":{"a":"${pem.replace(/\n/g, '\\n')}"}}\n`]]) {
			const tree = fakeRepo(t)
			const dk2 = fakeDocker(t)
			fs.writeFileSync(path.join(tree, rel), body)
			const what = `${kind.trim()} in ${rel}`
			const r2 = run(tree, dk2.env)
			assertNoRelease(tree, r2, dk2, what)
			assert.match(r2.stderr, keyRefusal(rel), what)
		}
	}
})

test('job 165 AK3: a key in what is not shipped (src/, an EXCLUDE file, the target of a symlink) refuses nothing', (t) => {
	for (const [label, rel] of [['src/', 'src/key.pem'], ['EXCLUDE', 'appinfo/signature.json'], ['symlink target', 'src/main.js']]) {
		const root = fakeRepo(t)
		const dk = fakeDocker(t)
		fs.copyFileSync(KEYS.key, path.join(root, rel))
		if (label === 'symlink target') assert.equal(fs.readlinkSync(path.join(root, 'lib', 'link.js')), '../src/main.js', 'lib/link.js points to the key')
		const r = run(root, dk.env)
		assert.equal(r.status, 0, `${label}: ${r.stderr}`)
		assert.deepEqual(files(path.join(root, 'dev', 'release', 'out', 'knorke-1.2.3')), [...RUNTIME].sort(), `${label}: exactly the runtime files`)
		assert.ok(!r.stderr.includes('privaten Schlüssel'), `${label}: no word of a private key on stderr`)
		noKeyLine(r.stderr, `${label}: stderr`)
	}
})

test('job 165 AK4: a search that cannot read everything (grep exit 2) stops a run without arguments, it never counts as clean', (t) => {
	const root = fakeRepo(t)
	const dk = fakeDocker(t)
	const realGrep = spawnSync('bash', ['-c', 'command -v grep'], { encoding: 'utf8' }).stdout.trim()
	const bin = dk.env.PATH.split(':')[0]
	fs.writeFileSync(path.join(bin, 'grep'), `#!/usr/bin/env bash\nif [ "$1" = -rlE ]; then echo "grep: unreadable" >&2; exit 2; fi\nexec ${realGrep} "$@"\n`, { mode: 0o755 })
	const r = run(root, dk.env)
	assertNoRelease(root, r, dk, 'grep exit 2')
	assert.match(r.stderr, /die Suche nach privaten Schlüsseln in .*knorke-1\.2\.3 ist gescheitert \(grep endete mit 2\)/)
})

test('3c: a file git does not track in a versioned runtime folder (untracked or ignored) stops the release, named; js/, css/ and src/ do not; no git work tree stops it too', (t) => {
	for (const [rel, ignore] of [['lib/notes.txt', false], ['templates/dump.sql', false], ['l10n/x/y.json', false], ['img/secret.bak', true]]) {
		const root = fakeRepo(t)
		const dk = fakeDocker(t)
		if (ignore) fs.writeFileSync(path.join(root, '.git', 'info', 'exclude'), '*.bak\n')
		fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true })
		fs.writeFileSync(path.join(root, rel), 'stray\n')
		const r = run(root, dk.env)
		assertNoRelease(root, r, dk, rel)
		assert.match(r.stderr, new RegExp(`FEHLER: ${rel.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')} ist nicht in Git – committen oder entfernen, kein Release geschrieben`), rel)
	}
	// build output and folders that never ship: untracked is fine
	const root = fakeRepo(t)
	for (const rel of ['js/knorke-new.chunk.mjs', 'css/extra.css', 'src/new.js', 'appinfo/signature.json']) fs.writeFileSync(path.join(root, rel), 'x\n')
	spawnSync('git', ['-C', root, 'rm', '-q', '--cached', 'appinfo/signature.json'])
	const ok = run(root)
	assert.equal(ok.status, 0, ok.stderr)
	// no git work tree
	const bare = fakeRepo(t)
	fs.rmSync(path.join(bare, '.git'), { recursive: true, force: true })
	const dk = fakeDocker(t)
	const r = run(bare, dk.env)
	assertNoRelease(bare, r, dk, 'no git')
	assert.match(r.stderr, /ist kein Git-Arbeitsbaum/)
})

// ── P7-C (SPEC-M1 §33.1 k, ED-31): the real tree, no build, no Docker ─────────

/** Every file below a folder of the real repo (relative to the repo, sorted); [] when the folder is missing. */
function realFiles(rel) {
	const abs = path.join(REPO, rel)
	if (!fs.existsSync(abs)) return []
	return files(abs).map((f) => path.join(rel, f))
}

test('P7-05: no runtime folder of the real tree holds a file named cron.php, public.php, remote.php or status.php (Nextcloud\'s .htaccess does not rewrite them, so such a file runs on its own)', () => {
	const dirs = SCRIPT.match(/^RUNTIME_DIRS="([^"]*)"$/m)[1].split(/\s+/)
	assert.deepEqual(dirs, ['appinfo', 'lib', 'templates', 'img', 'js', 'css', 'l10n'], 'the runtime folders dev/release.sh copies')
	const all = dirs.flatMap(realFiles)
	assert.ok(all.some((f) => f.startsWith('appinfo/')) && all.some((f) => f.startsWith('templates/')), 'the real tree was read')
	const bad = all.filter((f) => ['cron.php', 'public.php', 'remote.php', 'status.php'].includes(path.basename(f)))
	assert.deepEqual(bad, [], 'files named like the exempt entry points of Nextcloud')
})

test('P7-06/P7-02: the real appinfo/info.xml names no version or milestone in its descriptions (en and de), never M0 or "not for production", and lists OCA\\Knorke\\Command\\Orphans in <commands>', () => {
	const xml = fs.readFileSync(path.join(REPO, 'appinfo', 'info.xml'), 'utf8')
	assert.doesNotMatch(xml, /\bM0\b/, 'no M0')
	assert.doesNotMatch(xml, /not for production/i, 'no "not for production"')
	// Factory job 050: the Apps page shows <version> next to the description,
	// so a version or milestone in the text only goes stale with the next bump.
	const descriptions = [...xml.matchAll(/<description(?: lang="de")?><!\[CDATA\[([\s\S]*?)\]\]><\/description>/g)]
	assert.equal(descriptions.length, 2, 'two descriptions (en and de) in CDATA')
	for (const m of descriptions) {
		const lang = m[0].startsWith('<description lang="de">') ? 'de' : 'en'
		for (const stale of [/\b\d+\.\d+\.\d+\b/, /\bM\d\b/, /milestone|Meilenstein/i, /custom app|Custom-App/i, /follows with|folgt mit/i]) {
			assert.doesNotMatch(m[1], stale, `description (${lang})`)
		}
	}
	const cmds = xml.match(/<commands>([\s\S]*?)<\/commands>/)?.[1] ?? ''
	assert.match(cmds, /<command>\s*OCA\\Knorke\\Command\\Orphans\s*<\/command>/, 'occ knorke:orphans is registered')
	assert.match(xml, /<version>0\.6\.1<\/version>/, 'version 0.6.1 since the release of 2026-12-11 (no migration of its own)')
})

test('factory job 182: the newest migration (Version000400…, 0.4.0) is not newer than the app version (0.5.0, 0.6.0 and 0.6.1 have none of their own), the migrations of 0.1.0–0.3.0 are still there', () => {
	const xml = fs.readFileSync(path.join(REPO, 'appinfo', 'info.xml'), 'utf8')
	const [major, minor, patch] = xml.match(/<version>(\d+)\.(\d+)\.(\d+)<\/version>/).slice(1).map(Number)
	const migrations = fs.readdirSync(path.join(REPO, 'lib', 'Migration')).filter((f) => /^Version\d{6}Date\d{14}\.php$/.test(f)).sort()
	assert.deepEqual(migrations, ['Version000100Date20261011000000.php', 'Version000200Date20261012000000.php', 'Version000300Date20261017000000.php', 'Version000400Date20261025000000.php'])
	const newest = migrations.at(-1).match(/^Version(\d{2})(\d{2})(\d{2})/).slice(1).map(Number)
	// Nextcloud runs a migration only with a version jump to (at least) its version: a migration newer
	// than <version> would never run; a release without schema change (0.5.0) keeps the older one
	const cmp = newest[0] - major || newest[1] - minor || newest[2] - patch
	assert.ok(cmp <= 0, `the newest migration ${newest.join('.')} is not newer than the app version ${major}.${minor}.${patch}`)
})

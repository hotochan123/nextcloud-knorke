// SPDX-FileCopyrightText: 2026 hotochan123
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The RedirectMatch rules of .htaccess, read as text and run as regular
// expressions: what a checkout inside the web root must hide, and what
// Nextcloud has to keep serving.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const rules = [...readFileSync(resolve(ROOT, '.htaccess'), 'utf8').matchAll(/^\s*RedirectMatch 404 "([^"]+)"$/gm)]
	.map((m) => new RegExp(m[1]))
const hidden = (path) => rules.some((r) => r.test(path))

test('.htaccess has its three rules', () => {
	assert.equal(rules.length, 3)
})

test('.htaccess hides the development tree, dot folders at any depth and the factory', () => {
	for (const base of ['/custom_apps/knorke/', '/apps/knorke/', '/nc/custom_apps/knorke/']) {
		for (const p of [
			'.git/config', '.deploy/try/backup/db-20261110-151757.dump', '.deploy', '.claude/settings.local.json',
			'.github/workflows/ci.yml', '.htaccess', '.gitignore', 'factory/deploy.sh', 'factory', 'factory.json',
			'dev/local.env', 'node_modules/x/package.json', 'src/main.js', 'tests/php/run.sh', 'docs/ADMIN.md',
			'build/check-bundle.mjs', 'tools/phpunit.phar', '_probe.php', 'package.json', 'package-lock.json',
			'composer.json', 'phpunit.xml', 'vite.config.js',
		]) {
			assert.ok(hidden(base + p), base + p)
		}
	}
})

test('.htaccess keeps the runtime folders reachable', () => {
	for (const p of [
		'js/knorke-main.mjs', 'css/knorke-style.css', 'img/app.svg', 'l10n/de.js', 'appinfo/info.xml',
		'templates/main.php', 'lib/AppInfo/Application.php', 'img/factory.svg', 'js/a.factory.mjs',
	]) {
		assert.ok(!hidden('/custom_apps/knorke/' + p), p)
	}
})

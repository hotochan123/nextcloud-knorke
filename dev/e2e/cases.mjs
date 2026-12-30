#!/usr/bin/env node
/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Prints the names of the browser cases, one per line, in execution order and without the measurements: the
 * "cases.list" of the check e2e in factory.json. Runs on the host without a stack and without
 * dev/e2e/node_modules: the scenarios import playwright and lib/harness.mjs reads env.json, both only needed to
 * run a case, so playwright is an empty stand-in here and env.json an empty object.
 */
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'
import { caseNames } from './lib/cli.mjs'

const STUB = 'data:text/javascript,export const chromium = {}, webkit = {}, firefox = {}, devices = {}'
registerHooks({ resolve: (spec, ctx, next) => (spec === 'playwright' ? { url: STUB, shortCircuit: true } : next(spec, ctx)) })
process.env.KD_ENV_JSON = fileURLToPath(new URL('./fixtures/env-empty.json', import.meta.url))
const { SCENARIOS } = await import('./scenarios/index.mjs')
console.log(caseNames(SCENARIOS).join('\n'))

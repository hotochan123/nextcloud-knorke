/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 361: process text ⇔ diagram.
 * - AK1 the reader: the leave example in German and English, each error with its line, the limits
 * - AK2 the round trip text → diagram → text over the real payloads and the model
 * - AK3 the writer: the same text twice, escaped texts, one line, no role, "→ Ende"
 * - AK4 a text applied to the selected diagram (planChange, changePreview)
 * - AK5 the bar's button and the session's condition
 * - AK6 "Save in Files" through WebDAV
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { BoardSession } from '../../../src/board/BoardSession.js'
import { pasteItems } from '../../../src/board/actions.js'
import { changePreview, planChange } from '../../../src/board/aiChange.js'
import { flowPayload, lanePayload } from '../../../src/board/aiFlow.js'
import { FOLDER, nthName, saveInFiles } from '../../../src/board/filesSave.js'
import {
	ARROWS_MAX, ROLES_MAX, STEPS_MAX, describeDiagram, describeFlow, describeGraph, errorText, flowCompare, notePlan, parseText, textChange, textFlow,
	sampleText, textCheck, textDiff, textLang, textPlan, textPreview,
} from '../../../src/board/processText.js'
import { barItems } from '../../../src/components/contextbar.js'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { laneBands } from '../../../src/model/lanes.js'
import { applyPatch } from '../../../src/model/paths.js'
import { modelItems } from '../../../src/board/sessionConsts.js'
import { FakeClock } from '../sync/fakeClock.mjs'
import { FakeScene, memoryStorage } from './fakes.mjs'

/** The leave request of the request (German). */
const LEAVE = `Prozess „Urlaubsantrag“
1. Start (Rolle: Mitarbeiter)
2. Urlaubsantrag ausfüllen (Rolle: Mitarbeiter)
3. Entscheidung „Resturlaub ausreichend?“ (Rolle: Teamleitung)
  ja → 4
  nein → 7
4. Antrag genehmigen (Rolle: Teamleitung)
5. Urlaub eintragen (Rolle: Personal)
6. Ende (Rolle: Personal)
7. Antrag ablehnen (Rolle: Teamleitung)
  → 6
`

const LEAVE_EN = `Process "Urlaubsantrag"
1. Start (Role: Mitarbeiter)
2. Urlaubsantrag ausfüllen (Role: Mitarbeiter)
3. Decision "Resturlaub ausreichend?" (Role: Teamleitung)
  ja → 4
  nein → 7
4. Antrag genehmigen (Role: Teamleitung)
5. Urlaub eintragen (Role: Personal)
6. End (Role: Personal)
7. Antrag ablehnen (Role: Teamleitung)
  → 6
`

function applyOps(m, ops) {
	for (const op of ops) {
		if (op.o === 'put') m.apply({ upserts: [{ id: op.id, t: op.t, ...structuredClone(op.p) }] })
		else if (op.o === 'remove') m.apply({ removes: [op.id] })
		else if (op.o === 'patch') m.apply({ upserts: [applyPatch(structuredClone(m.get(op.id)), structuredClone(op.p))] })
	}
}

/** ids for every call of the file: never the id of an item a model holds */
let idCount = 0
function ids() {
	return () => '01JB' + String(++idCount).padStart(22, '0')
}

function seeded() {
	let s = 3
	return () => {
		s = (s * 16807) % 2147483647
		return s / 2147483647
	}
}

/** A text inserted as "Insert" of the window does it (insertAiFlow), into a model of its own. */
function insert(text, m = new SceneModel()) {
	const p = textPlan(m, null, text)
	assert.equal(p.kind, 'flow', JSON.stringify(p))
	const laned = p.shape === 'process' || Array.isArray(p.flow.lanes)
	const payload = laned ? lanePayload(p.flow, p.shape, { newId: ids(), rand: seeded(), other: 'Other' }) : flowPayload(p.flow, ids())
	assert.ok(payload)
	const r = pasteItems(m, payload, { at: { x: 0, y: 0 }, board: null }, ids())
	applyOps(m, r.ops)
	return { m, sel: r.selectIds }
}

test('AK1 the leave example in German and in English gives the same diagram', () => {
	const de = parseText(LEAVE)
	const en = parseText(LEAVE_EN)
	assert.equal(de.ok, true)
	assert.deepEqual(textFlow(de), textFlow(en))
	assert.equal(de.mode, 'bpmn')
	assert.equal(de.title, 'Urlaubsantrag')
	assert.deepEqual(de.steps.map((s) => s.kind), ['bpmnStart', 'bpmnTask', 'bpmnExclusive', 'bpmnTask', 'bpmnTask', 'bpmnEnd', 'bpmnTask'])
	assert.deepEqual(de.edges.map((e) => [e.from, e.to, e.label]), [[0, 1, ''], [1, 2, ''], [2, 3, 'ja'], [2, 6, 'nein'], [3, 4, ''], [4, 5, ''], [6, 5, '']])
	const f = textFlow(de)
	assert.equal(f.shape, 'process')
	assert.deepEqual(f.flow.lanes, ['Mitarbeiter', 'Teamleitung', 'Personal'])
	assert.deepEqual(f.flow.nodes.map((n) => n.lane), [0, 0, 1, 1, 2, 2, 1])
	// hand-written: any case, "->", other quotes, unindented arrows
	const hand = parseText('flussdiagramm\n1. start\n2. Prüfen\n3. ENTSCHEIDUNG "ok?"\nja -> 4\n  nein → 2\n4. ende')
	assert.equal(hand.ok, true)
	assert.equal(hand.mode, 'flow')
	assert.deepEqual(hand.steps.map((s) => s.kind), ['terminal', 'rect', 'diamond', 'terminal'])
	assert.deepEqual(hand.edges.map((e) => [e.from, e.to, e.label]), [[0, 1, ''], [1, 2, ''], [2, 3, 'ja'], [2, 1, 'nein']])
})

test('AK1 a text that breaks the form names its line', () => {
	const err = (text) => {
		const r = parseText(text)
		assert.equal(r.ok, false, text)
		return [r.line, r.error]
	}
	assert.deepEqual(err('1. Start\n2. Ende'), [1, 'head'])
	assert.deepEqual(err(''), [1, 'head'])
	assert.deepEqual(err('Prozess\n1. Start\n3. Ende'), [3, 'number'])
	assert.deepEqual(err('Prozess\n  → 2\n1. Start'), [2, 'early'])
	assert.deepEqual(err('Prozess\n1. Start\n  → 9\n2. Ende'), [3, 'target'])
	assert.deepEqual(err('Prozess\n1. Start\n  → 1\n2. Ende'), [3, 'self'])
	assert.deepEqual(err('Prozess\n1. Start\n  → 2\n  → 2\n2. Ende'), [4, 'twice'])
	assert.deepEqual(err('Prozess\n1. [bogus] „x“\n2. Ende'), [2, 'kind'])
	assert.deepEqual(err('Prozess\n1. [sticky]\n2. Ende'), [2, 'kind'])
	assert.deepEqual(err('Flussdiagramm\n1. Start\n  [Nachricht] → 2\n2. Ende'), [3, 'message'])
	assert.deepEqual(err('Prozess\n1. Start\nirgendwas\n2. Ende'), [3, 'form'])
	assert.deepEqual(err('Prozess'), [1, 'empty'])
	assert.equal(errorText({ line: 3, error: 'number' }, (a, s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k])), 'Line 3: The steps must be numbered 1, 2, 3 … without a gap.')
	// a text without an arrow cannot be laid out
	assert.deepEqual(textPlan(new SceneModel(), null, 'Prozess\n1. Start'), { error: 'small', line: 0 })
})

test('AK1 the limits: 50 steps, 100 arrows, 8 roles, 200 / 50 characters', () => {
	const steps = (n, extra = () => '') => 'Prozess\n' + Array.from({ length: n }, (_, i) => `${i + 1}. Schritt ${i + 1}${extra(i)}`).join('\n')
	assert.equal(parseText(steps(STEPS_MAX)).ok, true)
	assert.deepEqual([parseText(steps(STEPS_MAX + 1)).line, parseText(steps(STEPS_MAX + 1)).error], [STEPS_MAX + 2, 'steps'])
	assert.equal(parseText(steps(ROLES_MAX, (i) => ` (Rolle: R${i})`)).ok, true)
	assert.equal(parseText(steps(ROLES_MAX + 1, (i) => ` (Rolle: R${i})`)).error, 'roles')
	assert.equal(parseText('Prozess\n1. ' + 'x'.repeat(200) + '\n2. Ende').ok, true)
	assert.equal(parseText('Prozess\n1. ' + 'x'.repeat(201) + '\n2. Ende').error, 'text')
	assert.equal(parseText('Prozess\n1. Start\n  ' + 'y'.repeat(51) + ' → 2\n2. Ende').error, 'label')
	assert.equal(parseText('Prozess „' + 't'.repeat(201) + '“\n1. Start').error, 'title')
	// 101 arrows: 11 steps, each to every other one
	const many = 'Prozess\n' + Array.from({ length: 12 }, (_, i) => `${i + 1}. S${i}\n` + Array.from({ length: 12 }, (_, j) => (j === i ? '' : `  → ${j + 1}\n`)).join('')).join('')
	const r = parseText(many)
	assert.equal(r.error, 'arrows')
	assert.ok(r.line > 0)
	assert.ok(ARROWS_MAX === 100)
})

test('AK2 text → diagram → text gives the same text (6 canonical texts)', () => {
	const texts = [
		LEAVE,
		// BPMN without roles, a loop and an inclusive gateway by its kind
		'Prozess „Prüfung“\n1. Start\n2. Unterlagen prüfen\n3. Entscheidung „vollständig?“\n  ja → 4\n  nein → 7\n4. [bpmnInclusive] „Was fehlt?“\n  → 5\n  → 6\n5. Ende\n6. Warten „3 Tage“\n  → 5\n7. Nachfordern\n  → 2\n',
		// a message flow and a user task, in English
		'Process\n1. Start (Role: Customer)\n2. User task "Order" (Role: Customer)\n  [Message] → 3\n3. Message "Order received" (Role: Shop)\n4. Parallel (Role: Shop)\n  → 5\n  → 8\n5. Pack (Role: Shop)\n6. Parallel (Role: Shop)\n7. End (Role: Shop)\n8. Invoice (Role: Shop)\n  → 6\n',
		// a flowchart without roles
		'Flussdiagramm\n1. Start\n2. Daten „Antrag“\n3. Entscheidung „ok?“\n  ja → 4\n  nein → 5\n4. Ende\n5. Dokument „Absage“\n  → 4\n',
		// a flowchart with roles, a step without exit in the middle
		'Flowchart "Support"\n1. Start (Role: Desk)\n2. Log the call (Role: Desk)\n3. Decision "Known?" (Role: Desk)\n  yes → 4\n  no → 5\n4. Answer (Role: Desk)\n  → End\n5. [hexagon] "Escalate" (Role: Expert)\n6. End (Role: Expert)\n',
		// texts that need care: markup, RTL, emoji, an arrow and quotes in a label
		'Prozess\n1. Start\n2. Aufgabe „Ende“\n3. <img src=x onerror=alert(1)>\n4. שלום 🙂 „zitiert“\n  a → b → 5\n5. Ende\n',
	]
	for (const t of texts) {
		const lang = /^(Prozess|Flussdiagramm)/.test(t) ? 'de' : 'en'
		assert.equal(parseText(t).ok, true, t)
		const { m, sel } = insert(t)
		assert.equal(describeDiagram(m, sel, lang), t)
		// and the text of the AI's answer form is the same
		const p = textPlan(new SceneModel(), null, t)
		assert.equal(describeFlow(p.flow, p.shape, lang), t)
	}
})

test('AK2 a text written by hand: the second pass gives the text of the first', () => {
	const hand = 'prozess\n1. start\n2. Prüfen\n3. entscheidung "passt?"\nja -> 5\n  nein → 4\n4. Korrigieren\n  -> 2\n5. ende\n'
	const first = insert(hand)
	const once = describeDiagram(first.m, first.sel, 'de')
	assert.equal(once, 'Prozess\n1. Start\n2. Prüfen\n3. Entscheidung „passt?“\n  ja → 4\n  nein → 5\n4. Ende\n5. Korrigieren\n  → 2\n')
	const twice = insert(once)
	assert.equal(describeDiagram(twice.m, twice.sel, 'de'), once)
})

test('AK3 the writer: the same text twice, escaped texts, one line, a lane without a name, "→ Ende"', () => {
	const doc = {
		mode: 'bpmn',
		title: '',
		nodes: [
			{ id: 'a', kind: 'bpmnStart', text: '', role: '' },
			{ id: 'b', kind: 'bpmnTask', text: 'Ende', role: '' },
			{ id: 'c', kind: 'bpmnTask', text: 'zwei\n  Zeilen\n', role: '' },
			{ id: 'd', kind: 'bpmnTask', text: 'Prüfen (Rolle: x)', role: '' },
			{ id: 'e', kind: 'bpmnTask', text: '[nicht] eckig', role: '' },
			{ id: 'f', kind: 'bpmnEnd', text: '', role: '' },
		],
		edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'd', to: 'e' }, { from: 'e', to: 'f' }],
	}
	const a = describeGraph(doc, 'de')
	assert.equal(a, describeGraph(structuredClone(doc), 'de'))
	assert.equal(a, 'Prozess\n1. Start\n2. Aufgabe „Ende“\n3. zwei Zeilen\n  → Ende\n4. Aufgabe „Prüfen (Rolle: x)“\n5. Aufgabe „[nicht] eckig“\n6. Ende\n')
	assert.deepEqual(parseText(a).steps.map((s) => s.text), ['', 'Ende', 'zwei Zeilen', 'Prüfen (Rolle: x)', '[nicht] eckig', ''])
	// rich text is written plain
	const rich = describeGraph({ ...doc, nodes: [{ id: 'a', kind: 'bpmnTask', text: '**fett**', role: '' }], edges: [] }, 'en')
	assert.equal(rich, 'Process\n1. fett\n')
	assert.equal(textLang('de_DE'), 'de')
	assert.equal(textLang('en'), 'en')
	assert.equal(textLang(undefined), 'en')
})

test('AK3 a lane without a name gives no role; the pool title is the head line', () => {
	const { m, sel } = insert('Prozess „Ein Pool“\n1. Start\n2. Tun\n3. Ende\n')
	const frame = m.get(sel.find((x) => m.get(x).t === 'frame'))
	assert.equal(laneBands(frame).length, 1)
	assert.equal(describeDiagram(m, sel, 'de'), 'Prozess „Ein Pool“\n1. Start\n2. Tun\n3. Ende\n')
})

test('AK4 the text of the diagram changed: one new step, one gone, a text changed; kept shapes keep id, place and colour', () => {
	const { m, sel } = insert(LEAVE)
	const shapes = [...m.ids()].filter((x) => m.get(x).t === 'shape')
	const byText = (s) => shapes.find((x) => m.get(x).data.text === s)
	const keep = byText('Antrag genehmigen')
	m.apply({ upserts: [{ ...structuredClone(m.get(keep)), style: { ...m.get(keep).style, fill: '#ffcc00' } }] })
	const before = structuredClone(m.get(keep))
	// insert "Antrag prüfen" after step 2, drop "Urlaub eintragen", rename "Antrag ablehnen"
	const text = `Prozess „Urlaubsantrag“
1. Start (Rolle: Mitarbeiter)
2. Urlaubsantrag ausfüllen (Rolle: Mitarbeiter)
3. Antrag prüfen (Rolle: Teamleitung)
4. Entscheidung „Resturlaub ausreichend?“ (Rolle: Teamleitung)
  ja → 5
  nein → 7
5. Antrag genehmigen (Rolle: Teamleitung)
6. Ende (Rolle: Personal)
7. Antrag freundlich ablehnen (Rolle: Teamleitung)
  → 6
`
	const p = textPlan(m, sel, text)
	assert.equal(p.kind, 'change')
	const prev = textPreview(m, sel, text)
	assert.equal(prev.kind, 'change')
	const st = prev.preview.boxes.map((b) => [b.label, b.status])
	assert.deepEqual(st.filter((x) => x[1] === 'new').map((x) => x[0]), ['Antrag prüfen'])
	assert.deepEqual(st.filter((x) => x[1] === 'removed').map((x) => x[0]), ['Urlaub eintragen'])
	assert.deepEqual(st.filter((x) => x[1] === 'changed').map((x) => x[0]), ['Antrag freundlich ableh…'])
	const plan = planChange(m, p.ids, p.change, { newId: ids() })
	applyOps(m, plan.ops)
	const after = m.get(keep)
	assert.equal(after.style.fill, '#ffcc00', 'colour kept')
	assert.equal(after.parent, before.parent)
	const out = describeDiagram(m, sel, 'de')
	for (const line of ['Antrag prüfen (Rolle: Teamleitung)', 'Antrag freundlich ablehnen (Rolle: Teamleitung)', 'Antrag genehmigen (Rolle: Teamleitung)']) {
		assert.ok(out.includes(line), line + ' in\n' + out)
	}
	assert.ok(!out.includes('Urlaub eintragen'))
})

test('AK4 a role of another lane moves the step across only; an unknown role and a new title warn', () => {
	const { m, sel } = insert(LEAVE)
	const shape = [...m.ids()].find((x) => m.get(x).data?.text === 'Antrag genehmigen')
	const a = m.abs(shape)
	const moved = LEAVE.replace('4. Antrag genehmigen (Rolle: Teamleitung)', '4. Antrag genehmigen (Rolle: Personal)')
	const p = textPlan(m, sel, moved)
	const plan = planChange(m, p.ids, p.change, { newId: ids() })
	const op = plan.ops.find((o) => o.o === 'patch' && o.id === shape)
	assert.ok(op, 'a patch of the moved step')
	applyOps(m, plan.ops)
	const b = m.abs(shape)
	assert.equal(b.x, a.x, 'x stays')
	assert.notEqual(b.y, a.y, 'y moves')
	assert.ok(describeDiagram(m, sel, 'de').includes('Antrag genehmigen (Rolle: Personal)'))
	const unknown = textPlan(m, sel, LEAVE.replace('7. Antrag ablehnen (Rolle: Teamleitung)', '7. Antrag ablehnen (Rolle: Vorstand)').replace('Prozess „Urlaubsantrag“', 'Prozess „Neu“'))
	assert.deepEqual(unknown.warnings, [{ type: 'role', label: 'Vorstand' }, { type: 'title', label: 'Neu' }])
})

test('AK4 a decision that loses its "nein" arrow warns as "Change with AI" does', () => {
	const { m, sel } = insert(LEAVE)
	const lost = LEAVE.replace('  nein → 7\n', '')
	const prev = textPreview(m, sel, lost)
	assert.equal(prev.kind, 'change')
	assert.ok(prev.preview.warnings.some((w) => w.type === 'check' && w.rule === 'decision-exits'), JSON.stringify(prev.preview.warnings))
	assert.ok(textPreview(m, sel, 'Prozess\n1. Start\n3. Ende').error.includes('3'), 'the error names its line')
})

test('AK4 a message flow: a new one gets the message line, a kept one turned into one is patched', () => {
	const t = 'Process\n1. Start (Role: A)\n2. Send (Role: A)\n3. End (Role: A)\n4. Start (Role: B)\n5. Receive (Role: B)\n6. End (Role: B)\n'
	const { m, sel } = insert(t)
	const msg = t.replace('2. Send (Role: A)\n', '2. Send (Role: A)\n  → 3\n  [Message] → 5\n')
	const p = textPlan(m, sel, msg)
	const plan = planChange(m, p.ids, p.change, { newId: ids() })
	const put = plan.ops.find((o) => o.o === 'put' && o.t === 'connector')
	assert.equal(put.p.style.dash, 'dashed')
	assert.equal(put.p.style.endCap, 'triangleOpen')
	applyOps(m, plan.ops)
	assert.match(describeDiagram(m, sel, 'en'), /2\. Send \(Role: A\)\n  → 3\n  \[Message\] → 4\n/)
})

test('AK5 the bar offers "Process text" as it offers "Check diagram", only in mode edit', () => {
	assert.ok(barItems({ count: 2, types: ['shape'], check: true, ptext: true }).includes('process-text'))
	assert.ok(!barItems({ count: 2, types: ['shape'], check: true, ptext: false }).includes('process-text'))
	const src = readFileSync(new URL('../../../src/board/BoardSession.js', import.meta.url), 'utf8')
	assert.match(src, /ptext: this\.clientMode === 'edit' && checkable\(this\.model, all\)/)
	// job 366: only a new diagram needs mode edit (the board menu's "Process text" opens it in every mode)
	assert.match(src, /async processTextOpen\(fresh = false, list = null\) \{\n\t\tif \(this\.destroyed \|\| !this\.model \|\| \(fresh && this\.clientMode !== 'edit'\)\)/)
	assert.match(src, /const m = this\.ptext && this\.mode === 'user' \? await this\.files\.part\('processText'\)/, 'Save in Files only for accounts')
	const vue = readFileSync(new URL('../../../src/components/ProcessTextDialog.vue', import.meta.url), 'utf8')
	assert.match(vue, /<div v-if="!fresh" class="knorke-ptext__tools">[\s\S]*v-if="view\.account"[\s\S]*<\/div>/)
	assert.ok(!/v-html/.test(vue), 'no markup')
})

test('AK5 "As note on the board": right of the diagram, the whole text; none over 6000 characters', () => {
	const { m, sel } = insert(LEAVE)
	const r = notePlan(m, sel, LEAVE, { x: 0, y: 0 })
	const put = r.ops[0]
	assert.equal(put.t, 'sticky')
	assert.equal(put.p.data.text, LEAVE.replace(/\n$/, ''))
	const hull = Math.max(...sel.map((x) => m.abs(x)).filter((b) => b.w > 0).map((b) => b.x + b.w))
	assert.ok(put.p.x >= hull, 'right of the diagram')
	assert.equal(notePlan(m, sel, 'x'.repeat(6001), { x: 0, y: 0 }), null)
	assert.equal(notePlan(m, sel, '  \n', { x: 0, y: 0 }), null)
})

test('the comparison after "Generate with AI": the text of the answer and the findings of the check', () => {
	const flow = {
		nodes: [{ type: 'start', text: '' }, { type: 'exclusive', text: 'ok?' }, { type: 'task', text: 'Tun' }, { type: 'end', text: '' }, { type: 'data', text: 'Akte' }],
		edges: [{ from: 0, to: 1 }, { from: 1, to: 2, label: 'ja' }, { from: 2, to: 3 }, { from: 2, to: 4 }],
		lanes: [],
		title: '',
	}
	const c = flowCompare(flow, 'process')
	assert.equal(c.text, 'Process\n1. Start\n2. Decision "ok?"\n  ja → 3\n3. Tun\n4. End\n', 'the data object is no step')
	assert.ok(c.entries.some((e) => e.grade === 'error' && e.names.includes('ok?')), JSON.stringify(c.entries))
	assert.equal(c.errors, c.entries.filter((e) => e.grade === 'error').length)
})

test('AK6 "Save in Files": the folder made, PUT with the request token, a name clash → (2); the title stays inside the folder', async () => {
	const calls = []
	const taken = new Set(['/dav/Knorke/a_b _.._x 2026-11-09.md'])
	const fetch = async (url, o) => {
		calls.push([o.method, url, o.headers.requesttoken, o.headers['If-None-Match']])
		if (o.method === 'MKCOL') return { status: 405, ok: false }
		const path = decodeURIComponent(url)
		if (taken.has(path)) return { status: 412, ok: false }
		taken.add(path)
		return { status: 201, ok: true }
	}
	const date = new Date(2026, 10, 9)
	const r = await saveInFiles('text', { title: 'a/b :../x', date, user: 'alice', root: '/dav/', token: 'tok', fetch })
	assert.deepEqual(r, { ok: true, path: FOLDER + '/a_b _.._x 2026-11-09 (2).md' })
	assert.deepEqual(calls.map((c) => c[0]), ['MKCOL', 'PUT', 'PUT'])
	assert.ok(calls.every((c) => c[2] === 'tok'))
	assert.ok(calls.slice(1).every((c) => c[3] === '*'))
	assert.ok(calls.slice(1).every((c) => c[1].startsWith('/dav/Knorke/') && !c[1].slice('/dav/Knorke/'.length).includes('/')), 'one segment in the folder')
	assert.equal(nthName('x.md', 3), 'x (3).md')
	// the folder is made when it is missing
	const made = []
	const r2 = await saveInFiles('t', { title: 'B', date, user: 'alice', root: '/dav', token: 't', fetch: async (url, o) => (made.push(o.method), { status: 201, ok: true }) })
	assert.equal(r2.ok, true)
	assert.deepEqual(made, ['MKCOL', 'PUT'])
	// no user (a guest page), an error, a network failure: not saved
	assert.deepEqual(await saveInFiles('t', { user: '', root: '/dav', fetch }), { ok: false })
	assert.deepEqual(await saveInFiles('t', { user: 'a', root: '/dav', fetch: async () => ({ status: 403, ok: false }) }), { ok: false })
	assert.deepEqual(await saveInFiles('t', { user: 'a', root: '/dav', fetch: async () => { throw new Error('x') } }), { ok: false })
})

test('textChange matches by kind and text first, then by number', () => {
	const { m, sel } = insert('Prozess\n1. Start\n2. A\n3. B\n4. Ende\n')
	const r = textChange(m, sel, parseText('Prozess\n1. Start\n2. B\n3. A\n4. Ende\n'))
	const text = (ref) => m.get(ref).data.text
	assert.deepEqual(r.change.nodes.map((n) => (n.ref ? text(n.ref) : null)), ['', 'B', 'A', ''], 'swapped steps keep their shapes')
})

/** A board session with a fake transport (like aiWorkshop.test.mjs). */
async function open() {
	const mode = 'user'
	const clock = new FakeClock(10000)
	const toasts = []
	const infos = []
	const views = []
	const me = { pid: 'pidalice00000001', name: 'Alice Adler', role: 'owner', guest: mode === 'guest', mod: true, source: 'own' }
	const tr = {
		kind: mode,
		async snapshot() {
			return { proto: 2, epoch: 'k3x9a0b2', now: 1760100000000, rev: 5, minRev: 0, board: { id: 7, title: 'B', role: 'owner', metaRev: 3, meta: {} }, me, items: [] }
		},
		async sync(body) {
			return { rev: body.since, presence: {} }
		},
		async aiState() {
			return {}
		},
	}
	const s = new BoardSession({
		container: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }) },
		mode,
		boardId: 7,
		ui: { onProcessText: (v) => views.push(v) },
		deps: {
			SceneModel, SceneManager: FakeScene, transport: tr, storage: memoryStorage(), now: clock.now, sleep: clock.sleep, rand: () => 0.5, win: null,
			toast: (m) => toasts.push(m), info: (m) => infos.push(m),
			ai: { aiState: async () => ({}), startAi: async () => 1, forgetAi: async () => {} },
		},
	})
	await s.open()
	await clock.advance(0)
	return { s, toasts, infos, views }
}

test('the session: Insert of a new text, one undo step; the text of the selection; Preview, Apply, the note; a guest saves nothing', async () => {
	const { s, views, infos } = await open()
	assert.equal(await s.processTextOpen(true), true)
	assert.deepEqual([views.at(-1).ids, views.at(-1).start, views.at(-1).account], [null, '', true])
	assert.equal(await s.processTextPreview('Prozess\n1. Start\n3. Ende'), false)
	assert.match(views.at(-1).error, /^Line 3: /)
	assert.equal(await s.processTextPreview(LEAVE), true)
	assert.equal(views.at(-1).kind, 'flow')
	const before = s.undoStack.done.length
	assert.equal(await s.processTextApply(LEAVE), true)
	assert.equal(views.at(-1), null, 'the window closed')
	assert.equal(s.undoStack.done.length, before + 1, 'one undo step')
	assert.ok([...modelItems(s.model)].some((it) => it.t === 'frame'), 'the pool')
	// the selection is the new diagram: its text is the text
	assert.equal(await s.processTextOpen(), true)
	assert.equal(views.at(-1).start, describeDiagram(s.model, s.selection, 'en'))
	assert.equal(describeDiagram(s.model, s.selection, 'de'), LEAVE)
	const sel = s.selection.slice()
	const more = LEAVE.replace('5. Urlaub eintragen', '5. Urlaub im Kalender eintragen')
	assert.equal(await s.processTextPreview(more), true)
	assert.equal(views.at(-1).kind, 'change')
	assert.equal(await s.processTextApply(more), true)
	assert.ok(describeDiagram(s.model, sel, 'de').includes('5. Urlaub im Kalender eintragen (Rolle: Personal)'))
	assert.equal(await s.processTextOpen(), true)
	const n = s.model.size
	assert.equal(await s.processTextNote(more), true)
	assert.equal(s.model.size, n + 1)
	assert.equal(s.model.get(s.selection[0]).t, 'sticky')
	assert.ok(infos.length > 0)
	s.processTextClose()
	assert.equal(views.at(-1), null)
	s.destroy()
	// a guest page (its session has mode guest)
	const g = await open()
	g.s.mode = 'guest'
	assert.equal(await g.s.processTextOpen(true), true)
	assert.equal(g.views.at(-1).account, false)
	assert.equal(await g.s.processTextSave('Prozess\n1. Start'), false, 'a guest does not save in Files')
	g.s.destroy()
})

test('a locked shape: no change until it is unlocked, as "Change with AI"', () => {
	const { m, sel } = insert(LEAVE)
	const x = [...m.ids()].find((k) => m.get(k).data?.text === 'Approve' || m.get(k).data?.text === 'Antrag genehmigen')
	m.apply({ upserts: [{ ...structuredClone(m.get(x)), lock: { by: 'pidalice00000001', name: 'Alice' } }] })
	assert.deepEqual(textPlan(m, sel, LEAVE.replace('Antrag genehmigen', 'Genehmigen')), { error: 'locked', line: 0 })
	assert.equal(textPreview(m, sel, LEAVE.replace('Antrag genehmigen', 'Genehmigen')).error, 'Unlock the items first.')
})

test('(round 1) the example of the empty window is a process text that reads back as itself', () => {
	for (const lang of ['de', 'en']) {
		const s = sampleText(lang)
		assert.equal(parseText(s).ok, true, s)
		const { m, sel } = insert(s)
		assert.equal(describeDiagram(m, sel, lang), s)
	}
	assert.ok(sampleText('de').startsWith('Prozess „'))
	assert.ok(sampleText('en').startsWith('Process "'))
})

test('job 370 AK3 textDiff: an inserted step with renumbering marks only itself; removed, changed role, broken text, too long', () => {
	const before = 'Prozess\n1. Start\n2. Antrag stellen (Rolle: Mitarbeiter)\n3. Entscheidung „Ok?“\n  ja → 4\n  nein → 5\n4. Ende\n5. Antrag abgelehnt\n  → 4\n'
	const inserted = 'Prozess\n1. Start\n2. Antrag stellen (Rolle: Mitarbeiter)\n3. Antrag prüfen\n4. Entscheidung „Ok?“\n  ja → 5\n  nein → 6\n5. Ende\n6. Antrag abgelehnt\n  → 5\n'
	const d = textDiff(before, inserted)
	assert.deepEqual(d.filter((r) => r.status !== 'same'), [{ status: 'new', text: '3. Antrag prüfen', line: 4 }])
	assert.equal(d.find((r) => r.text === '  ja → 5').line, 6, 'arrow lines keep their indent and their line in the new text')
	const removed = 'Prozess\n1. Start\n2. Antrag stellen (Rolle: Mitarbeiter)\n3. Entscheidung „Ok?“\n  ja → 4\n  nein → 4\n4. Ende\n'
	assert.deepEqual(textDiff(before, removed).filter((r) => r.status !== 'same').map((r) => [r.status, r.text.trim()]),
		[['removed', 'nein → 5'], ['new', 'nein → 4'], ['removed', '5. Antrag abgelehnt'], ['removed', '→ 4']])
	const role = before.replace('(Rolle: Mitarbeiter)', '(Rolle: Personal)')
	assert.deepEqual(textDiff(before, role).filter((r) => r.status !== 'same').map((r) => r.status), ['removed', 'new'])
	assert.equal(textDiff(before, before).every((r) => r.status === 'same'), true)
	// a text the reader rejects: still compared line by line
	const broken = 'Prozess\n1. Start\nkaputt\n2. Ende\n'
	assert.deepEqual(textDiff('Prozess\n1. Start\n2. Ende\n', broken).map((r) => [r.status, r.line]), [['same', 1], ['same', 2], ['new', 3], ['same', 4]])
	assert.equal(textDiff(before, 'Prozess\n' + Array.from({ length: 401 }, (_, i) => `${i + 1}. s`).join('\n')), null)
	assert.notEqual(textDiff(before, 'Prozess\n' + Array.from({ length: 399 }, (_, i) => `${i + 1}. s`).join('\n')), null)
	// markup is a line like any other
	assert.equal(textDiff('', 'Prozess\n1. <img src=x onerror=alert(1)>')[1].text, '1. <img src=x onerror=alert(1)>')
})

test('job 370 textCheck: the reader\'s error in English for the AI; textPreview gives its line', () => {
	assert.deepEqual(textCheck('Prozess\n1. Start\n2. Ende'), { ok: true })
	assert.deepEqual(textCheck('Prozess\n1. Start\n3. Ende'), { ok: false, line: 3, error: 'Line 3: The steps must be numbered 1, 2, 3 … without a gap.' })
	assert.deepEqual(textCheck('Hallo'), { ok: false, line: 1, error: 'Line 1: The text must start with “Process” or “Flowchart”.' })
	assert.equal(textPreview(new SceneModel(), null, 'Prozess\n1. Start\n3. Ende').line, 3)
})

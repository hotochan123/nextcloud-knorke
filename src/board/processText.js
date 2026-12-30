/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Process text ⇔ diagram (factory job 361), pure and lazy (part
 * processText): a diagram (BPMN or flowchart) as a fixed text of numbered
 * steps, and such a text (also written by hand) back as a diagram, both
 * without AI.
 *
 * The form (spec of job 361): a head line "Prozess"/"Process" or
 * "Flussdiagramm"/"Flowchart", optionally with a quoted title; step lines
 * "<n>. <content>[ (Rolle: <name>)]", n = 1, 2, … without a gap; content is
 * a keyword (KEYWORDS) with an optional quoted text, "[<kind>]" with an
 * optional quoted text, or a free text (a plain task / step); arrow lines
 * below their step "[<label> ]→ <m>" or "→ Ende" (no exit), in a process
 * "[Nachricht] " before a message flow. A step without arrow lines that is
 * no end leads to the next one. The reader takes both languages, any case,
 * "->" for "→" and the quotes of QUOTES; the writer the language of the
 * board (the Nextcloud language: de* German, else English).
 *
 * Diagram → text (describeGraph): the starts in board order (z, then id),
 * from each a depth-first search in pre-order over its exits in the order
 * of their connectors, then every node not numbered yet in board order. A
 * free text only when the reader would read it back as the same plain
 * step; arrow lines only where rule 4 does not give them. The same diagram
 * always gives the same text, and a text Knorke wrote, read and laid out
 * (textFlow, aiFlow.js), gives that text again.
 *
 * Text → diagram: textFlow, the flow of route 59 that "Generate with AI"
 * lays out (aiFlow.js flowPayload, lanePayload); textChange, the change of
 * "Change with AI" (aiChange.js planChange) against the selected diagram:
 * a step takes the first free shape of the same kind and text, else the
 * free shape of its number; the rest is new, a shape left over goes.
 */
import { aiPreview, previewLabel } from '../components/aiPreview.js'
import { shapeKindLabel } from '../components/labels.js'
import { laneBands, laneMembers } from '../model/lanes.js'
import { isLocked } from '../model/locks.js'
import { fieldRule } from '../model/registry.js'
import { plainText } from '../model/richText.js'
import { NOTE_SIZE_S } from '../model/tokens.js'
import { language, t } from '../util/l10n.js'
import { createItem } from './actions.js'
import { FLOW_SHAPES, PROCESS_SHAPES } from './aiFlow.js'
import { changePreview } from './aiChange.js'
import { checkGraph, graphOf, isNodeKind, ruleText } from './diagramCheck.js'

/** Limits of a text (spec of job 361). */
export const STEPS_MAX = 50
export const ARROWS_MAX = 100
export const ROLES_MAX = 8
export const TEXT_MAX = 200
export const LABEL_MAX = 50
export const TITLE_MAX = 200
export const ROLE_MAX = 200
export const CHARS_MAX = 20000

/** The head line's word of each mode. */
const HEADS = Object.freeze({ bpmn: Object.freeze({ de: 'Prozess', en: 'Process' }), flow: Object.freeze({ de: 'Flussdiagramm', en: 'Flowchart' }) })
/** The step keywords of each mode: key, kind, words, the flow type of aiFlow.js. */
export const KEYWORDS = Object.freeze({
	bpmn: Object.freeze([
		{ key: 'start', kind: 'bpmnStart', de: 'Start', en: 'Start', type: 'start' },
		{ key: 'end', kind: 'bpmnEnd', de: 'Ende', en: 'End', type: 'end' },
		{ key: 'task', kind: 'bpmnTask', de: 'Aufgabe', en: 'Task', type: 'task' },
		{ key: 'user', kind: 'bpmnUserTask', de: 'Benutzeraufgabe', en: 'User task', type: 'user_task' },
		{ key: 'decision', kind: 'bpmnExclusive', de: 'Entscheidung', en: 'Decision', type: 'exclusive' },
		{ key: 'parallel', kind: 'bpmnParallel', de: 'Parallel', en: 'Parallel', type: 'parallel' },
		{ key: 'wait', kind: 'bpmnIntermediateTimer', de: 'Warten', en: 'Wait', type: 'timer' },
		{ key: 'message', kind: 'bpmnIntermediateMessage', de: 'Nachricht', en: 'Message', type: 'message' },
	].map((k) => Object.freeze(k))),
	flow: Object.freeze([
		{ key: 'start', kind: 'terminal', de: 'Start', en: 'Start', type: 'start' },
		{ key: 'end', kind: 'terminal', de: 'Ende', en: 'End', type: 'end' },
		{ key: 'step', kind: 'rect', de: 'Schritt', en: 'Step', type: 'step' },
		{ key: 'decision', kind: 'diamond', de: 'Entscheidung', en: 'Decision', type: 'decision' },
		{ key: 'document', kind: 'document', de: 'Dokument', en: 'Document', type: 'document' },
		{ key: 'data', kind: 'parallelogram', de: 'Daten', en: 'Data', type: 'data' },
	].map((k) => Object.freeze(k))),
})
/** The plain step of each mode (a free text). */
const PLAIN = Object.freeze({ bpmn: 'task', flow: 'step' })
const ROLE_WORDS = Object.freeze({ de: 'Rolle', en: 'Role' })
const END_WORDS = Object.freeze({ de: 'Ende', en: 'End' })
const MESSAGE_WORDS = Object.freeze({ de: 'Nachricht', en: 'Message' })
/** Opening quote → its closing quotes. */
const QUOTES = Object.freeze({ '„': '“”"', '“': '”“"', '"': '"“”', '«': '»', '»': '«', '‚': '‘’\'', '\'': '\'' })
const QUOTE_OUT = Object.freeze({ de: ['„', '“'], en: ['"', '"'] })

/**
 * @param {unknown} language Nextcloud language
 * @return {'de'|'en'} the language of the text
 */
export function textLang(language) {
	return typeof language === 'string' && language.toLowerCase().startsWith('de') ? 'de' : 'en'
}

/** @return {(s: string) => number} code points */
const len = (s) => [...s].length

/**
 * @param {unknown} text stored text (maybe rich)
 * @param {number} max code points
 * @return {string} plain, its lines trimmed and joined by a space, cut
 */
export function oneLine(text, max = TEXT_MAX) {
	const plain = typeof text === 'string' ? plainText(text) : ''
	// eslint-disable-next-line no-control-regex
	const lines = plain.replace(/[\x00-\x08\x0B-\x1F\x7F]/g, '').split(/[\n\t]/).map((l) => l.trim()).filter((l) => l !== '')
	return [...lines.join(' ')].slice(0, max).join('').trim()
}

/**
 * @param {'bpmn'|'flow'} mode the mode
 * @param {string} kind shape kind
 * @return {boolean} an end: no implicit way on
 */
function isEndKind(mode, kind) {
	return mode === 'bpmn' && kind.startsWith('bpmnEnd')
}

/**
 * @param {string} s the rest of a step line after the keyword
 * @return {string|null} the quoted text, null: not one quoted text
 */
function unquote(s) {
	const open = s[0]
	if (!Object.hasOwn(QUOTES, open) || s.length < 2) return null
	const close = s[s.length - 1]
	if (!QUOTES[open].includes(close)) return null
	return s.slice(1, -1).trim()
}

/**
 * The content of a step line (without its role).
 *
 * @param {'bpmn'|'flow'} mode the mode
 * @param {string} body the content
 * @return {{key: string, kind: string, text: string}|{error: string}} key: a keyword, 'kind' ([kind]) or the plain one
 */
export function readBody(mode, body) {
	const low = body.toLowerCase()
	if (body.startsWith('[')) {
		const m = /^\[([A-Za-z]+)\](.*)$/.exec(body)
		if (!m || !isNodeKind(mode, m[1])) return { error: 'kind' }
		const rest = m[2].trim()
		if (rest === '') return { key: 'kind', kind: m[1], text: '' }
		const q = unquote(rest)
		return q === null ? { error: 'form' } : { key: 'kind', kind: m[1], text: q }
	}
	const words = KEYWORDS[mode].flatMap((k) => [[k.de, k], [k.en, k]]).sort((a, b) => b[0].length - a[0].length)
	for (const [w, k] of words) {
		const lw = w.toLowerCase()
		if (low === lw) return { key: k.key, kind: k.kind, text: '' }
		if (low.startsWith(lw + ' ')) {
			const q = unquote(body.slice(w.length).trim())
			if (q !== null) return { key: k.key, kind: k.kind, text: q }
		}
	}
	const plain = KEYWORDS[mode].find((k) => k.key === PLAIN[mode])
	return { key: plain.key, kind: plain.kind, text: body }
}

/**
 * @param {string} line a step line's content with its role
 * @return {{body: string, role: string}} role '' without one
 */
function splitRole(line) {
	if (!line.endsWith(')')) return { body: line, role: '' }
	let at = -1
	let w = ''
	for (const word of [ROLE_WORDS.de, ROLE_WORDS.en]) {
		const re = new RegExp('\\s\\(' + word + ':', 'gi')
		let m
		while ((m = re.exec(line)) !== null) {
			if (m.index > at) {
				at = m.index
				w = m[0]
			}
		}
	}
	if (at < 0) return { body: line, role: '' }
	return { body: line.slice(0, at).trim(), role: line.slice(at + w.length, -1).trim() }
}

/**
 * Reads a process text (file comment).
 *
 * @param {unknown} text the text
 * @return {{ok: true, mode: 'bpmn'|'flow', title: string, steps: object[], edges: object[]}|{ok: false, line: number, error: string}}
 *   steps {kind, key, text, role, end, line}, edges {from, to, label, message} (indexes); error: a code of errorText
 */
export function parseText(text) {
	const src = typeof text === 'string' ? text : ''
	const fail = (line, error) => ({ ok: false, line, error })
	if (len(src) > CHARS_MAX) return fail(0, 'long')
	const lines = src.replace(/\r\n?/g, '\n').split('\n')
	let mode = null
	let title = ''
	const steps = []
	const arrows = []
	for (let i = 0; i < lines.length; i++) {
		const raw = lines[i]
		const s = raw.trim()
		const no = i + 1
		if (s === '') continue
		if (mode === null) {
			const low = s.toLowerCase()
			for (const [m, ws] of Object.entries(HEADS)) {
				for (const w of [ws.de, ws.en]) {
					const lw = w.toLowerCase()
					if (low === lw) mode = m
					else if (low.startsWith(lw + ' ')) {
						const q = unquote(s.slice(w.length).trim())
						if (q !== null) {
							mode = m
							title = q
						}
					}
					if (mode !== null) break
				}
				if (mode !== null) break
			}
			if (mode === null) return fail(no, 'head')
			if (len(title) > TITLE_MAX) return fail(no, 'title')
			continue
		}
		const indented = /^\s/.test(raw) || s.startsWith('→') || s.startsWith('->') || s.startsWith('[')
		const step = indented ? null : /^(\d{1,3})\.(?:\s+(.*))?$/.exec(s)
		if (step) {
			const n = Number(step[1])
			if (n !== steps.length + 1) return fail(no, 'number')
			if (steps.length >= STEPS_MAX) return fail(no, 'steps')
			const { body, role } = splitRole((step[2] ?? '').trim())
			if (body === '') return fail(no, 'form')
			const b = readBody(mode, body)
			if (b.error) return fail(no, b.error)
			if (len(b.text) > TEXT_MAX) return fail(no, 'text')
			if (len(role) > ROLE_MAX) return fail(no, 'role')
			steps.push({ kind: b.kind, key: b.key, text: b.text, role, end: b.key === 'end' || isEndKind(mode, b.kind), line: no, arrows: null })
			continue
		}
		const a = readArrow(s)
		if (a === null) return fail(no, 'form')
		if (steps.length === 0) return fail(no, 'early')
		if (a.message && mode !== 'bpmn') return fail(no, 'message')
		const st = steps[steps.length - 1]
		st.arrows ??= []
		if (a.stop) {
			if (a.label !== '' || a.message) return fail(no, 'form')
		} else {
			if (len(a.label) > LABEL_MAX) return fail(no, 'label')
			st.arrows.push({ to: a.to, label: a.label, message: a.message, line: no })
		}
		arrows.push(no)
	}
	if (mode === null) return fail(1, 'head')
	if (steps.length === 0) return fail(lines.length, 'empty')
	const roles = new Set(steps.map((st) => st.role).filter((r) => r !== ''))
	if (roles.size > ROLES_MAX) return fail(steps.find((st) => [...roles].indexOf(st.role) === ROLES_MAX)?.line ?? 0, 'roles')
	const edges = []
	const seen = new Set()
	for (const [i, st] of steps.entries()) {
		if (st.arrows === null) {
			if (!st.end && i + 1 < steps.length) edges.push({ from: i, to: i + 1, label: '', message: false })
			continue
		}
		for (const a of st.arrows) {
			const to = a.to - 1
			if (!Number.isInteger(to) || to < 0 || to >= steps.length) return fail(a.line, 'target')
			if (to === i) return fail(a.line, 'self')
			// (job 774) two arrows to the same step with their own labels ("yes", "no") are two arrows
			const key = JSON.stringify([i, to, a.label, a.message])
			if (seen.has(key)) return fail(a.line, 'twice')
			seen.add(key)
			edges.push({ from: i, to, label: a.label, message: a.message })
		}
	}
	if (edges.length > ARROWS_MAX) return fail(arrows[ARROWS_MAX] ?? 0, 'arrows')
	return { ok: true, mode, title, steps: steps.map(({ arrows: _, ...st }) => st), edges }
}

/**
 * @param {string} s an arrow line, trimmed
 * @return {{to: number, label: string, message: boolean, stop: boolean}|null} null: no arrow line
 */
function readArrow(s) {
	let rest = s
	let message = false
	const m = /^\[([^\]]*)\]\s*/.exec(rest)
	if (m && [MESSAGE_WORDS.de, MESSAGE_WORDS.en].some((w) => w.toLowerCase() === m[1].trim().toLowerCase())) {
		message = true
		rest = rest.slice(m[0].length)
	}
	const a = Math.max(rest.lastIndexOf('→'), rest.lastIndexOf('->'))
	if (a < 0) return null
	const tip = rest[a] === '→' ? 1 : 2
	const label = rest.slice(0, a).trim()
	const target = rest.slice(a + tip).trim()
	if ([END_WORDS.de, END_WORDS.en].some((w) => w.toLowerCase() === target.toLowerCase())) return { to: 0, label, message, stop: true }
	if (!/^\d{1,4}$/.test(target)) return null
	return { to: Number(target), label, message, stop: false }
}

/**
 * @param {{line: number, error: string}} r a failed parseText
 * @param {(app: string, s: string, vars?: object) => string} t the translation
 * @return {string} "Line n: …" for the window
 */
export function errorText(r, t) {
	const msg = {
		head: t('knorke', 'The text must start with “Process” or “Flowchart”.'),
		title: t('knorke', 'The title is too long (at most {max} characters).', { max: TITLE_MAX }),
		number: t('knorke', 'The steps must be numbered 1, 2, 3 … without a gap.'),
		steps: t('knorke', 'At most {max} steps.', { max: STEPS_MAX }),
		arrows: t('knorke', 'At most {max} arrows.', { max: ARROWS_MAX }),
		roles: t('knorke', 'At most {max} roles.', { max: ROLES_MAX }),
		text: t('knorke', 'The text of a step is too long (at most {max} characters).', { max: TEXT_MAX }),
		label: t('knorke', 'The label of an arrow is too long (at most {max} characters).', { max: LABEL_MAX }),
		role: t('knorke', 'The role is too long (at most {max} characters).', { max: ROLE_MAX }),
		kind: t('knorke', 'Unknown shape in [ ].'),
		form: t('knorke', 'This line is neither a step nor an arrow.'),
		early: t('knorke', 'An arrow before the first step.'),
		message: t('knorke', 'Message flows only in a process.'),
		target: t('knorke', 'The arrow points to a step that does not exist.'),
		self: t('knorke', 'The arrow points to its own step.'),
		twice: t('knorke', 'The same arrow twice.'),
		empty: t('knorke', 'The text has no step.'),
		small: t('knorke', 'A diagram needs at least two steps and one arrow.'),
		long: t('knorke', 'The text is too long (at most {max} characters).', { max: CHARS_MAX }),
		locked: t('knorke', 'Unlock the items first.'),
	}[r.error] ?? r.error
	return r.line > 0 ? t('knorke', 'Line {n}: {message}', { n: r.line, message: msg }) : msg
}

/**
 * The numbering of the writer (file comment): depth-first pre-order from
 * the starts in board order over the exits in connector order, then from
 * every node left.
 *
 * @param {{mode: string, nodes: object[], edges: object[]}} doc the doc
 * @return {{index: Map<string, number>, out: object[][], inc: number[], order: number[], num: number[]}} order: node indexes by number, num: number of a node index (1-based)
 */
export function numbering(doc) {
	const mode = doc.mode === 'bpmn' ? 'bpmn' : 'flow'
	const nodes = doc.nodes
	const index = new Map(nodes.map((n, i) => [n.id, i]))
	const out = nodes.map(() => [])
	const inc = nodes.map(() => 0)
	for (const e of doc.edges) {
		if (!index.has(e.from) || !index.has(e.to) || e.from === e.to) continue
		out[index.get(e.from)].push(e)
		inc[index.get(e.to)]++
	}
	const isStart = (i) => (mode === 'bpmn' ? nodes[i].kind.startsWith('bpmnStart') : (nodes[i].kind === 'terminal' || nodes[i].kind === 'ellipse') && inc[i] === 0)
	const order = []
	const num = new Array(nodes.length).fill(0)
	const walk = (root) => {
		const stack = [root]
		while (stack.length > 0) {
			const u = stack.pop()
			if (num[u] !== 0) continue
			order.push(u)
			num[u] = order.length
			for (let k = out[u].length - 1; k >= 0; k--) {
				const v = index.get(out[u][k].to)
				if (num[v] === 0) stack.push(v)
			}
		}
	}
	nodes.forEach((n, i) => { if (isStart(i)) walk(i) })
	nodes.forEach((n, i) => { if (num[i] === 0) walk(i) })
	return { index, out, inc, order, num }
}

/**
 * The writer's text (file comment).
 *
 * @param {{mode: 'bpmn'|'flow', title: string, nodes: object[], edges: object[]}} doc nodes {id, kind, text, role} in
 *   board order, edges {from, to, label, message} (ids) in the order of their connectors
 * @param {'de'|'en'} lang the language
 * @return {string} the text, ending with a line break
 */
export function describeGraph(doc, lang = 'en') {
	const mode = doc.mode === 'bpmn' ? 'bpmn' : 'flow'
	const L = lang === 'de' ? 'de' : 'en'
	const [qo, qc] = QUOTE_OUT[L]
	const quote = (s) => qo + s + qc
	const nodes = doc.nodes
	const { index, out, inc, order, num } = numbering(doc)
	const N = order.length
	const lines = [HEADS[mode][L] + (doc.title ? ' ' + quote(oneLine(doc.title, TITLE_MAX)) : '')]
	const roleOf = (r) => (r ? ' (' + ROLE_WORDS[L] + ': ' + r + ')' : '')
	order.forEach((u, k) => {
		const nd = nodes[u]
		const n = k + 1
		const text = oneLine(nd.text, TEXT_MAX)
		const role = oneLine(nd.role ?? '', ROLE_MAX)
		// a flowchart's terminal: the start without a way in, else an end
		const kw = mode === 'flow' && nd.kind === 'terminal'
			? KEYWORDS.flow.find((x) => x.key === (inc[u] === 0 ? 'start' : 'end'))
			: KEYWORDS[mode].find((x) => x.kind === nd.kind && x.key !== 'end') ?? KEYWORDS[mode].find((x) => x.kind === nd.kind)
		const end = kw?.key === 'end' || isEndKind(mode, nd.kind)
		let body
		const plain = kw && kw.key === PLAIN[mode] && text !== ''
		if (plain) {
			const back = readBody(mode, text)
			const r = splitRole(text + roleOf(role))
			body = back.key === PLAIN[mode] && back.text === text && r.body === text && r.role === role ? text : null
		}
		if (!plain || body === null) {
			body = (kw ? kw[L] : '[' + nd.kind + ']') + (text !== '' ? ' ' + quote(text) : '')
		}
		lines.push(n + '. ' + body + roleOf(role))
		const ex = out[u]
		const next = ex.length === 1 && oneLine(ex[0].label, LABEL_MAX) === '' && ex[0].message !== true && num[index.get(ex[0].to)] === n + 1
		if (ex.length === 0) {
			if (!end && n < N) lines.push('  → ' + END_WORDS[L])
		} else if (end || !next) {
			for (const e of ex) {
				const label = oneLine(e.label, LABEL_MAX)
				lines.push('  ' + (e.message === true ? '[' + MESSAGE_WORDS[L] + '] ' : '') + (label !== '' ? label + ' ' : '') + '→ ' + num[index.get(e.to)])
			}
		}
	})
	return lines.join('\n') + '\n'
}

/**
 * The diagram of a selection as a doc for describeGraph: the nodes of
 * graphOf in board order, each with the name of its lane, the arrows in the
 * order of their connectors; the title of the one pool all nodes lie in.
 *
 * @param {object} model SceneModel
 * @param {string[]} ids the selection
 * @return {{mode: 'bpmn'|'flow', title: string, nodes: object[], edges: object[], pools: string[]}}
 */
export function docOf(model, ids) {
	const g = graphOf(model, ids)
	const cmp = (a, b) => (typeof model.compareOrder === 'function' ? model.compareOrder(a, b) : (a < b ? -1 : a > b ? 1 : 0))
	const nodes = g.nodes.slice().sort((a, b) => cmp(a.id, b.id))
	const lanes = new Map()
	const laneOf = (n) => {
		if (n.pool === null) return ''
		if (!lanes.has(n.pool)) {
			const frame = model.get(n.pool)
			const bands = laneBands(frame)
			const names = new Map(bands.map((b) => [b.key, b.title ?? '']))
			const by = new Map()
			for (const [key, kids] of laneMembers(model, n.pool, bands)) for (const k of kids) by.set(k, names.get(key) ?? '')
			lanes.set(n.pool, by)
		}
		// the pool's direct child the node lies in
		let id = n.id
		const seen = new Set()
		while (model.has(id) && model.get(id).parent !== n.pool && !seen.has(id)) {
			seen.add(id)
			id = model.get(id).parent
		}
		return lanes.get(n.pool).get(id) ?? ''
	}
	const pools = [...new Set(nodes.map((n) => n.pool))]
	const pool = pools.length === 1 && pools[0] !== null ? model.get(pools[0]) : null
	const title = pool && typeof pool.data?.title === 'string' ? oneLine(pool.data.title, TITLE_MAX) : ''
	const edges = g.edges.slice().sort((a, b) => cmp(a.conn, b.conn))
	return {
		mode: g.mode,
		title,
		nodes: nodes.map((n) => ({ id: n.id, kind: n.kind, text: n.text, role: laneOf(n), pool: n.pool })),
		edges,
		pools: pools.filter((p) => p !== null),
	}
}

/**
 * @param {object} model SceneModel
 * @param {string[]} ids the selection
 * @param {'de'|'en'} lang the language
 * @return {string} the text of the selected diagram
 */
export function describeDiagram(model, ids, lang = textLang(language())) {
	return describeGraph(docOf(model, ids), lang)
}

/**
 * @param {object} flow route 59 flow {nodes, edges, lanes, title}
 * @param {string} shape process | flowchart
 * @param {string} [other] the name of the lane "Other"
 * @return {{mode: 'bpmn'|'flow', title: string, nodes: object[], edges: object[]}} the doc of an AI answer, the nodes in answer order
 */
export function flowDoc(flow, shape, other = 'Other') {
	const mode = shape === 'process' ? 'bpmn' : 'flow'
	const table = mode === 'bpmn' ? PROCESS_SHAPES : FLOW_SHAPES
	const lanes = Array.isArray(flow?.lanes) ? flow.lanes.map((l) => (typeof l === 'string' ? l : '')) : []
	const all = (Array.isArray(flow?.nodes) ? flow.nodes : []).map((nd, i) => {
		const kind = typeof nd?.kind === 'string' ? nd.kind : (table[nd?.type] ?? table[PLAIN[mode] === 'task' ? 'task' : 'step']).kind
		const lane = lanes.length === 0 ? '' : Number.isInteger(nd?.lane) && nd.lane >= 0 && nd.lane < lanes.length ? lanes[nd.lane] : other
		return { id: 'n' + i, kind, text: typeof nd?.text === 'string' ? nd.text : '', role: lane }
	})
	const nodes = all.filter((n) => isNodeKind(mode, n.kind))
	const own = new Set(nodes.map((n) => n.id))
	const edges = (Array.isArray(flow?.edges) ? flow.edges : [])
		.map((e) => ({ from: 'n' + e?.from, to: 'n' + e?.to, label: typeof e?.label === 'string' ? e.label : '', message: e?.message === true }))
		.filter((e) => own.has(e.from) && own.has(e.to))
	return { mode, title: typeof flow?.title === 'string' ? flow.title : '', nodes, edges }
}

/**
 * @param {object} flow route 59 flow
 * @param {string} shape process | flowchart
 * @param {'de'|'en'} lang the language
 * @param {string} [other] the name of the lane "Other"
 * @return {string} the text of an AI answer
 */
export function describeFlow(flow, shape, lang = textLang(language()), other = 'Other') {
	return describeGraph(flowDoc(flow, shape, other), lang)
}

/**
 * @param {{mode: string, nodes: object[], edges: object[]}} doc flowDoc or docOf
 * @return {{mode: 'bpmn'|'flow', nodes: object[], edges: object[]}} the graph of "Check diagram" (one process)
 */
export function docGraph(doc) {
	return { mode: doc.mode, nodes: doc.nodes.map((n) => ({ id: n.id, kind: n.kind, text: n.text, pool: n.pool ?? null })), edges: doc.edges }
}

/**
 * The flow "Generate with AI" lays out, of a read text.
 *
 * @param {object} parsed parseText (ok)
 * @return {{flow: object, shape: 'process'|'flowchart'}|null} null: fewer than two steps or no arrow
 */
export function textFlow(parsed) {
	if (!parsed?.ok || parsed.steps.length < 2 || parsed.edges.length === 0) return null
	const mode = parsed.mode
	const roles = [...new Set(parsed.steps.map((st) => st.role).filter((r) => r !== ''))]
	const key = Object.fromEntries(KEYWORDS[mode].map((k) => [k.key, k]))
	const nodes = parsed.steps.map((st) => {
		const k = key[st.key]
		const nd = k ? { type: k.type, text: st.text } : { type: mode === 'bpmn' ? 'task' : 'step', kind: st.kind, text: st.text }
		if (roles.length > 0) nd.lane = st.role === '' ? roles.length : roles.indexOf(st.role)
		return nd
	})
	const flow = { nodes, edges: parsed.edges.map((e) => ({ from: e.from, to: e.to, label: e.label, message: e.message === true })), title: parsed.title }
	if (mode === 'bpmn' || roles.length > 0) flow.lanes = roles
	return { flow, shape: mode === 'bpmn' ? 'process' : 'flowchart' }
}

/**
 * The change of "Change with AI" a read text makes to the selected diagram
 * (file comment), with the lane of each role.
 *
 * @param {object} model SceneModel
 * @param {string[]} sel the selection
 * @param {object} parsed parseText (ok)
 * @return {{ids: string[], change: object, warnings: object[]}} ids: the state ids (nodes, then their connectors)
 */
export function textChange(model, sel, parsed) {
	const doc = docOf(model, sel)
	// the nodes in the numbering of their own text
	const numbered = numbering(doc).order.map((i) => doc.nodes[i])
	const free = new Set(numbered.map((n) => n.id))
	const refs = new Array(parsed.steps.length).fill(null)
	const same = (n, st) => n.kind === st.kind && oneLine(n.text) === oneLine(st.text)
	parsed.steps.forEach((st, i) => {
		const n = numbered.find((x) => free.has(x.id) && same(x, st))
		if (n) {
			refs[i] = n.id
			free.delete(n.id)
		}
	})
	parsed.steps.forEach((st, i) => {
		if (refs[i] !== null) return
		const n = numbered[i]
		if (n && free.has(n.id)) {
			refs[i] = n.id
			free.delete(n.id)
		}
	})
	const warnings = []
	const pools = doc.pools
	const byId = new Map(doc.nodes.map((n) => [n.id, n]))
	const missing = new Set()
	const nodes = parsed.steps.map((st, i) => {
		const nd = { ref: refs[i], type: st.kind, text: st.text }
		if (st.role === '') return nd
		const pool = refs[i] !== null ? byId.get(refs[i]).pool : pools.length === 1 ? pools[0] : null
		if (refs[i] !== null && byId.get(refs[i]).role === st.role) return nd
		const frame = pool !== null && model.has(pool) ? model.get(pool) : null
		const band = frame ? laneBands(frame).find((b) => (b.title ?? '') === st.role) : null
		if (!band) {
			if (!missing.has(st.role)) warnings.push({ type: 'role', label: st.role })
			missing.add(st.role)
			return nd
		}
		const a = model.abs(pool)
		nd.cy = a.y + band.y + band.h / 2
		return nd
	})
	if (parsed.title !== '' && parsed.title !== doc.title && pools.length > 0) warnings.push({ type: 'title', label: parsed.title })
	const conns = [...new Set(doc.edges.map((e) => e.conn).filter((c) => typeof c === 'string'))]
	const change = { nodes, edges: parsed.edges.map((e) => ({ from: e.from, to: e.to, label: e.label, message: parsed.mode === 'bpmn' ? e.message === true : null })) }
	return { ids: [...doc.nodes.map((n) => n.id), ...conns], change, warnings }
}

/**
 * What the window's "Preview" and "Apply" work on: a read text as a new
 * diagram (selection null) or as a change of the selected one.
 *
 * @param {object} model SceneModel
 * @param {string[]|null} sel the diagram, null: a new one
 * @param {string} text the text
 * @return {{error: string, line: number}|{kind: 'flow', flow: object, shape: string}|{kind: 'change', ids: string[], change: object, warnings: object[]}}
 */
export function textPlan(model, sel, text) {
	const parsed = parseText(text)
	if (!parsed.ok) return { error: parsed.error, line: parsed.line }
	if (sel === null) {
		const f = textFlow(parsed)
		return f ? { kind: 'flow', ...f } : { error: 'small', line: 0 }
	}
	const c = textChange(model, sel, parsed)
	// as "Change with AI": locked items first unlocked
	if (c.ids.some((id) => model.has(id) && isLocked(model.get(id)))) return { error: 'locked', line: 0 }
	return { kind: 'change', ...c }
}

/**
 * The window's preview (aiPreview.js of "Generate with AI" for a new
 * diagram, aiChange.js changePreview with its warnings for a change).
 *
 * @param {object} model SceneModel
 * @param {string[]|null} sel the diagram, null: a new one
 * @param {string} text the text
 * @param {{measure?: Function}} [o] text size of mind map nodes
 * @return {{error: string, line: number}|{kind: string, preview: object}} error: "Line n: …", line: its line (0: none; job 370)
 */
export function textPreview(model, sel, text, { measure } = {}) {
	const p = textPlan(model, sel, text)
	if (p.error) return { error: errorText(p, t), line: p.line ?? 0 }
	if (p.kind === 'flow') {
		const preview = aiPreview(p.flow, p.shape)
		return preview ? { kind: 'flow', preview } : { error: errorText({ error: 'small', line: 0 }, t) }
	}
	const preview = changePreview(model, 'shapes', p.ids, p.change, { measure })
	if (!preview) return { error: errorText({ error: 'small', line: 0 }, t) }
	return { kind: 'change', preview: { ...preview, warnings: [...preview.warnings, ...p.warnings] } }
}

/** (Job 370) Most lines of either side that textDiff compares. */
export const DIFF_LINES = 400

/** (Job 370) "Line n: …" in English for the AI's second try (errorText with its source strings). */
const english = (app, s, vars) => s.replace(/\{(\w+)\}/g, (m, k) => (vars && Object.hasOwn(vars, k) ? String(vars[k]) : m))

/**
 * (Job 370) Whether the reader takes a text, and if not its error in
 * English for the AI ("Line n: …").
 *
 * @param {string} text the text
 * @return {{ok: true}|{ok: false, line: number, error: string}}
 */
export function textCheck(text) {
	const p = parseText(text)
	return p.ok ? { ok: true } : { ok: false, line: p.line, error: errorText(p, english) }
}

/**
 * (Job 370) The lines of a text for textDiff: trimmed, empty ones out; a
 * step line compared without its number, an arrow line with the content
 * of its target step instead of the number, so renumbering after an
 * inserted or removed step marks only what changed.
 *
 * @param {string} text the text
 * @return {{key: string, text: string, line: number}[]} line: 1-based in the text
 */
function diffLines(text) {
	const raw = (typeof text === 'string' ? text : '').replace(/\r\n?/g, '\n').split('\n')
	const rows = []
	const steps = new Map()
	for (const [i, r] of raw.entries()) {
		const s = r.trim()
		if (s === '') continue
		const m = /^\s/.test(r) ? null : /^(\d{1,3})\.(?:\s+(.*))?$/.exec(s)
		if (m) steps.set(Number(m[1]), (m[2] ?? '').trim())
		rows.push({ s, raw: r.replace(/\s+$/, ''), step: m ? (m[2] ?? '').trim() : null, line: i + 1 })
	}
	return rows.map((r) => {
		if (r.step !== null) return { key: 'S\u0000' + r.step, text: r.raw, line: r.line }
		const a = /^(.*?)(→|->)\s*(\d{1,4})$/.exec(r.s)
		if (a && steps.has(Number(a[3]))) return { key: 'A\u0000' + a[1].trim() + '\u0000' + steps.get(Number(a[3])), text: r.raw, line: r.line }
		return { key: 'L\u0000' + r.s, text: r.raw, line: r.line }
	})
}

/**
 * (Job 370) The marked difference of the window after an AI answer: the
 * lines of both texts in order (a longest common subsequence of diffLines),
 * each same, new (only in after) or removed (only in before).
 *
 * @param {string} before the original text
 * @param {string} after the text of the field
 * @return {{status: 'same'|'new'|'removed', text: string, line: number|null}[]|null} line: in after (null: removed); null: over DIFF_LINES
 */
export function textDiff(before, after) {
	const a = diffLines(before)
	const b = diffLines(after)
	if (a.length > DIFF_LINES || b.length > DIFF_LINES) return null
	const w = b.length + 1
	const lcs = new Uint16Array((a.length + 1) * w)
	for (let i = a.length - 1; i >= 0; i--) {
		for (let j = b.length - 1; j >= 0; j--) {
			lcs[i * w + j] = a[i].key === b[j].key ? lcs[(i + 1) * w + j + 1] + 1 : Math.max(lcs[(i + 1) * w + j], lcs[i * w + j + 1])
		}
	}
	const out = []
	let i = 0
	let j = 0
	while (i < a.length || j < b.length) {
		if (i < a.length && j < b.length && a[i].key === b[j].key) {
			out.push({ status: 'same', text: b[j].text, line: b[j].line })
			i++
			j++
		} else if (i < a.length && (j >= b.length || lcs[(i + 1) * w + j] >= lcs[i * w + j + 1])) {
			// at the same place the removed line comes before the new one
			out.push({ status: 'removed', text: a[i].text, line: null })
			i++
		} else {
			out.push({ status: 'new', text: b[j].text, line: b[j].line })
			j++
		}
	}
	return out
}

/** Gap between the diagram and the note of its text. */
export const NOTE_GAP = 60

/**
 * "As note on the board": one note with the text right of the diagram's
 * hull (at the middle of the view without one), big enough for its lines.
 *
 * @param {object} model SceneModel
 * @param {string[]|null} sel the diagram
 * @param {string} text the text
 * @param {{x: number, y: number}} at the middle of the view
 * @return {{ops: object[], inverse: object[], selectIds: string[]}|null} null: no text, or too long for a note
 */
export function notePlan(model, sel, text, at) {
	const s = typeof text === 'string' ? text.replace(/\n+$/, '') : ''
	const rule = fieldRule('sticky', 'data.text')
	if (s.trim() === '' || len(s) > (rule ? rule[1] : 6000)) return null
	const lines = s.split('\n')
	const longest = Math.max(...lines.map(len))
	const side = Math.round(Math.min(2000, Math.max(200, Math.max(longest * NOTE_SIZE_S * 0.55, lines.length * NOTE_SIZE_S * 1.3) + 48)))
	const boxes = (sel ?? []).filter((id) => model.has(id)).map((id) => model.abs(id)).filter((b) => b && b.w > 0)
	const rect = boxes.length > 0
		? { x: Math.max(...boxes.map((b) => b.x + b.w)) + NOTE_GAP, y: Math.min(...boxes.map((b) => b.y)), w: side, h: side }
		: { x: at.x - side / 2, y: at.y - side / 2, w: side, h: side }
	const r = createItem(model, { t: 'sticky', rect, data: { text: s }, style: { fontSize: NOTE_SIZE_S } })
	return r.ops.length > 0 ? r : null
}

export { saveInFiles } from './filesSave.js'

/**
 * The comparison after "Generate with AI" (a flowchart or process): the
 * text of the answer and the findings of "Check diagram" on it.
 *
 * @param {object} flow route 59 flow
 * @param {string} shape process | flowchart
 * @param {string} [other] the name of the lane "Other"
 * @return {{text: string, errors: number, hints: number, entries: {key: number, grade: string, text: string, names: string[]}[]}}
 */
export function flowCompare(flow, shape, other = 'Other') {
	const doc = flowDoc(flow, shape, other)
	const r = checkGraph(docGraph(doc))
	const byId = new Map(doc.nodes.map((n) => [n.id, n]))
	const name = (id) => previewLabel(oneLine(byId.get(id)?.text ?? '')) || shapeKindLabel(byId.get(id)?.kind) || '?'
	return {
		text: describeGraph(doc, textLang(language())),
		errors: r.findings.filter((f) => f.grade === 'error').length,
		hints: r.findings.filter((f) => f.grade === 'hint').length,
		entries: r.findings.map((f, i) => ({ key: i, grade: f.grade, text: ruleText(f.rule), names: f.ids.map(name) })),
	}
}

/**
 * (Round 1) The example of the empty window, in the language of the board.
 *
 * @param {'de'|'en'} [lang] the language
 * @return {string} a short process text
 */
export function sampleText(lang = textLang(language())) {
	const n = (id, kind, text) => ({ id, kind, text, role: '' })
	return describeGraph({
		mode: 'bpmn',
		title: t('knorke', 'Leave request'),
		nodes: [n('a', 'bpmnStart', ''), n('b', 'bpmnTask', t('knorke', 'Fill in the request')), n('c', 'bpmnExclusive', t('knorke', 'Enough days left?')),
			n('d', 'bpmnEnd', ''), n('e', 'bpmnTask', t('knorke', 'Reject'))],
		edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'c', to: 'd', label: t('knorke', 'yes') }, { from: 'c', to: 'e', label: t('knorke', 'no') }, { from: 'e', to: 'd' }],
	}, lang)
}

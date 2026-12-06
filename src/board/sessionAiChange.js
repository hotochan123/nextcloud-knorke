/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * "Change with AI" of a board session (factory job 341), beside the other
 * AI tasks of sessionAi.js (this.ai.change).
 *
 * Factory job 370: a BPMN process or a flowchart is changed through its
 * process text, in the window "Process text" (ProcessTextDialog, mode
 * text):
 * - offer(all): selection v2 ai.change, aiChangeBase.js offerChange, only
 *   while AI is available here and no AI task of this tab runs.
 * - open(sel): the diagram of the selection (kept as sel); the host opens
 *   the window "Process text" of it.
 * - run(prompt, answer, text): the notice when needed, then route 60
 *   {kind: change, ids, prompt, base, text} with text = the field's text;
 *   one task per tab, the old one forgotten first.
 * - take(list, adopt): the tasks of kind change of route 59; the one of
 *   this tab, after a reload (adopt) the newest one (the host opens the
 *   window of its ids again). A done text is read by the host
 *   (aiTextCheck, the lazy parser): readable → status done; not readable
 *   and no second try yet (and the text sent known) → once more with fix
 *   {answer, error: "Line n: …"}, the window keeps "AI is working…"; not
 *   readable again (or the second try could not start) → status invalid.
 *   Both put the AI's text into the field (view.answer {seq, text}); the
 *   window previews it, an unreadable one shows its error line. A question
 *   of the AI: status question (job 364), the answer goes with request,
 *   question and the same text. Failed: its message, forgotten.
 * - close(): "Original text", Close, Esc, Apply: a running task cancelled,
 *   a result forgotten.
 * No fingerprint conflict here: "Apply" reads the text against the diagram
 * as it is then (processText.js textPlan).
 *
 * The mind map (mode mindmap, frozen since job 369, never offered: its
 * window AiChangeDialog stays): done gives a change, previewed by the host
 * (previewAiChange) and applied by apply() after the fingerprint check
 * (base). A change of shapes of the time before job 370 (mode shapes)
 * fails and is forgotten.
 * ui.onAiChange(view) gets {open, mode, working, prompt, question,
 * understood, preview, error, conflict, canApply, answer}.
 */
import { HttpError } from '../sync/http.js'
import { t } from '../util/l10n.js'
import { CHANGE_MAX, diagramOf, fingerprint, offerChange } from './aiChangeBase.js'
// a cycle: sessionAi.js holds this module; aiMessage is read at the call only
import { aiMessage } from './sessionAi.js'

/** Most code points of the prompt (AiLayout::PROMPT_MAX). */
const PROMPT_MAX = 1000
/** (Job 370) Most code points of the process text (processText.js CHARS_MAX, AiChange::TEXT_MAX). */
const TEXT_MAX = 20000

const CLOSED = Object.freeze({
	open: false, task: null, sel: [], prompt: '', status: null, mode: null, ids: null, base: null, result: null, preview: null, error: null, max: null, conflict: false, question: null,
	// job 370: the text sent, the question and answer sent with it, whether the second try ran, the AI's text in the field
	text: null, asked: null, fixed: false, answer: null,
})

/** (Job 364) Most code points of a question of the AI (AiChange::QUESTION_MAX). */
const QUESTION_MAX = 300

/** (Job 370) Counts the AI's texts put into the field (view.answer.seq). */
let seqs = 0

/**
 * The message of a failed change in the window.
 *
 * @param {string} code error code
 * @param {number} [max] the limit (ai_limit)
 * @return {string}
 */
export function changeMessage(code, max) {
	if (code === 'ai_too_much') return t('knorke', 'At most {max} shapes can be changed with AI.', { max: CHANGE_MAX })
	if (code === 'ai_empty') return t('knorke', 'There is nothing in the selection the AI could change.')
	if (code === 'ai_cancelled') return t('knorke', 'The AI task was cancelled.')
	// job 364: an empty list of changes
	if (code === 'ai_nothing') return t('knorke', 'The AI found nothing to change. Please describe it more precisely.')
	return aiMessage(code, { max }) ?? aiMessage('')
}

export class AiChangeFlow {
	/**
	 * @param {object} ai the SessionAi
	 */
	constructor(ai) {
		this.ai = ai
		this.s = { ...CLOSED }
		this.applying = false
	}

	/** @return {object} the host */
	get h() {
		return this.ai.h
	}

	/** @return {boolean} a change task of this tab runs (job 370: or its text is read, or its second try starts) */
	running() {
		return this.s.status === 'running' || this.s.status === 'checking'
	}

	/**
	 * @param {object[]} all the selected items
	 * @return {false|'ok'|'many'|'locked'} the bar's "Change with AI"
	 */
	offer(all) {
		const ai = this.ai
		if (!ai.available() || ai.running.size > 0 || ai.starting || ai.diagramRunning() || !this.h.model()) return false
		return offerChange(this.h.model(), all.map((it) => it.id))
	}

	/**
	 * (Job 370) The diagram of a selection, for the window "Process text".
	 *
	 * @param {string[]} [list] the ids (default: the selection)
	 * @return {boolean} it may change with AI
	 */
	open(list) {
		const h = this.h
		const sel = (Array.isArray(list) ? list : h.selection()).slice()
		if (this.offer(sel.filter((id) => h.model()?.has(id)).map((id) => h.model().get(id))) !== 'ok') return false
		if (this.s.task !== null) this.ai.forget(this.s.task)
		this.s = { ...CLOSED, open: true, sel, mode: 'text' }
		this.emit()
		return true
	}

	/**
	 * "Change with AI" of the window: the request on the field's text;
	 * (job 364) after a question of the AI with the answer, which goes with
	 * the question and the request.
	 *
	 * @param {string} prompt what should change
	 * @param {string} [answer] the answer to the AI's question
	 * @param {string} [text] (job 370) the process text of the field
	 * @return {Promise<boolean>} started
	 */
	async run(prompt, answer, text) {
		const ai = this.ai
		const h = this.h
		const req = typeof prompt === 'string' ? prompt.trim() : ''
		const src = typeof text === 'string' ? text.trim() : ''
		const model = h.model()
		const question = this.s.status === 'question' ? this.s.question : null
		const reply = question !== null && typeof answer === 'string' ? answer.trim() : ''
		if (!this.s.open || this.s.mode !== 'text' || req === '' || [...req].length > PROMPT_MAX || src === '' || [...src].length > TEXT_MAX
			|| ai.starting || ai.diagramRunning() || ai.running.size > 0 || !ai.available() || !model
			|| (question !== null && (reply === '' || [...reply].length > PROMPT_MAX))) {
			return false
		}
		const asked = question !== null ? { question, answer: reply } : null
		if (this.s.task !== null) ai.forget(this.s.task)
		this.s = { ...CLOSED, open: true, sel: this.s.sel, mode: 'text', prompt: req, text: src, asked }
		const offer = offerChange(model, this.s.sel)
		if (offer !== 'ok') {
			this.s = { ...this.s, status: 'failed', error: offer === 'locked' ? 'ai_locked' : offer === false ? 'ai_empty' : 'ai_too_much' }
			this.emit()
			return false
		}
		ai.starting = true
		this.emit()
		h.emitSelection()
		try {
			return await this.start(null)
		} finally {
			ai.starting = false
			this.emit()
			ai.emit()
			h.emitSelection()
		}
	}

	/**
	 * Route 60 for the request kept in s (job 370: also the second try).
	 *
	 * @param {{answer: string, error: string}|null} fix the unreadable answer and its line
	 * @return {Promise<boolean>} started
	 */
	async start(fix) {
		const ai = this.ai
		const h = this.h
		const model = h.model()
		const d = model ? diagramOf(model, this.s.sel) : null
		if (d === null || d.mode !== 'shapes') {
			this.s = { ...this.s, status: 'failed', error: 'ai_empty' }
			return false
		}
		const base = fingerprint(model, d.ids)
		const body = { kind: 'change', ids: d.ids, prompt: this.s.prompt, base, text: this.s.text, ...(this.s.asked ?? {}), ...(fix ? { fix } : {}) }
		for (let attempt = 0; attempt < 2; attempt++) {
			const accept = await ai.confirmNotice()
			if (accept === null) return false
			try {
				const task = await ai.api().startAi(h.boardId(), { ...body, acceptNotice: accept })
				if (!Number.isInteger(task)) return false
				if (ai.state?.notice) ai.state.notice.confirmed = true
				if (ai.state?.limit) ai.state.limit.used = (ai.state.limit.used ?? 0) + 1
				if (!this.s.open) {
					ai.forget(task)
					return false
				}
				this.s = { ...this.s, task, status: 'running', fixed: this.s.fixed || fix !== null }
				ai.schedule()
				return true
			} catch (e) {
				if (e instanceof HttpError && e.code === 'ai_notice' && attempt === 0) {
					if (ai.state?.notice) ai.state.notice.confirmed = false
					await ai.load()
					continue
				}
				this.s = { ...this.s, status: 'failed', error: e instanceof HttpError ? e.code : 'ai_failed', max: e?.body?.max }
				return false
			}
		}
		return false
	}

	/**
	 * The change tasks of route 59 (file comment).
	 *
	 * @param {object[]} list tasks of kind change, oldest first
	 * @param {boolean} adopt take the newest one over (load)
	 */
	take(list, adopt) {
		if (this.s.task === null && adopt && list.length > 0) {
			const tk = list[list.length - 1]
			const sel = Array.isArray(tk.ids) ? tk.ids.slice() : []
			this.s = { ...CLOSED, open: true, task: tk.task, sel, status: 'running', mode: tk.mode === 'text' ? 'text' : null }
			if (this.s.mode === 'text') this.h.openProcessText?.(sel)
			this.emit()
		}
		const cur = this.s
		if (cur.task === null || cur.status !== 'running') return
		const tk = list.find((x) => x.task === cur.task)
		if (!tk) {
			this.s = { ...cur, task: null, status: 'failed', error: 'ai_failed' }
		} else if (tk.status === 'done' && typeof tk.question === 'string' && tk.question.trim() !== '') {
			// (job 364) the AI asks back: the window shows the question and an answer field
			this.s = { ...cur, status: 'question', question: [...tk.question.trim()].slice(0, QUESTION_MAX).join(''), error: null }
		} else if (tk.status === 'done' && tk.mode === 'text' && cur.mode === 'text' && typeof tk.text === 'string' && tk.text.trim() !== '') {
			// (job 370) the AI's process text: read it, maybe ask once more
			this.s = { ...cur, status: 'checking', result: [...tk.text].slice(0, TEXT_MAX).join(''), error: null }
			this.takeText()
		} else if (tk.status === 'done' && tk.mode === 'mindmap' && tk.change && typeof tk.change === 'object' && Array.isArray(tk.ids) && typeof tk.base === 'string') {
			this.s = { ...cur, status: 'done', mode: tk.mode, ids: tk.ids.slice(), base: tk.base, result: tk.change, error: null }
			this.check()
			this.loadPreview()
		} else if (tk.status === 'failed' || tk.status === 'done') {
			this.s = { ...cur, task: null, status: 'failed', error: tk.error ?? 'ai_answer' }
			this.ai.forget(tk.task)
		} else {
			return
		}
		this.emit()
	}

	/** (Job 370) A done text: readable, once more with its error line, or unreadable (file comment). */
	async takeText() {
		const s = this.s
		let r = null
		try {
			r = await this.h.aiTextCheck?.(s.result)
		} catch (e) {
			console.warn('[knorke] reading the AI text failed', e)
		}
		if (this.s !== s || s.status !== 'checking') return
		if (!r || r.ok === true) {
			this.s = { ...s, status: 'done', answer: { seq: ++seqs, text: s.result } }
			this.emit()
			return
		}
		if (!s.fixed && s.text !== null) {
			// the second try: the same request with the unreadable answer and the parser's line
			this.ai.forget(s.task)
			this.s = { ...s, task: null }
			const started = await this.start({ answer: s.result, error: [...String(r.error ?? '')].slice(0, 300).join('') })
			if (started) {
				this.emit()
				return
			}
			if (!this.s.open || this.s.result !== s.result) return
		}
		this.s = { ...this.s, status: 'invalid', error: null, answer: { seq: ++seqs, text: s.result } }
		this.emit()
	}

	/** @return {boolean} the mind map changed since the task started (sets conflict) */
	check() {
		const model = this.h.model()
		const changed = !model || fingerprint(model, this.s.ids) !== this.s.base
		if (changed !== this.s.conflict) this.s = { ...this.s, conflict: changed }
		return changed
	}

	/** The preview of a mind map result, from the host (the lazy part). */
	async loadPreview() {
		const s = this.s
		let preview = null
		try {
			preview = await this.h.previewAiChange?.(s.mode, s.ids, s.result)
		} catch (e) {
			console.warn('[knorke] the preview of the AI change failed', e)
		}
		if (this.s.task !== s.task || this.s.status !== 'done') return
		this.s = { ...this.s, preview: preview ?? null }
		if (!preview && !this.s.conflict) this.s = { ...this.s, error: 'ai_answer' }
		this.emit()
	}

	/** @return {Promise<boolean>} "Apply" of a mind map: the change went out */
	async apply() {
		const s = this.s
		const h = this.h
		if (s.status !== 'done' || s.mode !== 'mindmap' || this.applying || h.viewOnly() || h.frozen()) return false
		if (this.check()) {
			this.emit()
			return false
		}
		this.applying = true
		let ok
		try {
			ok = await h.applyAiChange(s.mode, s.ids, s.result)
		} finally {
			this.applying = false
		}
		if (ok !== true) {
			if (this.s === s && this.check()) this.emit()
			return false
		}
		if (s.task !== null) this.ai.forget(s.task)
		if (this.s === s) {
			this.s = { ...CLOSED }
			this.emit()
		}
		return true
	}

	/** Close, Esc, Apply, (job 370) "Original text". */
	close() {
		if (this.s.task !== null) this.ai.forget(this.s.task)
		this.s = { ...CLOSED }
		this.emit()
		this.ai.emit()
		this.h.emitSelection()
	}

	reset() {
		this.s = { ...CLOSED }
	}

	/** Reports the window (ui.onAiChange). */
	emit() {
		const s = this.s
		const error = s.status === 'failed' ? changeMessage(s.error, s.max)
			: s.conflict ? t('knorke', 'The diagram was changed meanwhile.')
				: s.status === 'done' && s.error ? changeMessage(s.error) : null
		this.h.ui().onAiChange?.({
			open: s.open,
			mode: s.mode,
			working: this.ai.starting || s.status === 'running' || s.status === 'checking',
			prompt: s.prompt,
			// (job 364) the AI's question back, and the sentence of what it understood
			question: s.status === 'question' ? s.question : null,
			understood: s.status === 'done' && s.preview && typeof s.result?.understood === 'string' ? s.result.understood.trim() : '',
			preview: s.status === 'done' ? s.preview : null,
			conflict: s.status === 'done' && s.conflict,
			canApply: s.status === 'done' && !s.conflict && !!s.preview,
			// (job 370) the AI's text for the field, readable (done) or not (invalid)
			answer: s.answer,
			error,
		})
	}
}

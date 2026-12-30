<!--
  - SPDX-FileCopyrightText: 2026 hotochan123
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<template>
	<NcDialog :name="t('knorke', 'Process text')"
		size="normal"
		class="knorke-dialog knorke-aidialog knorke-ptext"
		data-knorke-dialog="process-text"
		@update:open="(o) => !o && $emit('close')">
		<!-- NcModal ignores Esc inside inputs (useHotKey): the field closes the dialog itself -->
		<div class="knorke-aidialog__body" @keydown.esc.stop.prevent="$emit('close')">
			<p class="knorke-ptext__hint">
				{{ fresh ? t('knorke', 'Paste or write a process text. It starts with “Process” or “Flowchart”, then one numbered step per line.') : view.edit ? t('knorke', 'What the diagram says, step by step. Change the text and preview it to update the diagram.') : t('knorke', 'What the diagram says, step by step.') }}
			</p>
			<label class="knorke-aidialog__field">
				<span class="hidden-visually">{{ t('knorke', 'Process text') }}</span>
				<textarea ref="textEl"
					v-model="text"
					class="knorke-ptext__input"
					rows="12"
					spellcheck="false"
					:maxlength="CHARS"
					:placeholder="PLACEHOLDER"
					:readonly="working"
					data-knorke-field="process-text" />
			</label>
			<!-- job 370: the AI's text against the original text, a line per row (a textarea cannot colour its lines) -->
			<ol v-if="diffRows" class="knorke-ptext__diff" data-knorke-ptext-diff :aria-label="t('knorke', 'Changes against the original text')">
				<li v-for="(r, i) in diffRows"
					:key="i"
					:class="['knorke-ptext__row', 'knorke-ptext__row--' + r.status, { 'knorke-ptext__row--error': r.line !== null && r.line === errLine }]"
					:data-knorke-diff="r.status"
					:data-knorke-ptext-diff-error="r.line !== null && r.line === errLine ? '' : undefined">
					<span class="knorke-ptext__sign" aria-hidden="true">{{ r.status === 'new' ? '+' : r.status === 'removed' ? '−' : ' ' }}</span>
					<span class="hidden-visually">{{ r.status === 'new' ? t('knorke', 'New:') : r.status === 'removed' ? t('knorke', 'Removed:') : '' }}</span>
					<component :is="r.status === 'removed' ? 's' : 'span'" class="knorke-ptext__line">{{ r.text }}</component>
				</li>
			</ol>
			<!-- job 370: "Change with AI" through the text -->
			<div v-if="aiOn" class="knorke-ptext__ai" data-knorke-ptext-ai>
				<label class="knorke-aidialog__field">
					<span>{{ t('knorke', 'What should change?') }}</span>
					<textarea v-model="prompt"
						rows="2"
						:maxlength="PROMPT_MAX"
						:placeholder="t('knorke', 'For example: insert “Check the request” after “Fill in the request”')"
						:disabled="working"
						data-knorke-field="process-text-ai"
						@keydown.enter="(e) => (e.ctrlKey || e.metaKey) && (e.preventDefault(), runAi())" />
				</label>
				<div v-if="question && !working" class="knorke-aidialog__question" data-knorke-ai="change-question">
					<p class="knorke-aidialog__asks">
						{{ t('knorke', 'The AI asks:') }} {{ question }}
					</p>
					<label class="knorke-aidialog__field">
						<span>{{ t('knorke', 'Your answer') }}</span>
						<textarea v-model="answer"
							rows="2"
							:maxlength="PROMPT_MAX"
							data-knorke-field="ai-change-answer"
							@keydown.enter="(e) => (e.ctrlKey || e.metaKey) && (e.preventDefault(), runAi())" />
					</label>
				</div>
				<p v-if="working" class="knorke-aidialog__working" role="status" data-knorke-ai="change-working">
					<span class="knorke-aidialog__spinner" aria-hidden="true" />
					{{ t('knorke', 'AI is working …') }}
				</p>
				<p v-else-if="ai && ai.error" class="knorke-dialog__error" role="alert" data-knorke-ai="change-error">
					{{ ai.error }}
				</p>
				<NcButton variant="secondary"
					:disabled="!canRunAi"
					data-knorke-action="process-text-ai-run"
					@click="runAi">
					{{ t('knorke', 'Change with AI') }}
				</NcButton>
			</div>
			<!-- round 1: the actions on the text in a row of their own, so no label of the window's buttons is cut -->
			<div v-if="!fresh" class="knorke-ptext__tools">
				<NcButton variant="secondary"
					:disabled="text.trim() === ''"
					data-knorke-action="process-text-copy"
					@click="copy">
					{{ t('knorke', 'Copy') }}
				</NcButton>
				<NcButton v-if="view.edit"
					variant="secondary"
					:disabled="!noteOk"
					:title="noteOk ? null : t('knorke', 'Too long for a note (at most {max} characters).', { max: NOTE_MAX })"
					data-knorke-action="process-text-note"
					@click="$emit('note', text)">
					{{ t('knorke', 'As note on the board') }}
				</NcButton>
				<NcButton v-if="view.account"
					variant="secondary"
					:disabled="text.trim() === '' || view.saving === true"
					data-knorke-action="process-text-save"
					@click="$emit('save', text)">
					<template v-if="view.saving" #icon>
						<NcLoadingIcon :size="20" />
					</template>
					{{ view.saving ? t('knorke', 'Saving …') : t('knorke', 'Save in Files') }}
				</NcButton>
				<NcButton v-if="view.edit && text !== view.start"
					variant="secondary"
					data-knorke-action="process-text-reset"
					@click="resetText">
					{{ t('knorke', 'Original text') }}
				</NcButton>
			</div>
			<div ref="resultEl" class="knorke-ptext__result">
			<p v-if="shown && view.error" class="knorke-dialog__error" role="alert" data-knorke-process-error>
				{{ view.error }}
			</p>
			<template v-if="shown && view.preview">
				<FlowPreview v-if="view.kind === 'flow'" :preview="view.preview" data-knorke-process-preview="flow" />
				<ChangePreview v-else :preview="view.preview" data-knorke-process-preview="change" />
				<div v-if="warnText.length > 0" class="knorke-aidialog__warnings" role="status">
					<p v-for="w in warnText" :key="w.key" :data-knorke-ai-warning="w.type">
						{{ w.text }}
					</p>
				</div>
				<p v-if="view.kind === 'change' && view.preview.removed.length > 0" class="knorke-aidialog__removed">
					{{ t('knorke', 'Removed:') }}
					<template v-for="(r, i) in view.preview.removed" :key="i">
						<span v-if="i > 0">, </span><s>{{ r }}</s>
					</template>
				</p>
			</template>
			</div>
		</div>
		<template #actions>
			<NcButton variant="secondary"
				data-knorke-action="process-text-close"
				@click="$emit('close')">
				{{ t('knorke', 'Close') }}
			</NcButton>
			<NcButton v-if="view.edit && (fresh || text !== view.start)"
				:variant="canApply ? 'secondary' : 'primary'"
				:disabled="text.trim() === ''"
				data-knorke-action="process-text-preview"
				@click="preview">
				{{ t('knorke', 'Preview') }}
			</NcButton>
			<NcButton v-if="canApply"
				variant="primary"
				data-knorke-action="process-text-apply"
				@click="apply">
				{{ fresh ? t('knorke', 'Insert') : t('knorke', 'Apply') }}
			</NcButton>
		</template>
	</NcDialog>
</template>

<script setup>
/*
 * "Process text" (factory job 361): the text of the selected diagram
 * (board/processText.js describeDiagram) in a field
 * [data-knorke-field=process-text] with "Copy" (copyText.js), "As note on
 * the board" (note), "Save in Files" (save, accounts) and, once the text
 * differs from it, "Preview" (preview: the error with its line
 * [data-knorke-process-error], or the change as in "Change with AI" with its
 * warnings) and "Apply" (apply). Opened from "⋯ → Insert → Process text …"
 * the field is empty and "Insert" lays out a new diagram (the preview of
 * "Generate with AI"). A preview belongs to the text it was made of: typing
 * hides it again. Texts as text, never markup. (Job 366) Without view.edit
 * ("⋯ → Process text" of people who do not edit) only "Copy" and "Save in
 * Files", with a hint without the preview. view = ui.onProcessText
 * {ids, start, preview, kind, error, line, account, edit, ai}.
 * (Job 370) "Change with AI" when view.ai (the AI may change this diagram)
 * or a change of it runs (prop ai = ui.onAiChange of mode text): the field
 * "What should change?" [data-knorke-field=process-text-ai], the button
 * [data-knorke-action=process-text-ai-run] (ai-run with request, answer and
 * the text of the field), the AI's question with an answer field, "AI is
 * working…" (the text field read only) and its error. The AI's text
 * (ai.answer, a new seq each) replaces the field and is previewed at once;
 * from then on the list [data-knorke-ptext-diff] under the field marks each
 * line against the original text (new +, removed − struck through,
 * processText.js textDiff), the line of a preview's error red. "Original
 * text" [data-knorke-action=process-text-reset] puts it back (ai-reset).
 * (Job 774) A text left unfinished is there again next time (processDraft.js);
 * the preview scrolls into view; "Save in Files" waits for its answer (view.saving).
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcDialog from '@nextcloud/vue/components/NcDialog'
import NcLoadingIcon from '@nextcloud/vue/components/NcLoadingIcon'
import { CHARS_MAX, sampleText, textDiff } from '../board/processText.js'
import { PROMPT_MAX } from '../board/sessionAi.js'
import { t } from '../util/l10n.js'
import { showError, showInfo } from '../util/toast.js'
import ChangePreview from './ChangePreview.vue'
import { copyText } from './copyText.js'
import FlowPreview from './FlowPreview.vue'
import { draftOf, keepDraft } from './processDraft.js'

const CHARS = CHARS_MAX
/** The most characters of a note (registry sticky data.text). */
const NOTE_MAX = 6000
/** (round 1) the example in the language of the board */
const PLACEHOLDER = sampleText()

const props = defineProps({
	view: { type: Object, required: true },
	// job 370: the change with AI of this window (ui.onAiChange, mode text), null when none
	ai: { type: Object, default: null },
})

const emit = defineEmits(['preview', 'apply', 'note', 'save', 'close', 'ai-run', 'ai-reset'])

// (job 774) what was left unfinished the last time
const text = ref(draftOf(props.view.ids) ?? props.view.start ?? '')
const textEl = ref(null)
/** the text the last preview was made of */
const made = ref(null)

const fresh = computed(() => props.view.ids === null)
const shown = computed(() => made.value !== null && made.value === text.value)
const canApply = computed(() => shown.value && !!props.view.preview && !props.view.error && props.view.edit)
const noteOk = computed(() => text.value.trim() !== '' && [...text.value].length <= NOTE_MAX)

/** The preview's warnings, one line per type (and per rule of "Check diagram"). */
const warnText = computed(() => {
	const ws = props.view.preview?.warnings ?? []
	const names = (type) => ws.filter((w) => w.type === type).map((w) => w.label).join(', ')
	return [
		{ type: 'kind', key: 'kind', text: names('kind') && t('knorke', 'Type changed: {names}', { names: names('kind') }) },
		{ type: 'alone', key: 'alone', text: names('alone') && t('knorke', 'No arrows left: {names}', { names: names('alone') }) },
		{ type: 'role', key: 'role', text: names('role') && t('knorke', 'No lane with this role, the step stays where it is: {names}', { names: names('role') }) },
		{ type: 'title', key: 'title', text: names('title') && t('knorke', 'The title is not changed here: {names}', { names: names('title') }) },
		...[...new Set(ws.filter((w) => w.type === 'check').map((w) => w.rule))].map((rule) => {
			const of = ws.filter((w) => w.type === 'check' && w.rule === rule)
			return { type: 'check', key: 'check:' + rule, text: of[0].text + ': ' + of.map((w) => w.label).join(', ') }
		}),
	].filter((w) => w.text)
})

/* job 370: "Change with AI" through the text */
const prompt = ref('')
const answer = ref('')
/** the marks against the original text are on (an AI text came) */
const marked = ref(false)
const aiOn = computed(() => !fresh.value && props.view.edit && (props.view.ai === true || !!props.ai))
const working = computed(() => props.ai?.working === true)
const question = computed(() => props.ai?.question ?? null)
const canRunAi = computed(() => !working.value && prompt.value.trim() !== '' && [...prompt.value].length <= PROMPT_MAX && text.value.trim() !== ''
	&& (question.value === null || (answer.value.trim() !== '' && [...answer.value].length <= PROMPT_MAX)))
const diffRows = computed(() => (marked.value ? textDiff(props.view.start ?? '', text.value) : null))
/** the line of the shown preview's error, 0: none */
const errLine = computed(() => (shown.value && props.view.error && props.view.line > 0 ? props.view.line : 0))

// (round 1) immediate: after a reload the answer may be there before the window mounts
watch(() => props.ai?.answer?.seq, (seq) => {
	const a = props.ai?.answer
	if (!seq || typeof a?.text !== 'string') return
	text.value = a.text
	marked.value = true
	answer.value = ''
	preview()
}, { immediate: true })

function runAi() {
	if (canRunAi.value) emit('ai-run', prompt.value, question.value !== null ? answer.value : undefined, text.value)
}

function resetText() {
	text.value = props.view.start ?? ''
	made.value = null
	marked.value = false
	answer.value = ''
	emit('ai-reset')
}


onMounted(() => nextTick(() => textEl.value?.focus?.()))

/** (job 774) the text "Insert" / "Apply" took: closing then keeps no draft */
const applied = ref(null)

function apply() {
	applied.value = text.value
	emit('apply', text.value)
}

onBeforeUnmount(() => {
	const open = text.value.trim() !== '' && text.value !== (props.view.start ?? '') && text.value !== applied.value
	keepDraft(props.view.ids, open ? text.value : null)
})

/** (job 774) the preview or its error, brought into the visible part of the window */
const resultEl = ref(null)
watch(() => shown.value && (props.view.preview ?? props.view.error), (now) => {
	if (now) nextTick(() => resultEl.value?.scrollIntoView?.({ block: 'nearest' }))
})

function preview() {
	made.value = text.value
	emit('preview', text.value)
}

async function copy() {
	if (await copyText(text.value)) {
		showInfo(t('knorke', 'Process text copied'), { hook: 'process-text-copied' })
	} else {
		textEl.value?.select?.()
		showError(t('knorke', 'Could not copy. Select the text and copy it.'), { hook: 'process-text-copy-failed' })
	}
}

</script>
